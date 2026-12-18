// Feature 63 (15 Dec 2026): task numbers, and the third escalation step (slide 14: owner → giver → management).
// docs/client-features-2026-12/63-65-batch-e-logic.md, 63-task-number-escalation-plan.md
//   Numbers: T-0001 … per company, on given tasks (one-time / surprise), never routine items. A shared task has one.
//   Escalation: a given task still open whose due day was N working days ago (company calendar; the person's approved
//   leave not counted; N on the task settings card, default 3) → one bell to the person's department head(s) and the
//   Company Admin, never the person or the giver. Once per task (escalatedAt); a new due date resets it.
import mongoose from 'mongoose';
import KraTask from '../../models/KraTask.js';
import Leave from '../../models/Leave.js';
import User from '../../models/User.js';
import notificationService from '../notificationService.js';
import { calendarFor, addDays, dayStart, dayEnd } from './kraCalendar.js';
import { companyDepartments, departmentOf } from '../departmentSeedService.js';
import { isHead } from './reviewers.js';
import { getSettings } from './kraTaskService.js';
import { reserveNumbers, numberText } from './kraNumbers.js';

const oid = (v) => new mongoose.Types.ObjectId(String(v));
const OPEN = ['Assigned', 'InProgress', 'Rework'];
const LOOK_BACK = 60; // days looked at; a task overdue longer is escalated at once
const BATCH = 500;
const dayOf = (d) => new Date(new Date(d).getTime() + 19800000).toISOString().slice(0, 10);

/** Once at start: given tasks without a number get one, oldest first (a shared task one for all its records). */
export async function numberExistingOnce() {
  const companies = await KraTask.distinct('company', { type: { $ne: 'routine' }, number: null });
  let done = 0;
  for (const C of companies) {
    const rows = await KraTask.find({ company: C, type: { $ne: 'routine' }, number: null }).select('_id share.id createdAt').sort({ createdAt: 1, _id: 1 }).lean();
    const groups = [];
    const byShare = new Map();
    for (const r of rows) {
      const k = r.share?.id ? String(r.share.id) : null;
      if (k && byShare.has(k)) { byShare.get(k).push(r._id); continue; }
      const g = [r._id]; groups.push(g); if (k) byShare.set(k, g);
    }
    // A shared task whose other records already have a number keeps it.
    const known = new Map((await KraTask.find({ company: C, 'share.id': { $in: [...byShare.keys()].map(oid) }, number: { $ne: null } }).select('share.id number').lean()).map((x) => [String(x.share.id), x.number]));
    const fresh = groups.filter((g) => { const k = [...byShare.entries()].find(([, v]) => v === g)?.[0]; return !(k && known.has(k)); });
    const nums = await reserveNumbers(C, fresh.length);
    const ops = [];
    for (const [k, g] of byShare) if (known.has(k)) ops.push({ updateMany: { filter: { _id: { $in: g } }, update: { $set: { number: known.get(k) } } } });
    fresh.forEach((g, i) => ops.push({ updateMany: { filter: { _id: { $in: g }, number: null }, update: { $set: { number: nums[i] } } } }));
    if (ops.length) await KraTask.bulkWrite(ops);
    done += rows.length;
  }
  if (done) console.log(`[KraTask] Numbered ${done} existing task record(s).`);
  return { numbered: done };
}

/** Working days strictly between the due day and today, without the person's leave (null = more than LOOK_BACK).
 * Feature 71: the person's own working days when given (their weekly off). */
function workingDaysOverdue(cal, dueDay, today, leaves = [], person = null) {
  let n = 0;
  for (let i = 1; i <= LOOK_BACK; i++) {
    const d = addDays(dueDay, i);
    if (d >= today) return n;
    if ((person ? cal.isWorkingFor(person, d) : cal.isWorking(d)) && !leaves.some((l) => l.from <= d && d <= l.to)) n++;
  }
  return null;
}

/**
 * The 9:35 job. Returns { escalated: [{ id, number, person, to }], bells: [{ userId, title, message }] }.
 * now: when it runs (tests give a date); send: false = nothing sent or saved as a bell (the marks are still written).
 */
