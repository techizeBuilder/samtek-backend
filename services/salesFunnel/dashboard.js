// Feature 47 slice 2, part B (9 Dec 2026): the Sales Funnel's management dashboard (slides 18, 21).
// docs/client-features-2026-12/47-marketing-slice2-funnel-logic.md, part 5.
//   Today       — new leads, waiting for first contact (and past the limit), not assigned, follow-ups today / overdue,
//                 quotations sent, orders won, collected. Open work only.
//   This month  — new leads, qualified % (the funnel's step for this month's leads), quotations sent, orders won,
//                 Billed (= the Company Admin dashboard's: Pakka − returns by bill date), Collected, lost by reason;
//                 each against the same days of last month.
//   Team        — per salesperson: open, overdue, due today, no date, not contacted, + this month's median first
//                 response, quotations sent and orders won (counted for the lead's owner).
//   Chart       — the last 6 months: new leads and orders won per month (counts, no money).
// Money is the Pakka side only (the 2 Dec rule). One request; the parts run together.
import mongoose from 'mongoose';
import Lead from '../../models/Lead.js';
import Order from '../../models/Order.js';
import User from '../../models/User.js';
import LeadPayment from '../../models/LeadPayment.js';
import LeadQuotationHistory from '../../models/LeadQuotationHistory.js';
import { computeFinanceSummary } from '../finance/financeSummary.js';
import { periodRanges } from '../companyDashboard/month.js';
import { indiaDate } from '../deviceSync/deviceProcess.js';
import { disciplineContext, resultFilter } from '../leads/leadDiscipline.js';
import { funnelReport, DEAD_ORDER } from './funnel.js';
import { median, NOT_ASSIGNED } from './clean.js';

const oid = (v) => new mongoose.Types.ObjectId(String(v));
const DAY = 86400000;
const TZ = 'Asia/Kolkata';
const dayStart = (key) => new Date(`${key}T00:00:00+05:30`);
const r2 = (n) => Math.round((n || 0) * 100) / 100;
const pair = (cur, prev) => ({ cur, prev, change: prev ? Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10 : null });
const between = (a, b) => ({ $gte: a, $lte: b });

/**
 * Open leads per owner (the slice 1 team panel's figures, shared): open, overdue, dueToday, noDate, notContacted,
 * lateContact (not contacted and the Sales Head was already told it is late). _id null = not assigned.
 */
export async function openLeadsByOwner(cid, reasons, now = new Date()) {
  const todayStart = dayStart(indiaDate(now)), tomorrow = new Date(todayStart.getTime() + DAY);
  const notContacted = { $and: [{ $ne: [{ $ifNull: ['$assignedAt', null] }, null] }, { $eq: [{ $ifNull: ['$firstContactAt', null] }, null] }] };
  return Lead.aggregate([
    { $match: { companyId: cid, ...resultFilter('Open', reasons) } },
    { $group: {
      _id: '$assignedTo', open: { $sum: 1 },
      overdue: { $sum: { $cond: [{ $and: [{ $ne: [{ $ifNull: ['$nextFollowUpDate', null] }, null] }, { $lt: ['$nextFollowUpDate', todayStart] }] }, 1, 0] } },
      dueToday: { $sum: { $cond: [{ $and: [{ $gte: ['$nextFollowUpDate', todayStart] }, { $lt: ['$nextFollowUpDate', tomorrow] }] }, 1, 0] } },
      noDate: { $sum: { $cond: [{ $eq: [{ $ifNull: ['$nextFollowUpDate', null] }, null] }, 1, 0] } },
      notContacted: { $sum: { $cond: [notContacted, 1, 0] } },
      lateContact: { $sum: { $cond: [{ $and: [notContacted, { $eq: ['$alerted.lateContact', true] }] }, 1, 0] } },
    } },
  ]);
}

