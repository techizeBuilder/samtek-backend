// Feature 47 slice 4 (9 Dec 2026): campaign bells (decision A).
// docs/client-features-2026-12/47-marketing-slice4-control-logic.md part 1.
//   Budget used up   — when spend is saved: a month's spend reaches the APPROVED monthly budget → the Marketing Heads
//                      and the Company Admins, once per campaign per month (alerts.budgetMonths). Months after the
//                      current one (a fee spread ahead) are not checked.
//   No leads lately  — the morning run: a live campaign (not paused, started ≥ N days ago, not ended) with no new lead
//                      for N days → the Marketing Heads, once until a lead comes (alerts.noLeadsFor = the date counted from).
//   CPL jumped       — the morning run, once a month: last month's CPL ≥ (1 + pct) × the average CPL of the 3 months
//                      before (those that had spend and leads), with at least M leads last month → Marketing Heads +
//                      Company Admins (alerts.cplMonth). Whole months only: a month's spend counts whole.
// Settings: the Company Admin's lead rules card (campaignNoLeadDays 7, cplJumpPct 50, cplJumpMinLeads 5).
import mongoose from 'mongoose';
import Campaign from '../../models/Campaign.js';
import MarketingExpense, { COUNTED } from '../../models/MarketingExpense.js';
import User from '../../models/User.js';
import notificationService from '../notificationService.js';
import { indiaDate } from '../deviceSync/deviceProcess.js';

const oid = (v) => new mongoose.Types.ObjectId(String(v));
const DAY = 86400000;
const TZ = 'Asia/Kolkata';
const inr = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = (key) => `${MONTHS[+key.slice(5, 7) - 1]} ${key.slice(0, 4)}`;
export const monthKey = (d) => indiaDate(d).slice(0, 7);
export const monthStart = (key) => new Date(`${key}-01T00:00:00+05:30`);
export const addMonth = (key, n) => { let y = +key.slice(0, 4), m = +key.slice(5, 7) + n; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } return `${y}-${String(m).padStart(2, '0')}`; };

const activeIds = async (C, role) => (await User.find({ companyId: { $in: [C, String(C)] }, role, isActive: { $ne: false } }).select('_id').lean()).map((u) => String(u._id));
/** The Marketing Heads (the Company Admins when there is none). */
export async function marketingHeads(C) { const h = await activeIds(C, 'Marketing Head'); return h.length ? h : activeIds(C, 'Company Admin'); }
export const companyAdmins = (C) => activeIds(C, 'Company Admin');
/** Feature 53: the campaign's owner (else its creator) when still active, as a list (empty otherwise). */
export async function ownerIds(c) {
  const o = c?.owner || c?.createdBy;
  if (!o) return [];
  return (await User.exists({ _id: o, isActive: { $ne: false } })) ? [String(o)] : [];
}

/** One bell per person (deduped). out collects them (the tests read it); send=false only collects. */
export function bellTo(people, C, title, message, { send = true, out = [], data = {} } = {}) {
  for (const userId of [...new Set(people)]) {
    out.push({ userId, company: String(C), title, message });
    if (send) notificationService.createNotification({ title, message, type: 'marketing', icon: 'megaphone', priority: 'medium', targetUserId: userId, targetCompanyId: C, data })
      .catch((e) => console.error('[campaigns] bell failed:', e.message));
  }
  return out;
}

/** After spend is saved: for each month of the given dates (up to this month), the budget bell if it is now used up. */
export async function checkBudgetBell(campaignId, dates = [], { now = new Date(), send = true, out = [] } = {}) {
  const c = await Campaign.findById(campaignId).select('companyId name monthlyBudget alerts owner createdBy').lean();
  if (!c || !(c.monthlyBudget > 0)) return out;
  const thisMonth = monthKey(now);
  const months = [...new Set(dates.map((d) => monthKey(d)))].filter((m) => m <= thisMonth && !(c.alerts?.budgetMonths || []).includes(m));
  for (const m of months) {
    const [s] = await MarketingExpense.aggregate([
      { $match: { companyId: c.companyId, campaignId: c._id, date: { $gte: monthStart(m), $lt: monthStart(addMonth(m, 1)) }, ...COUNTED } }, // feature 62 slice 2
      { $group: { _id: null, s: { $sum: '$amount' } } },
    ]);
    const spent = s?.s || 0;
    if (spent < c.monthlyBudget) continue;
    // Claim the month first, so two saves at once can't both ring.
    const claimed = await Campaign.updateOne({ _id: c._id, 'alerts.budgetMonths': { $ne: m } }, { $addToSet: { 'alerts.budgetMonths': m } });
    if (!claimed.modifiedCount) continue;
    const people = [...await marketingHeads(c.companyId), ...await companyAdmins(c.companyId), ...await ownerIds(c)]; // feature 53: + the owner
    bellTo(people, c.companyId, 'Campaign budget used up',
      `${c.name} has used ${Math.round((spent / c.monthlyBudget) * 100)}% of its ${inr(c.monthlyBudget)} ${monthName(m)} budget (${inr(spent)} spent).`,
      { send, out, data: { campaignId: String(c._id), month: m } });
  }
  return out;
}

