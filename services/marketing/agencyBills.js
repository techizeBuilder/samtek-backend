// Feature 62 slice 2 (15 Dec 2026): an agency's bills, approved by the Company Admin (decisions F, G, H).
// docs/client-features-2026-12/62-marketing-agencies-logic.md, -slice2-plan.md
//   A bill is a MarketingExpense with the agency and the month it pays for (forMonth), and bill.status:
//     Waiting (entered by Marketing) → Approved (the Company Admin; a short month needs a note) / Sent back (a reason)
//     → changed and sent again. Entered by the Company Admin: Approved at once.
//   Only an approved bill counts as spend anywhere (MarketingExpense COUNTED). Payment itself is unchanged: the
//   approval is the "OK to pay" record.
import mongoose from 'mongoose';
import MarketingExpense, { MARKETING_EXPENSE_CATEGORIES } from '../../models/MarketingExpense.js';
import MarketingAgency from '../../models/MarketingAgency.js';
import Campaign from '../../models/Campaign.js';
import { AgencyError, monthSummary } from './agencies.js';
import { companyAdmins, bellTo, checkBudgetBell } from '../campaigns/alerts.js';

const bad = (message, status = 400) => { throw new AgencyError(status, message); };
const text = (v, max) => String(v ?? '').trim().slice(0, max);
const isId = (v) => /^[0-9a-f]{24}$/i.test(String(v || ''));
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const companyOf = (user) => oid(user.companyId?._id || user.companyId);
const nameOf = (u) => u?.fullName || u?.username || 'someone';
const isCA = (u) => u?.role === 'Company Admin';
const r2 = (n) => Math.round((n || 0) * 100) / 100;
const inr = (n) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;
const isMonth = (m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(m || ''));
const MONTH_NAME = (m) => new Date(`${m}-15T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const DEFAULT_CATEGORY = 'Marketing Consultant Cost';
const BILLS_MAX = 60;

async function ownAgency(user, id) {
  const a = isId(id) ? await MarketingAgency.findOne({ _id: id, company: companyOf(user) }).select('name').lean() : null;
  if (!a) bad('Agency not found.', 404);
  return a;
}
async function ownBill(user, agency, billId) {
  const b = isId(billId) ? await MarketingExpense.findOne({ _id: billId, companyId: companyOf(user), agency: agency._id }) : null;
  if (!b) bad('Bill not found.', 404);
  return b;
}
/** The bill's fields from a request (all checked). */
async function readBill(user, b = {}, cur = null) {
  const amount = Number(b.amount ?? cur?.amount);
  if (!(amount > 0 && amount <= 1e8)) bad('The amount must be more than 0.');
  const day = String(b.date ?? (cur ? new Date(cur.date.getTime() + 19800000).toISOString().slice(0, 10) : ''));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) bad('Give the bill\'s date.');
  const forMonth = String(b.forMonth ?? cur?.forMonth ?? '');
  if (!isMonth(forMonth)) bad('Say which month the bill pays for.');
  const category = String(b.category ?? cur?.category ?? DEFAULT_CATEGORY);
  if (!MARKETING_EXPENSE_CATEGORIES.includes(category)) bad('Unknown expense category.');
  let campaignId = cur?.campaignId || undefined;
  if (b.campaignId !== undefined) {
    if (!b.campaignId) campaignId = undefined;
    else {
      const c = isId(b.campaignId) ? await Campaign.findOne({ _id: b.campaignId, companyId: companyOf(user) }).select('_id').lean() : null;
      if (!c) bad('Not one of your company\'s campaigns.');
      campaignId = c._id;
    }
  }
  return { amount: r2(amount), date: new Date(`${day}T12:00:00+05:30`), forMonth, category, campaignId, notes: text(b.note ?? cur?.notes, 500) };
}
const mayChange = (user, b) => isCA(user) || user.role === 'Marketing Head' || String(b.addedBy) === String(user._id);

/** The bill as the page shows it. */
const view = (b, campaigns = new Map()) => ({
  id: String(b._id), amount: b.amount, date: b.date, forMonth: b.forMonth, monthName: b.forMonth ? MONTH_NAME(b.forMonth) : '', category: b.category,
  campaign: b.campaignId ? { id: String(b.campaignId), name: campaigns.get(String(b.campaignId)) || '' } : null, note: b.notes || '',
  status: b.bill?.status || 'Approved', addedByName: b.bill?.addedByName || '', addedBy: b.addedBy ? String(b.addedBy) : null,
  decision: b.bill?.at ? { byName: b.bill.byName, at: b.bill.at, note: b.bill.note || '', reason: b.bill.reason || '' } : null,
});

/** GET /:id/bills → { bills, waiting: { count, total }, months: { 'YYYY-MM': scope vs delivered } } */
export async function listBills(user, agencyId, now = new Date()) {
  const a = await ownAgency(user, agencyId), C = companyOf(user);
  const rows = await MarketingExpense.find({ companyId: C, agency: a._id }).sort({ forMonth: -1, date: -1 }).limit(BILLS_MAX).lean();
  const camps = new Map((await Campaign.find({ _id: { $in: rows.map((r) => r.campaignId).filter(Boolean) } }).select('name').lean()).map((c) => [String(c._id), c.name]));
  const months = {};
  for (const m of [...new Set(rows.map((r) => r.forMonth).filter(Boolean))].slice(0, 12)) months[m] = await monthSummary(C, a._id, m, now);
  const waiting = rows.filter((r) => r.bill?.status === 'Waiting');
  return { bills: rows.map((r) => view(r, camps)), waiting: { count: waiting.length, total: r2(waiting.reduce((s, r) => s + r.amount, 0)) }, months };
}

/** POST /:id/bills: Marketing's waits for the Company Admin; the Company Admin's is approved at once. */
export async function addBill(user, agencyId, body = {}) {
  const a = await ownAgency(user, agencyId), C = companyOf(user);
  const f = await readBill(user, body);
  const now = new Date(), ca = isCA(user);
  const b = await MarketingExpense.create({ ...f, companyId: C, agency: a._id, addedBy: user._id,
    bill: { status: ca ? 'Approved' : 'Waiting', addedByName: nameOf(user), ...(ca ? { by: user._id, byName: nameOf(user), at: now, note: 'Entered by the Company Admin' } : {}) } });
  if (ca) { if (b.campaignId) await checkBudgetBell(b.campaignId, [b.date]).catch(() => {}); }
  else await tellAdmins(C, a, b, user);
  return { bill: view(b.toObject()) };
}
async function tellAdmins(C, a, b, user) {
  bellTo(await companyAdmins(C), C, 'Agency bill waiting for you', `${nameOf(user)} added ${a.name}'s bill of ${inr(b.amount)} for ${MONTH_NAME(b.forMonth)}. Approve it, or send it back, on the agency's page.`,
    { data: { link: `/hrms/CompanyAdmin/agencies?id=${a._id}`, agencyId: String(a._id) } });
}

/** PUT /:id/bills/:billId: change a bill not approved yet (the Company Admin: any). */
export async function editBill(user, agencyId, billId, body = {}) {
  const a = await ownAgency(user, agencyId), b = await ownBill(user, a, billId);
  if (!mayChange(user, b)) bad('Only the person who added it, the Marketing Head or the Company Admin.', 403);
  if (b.bill?.status === 'Approved' && !isCA(user)) bad('An approved bill can be changed only by the Company Admin.', 403);
  Object.assign(b, await readBill(user, body, b));
  await b.save();
  return { bill: view(b.toObject()) };
}

/** POST /:id/bills/:billId/send: a sent-back bill goes to the Company Admin again. */
export async function sendAgain(user, agencyId, billId) {
  const a = await ownAgency(user, agencyId), b = await ownBill(user, a, billId);
  if (!mayChange(user, b)) bad('Only the person who added it, the Marketing Head or the Company Admin.', 403);
  if (b.bill?.status !== 'Sent back') bad('Only a bill that was sent back can be sent again.');
  b.bill = { status: 'Waiting', addedByName: b.bill.addedByName };
  await b.save();
  await tellAdmins(companyOf(user), a, b, user);
  return { bill: view(b.toObject()) };
}

/** POST /:id/bills/:billId/decide { decision: 'approve' | 'send back', note, reason } — the Company Admin. */
export async function decideBill(user, agencyId, billId, { decision, note, reason } = {}, now = new Date()) {
  if (!isCA(user)) bad('Only the Company Admin approves agency bills.', 403);
  const a = await ownAgency(user, agencyId), b = await ownBill(user, a, billId);
  if (b.bill?.status !== 'Waiting') bad('This bill is not waiting for a decision.');
  const C = companyOf(user);
  if (decision === 'approve') {
    const m = await monthSummary(C, a._id, b.forMonth, now);
    const short = m.lines.filter((l) => l.delivered < l.qty);
    if (short.length && text(note, 500).length < 3) bad(`${MONTH_NAME(b.forMonth)} was short (${short.map((l) => `${l.what} ${l.delivered} of ${l.qty}`).join(', ')}): write a note to approve it anyway.`);
    b.bill = { status: 'Approved', addedByName: b.bill.addedByName, by: user._id, byName: nameOf(user), at: now, note: text(note, 500) };
  } else if (decision === 'send back') {
    const why = text(reason, 500);
    if (why.length < 3) bad('Say why it is sent back.');
    b.bill = { status: 'Sent back', addedByName: b.bill.addedByName, by: user._id, byName: nameOf(user), at: now, reason: why };
  } else bad('Approve or send back.');
  await b.save();
  if (b.bill.status === 'Approved' && b.campaignId) await checkBudgetBell(b.campaignId, [b.date]).catch(() => {});
  const approved = b.bill.status === 'Approved';
  bellTo([String(b.addedBy)], C, approved ? 'Agency bill approved' : 'Agency bill sent back',
    `${a.name}'s bill of ${inr(b.amount)} for ${MONTH_NAME(b.forMonth)} was ${approved ? 'approved' : 'sent back'} by ${nameOf(user)}${approved ? (b.bill.note ? `: ${b.bill.note}` : '.') : `: ${b.bill.reason}`}`,
    { data: { link: `/marketing/agencies?id=${a._id}`, agencyId: String(a._id) } });
  return { bill: view(b.toObject()) };
}

/** DELETE /:id/bills/:billId: one not approved (its adder, the Marketing Head, the Company Admin); an approved one only by the Company Admin. */
export async function deleteBill(user, agencyId, billId) {
  const a = await ownAgency(user, agencyId), b = await ownBill(user, a, billId);
  if (!mayChange(user, b)) bad('Only the person who added it, the Marketing Head or the Company Admin.', 403);
  if (b.bill?.status === 'Approved' && !isCA(user)) bad('An approved bill can be deleted only by the Company Admin.', 403);
  await b.deleteOne();
  return { deleted: true };
}

/** { agencyId → { count, total } } of waiting bills (the list, the dashboard). */
export async function waitingByAgency(C, agencyIds = null) {
  const rows = await MarketingExpense.aggregate([
    { $match: { companyId: C, 'bill.status': 'Waiting', ...(agencyIds ? { agency: { $in: agencyIds } } : { agency: { $ne: null } }) } },
    { $group: { _id: '$agency', count: { $sum: 1 }, total: { $sum: '$amount' } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), { count: r.count, total: r2(r.total) }]));
}
