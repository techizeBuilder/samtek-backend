import LeaveBalanceAdjustment from "../models/LeaveBalanceAdjustment.js";
import Leave from "../models/Leave.js";
import LeaveType from "../models/LeaveType.js";
import User from "../models/User.js";
import mongoose from "mongoose";
import { employeeMatch, isInMyCompany, isPlatformAdmin } from "../utils/companyScope.js";

// Security row 4 (Manager), 28 Nov 2026: these routes used the "leaveRequests" switch, which a Manager
// holds under the same name as HR, so any Manager could read every balance and history in the company and
// override anyone's balance (their own too). Balances are HR's: HR, the Company Admin and the platform admins.
const LEAVE_HR_ROLES = ["HR-Admin", "Hr Admin", "Company Admin"];
const isLeaveHr = (u) => isPlatformAdmin(u) || LEAVE_HR_ROLES.includes(u?.role);
const notHr = (res) => res.status(403).json({ message: "Only HR can see or change other people's leave balances." });

// The person's own company's leave type of that name, else a platform-wide one (as leaveController does).
const findLeaveType = async (name, companyId) =>
  (companyId && (await LeaveType.findOne({ name, companyId }))) ||
  (await LeaveType.findOne({ name, $or: [{ companyId: { $exists: false } }, { companyId: null }] }));

const balanceOf = async (employeeId, ltDoc) => {
  const empObjectId = new mongoose.Types.ObjectId(String(employeeId));
  const [usedAgg, adjAgg] = await Promise.all([
    Leave.aggregate([
      { $match: { employee: empObjectId, leaveType: ltDoc.name, status: "APPROVED" } },
      { $group: { _id: null, total: { $sum: "$totalDays" } } },
    ]),
    LeaveBalanceAdjustment.aggregate([
      { $match: { employee: empObjectId, leaveType: ltDoc.name } },
      { $group: { _id: null, total: { $sum: "$adjustment" } } },
    ]),
  ]);
  return ltDoc.maxDays + (adjAgg[0]?.total || 0) - (usedAgg[0]?.total || 0);
};

// GET /my-balances — the person's own company's leave types (it used to list every company's).
export const getMyBalances = async (req, res) => {
  try {
    const all = await LeaveType.find({
      isActive: true,
      $or: [{ companyId: req.user.companyId || null }, { companyId: null }, { companyId: { $exists: false } }],
    }).lean();
    // A company's own type wins over a platform-wide one of the same name.
    const byName = new Map();
    for (const lt of all) if (!byName.has(lt.name) || lt.companyId) byName.set(lt.name, lt);
    const balances = await Promise.all([...byName.values()].map(async (lt) => ({ leaveType: lt.name, balance: await balanceOf(req.user._id, lt) })));
    res.json(balances);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to fetch balances" });
  }
};

// GET /current?employeeId=...&leaveType=... — HR (or the person themself).
export const getCurrentBalance = async (req, res) => {
  try {
    const { employeeId, leaveType } = req.query;
    if (!employeeId || !leaveType) return res.status(400).json({ message: "Missing params" });
    const self = String(employeeId) === String(req.user._id);
    if (!self && !isLeaveHr(req.user)) return notHr(res);
    if (!mongoose.isValidObjectId(employeeId) || !(await isInMyCompany(req.user, employeeId))) return res.status(404).json({ message: "Employee not found" });
    const person = await User.findById(employeeId).select("companyId").lean();
    const ltDoc = await findLeaveType(leaveType, person?.companyId);
    if (!ltDoc) return res.status(404).json({ message: "Leave type not found" });
    res.json({ balance: await balanceOf(employeeId, ltDoc) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to fetch balance" });
  }
};

// GET /history — HR only.
export const getHistory = async (req, res) => {
  try {
    if (!isLeaveHr(req.user)) return notHr(res);
    const history = await LeaveBalanceAdjustment.find(await employeeMatch(req.user))
      .populate('employee', 'name fullName employeeId role')
      .populate('addedBy', 'name fullName role')
      .sort({ createdAt: -1 });
    res.json(history);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to fetch history" });
  }
};

// POST /override — HR only, never on your own balance.
export const overrideBalance = async (req, res) => {
  try {
    const { employeeId, leaveType, newBalance, reason } = req.body;
    if (!isLeaveHr(req.user)) return notHr(res);
    if (!employeeId || !leaveType || !String(reason || '').trim()) return res.status(400).json({ message: "Person, leave type and reason are required." });
    if (String(employeeId) === String(req.user._id)) return res.status(400).json({ message: "Your own balance is changed by another HR or the Company Admin." });
    const nb = Number(newBalance);
    if (!Number.isFinite(nb) || nb < 0 || nb > 366) return res.status(400).json({ message: "The new balance must be a number from 0 to 366." });
    if (!mongoose.isValidObjectId(employeeId) || !(await isInMyCompany(req.user, employeeId))) return res.status(404).json({ message: "Employee not found" });
    const person = await User.findById(employeeId).select("companyId").lean();
    const ltDoc = await findLeaveType(leaveType, person?.companyId);
    if (!ltDoc) return res.status(404).json({ message: "Leave type not found" });

    const currentBalance = await balanceOf(employeeId, ltDoc);
    const override = new LeaveBalanceAdjustment({
      employee: employeeId,
      leaveType: ltDoc.name,
      oldBalance: currentBalance,
      newBalance: nb,
      adjustment: nb - currentBalance,
      reason: String(reason).trim(),
      addedBy: req.user._id,
    });
    await override.save();
    res.json({ message: "Balance overridden successfully", override });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to override balance" });
  }
};
