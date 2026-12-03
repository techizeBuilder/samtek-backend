// Feature 42 (2 Dec 2026): the Company Admin's dashboard, "This month" (or another period), the 6-month chart, "Needs
// attention", and the hidden cash view. docs/client-features-2026-12/42-company-admin-dashboard-logic.md
//
// The money rule (decision K): money is the billed (Pakka) side only:
//   Billed        = the Financial Summary's Net Sales (real Pakka bills by bill date − approved returns)
//   Received      = customer payments verified in the period
//   Customers owe = the customers' outstanding (Bill + GST − advance), today
// The cash appears ONLY in cashFor(), which the page calls at the hidden double-click (decision P):
//   Billed + cash = Billed + the cash on the order forms submitted in the period (decision P: "Pakka + the order
//                   forms' cash"), so it is never below Billed and the difference is the cash. (Not the Financial
//                   Summary's Kaccha, which counts only form-made bills and on test-1 came out BELOW Pakka.)
//   Cash still to collect = submitted order forms' cash that Accounts hasn't marked received
// Periods are India time. Each figure is compared with the same stretch of the period before ("vs the same days last month").
import mongoose from 'mongoose';
import User from '../../models/User.js';
import Order from '../../models/Order.js';
import Lead from '../../models/Lead.js';
import Sale from '../../models/Sale.js';
import Return from '../../models/Return.js';
import Customer from '../../models/Customer.js';
import LeadPayment from '../../models/LeadPayment.js';
import Attendance from '../../models/Attendance.js';
import OrderForm from '../../models/OrderForm.js';
import { Item } from '../../models/Inventory.js';
import { computeFinanceSummary, PAKKA_REAL } from '../finance/financeSummary.js';
import { moneyTiles } from '../purchaseDashboardService.js';
import { OPEN_STATUSES, VALUE_STATUSES } from '../superAdmin/superAdminStats.js';
import { indiaDate } from '../deviceSync/deviceProcess.js';
import { SA_ROLES, indiaStart } from './today.js';

const oid = (v) => new mongoose.Types.ObjectId(String(v));
const DAY = 86400000;
const TZ = 'Asia/Kolkata';
export const PERIODS = ['month', 'lastMonth', '3m', 'year'];
const r2 = (n) => Math.round((n || 0) * 100) / 100;

const ym = (d) => { const k = indiaDate(d); return { y: +k.slice(0, 4), m: +k.slice(5, 7) }; };
const addMonths = ({ y, m }, n) => { const t = y * 12 + (m - 1) + n; return { y: Math.floor(t / 12), m: (t % 12) + 1 }; };
const monthStart = ({ y, m }) => new Date(`${y}-${String(m).padStart(2, '0')}-01T00:00:00+05:30`);
const monthKey = ({ y, m }) => `${y}-${String(m).padStart(2, '0')}`;

/** { key, start, end, prevStart, prevEnd } in India time. */
export function periodRanges(period, now = new Date()) {
  const key = PERIODS.includes(period) ? period : 'month';
  const cur = ym(now);
  if (key === 'lastMonth') {
    const start = monthStart(addMonths(cur, -1));
    const end = new Date(monthStart(cur).getTime() - 1);
    const prevStart = monthStart(addMonths(cur, -2));
    return { key, start, end, prevStart, prevEnd: new Date(start.getTime() - 1) };
  }
  const back = key === 'year' ? 12 : key === '3m' ? 3 : 1;
  const start = key === 'year' ? new Date(`${cur.y}-01-01T00:00:00+05:30`) : monthStart(addMonths(cur, key === '3m' ? -2 : 0));
  const prevStart = key === 'year' ? new Date(`${cur.y - 1}-01-01T00:00:00+05:30`) : monthStart(addMonths(ym(start), -back));
  return { key, start, end: now, prevStart, prevEnd: new Date(prevStart.getTime() + (now.getTime() - start.getTime())) };
}

const pair = (cur, prev) => ({ cur, prev, change: prev ? Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10 : null });
const between = (a, b) => ({ $gte: a, $lte: b });

async function attendanceRate(ids, start, end) {
  const rows = await Attendance.aggregate([
    { $match: { user: { $in: ids }, date: { $gte: indiaDate(start), $lte: indiaDate(end) } } },
    { $group: { _id: '$status', n: { $sum: 1 } } },
  ]);
  const c = Object.fromEntries(rows.map((r) => [r._id, r.n]));
  const p = c.PRESENT || 0, h = c.HALF_DAY || 0, a = c.ABSENT || 0;
  return p + h + a ? Math.round(((p + 0.5 * h) / (p + h + a)) * 1000) / 10 : null;
}

