// Feature 62 slice 1 (15 Dec 2026): Agencies — the agency, its campaigns' ERP figures, its monthly scope and delivery,
// what was given to it and the exit. docs/client-features-2026-12/62-marketing-agencies-logic.md, -plan.md
//   Delivery: a line "from the library" counts the approved files marked with it (MarketingAsset.agencyLine);
//   another line is ticked by hand. Exited: only when everything given is back, or with a written reason.
// Bounded: a page of agencies, one month's lines, two funnel periods for one agency's page.
import mongoose from 'mongoose';
import MarketingAgency, { AGENCY_SERVICES } from '../../models/MarketingAgency.js';
import AgencyMonth from '../../models/AgencyMonth.js';
import MarketingAsset from '../../models/MarketingAsset.js';
import MarketingExpense from '../../models/MarketingExpense.js'; // slice 2: waiting bills
import Campaign from '../../models/Campaign.js';
import User from '../../models/User.js';
import { APPROVED } from './approval.js';
import { funnelReport } from '../salesFunnel/funnel.js';
import { spendByCampaign } from '../campaigns/spend.js';
import { periodRanges } from '../companyDashboard/month.js';

export class AgencyError extends Error { constructor(status, message) { super(message); this.status = status; } }
const bad = (message, status = 400) => { throw new AgencyError(status, message); };

