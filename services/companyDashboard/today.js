// Feature 42 (2 Dec 2026): the Company Admin's dashboard, "Today" (India time).
// docs/client-features-2026-12/42-company-admin-dashboard-logic.md
//   People:        active people of the company; present = punched in today (Present / Half day); on leave = an
//                  approved leave covering today (and not present); not in yet = the rest
//   Deliveries due: open orders not yet delivered, delivery date today / within the next 7 days
//   Money in today: customer payments verified today (billed side: advances against the bill)
//   In production: orders now In production
// Bounded: the company's headcount, today's rows, open orders.
import mongoose from 'mongoose';
import User from '../../models/User.js';
import Attendance from '../../models/Attendance.js';
import Leave from '../../models/Leave.js';
import Order from '../../models/Order.js';
import LeadPayment from '../../models/LeadPayment.js';
import { indiaDate } from '../deviceSync/deviceProcess.js';
import { OPEN_STATUSES } from '../superAdmin/superAdminStats.js';

const oid = (v) => new mongoose.Types.ObjectId(String(v));
const DAY = 24 * 60 * 60 * 1000;
export const SA_ROLES = ['Super Admin', 'Superadmin'];
/** India midnight of the day `key` (YYYY-MM-DD) as a Date */
export const indiaStart = (key) => new Date(`${key}T00:00:00+05:30`);

export async function todayFor(companyId, now = new Date()) {
  const cid = oid(companyId);
  const key = indiaDate(now);
  const start = indiaStart(key);
  const end = new Date(start.getTime() + DAY);
  const weekEnd = new Date(start.getTime() + 8 * DAY); // today + the next 7 days

  const people = await User.find({ companyId: cid, isActive: { $ne: false }, role: { $nin: SA_ROLES } }).select('_id').lean();
  const ids = people.map((p) => p._id);
  const openUndelivered = { companyId: cid, trackingDeliveredAt: null, status: { $in: OPEN_STATUSES } };

  const [presentRows, leaves, dueToday, dueWeek, paid, inProduction] = await Promise.all([
    Attendance.find({ user: { $in: ids }, date: key, status: { $in: ['PRESENT', 'HALF_DAY'] } }).select('user').lean(),
    Leave.find({ employee: { $in: ids }, status: 'APPROVED', fromDate: { $lt: end }, toDate: { $gte: start } }).select('employee').lean(),
    Order.countDocuments({ ...openUndelivered, requestedDeliveryDate: { $gte: start, $lt: end } }),
    Order.countDocuments({ ...openUndelivered, requestedDeliveryDate: { $gte: start, $lt: weekEnd } }),
    LeadPayment.aggregate([
      { $match: { companyId: cid, status: 'Verified', verifiedDate: { $gte: start, $lt: end } } },
      { $group: { _id: null, amount: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    Order.countDocuments({ companyId: cid, status: 'in_production' }),
  ]);

  const present = new Set(presentRows.map((r) => String(r.user)));
  const onLeave = new Set(leaves.map((l) => String(l.employee)).filter((id) => !present.has(id)));
  return {
    date: key,
    people: { total: ids.length, present: present.size, onLeave: onLeave.size, notIn: Math.max(0, ids.length - present.size - onLeave.size) },
    deliveries: { today: dueToday, next7Days: dueWeek },
    moneyIn: { amount: Math.round((paid[0]?.amount || 0) * 100) / 100, count: paid[0]?.count || 0 },
    inProduction,
  };
}