/** Billed (Pakka − returns) per India month, from the first chart month to now. */
async function billedByMonth(cid, chartStart, now) {
  const [s, r] = await Promise.all([
    Sale.aggregate([
      { $match: { companyId: cid, saleDate: { $gte: chartStart, $lte: now }, ...PAKKA_REAL } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$saleDate', timezone: TZ } }, s: { $sum: '$totalAmount' } } },
    ]),
    Return.aggregate([
      { $match: { companyId: cid, status: 'approved', returnDate: { $gte: chartStart, $lte: now } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$returnDate', timezone: TZ } }, s: { $sum: '$totalAmount' } } },
    ]),
  ]);
  const out = new Map(s.map((x) => [x._id, x.s]));
  for (const x of r) out.set(x._id, (out.get(x._id) || 0) - x.s);
  return out;
}

/** The last 6 months (this one included), India months. */
function chartMonths(now) {
  const cur = ym(now);
  return [5, 4, 3, 2, 1, 0].map((i) => addMonths(cur, -i));
}

export async function monthFor(companyId, period = 'month', now = new Date()) {
  const cid = oid(companyId);
  const R = periodRanges(period, now);
  const todayStart = indiaStart(indiaDate(now));
  const people = (await User.find({ companyId: cid, isActive: { $ne: false }, role: { $nin: SA_ROLES } }).select('_id').lean()).map((p) => p._id);
  const months = chartMonths(now);
  const chartStart = monthStart(months[0]);
  const openLate = { companyId: cid, trackingDeliveredAt: null, status: { $in: OPEN_STATUSES }, requestedDeliveryDate: { $lt: todayStart } };
  const q = { companyId: cid };

  const [
    fin, finPrev, ordersCur, ordersPrev, leadsCur, leadsPrev, convCur, convPrev, recCur, recPrev, owe,
    doneCur, donePrev, lateCount, lateRows, attCur, attPrev, purchaseMoney, billedMap, lowStock,
  ] = await Promise.all([
    computeFinanceSummary({ query: q, start: R.start, end: R.end }),
    computeFinanceSummary({ query: q, start: R.prevStart, end: R.prevEnd }),
    Order.countDocuments({ companyId: cid, status: { $in: VALUE_STATUSES }, approvedAt: between(R.start, R.end) }),
    Order.countDocuments({ companyId: cid, status: { $in: VALUE_STATUSES }, approvedAt: between(R.prevStart, R.prevEnd) }),
    Lead.countDocuments({ companyId: cid, createdAt: between(R.start, R.end) }),
    Lead.countDocuments({ companyId: cid, createdAt: between(R.prevStart, R.prevEnd) }),
    Order.countDocuments({ companyId: cid, leadId: { $ne: null }, createdAt: between(R.start, R.end) }),
    Order.countDocuments({ companyId: cid, leadId: { $ne: null }, createdAt: between(R.prevStart, R.prevEnd) }),
    LeadPayment.aggregate([{ $match: { companyId: cid, status: 'Verified', verifiedDate: between(R.start, R.end) } }, { $group: { _id: null, s: { $sum: '$amount' } } }]),
    LeadPayment.aggregate([{ $match: { companyId: cid, status: 'Verified', verifiedDate: between(R.prevStart, R.prevEnd) } }, { $group: { _id: null, s: { $sum: '$amount' } } }]),
    Customer.aggregate([{ $match: { companyId: cid } }, { $group: { _id: null, s: { $sum: { $ifNull: ['$outstandingAmount', 0] } } } }]),
    Order.countDocuments({ companyId: cid, status: 'completed', updatedAt: between(R.start, R.end) }),
    Order.countDocuments({ companyId: cid, status: 'completed', updatedAt: between(R.prevStart, R.prevEnd) }),
    Order.countDocuments(openLate),
    Order.find(openLate).sort({ requestedDeliveryDate: 1 }).limit(5).select('orderCode requestedDeliveryDate customer').populate('customer', 'name').lean(),
    attendanceRate(people, R.start, R.end),
    attendanceRate(people, R.prevStart, R.prevEnd),
    moneyTiles(cid, now),
    billedByMonth(cid, chartStart, now),
    Item.aggregate([
      { $match: { companyId: cid, minStock: { $gt: 0 }, fabricationRef: null, $expr: { $lt: [{ $ifNull: ['$qty', 0] }, '$minStock'] } } },
      { $project: { code: 1, name: 1, qty: { $ifNull: ['$qty', 0] }, minStock: 1, unit: 1, short: { $subtract: ['$minStock', { $ifNull: ['$qty', 0] }] } } },
      { $sort: { short: -1 } },
      { $facet: { count: [{ $count: 'n' }], top: [{ $limit: 5 }] } },
    ]),
  ]);

  const low = lowStock[0] || { count: [], top: [] };
  return {
    period: { key: R.key, start: R.start, end: R.end, prevStart: R.prevStart, prevEnd: R.prevEnd },
    sales: {
      billed: pair(r2(fin.netSales), r2(finPrev.netSales)),
      orders: pair(ordersCur, ordersPrev),
      newLeads: pair(leadsCur, leadsPrev),
      converted: pair(convCur, convPrev),
      conversion: leadsCur ? Math.round((convCur / leadsCur) * 1000) / 10 : null,
    },
    money: { received: pair(r2(recCur[0]?.s), r2(recPrev[0]?.s)), customersOwe: r2(owe[0]?.s) },
    production: { completed: pair(doneCur, donePrev), late: lateCount },
    purchase: { owedNow: purchaseMoney.owedNow, overdue: purchaseMoney.overdue, overdueBills: purchaseMoney.overdueBills },
    people: { attendanceRate: { cur: attCur, prev: attPrev, change: attCur != null && attPrev != null ? Math.round((attCur - attPrev) * 10) / 10 : null } },
    chart: months.map((m) => ({ month: monthKey(m), billed: r2(billedMap.get(monthKey(m)) || 0) })),
    attention: {
      lateOrders: {
        count: lateCount,
        rows: lateRows.map((o) => ({ orderCode: o.orderCode, customer: o.customer?.name || '—', deliveryDate: o.requestedDeliveryDate, daysLate: Math.max(1, Math.floor((todayStart.getTime() - new Date(o.requestedDeliveryDate).getTime()) / DAY) + 1) })),
      },
      lowStock: { count: low.count[0]?.n || 0, rows: low.top.map((i) => ({ code: i.code, name: i.name, qty: i.qty, minStock: i.minStock, unit: i.unit || '' })) },
      purchase: { overdue: purchaseMoney.overdue, overdueBills: purchaseMoney.overdueBills },
    },
  };
}

/** The hidden cash view (decision P): only at the Company Admin's double-click; never part of monthFor().
 *  Billed + cash = Billed (Pakka − returns) + the cash on order forms submitted in the period (by the form's date). */
const formCash = (cid, start, end) => OrderForm.aggregate([
  { $match: { companyId: cid, status: 'Submitted', createdAt: { $gte: start, $lte: end } } },
  { $group: { _id: null, s: { $sum: { $ifNull: ['$totals.cashAmount', 0] } } } },
]).then((r) => r[0]?.s || 0);

export async function cashFor(companyId, period = 'month', now = new Date()) {
  const cid = oid(companyId);
  const R = periodRanges(period, now);
  const q = { companyId: cid };
  const months = chartMonths(now);
  const chartStart = monthStart(months[0]);
  const [fin, finPrev, cashCur, cashPrev, billedMap, cashByMonth, toCollect] = await Promise.all([
    computeFinanceSummary({ query: q, start: R.start, end: R.end }),
    computeFinanceSummary({ query: q, start: R.prevStart, end: R.prevEnd }),
    formCash(cid, R.start, R.end),
    formCash(cid, R.prevStart, R.prevEnd),
    billedByMonth(cid, chartStart, now),
    OrderForm.aggregate([
      { $match: { companyId: cid, status: 'Submitted', createdAt: { $gte: chartStart, $lte: now } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: TZ } }, s: { $sum: { $ifNull: ['$totals.cashAmount', 0] } } } },
    ]),
    OrderForm.aggregate([
      { $match: { companyId: cid, status: 'Submitted', cashReceived: { $ne: true }, 'totals.cashAmount': { $gt: 0 } } },
      { $group: { _id: null, s: { $sum: '$totals.cashAmount' }, n: { $sum: 1 } } },
    ]),
  ]);
  const cMap = new Map(cashByMonth.map((x) => [x._id, x.s]));
  return {
    period: { key: R.key },
    billedPlusCash: pair(r2(fin.netSales + cashCur), r2(finPrev.netSales + cashPrev)),
    chart: months.map((m) => ({ month: monthKey(m), billedPlusCash: r2((billedMap.get(monthKey(m)) || 0) + (cMap.get(monthKey(m)) || 0)) })),
    cashToCollect: { amount: r2(toCollect[0]?.s), orders: toCollect[0]?.n || 0 },
  };
}