/** The morning run's campaign part (working days only: called from runLeadMorning after its day check). */
export async function runCampaignMorning(C, settings = {}, { now = new Date(), send = true, out = [] } = {}) {
  const Lead = mongoose.model('Lead');
  const N = settings.campaignNoLeadDays || 7, pct = settings.cplJumpPct || 50, minLeads = settings.cplJumpMinLeads || 5;
  const campaigns = await Campaign.find({ companyId: C }).select('name startDate endDate paused alerts owner createdBy').lean();
  if (!campaigns.length) return out;

  // ── No leads lately ──
  const heads = await marketingHeads(C);
  for (const c of campaigns) {
    const live = !c.paused && new Date(c.startDate).getTime() <= now.getTime() - N * DAY && (!c.endDate || new Date(c.endDate) >= now);
    if (!live) continue;
    const latest = await Lead.findOne({ companyId: C, campaignId: c._id }).sort({ createdAt: -1 }).select('createdAt').lean();
    const last = new Date(Math.max(new Date(c.startDate).getTime(), latest ? new Date(latest.createdAt).getTime() : 0));
    if (now.getTime() - last.getTime() < N * DAY) continue;
    if (c.alerts?.noLeadsFor && new Date(c.alerts.noLeadsFor).getTime() === last.getTime()) continue;
    await Campaign.updateOne({ _id: c._id }, { $set: { 'alerts.noLeadsFor': last } });
    const days = Math.floor((now.getTime() - last.getTime()) / DAY);
    bellTo([...heads, ...await ownerIds(c)], C, 'Campaign with no new leads', /* feature 53: + the owner */ `${c.name} has brought no new lead for ${days} days${latest ? ` (the last on ${indiaDate(latest.createdAt)})` : ''}.`, { send, out, data: { campaignId: String(c._id) } });
  }

  // ── CPL jumped (once a month, last month against the 3 before) ──
  const last = addMonth(monthKey(now), -1);
  const toCheck = campaigns.filter((c) => c.alerts?.cplMonth !== last);
  if (!toCheck.length) return out;
  const from = monthStart(addMonth(last, -3)), to = monthStart(addMonth(last, 1));
  const ids = toCheck.map((c) => c._id);
  const [spend, leads] = await Promise.all([
    MarketingExpense.aggregate([
      { $match: { companyId: C, campaignId: { $in: ids }, date: { $gte: from, $lt: to }, ...COUNTED } }, // feature 62 slice 2
      { $group: { _id: { c: '$campaignId', m: { $dateToString: { format: '%Y-%m', date: '$date', timezone: TZ } } }, s: { $sum: '$amount' } } },
    ]),
    Lead.aggregate([
      { $match: { companyId: C, campaignId: { $in: ids }, createdAt: { $gte: from, $lt: to } } },
      { $group: { _id: { c: '$campaignId', m: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: TZ } } }, n: { $sum: 1 } } },
    ]),
  ]);
  const S = new Map(spend.map((r) => [`${r._id.c}|${r._id.m}`, r.s])), L = new Map(leads.map((r) => [`${r._id.c}|${r._id.m}`, r.n]));
  const cpl = (c, m) => { const s = S.get(`${c}|${m}`) || 0, n = L.get(`${c}|${m}`) || 0; return s > 0 && n > 0 ? s / n : null; };
  const admins = await companyAdmins(C);
  for (const c of toCheck) {
    await Campaign.updateOne({ _id: c._id }, { $set: { 'alerts.cplMonth': last, 'alerts.cplJump': null } }); // cplJump: feature 59
    const id = String(c._id);
    const now1 = cpl(id, last), n1 = L.get(`${id}|${last}`) || 0;
    const before = [1, 2, 3].map((i) => cpl(id, addMonth(last, -i))).filter((x) => x != null);
    if (now1 == null || n1 < minLeads || !before.length) continue;
    const avg = before.reduce((a, b) => a + b, 0) / before.length;
    if (now1 < avg * (1 + pct / 100)) continue;
    const text = `${c.name}: ${monthName(last)} cost per lead ${inr(now1)}, ${Math.round((now1 / avg - 1) * 100)}% above the ${inr(avg)} average of the ${before.length} month${before.length === 1 ? '' : 's'} before (${n1} leads).`;
    await Campaign.updateOne({ _id: c._id }, { $set: { 'alerts.cplJump': { month: last, text } } }); // feature 59: the Marketing Dashboard shows it
    bellTo([...heads, ...admins, ...await ownerIds(c)], C, 'Campaign cost per lead jumped', /* feature 53: + the owner */ text, { send, out, data: { campaignId: id, month: last } });
  }
  return out;
}
