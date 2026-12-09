// Feature 46 (8 Dec 2026): who reviews a task, and who is told about it. One place, so the task page, the bells and
// the morning reminder agree. docs/client-features-2026-12/46-task-review-kra-approval-logic.md
//   HR's task        the Company Admin only
//   a head's task    the giver, their reporting manager, HR and the top admins
//   anyone else's    the giver, the department head, their reporting manager, HR and the top admins
// Nobody reviews their own. The reporting manager is read from the person today, not stored on the task.
import mongoose from 'mongoose';
import User from '../../models/User.js';
import { companyDepartments, departmentOf, departmentNameForRole } from '../departmentSeedService.js';

export const TOP_ADMINS = ['HR-Admin', 'MIS Admin', 'Company Admin', 'Super Admin', 'Admin'];
// Heads by role (as the old module), plus any "… Head" role that names a department.
export const HEAD_ROLES = ['Manager', 'Finance Manager', 'Unit Head', 'Unit Manager'];
const HR_ROLES = ['HR-Admin', 'Hr Admin'];
const BOSS_ROLES = ['Company Admin', 'Super Admin', 'Superadmin'];

export const isTopAdmin = (user) => TOP_ADMINS.includes(user?.role);
export const isHead = (user) => HEAD_ROLES.includes(user?.role) || (/Head$/.test(String(user?.role || '')) && !!departmentNameForRole(user.role));
export const isHrRole = (role) => HR_ROLES.includes(role);
export const isCompanyBoss = (user) => BOSS_ROLES.includes(user?.role);

const oid = (v) => new mongoose.Types.ObjectId(String(v));
const companyMatch = (companyId) => ({ $in: [oid(companyId), String(companyId)] });

/** The people a task is about: every member of a shared task, else its person. */
export const memberIdsOf = (t) => (t.share?.id && !t.share.removed && t.share.members?.length ? t.share.members.map((m) => m.person) : [t.person]);

/** { _id, role, departmentId, reportingManager } of each of them. */
export const membersOf = (t) => User.find({ _id: { $in: memberIdsOf(t) } }).select('role departmentId reportingManager').lean();

/** The people who report to this user (bounded by headcount). */
export const reporteeIds = (companyId, userId) => User.distinct('_id', { companyId: companyMatch(companyId), reportingManager: oid(userId) });

/**
 * Who is told that a task waits for review: Map(task _id string → [user id string]).
 * The company's people are read once, however many tasks there are.
 */
export async function reviewersFor(companyId, tasks) {
  const out = new Map();
  if (!tasks.length) return out;
  const [users, depts] = await Promise.all([
    User.find({ companyId: companyMatch(companyId), isActive: { $ne: false } }).select('role departmentId reportingManager').lean(),
    companyDepartments(companyId),
  ]);
  const byId = new Map(users.map((u) => [String(u._id), u]));
  const deptId = (u) => String(departmentOf(u, depts)?._id || '');
  const heads = users.filter((u) => isHead(u)).map((u) => ({ id: String(u._id), dept: deptId(u) }));
  const hr = users.filter((u) => isHrRole(u.role)).map((u) => String(u._id));
  const bosses = users.filter((u) => u.role === 'Company Admin').map((u) => String(u._id));
  for (const t of tasks) {
    const memberIds = memberIdsOf(t).map(String);
    const members = memberIds.map((id) => byId.get(id)).filter(Boolean);
    const to = new Set();
    if (members.some((m) => isHrRole(m.role))) bosses.forEach((b) => to.add(b));
    else {
      if (t.assignedBy) to.add(String(t.assignedBy));
      for (const m of members) {
        if (m.reportingManager) to.add(String(m.reportingManager));
        if (isHead(m)) hr.forEach((h) => to.add(h));
        else { const d = deptId(m); if (d) heads.filter((h) => h.dept === d).forEach((h) => to.add(h.id)); }
      }
    }
    // Never the people doing it, and only people who are still here.
    let ids = [...to].filter((id) => byId.has(id) && !memberIds.includes(id));
    if (!ids.length) ids = hr.filter((id) => !memberIds.includes(id));
    if (!ids.length) ids = bosses.filter((id) => !memberIds.includes(id));
    out.set(String(t._id), ids);
  }
  return out;
}
