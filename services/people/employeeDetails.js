// Feature 71 (17 Dec 2026): the employee form's details that need the database: the private record (bank, PAN,
// Aadhaar: decision C), a person's weekly off changes (decision E) and the starting salary (decision F).
// docs/client-features-2026-12/71-employee-details-logic.md
import mongoose from 'mongoose';
import User from '../../models/User.js';
import EmployeePrivate from '../../models/EmployeePrivate.js';
import Payroll from '../../models/Payroll.js';
import SalaryStructure from '../../models/SalaryStructure.js';
import { isSuperAdmin, isAdminTier, sameCompany } from '../access/companyAccess.js';
import { cleanPrivate, PRIVATE_FIELDS, PRIVATE_LABELS, firstError } from './employeeChecks.js';
import { cleanDays, DAY_RE, describeDays } from './weeklyOff.js';
import { onSalarySaved } from '../partCostService.js';

export class DetailsError extends Error {
  constructor(status, message, errors) { super(message); this.status = status; this.errors = errors; }
}
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const indiaToday = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const nameOf = (u) => u?.fullName || u?.username || '';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = (m) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const nextMonth = (m) => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; };
const prevMonthOf = (day) => { const [y, mo] = day.slice(0, 7).split('-').map(Number); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`; };

/** Who may read a person's bank / PAN / Aadhaar: the person, HR, the Company Admin, the Super Admin. Not the Manager. */
export const canReadPrivate = (actor, target) => String(actor?._id) === String(target?._id)
  || isSuperAdmin(actor) || (isAdminTier(actor) && sameCompany(actor, target?.companyId));
/** Who may change them, or a weekly off: HR, the Company Admin, the Super Admin. */
export const canWriteDetails = (actor, target) => isSuperAdmin(actor) || (isAdminTier(actor) && sameCompany(actor, target?.companyId));

async function loadTarget(actor, id) {
  if (!mongoose.isValidObjectId(id)) throw new DetailsError(404, 'User not found');
  const u = await User.findById(id).select('companyId fullName username employeeId weeklyOff joiningDate').lean();
  if (!u || (!isSuperAdmin(actor) && !sameCompany(actor, u.companyId))) throw new DetailsError(404, 'User not found');
  return u;
}

const emptyPrivate = () => Object.fromEntries(PRIVATE_FIELDS.map((k) => [k, '']));
const shape = (p) => ({
  ...emptyPrivate(), ...Object.fromEntries(PRIVATE_FIELDS.map((k) => [k, p?.[k] || ''])),
  // Feature 79: Other Details (rows).
  otherDetails: (p?.otherDetails || []).map((r) => ({ what: r?.what || '', details: r?.details || '', givenOn: r?.givenOn || '' })),
});
// A list (Other Details) is compared as a whole, so an unchanged one isn't logged as a change.
const sameValue = (a, b) => (Array.isArray(a) || Array.isArray(b)
  ? JSON.stringify(a || []) === JSON.stringify((b || []).map((r) => ({ what: r?.what || '', details: r?.details || '', givenOn: r?.givenOn || '' })))
  : String(a ?? '') === String(b ?? ''));

/** GET /api/users/:id/private → { private, changes } (the last 20 changes, newest first). */
export async function readPrivate(actor, id) {
  const u = await loadTarget(actor, id);
  if (!canReadPrivate(actor, u)) throw new DetailsError(404, 'Not found');
  const p = await EmployeePrivate.findOne({ user: u._id }).lean();
  return { private: shape(p), changes: (p?.changes || []).slice(-20).reverse() };
}

/** Others in the company with this PAN / Aadhaar → warning lines (the save still goes ahead, decision H). */
export async function duplicateWarnings(companyId, userId, { pan, aadhaar }) {
  const warnings = [];
  for (const [field, value] of [['pan', pan], ['aadhaar', aadhaar]]) {
    if (!value) continue;
    const others = await EmployeePrivate.find({ companyId: oid(companyId), [field]: value, user: { $ne: oid(userId) } }).select('user').limit(3).lean();
    if (!others.length) continue;
    const people = await User.find({ _id: { $in: others.map((o) => o.user) } }).select('fullName username employeeId').lean();
    warnings.push(`This ${PRIVATE_LABELS[field]} is also on ${people.map((p) => `${nameOf(p)}${p.employeeId ? ` (${p.employeeId})` : ''}`).join(', ') || 'another person'}.`);
  }
  return warnings;
}

/**
 * Writes already-cleaned private fields (no access check: the callers check). Records which fields changed.
 * → { changed: [field], record }.
 */
export async function writePrivate(companyId, userId, set, actor) {
  const before = await EmployeePrivate.findOne({ user: oid(userId) }).lean();
  const changed = Object.keys(set).filter((k) => !sameValue(set[k], before?.[k]));
  if (!changed.length) return { changed, record: before };
  const change = { at: new Date(), by: actor?._id || null, byName: nameOf(actor) || 'System', fields: changed };
  const record = await EmployeePrivate.findOneAndUpdate(
    { user: oid(userId) },
    { $set: { ...Object.fromEntries(changed.map((k) => [k, set[k]])), companyId: oid(companyId) }, $push: { changes: { $each: [change], $slice: -50 } } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).lean();
  return { changed, record };
}

/** PUT /api/users/:id/private → { private, changes, warnings }. */
export async function savePrivate(actor, id, body) {
  const u = await loadTarget(actor, id);
  if (!canWriteDetails(actor, u)) throw new DetailsError(403, 'Only HR or the Company Admin can change bank, PAN or Aadhaar details.');
  const { set, errors } = cleanPrivate(body || {});
  if (Object.keys(errors).length) throw new DetailsError(400, firstError(errors), errors);
  await writePrivate(u.companyId, u._id, set, actor);
  const out = await readPrivate(actor, id);
  return { ...out, warnings: await duplicateWarnings(u.companyId, u._id, out.private) };
}

/**
 * The earliest day a weekly off change may start for this person: the day after the last month whose pay is
 * already Processed or Paid (that pay must not disagree with the days). '' when nothing is locked.
 */
export async function earliestWeeklyOffChange(userId) {
  const last = await Payroll.findOne({ employee: oid(userId), status: { $in: ['Processed', 'Paid'] } }).sort({ month: -1 }).select('month').lean();
  return last?.month ? `${nextMonth(last.month)}-01` : '';
}

/**
 * Feature 79 (19 Dec 2026): the first month between two days (inclusive, by month) whose pay for this person is already
 * Processed or Paid, as "November 2026"; '' when none. A joining date may not move into or across such a month.
 */
export async function processedMonthBetween(userId, dayA, dayB) {
  const months = [dayA, dayB].filter(Boolean).map((d) => String(d).slice(0, 7)).sort();
  if (!months.length) return '';
  const hit = await Payroll.findOne({ employee: oid(userId), status: { $in: ['Processed', 'Paid'] }, month: { $gte: months[0], $lte: months[months.length - 1] } })
    .sort({ month: 1 }).select('month').lean();
  return hit?.month ? monthName(hit.month) : '';
}

/**
 * The person's weekly off from `from` on: their own days, or null = the company's again. Later entries are
 * replaced (a change "from X" means from X onwards). → { weeklyOff, text }.
 */
export function nextWeeklyOff(current = [], days, from, actor) {
  return [...(current || []).filter((e) => e && e.from < from), { ...(days ? { days } : {}), from, by: actor?._id || null, at: new Date() }];
}

/** PUT /api/users/:id/weekly-off { days, from } (HR / the Company Admin). */
export async function setWeeklyOff(actor, id, body = {}, { companyDays = [0] } = {}) {
  const u = await loadTarget(actor, id);
  if (!canWriteDetails(actor, u)) throw new DetailsError(403, 'Only HR or the Company Admin can set someone\'s weekly off.');
  const d = cleanDays(body.days);
  if (d.error) throw new DetailsError(400, d.error);
  const from = body.from ? String(body.from).slice(0, 10) : indiaToday();
  if (!DAY_RE.test(from) || Number.isNaN(Date.parse(`${from}T00:00:00Z`))) throw new DetailsError(400, 'The "from" date isn\'t a valid date.');
  const earliest = await earliestWeeklyOffChange(u._id);
  if (earliest && from < earliest) {
    throw new DetailsError(400, `${nameOf(u)}'s pay up to ${monthName(prevMonthOf(earliest))} is already processed. A weekly off change can start from ${earliest} at the earliest.`);
  }
  const weeklyOff = nextWeeklyOff(u.weeklyOff, d.days, from, actor);
  await User.updateOne({ _id: u._id }, { $set: { weeklyOff } });
  return { weeklyOff, text: `${describeDays(d.days, companyDays)} from ${from}` };
}

/** Monthly Salary as typed → a number, '' (none) or { error }. */
export function cleanSalary(v) {
  if (v === undefined || v === null || String(v).trim() === '') return '';
  const n = Number(String(v).replace(/[,\s₹]/g, ''));
  if (!(Number.isFinite(n) && n > 0 && n < 1e8)) return { error: 'Monthly salary must be an amount above 0.' };
  return Math.round(n * 100) / 100;
}

/**
 * Add User's Monthly Salary (decision F): the person's Salary Structure with the whole amount as Basic; HR splits it
 * later. Never replaces one that exists. → { created }.
 */
export async function createMonthlySalary(companyId, userId, amount) {
  if (!(amount > 0)) return { created: false };
  if (await SalaryStructure.exists({ employee: oid(userId) })) return { created: false };
  await SalaryStructure.create({ employee: oid(userId), basic: amount });
  await onSalarySaved(companyId, userId); // never throws
  return { created: true };
}