export async function runEscalations({ companyId = null, now = new Date(), send = true } = {}) {
  const today = dayOf(now);
  const companies = companyId ? [oid(companyId)] : (await KraTask.distinct('company', { type: { $ne: 'routine' }, status: { $in: OPEN }, escalatedAt: null })).map(oid);
  const escalated = [], bells = [];
  for (const C of companies) {
    const cal = await calendarFor(C, today, LOOK_BACK + 10);
    if (!cal.isWorking(today)) continue;
    const N = (await getSettings(C)).escalateAfterDays || 3;
    const tasks = await KraTask.find({ company: C, type: { $ne: 'routine' }, status: { $in: OPEN }, escalatedAt: null, 'share.removed': { $ne: true }, dueAt: { $lt: dayStart(addDays(today, -N)) } })
      .select('number title person personName assignedBy department dueAt').sort({ dueAt: 1 }).limit(BATCH).lean();
    if (!tasks.length) continue;
    const people = [...new Set(tasks.map((t) => String(t.person)))].map(oid);
    const firstDue = dayOf(tasks[0].dueAt);
    const leaveRows = await Leave.find({ employee: { $in: people }, status: 'APPROVED', fromDate: { $lte: dayEnd(addDays(today, -1)) }, toDate: { $gte: dayStart(firstDue) } }).select('employee fromDate toDate').lean();
    const leaves = new Map();
    for (const l of leaveRows) { const k = String(l.employee); if (!leaves.has(k)) leaves.set(k, []); leaves.get(k).push({ from: dayOf(l.fromDate), to: dayOf(l.toDate) }); }
    const own = new Map((await User.find({ _id: { $in: people }, 'weeklyOff.0': { $exists: true } }).select('weeklyOff').lean()).map((u) => [String(u._id), u])); // feature 71
    const due = tasks.filter((t) => { const n = workingDaysOverdue(cal, dayOf(t.dueAt), today, leaves.get(String(t.person)), own.get(String(t.person)) || null); return n === null || n >= N; });
    if (!due.length) continue;
    // Who is told: the person's department head(s) and the Company Admin; never the person or the giver.
    const [users, depts] = await Promise.all([
      User.find({ companyId: { $in: [C, String(C)] }, isActive: { $ne: false }, canLogin: { $ne: false } }).select('role departmentId').lean(), // people who can sign in
      companyDepartments(C),
    ]);
    const byId = new Map(users.map((u) => [String(u._id), u]));
    const deptOf = (u) => String(departmentOf(u, depts)?._id || '');
    const heads = users.filter((u) => isHead(u)).map((u) => ({ id: String(u._id), dept: deptOf(u) }));
    const admins = users.filter((u) => u.role === 'Company Admin').map((u) => String(u._id));
    const lines = new Map(); // recipient → [{ task line, id }]
    for (const t of due) {
      // Claim it first, so two servers can't both tell management.
      const claimed = await KraTask.updateOne({ _id: t._id, escalatedAt: null }, { $set: { escalatedAt: now }, $push: { activity: { at: now, byName: 'System', text: `Told management: overdue ${N}+ working days` } } });
      if (!claimed.modifiedCount) continue;
      const person = byId.get(String(t.person));
      const d = person ? deptOf(person) : String(t.department?._id || '');
      const not = new Set([String(t.person), String(t.assignedBy || '')]);
      const to = [...new Set([...heads.filter((h) => h.dept && h.dept === d).map((h) => h.id), ...admins])].filter((id) => !not.has(id));
      escalated.push({ id: String(t._id), number: t.number || null, person: String(t.person), to });
      const line = `${numberText(t.number) || 'A task'} ${t.title} (${t.personName || 'someone'}, due ${new Date(t.dueAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })})`;
      for (const u of to) { if (!lines.has(u)) lines.set(u, []); lines.get(u).push({ line, id: String(t._id) }); }
    }
    for (const [u, items] of lines) {
      const title = items.length === 1 ? `Task overdue ${N}+ working days` : `${items.length} tasks overdue ${N}+ working days`;
      const message = `Still not done after ${N} working days past the due date: ${items.slice(0, 8).map((x) => x.line).join('; ')}${items.length > 8 ? `; and ${items.length - 8} more` : ''}.`;
      bells.push({ userId: u, company: String(C), title, message });
      if (send) notificationService.createNotification({ title, message, type: 'hrms', icon: 'clipboard', priority: 'high', targetUserId: u, targetCompanyId: C,
        data: { kraTasks: true, view: 'board', ...(items.length === 1 ? { kraTaskId: items[0].id } : {}) } }).catch((e) => console.error('[KraTask] escalation bell failed:', e.message));
    }
  }
  return { escalated, bells };
}