const sumPaid = (cid, start, end) => LeadPayment.aggregate([
  { $match: { companyId: cid, status: 'Verified', verifiedDate: between(start, end) } },
  { $group: { _id: null, s: { $sum: '$amount' } } },
]).then((r) => r2(r[0]?.s));
const quotedLeads = (cid, start, end) => LeadQuotationHistory.distinct('leadId', { companyId: cid, sentAt: between(start, end) });
const leadOrders = (cid, start, end) => Order.find({ companyId: cid, leadId: { $ne: null }, createdAt: between(start, end), status: { $nin: DEAD_ORDER } }).select('leadId createdAt').lean();

/** The last 6 India months, this one included: [{ key: 'YYYY-MM', start }]. */
function sixMonths(now) {
  const k = indiaDate(now); let y = +k.slice(0, 4), m = +k.slice(5, 7);
  const out = [];
  for (let i = 0; i < 6; i++) { out.unshift({ key: `${y}-${String(m).padStart(2, '0')}`, start: dayStart(`${y}-${String(m).padStart(2, '0')}-01`) }); m--; if (!m) { m = 12; y--; } }
  return out;
}

export async function funnelDashboard(companyId, now = new Date()) {
  const cid = oid(companyId);
  const ctx = await disciplineContext(cid);
  const todayStart = dayStart(indiaDate(now));
  const R = periodRanges('month', now);
  const months = sixMonths(now);
  const fin = (start, end) => computeFinanceSummary({ query: { companyId: cid }, start, end }).then((f) => r2(f.netSales));

  const [
    open, newToday, quotesToday, ordersToday, paidToday,
    leadsCur, leadsPrev, funnelCur, funnelPrev, quotesCur, quotesPrev, ordersCur, ordersPrev, billedCur, billedPrev, paidCur, paidPrev,
    lostCur, respMonth, leadsByMonth, ordersByMonth,
  ] = await Promise.all([
    openLeadsByOwner(cid, ctx.reasons, now),
    Lead.countDocuments({ companyId: cid, createdAt: { $gte: todayStart } }),
    quotedLeads(cid, todayStart, now),
    Order.countDocuments({ companyId: cid, leadId: { $ne: null }, createdAt: { $gte: todayStart }, status: { $nin: DEAD_ORDER } }),
    sumPaid(cid, todayStart, now),
    Lead.countDocuments({ companyId: cid, createdAt: between(R.start, R.end) }),
    Lead.countDocuments({ companyId: cid, createdAt: between(R.prevStart, R.prevEnd) }),
    funnelReport(cid, { range: { start: R.start, end: R.end } }),
    funnelReport(cid, { range: { start: R.prevStart, end: R.prevEnd } }),
    quotedLeads(cid, R.start, R.end),
    quotedLeads(cid, R.prevStart, R.prevEnd),
    leadOrders(cid, R.start, R.end),
    leadOrders(cid, R.prevStart, R.prevEnd),
    fin(R.start, R.end),
    fin(R.prevStart, R.prevEnd),
    sumPaid(cid, R.start, R.end),
    sumPaid(cid, R.prevStart, R.prevEnd),
    Lead.aggregate([
      { $match: { companyId: cid, result: 'Lost', resultAt: between(R.start, R.end) } },
      { $group: { _id: { $cond: [{ $gt: ['$lostReason', ''] }, '$lostReason', '$status'] }, n: { $sum: 1 } } }, { $sort: { n: -1 } },
    ]),
    Lead.aggregate([
      { $match: { companyId: cid, firstContactAt: between(R.start, R.end), responseMinutes: { $ne: null } } },
      { $group: { _id: '$assignedTo', m: { $push: '$responseMinutes' } } },
    ]),
    Lead.aggregate([
      { $match: { companyId: cid, createdAt: { $gte: months[0].start, $lte: now } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: TZ } }, n: { $sum: 1 } } },
    ]),
    Order.aggregate([
      { $match: { companyId: cid, leadId: { $ne: null }, createdAt: { $gte: months[0].start, $lte: now }, status: { $nin: DEAD_ORDER } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: TZ } }, n: { $sum: 1 } } },
    ]),
  ]);

  // Team: the open leads per owner + this month's response, quotations and orders, counted for the lead's owner.
  const monthLeadIds = [...new Set([...quotesCur.map(String), ...ordersCur.map((o) => String(o.leadId))])];
  const owners = monthLeadIds.length ? await Lead.find({ _id: { $in: monthLeadIds }, companyId: cid }).select('assignedTo').lean() : [];
  const ownerOf = new Map(owners.map((l) => [String(l._id), l.assignedTo ? String(l.assignedTo) : 'none']));
  const team = new Map();
  const row = (id) => {
    const k = id ? String(id) : 'none';
    if (!team.has(k)) team.set(k, { person: k, open: 0, overdue: 0, dueToday: 0, noDate: 0, notContacted: 0, lateContact: 0, responseMedian: null, responseCount: 0, quotations: 0, ordersWon: 0 });
    return team.get(k);
  };
  for (const o of open) Object.assign(row(o._id), { open: o.open, overdue: o.overdue, dueToday: o.dueToday, noDate: o.noDate, notContacted: o.notContacted, lateContact: o.lateContact });
  for (const r of respMonth) Object.assign(row(r._id), { responseMedian: median(r.m), responseCount: r.m.length });
  for (const id of quotesCur) { const k = ownerOf.get(String(id)); if (k) row(k === 'none' ? null : k).quotations++; }
  for (const o of ordersCur) { const k = ownerOf.get(String(o.leadId)); if (k) row(k === 'none' ? null : k).ordersWon++; }
  const ids = [...team.keys()].filter((k) => k !== 'none');
  const people = ids.length ? await User.find({ _id: { $in: ids }, companyId: cid }).select('fullName username').lean() : [];
  const names = new Map(people.map((u) => [String(u._id), u.fullName || u.username]));
  const teamRows = [...team.values()]
    .map((r) => ({ ...r, name: r.person === 'none' ? NOT_ASSIGNED : names.get(r.person) || 'Someone no longer here' }))
    .sort((a, b) => (a.person === 'none') - (b.person === 'none') || b.overdue - a.overdue || b.open - a.open || a.name.localeCompare(b.name));

  const sum = (k) => open.reduce((s, o) => s + (o[k] || 0), 0);
  const unassigned = open.find((o) => !o._id)?.open || 0;
  const lm = new Map(leadsByMonth.map((x) => [x._id, x.n])), om = new Map(ordersByMonth.map((x) => [x._id, x.n]));
  const ql = (f) => f.kpis.leadQuality;
  return {
    today: {
      newLeads: newToday,
      waitingFirstContact: sum('notContacted'), pastLimit: sum('lateContact'),
      notAssigned: unassigned,
      followUpsToday: sum('dueToday'), overdue: sum('overdue'),
      quotationsSent: quotesToday.length, ordersWon: ordersToday, collected: paidToday,
    },
    month: {
      period: { start: R.start, end: R.end, prevStart: R.prevStart, prevEnd: R.prevEnd },
      newLeads: pair(leadsCur, leadsPrev),
      qualifiedPct: { cur: ql(funnelCur), prev: ql(funnelPrev), change: ql(funnelCur) != null && ql(funnelPrev) != null ? Math.round((ql(funnelCur) - ql(funnelPrev)) * 10) / 10 : null },
      quotationsSent: pair(quotesCur.length, quotesPrev.length),
      ordersWon: pair(ordersCur.length, ordersPrev.length),
      billed: pair(billedCur, billedPrev),
      collected: pair(paidCur, paidPrev),
      lostByReason: lostCur.map((r) => ({ reason: r._id || 'Other', count: r.n })),
    },
    team: teamRows,
    chart: months.map((m) => ({ month: m.key, leads: lm.get(m.key) || 0, ordersWon: om.get(m.key) || 0 })),
    firstContactHours: ctx.settings.firstContactHours,
  };
}