const PAGE = 20, MAX_LINES = 30, MAX_GIVEN = 60;
const text = (v, max) => String(v ?? '').trim().slice(0, max);
const isId = (v) => /^[0-9a-f]{24}$/i.test(String(v || ''));
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const companyOf = (user) => oid(user.companyId?._id || user.companyId);
const nameOf = (u) => u?.fullName || u?.username || 'someone';
const r2 = (n) => Math.round((n || 0) * 100) / 100;
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
/** The India month "YYYY-MM" of a date, and its neighbours. */
export const monthOf = (d = new Date()) => new Date(new Date(d).getTime() + 19800000).toISOString().slice(0, 7);
const shift = (m, by) => { const [y, mo] = m.split('-').map(Number); const t = new Date(Date.UTC(y, mo - 1 + by, 1)); return t.toISOString().slice(0, 7); };
const isMonth = (m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(m || ''));
const MONTH_NAME = (m) => new Date(`${m}-15T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayOf = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? new Date(`${s}T12:00:00+05:30`) : null);

// ── The agency ──
async function ownAgency(user, id) {
  const a = isId(id) ? await MarketingAgency.findOne({ _id: id, company: companyOf(user) }) : null;
  if (!a) bad('Agency not found.', 404);
  return a;
}
async function readAgency(user, b = {}) {
  const name = text(b.name, 80) || bad('Give the agency\'s name.');
  const services = [...new Set((Array.isArray(b.services) ? b.services : []).map(String))];
  if (services.some((s) => !AGENCY_SERVICES.includes(s))) bad('Unknown service.');
  const fee = b.monthlyFee === '' || b.monthlyFee == null ? 0 : Number(b.monthlyFee);
  if (!(fee >= 0 && fee <= 1e8)) bad('The monthly fee must be 0 or more.');
  const email = text(b.email, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) bad('The email is not right.');
  let handledBy = null;
  if (b.handledBy) {
    const u = isId(b.handledBy) ? await User.findOne({ _id: b.handledBy, companyId: { $in: [companyOf(user), String(companyOf(user))] }, isActive: { $ne: false } }).select('_id').lean() : null;
    if (!u) bad('Pick a person of your company.');
    handledBy = u._id;
  }
  const startDate = b.startDate ? dayOf(b.startDate) || bad('The start date is not a date.') : null;
  return { name, contact: text(b.contact, 80), phone: text(b.phone, 20), email, services, monthlyFee: r2(fee), handledBy, startDate };
}
const dupe = (e) => { if (e?.code === 11000) bad('An agency with this name already exists.'); throw e; };

export async function createAgency(user, body) {
  const f = await readAgency(user, body);
  try { const a = await MarketingAgency.create({ ...f, company: companyOf(user), createdBy: user._id }); return { agency: await viewAgency(a.toObject()) }; } catch (e) { return dupe(e); }
}
export async function editAgency(user, id, body) {
  const a = await ownAgency(user, id);
  Object.assign(a, await readAgency(user, { ...a.toObject(), handledBy: a.handledBy ? String(a.handledBy) : '', startDate: a.startDate ? new Date(a.startDate.getTime() + 19800000).toISOString().slice(0, 10) : '', ...body }));
  try { await a.save(); } catch (e) { dupe(e); }
  return { agency: await viewAgency(a.toObject()) };
}
async function viewAgency(a) {
  const h = a.handledBy ? await User.findById(a.handledBy).select('fullName username').lean() : null;
  return {
    id: String(a._id), name: a.name, contact: a.contact, phone: a.phone, email: a.email, services: a.services || [], startDate: a.startDate, monthlyFee: a.monthlyFee || 0,
    handledBy: a.handledBy ? String(a.handledBy) : null, handledByName: h ? nameOf(h) : '', status: a.status,
    exited: a.exited ? { at: a.exited.at, byName: a.exited.byName, reason: a.exited.reason || '' } : null,
    given: (a.given || []).map((g) => ({ id: String(g._id), item: g.item, givenAt: g.given?.at, givenBy: g.given?.byName || '', back: g.back ? { at: g.back.at, byName: g.back.byName } : null })),
  };
}

// ── Delivery ──
/** { lineId → approved library files } for these lines. */
async function libraryCounts(C, lineIds) {
  if (!lineIds.length) return new Map();
  const rows = await MarketingAsset.aggregate([{ $match: { company: C, agencyLine: { $in: lineIds }, ...APPROVED } }, { $group: { _id: '$agencyLine', n: { $sum: 1 } } }]);
  return new Map(rows.map((r) => [String(r._id), r.n]));
}
const lineView = (l, counts, month, now) => {
  const delivered = l.fromLibrary ? counts.get(String(l._id)) || 0 : l.delivered || 0;
  const over = monthOf(now) > month;
  return { id: String(l._id), what: l.what, qty: l.qty, due: l.due, fromLibrary: !!l.fromLibrary, delivered, note: l.note || '', short: over && delivered < l.qty };
};
async function monthView(C, doc, month, now) {
  const counts = await libraryCounts(C, (doc?.lines || []).filter((l) => l.fromLibrary).map((l) => l._id));
  const lines = (doc?.lines || []).map((l) => lineView(l, counts, month, now));
  return { month, name: MONTH_NAME(month), lines, qty: lines.reduce((s, l) => s + l.qty, 0), delivered: lines.reduce((s, l) => s + Math.min(l.delivered, l.qty), 0), updatedByName: doc?.updatedByName || '' };
}
/** Slice 2: one month's scope vs delivered (the Company Admin's view beside a bill). */
export async function monthSummary(C, agencyId, month, now = new Date()) {
  return monthView(C, await AgencyMonth.findOne({ agency: agencyId, month }).lean(), month, now);
}
/** Slice 2: { agencyId → { count, total } } of bills waiting for the Company Admin. */
async function waitingBills(C, ids) {
  const rows = ids.length ? await MarketingExpense.aggregate([{ $match: { companyId: C, agency: { $in: ids }, 'bill.status': 'Waiting' } }, { $group: { _id: '$agency', count: { $sum: 1 }, total: { $sum: '$amount' } } }]) : [];
  return new Map(rows.map((r) => [String(r._id), { count: r.count, total: r2(r.total) }]));
}
export async function getMonth(user, id, month, now = new Date()) {
  const a = await ownAgency(user, id);
  if (!isMonth(month)) bad('Unknown month.');
  return monthView(companyOf(user), await AgencyMonth.findOne({ agency: a._id, month }).lean(), month, now);
}
/** Save a month's lines: [{ id?, what, qty, due, fromLibrary, delivered, note }]. A removed library line frees its files. */
export async function saveMonth(user, id, month, { lines = [] } = {}, now = new Date()) {
  const a = await ownAgency(user, id), C = companyOf(user);
  if (!isMonth(month)) bad('Unknown month.');
  if (!Array.isArray(lines) || lines.length > MAX_LINES) bad(`At most ${MAX_LINES} lines.`);
  const doc = await AgencyMonth.findOne({ agency: a._id, month });
  const old = new Map((doc?.lines || []).map((l) => [String(l._id), l]));
  const next = lines.map((l) => {
    const what = text(l.what, 80) || bad('Each line needs what is to be delivered.');
    const qty = Number(l.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 1000) bad(`${what}: how many, 1 to 1000.`);
    const due = l.due ? dayOf(l.due) || bad(`${what}: the due date is not a date.`) : null;
    if (due && monthOf(due) !== month) bad(`${what}: the due date must be in ${MONTH_NAME(month)}.`);
    const prev = l.id && old.get(String(l.id));
    if (l.id && !prev) bad('A line was not found.');
    const fromLibrary = prev ? prev.fromLibrary : !!l.fromLibrary; // a line's kind is fixed once saved
    const delivered = fromLibrary ? 0 : Number(l.delivered || 0);
    if (!fromLibrary && !(Number.isInteger(delivered) && delivered >= 0 && delivered <= 1000)) bad(`${what}: delivered, 0 to 1000.`);
    return { ...(prev ? { _id: prev._id } : {}), what, qty, due, fromLibrary, delivered, note: text(l.note, 300) };
  });
  const kept = new Set(next.filter((l) => l._id).map((l) => String(l._id)));
  const gone = [...old.values()].filter((l) => !kept.has(String(l._id)) && l.fromLibrary).map((l) => l._id);
  const saved = await AgencyMonth.findOneAndUpdate({ agency: a._id, month }, { $set: { company: C, lines: next, updatedByName: nameOf(user) } }, { upsert: true, new: true }).lean();
  if (gone.length) await MarketingAsset.updateMany({ company: C, agencyLine: { $in: gone } }, { $set: { agencyLine: null } });
  return monthView(C, saved, month, now);
}
/** "Copy last month": the previous month's lines into an empty month (nothing delivered yet). */
export async function copyMonth(user, id, month, now = new Date()) {
  const a = await ownAgency(user, id);
  if (!isMonth(month)) bad('Unknown month.');
  if ((await AgencyMonth.findOne({ agency: a._id, month }).select('lines').lean())?.lines?.length) bad('This month already has lines.');
  const prev = await AgencyMonth.findOne({ agency: a._id, month: shift(month, -1) }).lean();
  if (!prev?.lines?.length) bad(`${MONTH_NAME(shift(month, -1))} has no lines to copy.`);
  const lines = prev.lines.map((l) => ({ what: l.what, qty: l.qty, due: l.due ? new Date(`${month}-${String(Math.min(new Date(new Date(l.due).getTime() + 19800000).getUTCDate(), 28)).padStart(2, '0')}T12:00:00+05:30`) : null, fromLibrary: l.fromLibrary, delivered: 0, note: '' }));
  const saved = await AgencyMonth.findOneAndUpdate({ agency: a._id, month }, { $set: { company: companyOf(user), lines, updatedByName: nameOf(user) } }, { upsert: true, new: true }).lean();
  return monthView(companyOf(user), saved, month, now);
}

// ── Given to the agency, and the exit ──
export async function addGiven(user, id, { item, givenAt } = {}) {
  const a = await ownAgency(user, id);
  const what = text(item, 120) || bad('Say what was given.');
  if ((a.given || []).length >= MAX_GIVEN) bad(`At most ${MAX_GIVEN} items.`);
  const at = givenAt ? dayOf(givenAt) || bad('The date is not a date.') : new Date();
  a.given.push({ item: what, given: { at, by: user._id, byName: nameOf(user) } });
  await a.save();
  return { agency: await viewAgency(a.toObject()) };
}
export async function takeBack(user, id, itemId, { undo = false } = {}) {
  const a = await ownAgency(user, id);
  const g = (a.given || []).find((x) => String(x._id) === String(itemId)) || bad('Item not found.', 404);
  g.back = undo ? null : { at: new Date(), by: user._id, byName: nameOf(user) };
  await a.save();
  return { agency: await viewAgency(a.toObject()) };
}
export async function exitAgency(user, id, { reason } = {}) {
  const a = await ownAgency(user, id);
  if (a.status === 'Exited') bad('The agency has already exited.');
  const held = (a.given || []).filter((g) => !g.back).map((g) => g.item);
  const why = text(reason, 500);
  if (held.length && why.length < 10) bad(`Still with the agency: ${held.slice(0, 5).join(', ')}${held.length > 5 ? ' …' : ''}. Take it back first, or write why it can exit anyway.`);
  a.status = 'Exited'; a.exited = { at: new Date(), by: user._id, byName: nameOf(user), reason: why };
  await a.save();
  return { agency: await viewAgency(a.toObject()) };
}
export async function reopenAgency(user, id) {
  const a = await ownAgency(user, id);
  a.status = 'Active'; a.exited = null;
  await a.save();
  return { agency: await viewAgency(a.toObject()) };
}

// ── Lists and the agency's page ──
export async function listAgencies(user, { status, page } = {}, now = new Date()) {
  const C = companyOf(user), q = { company: C };
  if (status) { if (!['Active', 'Exited'].includes(status)) bad('Unknown status.'); q.status = status; }
  const pg = Math.max(1, parseInt(page, 10) || 1);
  const [rows, total] = await Promise.all([MarketingAgency.find(q).sort({ status: 1, name: 1 }).skip((pg - 1) * PAGE).limit(PAGE).lean(), MarketingAgency.countDocuments(q)]);
  const month = monthOf(now);
  const months = await AgencyMonth.find({ agency: { $in: rows.map((r) => r._id) }, month }).lean();
  const counts = await libraryCounts(C, months.flatMap((m) => m.lines.filter((l) => l.fromLibrary).map((l) => l._id)));
  const people = await User.find({ _id: { $in: rows.map((r) => r.handledBy).filter(Boolean) } }).select('fullName username').lean();
  const names = new Map(people.map((u) => [String(u._id), nameOf(u)]));
  const waiting = await waitingBills(C, rows.map((r) => r._id)); // slice 2
  return {
    agencies: rows.map((r) => {
      const m = months.find((x) => String(x.agency) === String(r._id));
      const lines = (m?.lines || []).map((l) => lineView(l, counts, month, now));
      return { id: String(r._id), name: r.name, services: r.services || [], monthlyFee: r.monthlyFee || 0, status: r.status, handledByName: r.handledBy ? names.get(String(r.handledBy)) || '' : '',
        thisMonth: { qty: lines.reduce((s, l) => s + l.qty, 0), delivered: lines.reduce((s, l) => s + Math.min(l.delivered, l.qty), 0) }, holding: (r.given || []).filter((g) => !g.back).length,
        waiting: waiting.get(String(r._id)) || { count: 0, total: 0 } };
    }),
    total, page: pg, pages: Math.max(1, Math.ceil(total / PAGE)), month,
  };
}

/** The ERP's own figures for the agency's campaigns in a period. */
async function figuresFor(cid, ids, start, end) {
  if (!ids.size) return { leads: 0, validLeads: 0, leadQuality: null, hotPct: null, spend: 0, cpl: null };
  const [rep, spent] = await Promise.all([funnelReport(String(cid), { range: { start, end } }), spendByCampaign(cid, start, end)]);
  const rows = (rep.breakdowns?.campaign || []).filter((r) => ids.has(String(r.key)));
  const sum = (f) => rows.reduce((s, r) => s + (f(r) || 0), 0);
  const leads = sum((r) => r.leads), validLeads = sum((r) => r.validLeads), validQualified = sum((r) => r.validQualified), hot = sum((r) => r.quality?.first?.Hot);
  const spend = r2([...ids].reduce((s, id) => s + (spent.byCampaign.get(id) || 0), 0));
  return { leads, validLeads, leadQuality: pct(validQualified, validLeads), hotPct: pct(hot, leads), spend, cpl: leads ? r2(spend / leads) : null };
}
export async function agencyPage(user, id, now = new Date()) {
  const a = await ownAgency(user, id), C = companyOf(user);
  const camps = await Campaign.find({ companyId: C, agency: a._id }).select('name platform startDate endDate paused').sort({ startDate: -1 }).limit(100).lean();
  const ids = new Set(camps.map((c) => String(c._id)));
  const R = periodRanges('month', now);
  const [cur, prev, months] = await Promise.all([
    figuresFor(C, ids, R.start, R.end), figuresFor(C, ids, R.prevStart, R.prevEnd),
    AgencyMonth.find({ agency: a._id }).select('month').sort({ month: -1 }).limit(24).lean(),
  ]);
  return { agency: await viewAgency(a.toObject()), campaigns: camps.map((c) => ({ id: String(c._id), name: c.name, platform: c.platform })), figures: { thisMonth: cur, lastMonth: prev }, months: months.map((m) => m.month), month: monthOf(now) };
}

/** For the pickers: active agencies, with this and last month's library lines (Library) — the campaign form needs only names. */
export async function agencyOptions(user, now = new Date()) {
  const C = companyOf(user), m = monthOf(now);
  const agencies = await MarketingAgency.find({ company: C, status: 'Active' }).select('name').sort({ name: 1 }).limit(200).lean();
  const months = await AgencyMonth.find({ company: C, agency: { $in: agencies.map((x) => x._id) }, month: { $in: [m, shift(m, -1)] } }).lean();
  return {
    agencies: agencies.map((x) => ({ id: String(x._id), name: x.name,
      lines: months.filter((mo) => String(mo.agency) === String(x._id)).sort((p, q) => q.month.localeCompare(p.month))
        .flatMap((mo) => mo.lines.filter((l) => l.fromLibrary).map((l) => ({ id: String(l._id), what: l.what, qty: l.qty, month: mo.month, monthName: MONTH_NAME(mo.month) }))) })),
  };
}

/** A campaign's agency (an id of the company, or '' to clear). Active only for a new tag. */
export async function agencyForCampaign(C, v, current = null) {
  if (v === '' || v === null) return null;
  if (!isId(v)) bad('Pick an agency of your company.');
  if (current && String(current) === String(v)) return current;
  const a = await MarketingAgency.findOne({ _id: v, company: C, status: 'Active' }).select('_id').lean();
  if (!a) bad('Pick an active agency of your company.');
  return a._id;
}
/** A library file's agency and line ({} to leave as is). The line must be this agency's, from the library. */
export async function agencyForFile(C, agency, line) {
  if (agency === undefined && line === undefined) return {};
  if (!agency) { if (line) bad('Pick the agency of that line.'); return { agency: null, agencyLine: null }; }
  if (!isId(agency) || !(await MarketingAgency.exists({ _id: agency, company: C }))) bad('Pick an agency of your company.');
  if (!line) return { agency: oid(agency), agencyLine: null };
  if (!isId(line)) bad('That line was not found.');
  const m = await AgencyMonth.findOne({ company: C, agency, 'lines._id': oid(line) }).select('lines').lean();
  const l = m?.lines.find((x) => String(x._id) === String(line));
  if (!l) bad("That line is not this agency's.");
  if (!l.fromLibrary) bad('That line is ticked by hand, not counted from the library.');
  return { agency: oid(agency), agencyLine: l._id };
}

/** The Marketing Dashboard: last month's short lines, as "Agency: 10 of 12 Reels in November." */
export async function shortLastMonth(C, now = new Date()) {
  const last = shift(monthOf(now), -1);
  const months = await AgencyMonth.find({ company: C, month: last }).limit(100).lean();
  if (!months.length) return [];
  const counts = await libraryCounts(C, months.flatMap((m) => m.lines.filter((l) => l.fromLibrary).map((l) => l._id)));
  const names = new Map((await MarketingAgency.find({ _id: { $in: months.map((m) => m.agency) } }).select('name').lean()).map((x) => [String(x._id), x.name]));
  const out = [];
  for (const m of months) for (const l of m.lines) {
    const d = l.fromLibrary ? counts.get(String(l._id)) || 0 : l.delivered || 0;
    if (d < l.qty) out.push(`${names.get(String(m.agency)) || 'An agency'}: ${d} of ${l.qty} ${l.what} in ${MONTH_NAME(last)}.`);
  }
  return out.slice(0, 10);
}
