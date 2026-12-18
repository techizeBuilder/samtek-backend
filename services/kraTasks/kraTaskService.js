// Feature 25, slice 2 (client, 23 Nov 2026): the new Task Management, on KRAs.
// docs/client-features-2026-11/25-kra-tasks-logic.md (decisions F, G, I, J, K, L).
// Every task is under one of the person's current KRA items (kraOf, checked here, not only on
// the screen). A department head gives tasks to their department's people; the top admins to
// anyone; nobody to themselves.
import mongoose from 'mongoose';
import KraTask from '../../models/KraTask.js';
import KraTaskSettings from '../../models/KraTaskSettings.js';
import { reserveNumbers } from './kraNumbers.js'; // feature 63
import User from '../../models/User.js';
import notificationService from '../notificationService.js';
import { kraOf, canEditKra } from '../kra/kraService.js';
import { companyDepartments, departmentOf, departmentNameForRole, departmentPeopleQuery } from '../departmentSeedService.js';
import Leave from '../../models/Leave.js';
import { calendarFor, todayIndia, addDays, dayStart, dayEnd, weeklyOffOn } from './kraCalendar.js';
// Feature 46 (8 Dec 2026): who reviews and who is told.
import { TOP_ADMINS, HEAD_ROLES, isTopAdmin, isHead, isHrRole, isCompanyBoss, membersOf, reporteeIds, reviewersFor } from './reviewers.js';
export { TOP_ADMINS, isTopAdmin, isHead };

export class TaskError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const RATINGS = { Excellent: 100, Good: 80, Average: 60, Poor: 30 }; // decision J
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const companyMatch = (companyId) => ({ $in: [oid(companyId), String(companyId)] });
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const notify = async (fn) => { try { await fn(); } catch (e) { console.error('[KraTask] notify failed:', e.message); } };
async function whoIs(user) {
  const u = user?._id ? await User.findById(user._id).select('fullName username').lean() : null;
  return u?.fullName || u?.username || user?.username || '';
}

// ── Who's who ──
/** The giver's own department ({ _id, name }) or null; heads only. */
async function headDepartment(user, depts) {
  if (!isHead(user)) return null;
  const me = await User.findById(user._id).select('role departmentId').lean();
  return departmentOf(me, depts);
}
/** Is this person in the head's department? */
const sameDept = (person, dept, depts) => !!dept && String(departmentOf(person, depts)?._id || '') === String(dept._id);
const canGive = (user) => isTopAdmin(user) || isHead(user);

// ── Settings (sizes) ──
const DEFAULTS = { shortMaxHours: 4, mediumMaxDays: 5, hoursPerDay: 8, stepMaxDays: 2, graceShortMinutes: 30, graceMediumHours: 2, graceLongDays: 1, escalateAfterDays: 3 }; // escalateAfterDays: feature 63
export async function getSettings(companyId) {
  const s = await KraTaskSettings.findOne({ company: oid(companyId) }).lean();
  return { ...DEFAULTS, ...(s ? { shortMaxHours: s.shortMaxHours, mediumMaxDays: s.mediumMaxDays, hoursPerDay: s.hoursPerDay, stepMaxDays: s.stepMaxDays, graceShortMinutes: s.graceShortMinutes ?? 30, graceMediumHours: s.graceMediumHours ?? 2, graceLongDays: s.graceLongDays ?? 1, escalateAfterDays: s.escalateAfterDays ?? 3 } : {}), savedByName: s?.savedByName || '' };
}
export async function saveSettings(user, body = {}) {
  if (!canEditKra(user)) throw new TaskError(403, "You can't change the task sizes.");
  const n = (k, min, max) => {
    const v = Number(body[k]);
    if (!Number.isFinite(v) || v < min || v > max) throw new TaskError(400, `${k}: from ${min} to ${max}.`);
    return v;
  };
  const cur = await getSettings(user.companyId);
  const opt = (k, min, max) => (body[k] === undefined || body[k] === '' ? cur[k] : n(k, min, max));
  const doc = { shortMaxHours: n('shortMaxHours', 0.5, 24), mediumMaxDays: n('mediumMaxDays', 1, 60), hoursPerDay: n('hoursPerDay', 1, 24), stepMaxDays: n('stepMaxDays', 0.5, 10),
    graceShortMinutes: opt('graceShortMinutes', 0, 480), graceMediumHours: opt('graceMediumHours', 0, 48), graceLongDays: opt('graceLongDays', 0, 7), escalateAfterDays: opt('escalateAfterDays', 1, 30) }; // feature 63
  if (doc.shortMaxHours >= doc.mediumMaxDays * doc.hoursPerDay) throw new TaskError(400, 'Short must be less than medium.');
  await KraTaskSettings.findOneAndUpdate({ company: oid(user.companyId) }, { $set: { ...doc, savedByName: await whoIs(user) } }, { upsert: true });
  return getSettings(user.companyId);
}
export const sizeOf = (hours, s) => (hours <= s.shortMaxHours ? 'short' : hours <= s.mediumMaxDays * s.hoursPerDay ? 'medium' : 'long');

// ── People a giver may give tasks to ──
export async function givablePeople(user, { search = '', page = 1, limit = 20 } = {}) {
  if (!canGive(user)) throw new TaskError(403, "You can't give tasks.");
  const depts = await companyDepartments(user.companyId);
  // Only people who can log in (30 Nov 2026): someone with no login can't open My tasks (routine items skip them too).
  const q = { companyId: companyMatch(user.companyId), isActive: { $ne: false }, canLogin: { $ne: false }, _id: { $ne: oid(user._id) }, role: { $nin: ['Super Admin', 'Superadmin'] } };
  if (String(search || '').trim()) q.fullName = new RegExp(esc(String(search).trim()), 'i');
  const lim = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
  const pg = Math.max(1, parseInt(page, 10) || 1);
  if (isTopAdmin(user)) {
    const [rows, total] = await Promise.all([
      User.find(q).select('fullName username role departmentId').sort({ fullName: 1 }).skip((pg - 1) * lim).limit(lim).lean(),
      User.countDocuments(q),
    ]);
    return { people: rows.map((u) => ({ _id: u._id, name: u.fullName || u.username, role: u.role, department: departmentOf(u, depts)?.name || '' })), total, page: pg, limit: lim };
  }
  // A head: their department's people (worked out per person: a set department, else the role's),
  // and (feature 46) whoever reports to them, in any department.
  const dept = await headDepartment(user, depts);
  // Feature 39 (1 Dec 2026): the shared query (Roles & Permissions' Department filter uses it too).
  const mine = [{ reportingManager: oid(user._id) }, ...(dept ? [departmentPeopleQuery(dept, await User.distinct('role', q))] : [])];
  const dq = { ...q, $or: mine };
  const [rows, total] = await Promise.all([
    User.find(dq).select('fullName username role departmentId').sort({ fullName: 1 }).skip((pg - 1) * lim).limit(lim).lean(),
    User.countDocuments(dq),
  ]);
  return { people: rows.map((u) => ({ _id: u._id, name: u.fullName || u.username, role: u.role, department: departmentOf(u, depts)?.name || '' })), total, page: pg, limit: lim };
}

/** Feature 46: how many people report to this user (the board offers "My team" when there are any). */
export async function myTeam(user) {
  return { reports: (await reporteeIds(user.companyId, user._id)).length };
}
const reportsTo = (person, user) => String(person?.reportingManager || '') === String(user._id);

// ── Steps ──
// members (feature 36): Map(personId → name) on a shared task; a step may then be given to one of them.
function cleanSteps(raw, dueAt, s, { required, members = null }) {
  const steps = Array.isArray(raw) ? raw : [];
  if (required && steps.length < 2) throw new TaskError(400, `Long work must be split into steps (at least 2), each up to ${s.stepMaxDays} working days, so it can be followed day by day.`);
  if (steps.length > 30) throw new TaskError(400, 'At most 30 steps.');
  const maxH = s.stepMaxDays * s.hoursPerDay;
  return steps.map((st, i) => {
    const title = String(st?.title || '').trim();
    if (title.length < 2) throw new TaskError(400, `Step ${i + 1}: give it a title.`);
    const effortHours = Number(st?.effortHours);
    if (!(effortHours > 0)) throw new TaskError(400, `Step ${i + 1}: give its planned hours.`);
    if (effortHours > maxH) throw new TaskError(400, `Step ${i + 1} is ${effortHours} h: a step can be up to ${s.stepMaxDays} working days (${maxH} h). Split it.`);
    const due = new Date(st?.dueAt);
    if (Number.isNaN(due.getTime())) throw new TaskError(400, `Step ${i + 1}: give its due date.`);
    if (due > dueAt) throw new TaskError(400, `Step ${i + 1} is due after the task.`);
    let forPerson = null, forName = '';
    if (members && st?.forPerson) {
      if (!members.has(String(st.forPerson))) throw new TaskError(400, `Step ${i + 1} is given to someone who isn't on the task.`);
      forPerson = oid(st.forPerson); forName = members.get(String(st.forPerson));
    }
    return { forPerson, forName, stepId: st?.stepId && mongoose.isValidObjectId(st.stepId) ? oid(st.stepId) : new mongoose.Types.ObjectId(), title: title.slice(0, 200), effortHours, dueAt: due, done: !!st?.done, doneAt: st?.doneAt || null, doneByName: st?.doneByName || '' };
  });
}

// ── Creating ──
/**
 * body: { assignments: [{ person, kraItemId }], type: 'oneTime' | 'surprise', surpriseReason, title,
 *   description, priority, effortHours, dueAt, startDate, steps: [{ title, effortHours, dueAt }] }
 */
export async function createTasks(user, body = {}, brief = null) {
  if (!canGive(user)) throw new TaskError(403, "You can't give tasks.");
  const assignments = Array.isArray(body.assignments) ? body.assignments : [];
  if (!assignments.length) throw new TaskError(400, 'Pick who the task is for.');
  if (assignments.length > 50) throw new TaskError(400, 'Up to 50 people at a time.');
  const type = body.type === 'surprise' ? 'surprise' : body.type === 'oneTime' ? 'oneTime' : null;
  if (!type) throw new TaskError(400, 'Pick the type: one-time or surprise work.');
  const surpriseReason = String(body.surpriseReason || '').trim();
  if (type === 'surprise' && surpriseReason.length < 5) throw new TaskError(400, 'Surprise work needs a reason: why it came up unplanned.');
  const title = String(body.title || '').trim();
  if (title.length < 3) throw new TaskError(400, 'Give the task a title.');
  const dueAt = new Date(body.dueAt);
  if (Number.isNaN(dueAt.getTime())) throw new TaskError(400, 'Give the due date and time.');
  if (dueAt < new Date(Date.now() - 60000)) throw new TaskError(400, "The due date can't be in the past.");
  const s = await getSettings(user.companyId);
  let effortHours = Number(body.effortHours);
  const rawSteps = Array.isArray(body.steps) ? body.steps.filter((x) => x && (x.title || x.effortHours)) : [];
  const stepsSum = rawSteps.reduce((a, x) => a + (Number(x.effortHours) || 0), 0);
  if (rawSteps.length) effortHours = stepsSum; // with steps, the task's effort is their sum
  if (!(effortHours > 0)) throw new TaskError(400, 'Give the planned hours.');
  const size = sizeOf(effortHours, s);
  const steps = cleanSteps(rawSteps, dueAt, s, { required: size === 'long' });
  const priority = ['Low', 'Medium', 'High', 'Critical'].includes(body.priority) ? body.priority : 'Medium';
  // Feature 36: one shared task for several people (decision A–H), or one task each (as before).
  const shared = body.shared === true || body.shared === 'true';
  if (shared && assignments.length < 2) throw new TaskError(400, 'A shared task needs at least 2 people.');
  if (shared && new Set(assignments.map((a) => String(a?.person))).size !== assignments.length) throw new TaskError(400, 'Each person once.');

  const depts = await companyDepartments(user.companyId);
  const myDept = isTopAdmin(user) ? null : await headDepartment(user, depts);
  const byName = await whoIs(user);
  const batchId = new mongoose.Types.ObjectId();
  const docs = [];
  for (const a of assignments) {
    if (!mongoose.isValidObjectId(a?.person)) throw new TaskError(404, 'Person not found.');
    if (String(a.person) === String(user._id)) throw new TaskError(400, "You can't give yourself a task.");
    const person = await User.findOne({ _id: a.person, companyId: companyMatch(user.companyId), isActive: { $ne: false } }).select('fullName username role departmentId canLogin reportingManager').lean();
    if (!person) throw new TaskError(404, 'Person not found.');
    const who = person.fullName || person.username;
    if (person.canLogin === false) throw new TaskError(400, `${who} has no login: tasks are for people who can open My tasks.`);
    if (!isTopAdmin(user) && !sameDept(person, myDept, depts) && !reportsTo(person, user)) throw new TaskError(403, `${who} isn't in your department.`);
    // The rule: the task falls under one of their KRA items in force today.
    const kra = await kraOf(user.companyId, person);
    if (!kra || !kra.items.length) throw new TaskError(400, `${who} has no KRA yet: ask HR to set one first.`);
    const item = kra.items.find((i) => String(i.itemId) === String(a.kraItemId));
    if (!item) throw new TaskError(400, `That isn't one of ${who}'s KRAs. Pick one of: ${kra.items.filter((i) => i.builtIn !== 'stepWork').map((i) => i.name).join(', ')}.`);
    if (item.builtIn === 'stepWork') throw new TaskError(400, 'Step work is measured from Process Execution: pick another KRA for a task.');
    docs.push({
      company: oid(user.companyId), person: person._id, personName: who, department: departmentOf(person, depts) || { _id: null, name: '' },
      assignedBy: user._id, assignedByName: byName, batchId, givenDay: todayIndia(),
      kra: { setId: kra.set._id, version: kra.set.version, itemId: item.itemId, name: item.name },
      type, surpriseReason: type === 'surprise' ? surpriseReason : '', title: title.slice(0, 200), description: String(body.description || '').trim().slice(0, 5000),
      priority, effortHours, size, startDate: body.startDate ? new Date(body.startDate) : new Date(), dueAt,
      steps: steps.map((x) => ({ ...x, stepId: new mongoose.Types.ObjectId() })), brief: brief ? { ...brief, at: new Date(), byName } : null,
      activity: [{ at: new Date(), byName, text: `Given (${type === 'surprise' ? 'surprise work' : 'one-time'}, ${size}, ${effortHours} h)` }],
    });
  }
  if (shared) {
    const names = new Map(docs.map((d) => [String(d.person), d.personName]));
    const hours = assignments.some((a) => a?.hours !== undefined && a?.hours !== '' && a?.hours !== null)
      ? checkShares(assignments.map((a) => ({ person: a.person, hours: a.hours })), docs.map((d) => d.person), effortHours)
      : new Map(docs.map((d, i) => [String(d.person), splitEqual(effortHours, docs.length)[i]]));
    const sharedSteps = cleanSteps(rawSteps, dueAt, s, { required: size === 'long', members: names }).map((x) => ({ ...x, stepId: new mongoose.Types.ObjectId() }));
    const shareId = new mongoose.Types.ObjectId();
    const members = docs.map((d) => ({ person: d.person, name: d.personName, kraName: d.kra.name, hours: hours.get(String(d.person)), department: d.department?.name || '' }));
    const seen = new Set();
    docs.forEach((d, i) => {
      const dk = String(d.department?._id || '');
      d.share = { id: shareId, hours: hours.get(String(d.person)), removed: false, primary: i === 0, deptPrimary: !seen.has(dk), members };
      seen.add(dk);
      d.steps = sharedSteps.map((x) => ({ ...x })); // the same steps (same ids) on every record
      d.activity = [{ at: new Date(), byName, text: `Given as a shared task (${type === 'surprise' ? 'surprise work' : 'one-time'}, ${size}, ${effortHours} h) to ${members.map((m) => `${m.name} ${m.hours} h`).join(', ')}` }];
    });
  }
  // Feature 63: the task numbers (a shared task: one for all its records).
  const nums = await reserveNumbers(user.companyId, shared ? 1 : docs.length);
  docs.forEach((d, i) => { d.number = shared ? nums[0] : nums[i]; });
  const saved = await KraTask.insertMany(docs);
  for (const t of saved) {
    const others = isShared(t) ? t.share.members.filter((m) => String(m.person) !== String(t.person)).map((m) => m.name) : [];
    await notify(() => notificationService.createNotification({
      title: `New ${others.length ? 'shared ' : ''}task — ${t.title}`, message: `${byName} gave you a ${t.size} ${others.length ? `shared task (with ${others.join(', ')}; your part ${t.share.hours} h)` : 'task'} under "${t.kra.name}", due ${t.dueAt.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}.`,
      type: 'hrms', icon: 'clipboard', priority: t.priority === 'Critical' || t.priority === 'High' ? 'high' : 'medium', targetUserId: t.person, targetCompanyId: t.company, data: { kraTaskId: t._id, view: 'mine' },
    }));
  }
  const ctx = await dayCtx(user.companyId);
  return { tasks: saved.map((t) => view(t, null, ctx)), batchId };
}

// ── Feature 36 (30 Nov 2026): shared tasks ──
// One record per member, linked by share.id. The shared parts are written to every active member's
// record in one updateMany (atomic per record, so two members ticking at once both stay); a solo task's
// filter is just its own _id, so the same code serves both. docs/client-features-2026-11/36-shared-tasks-logic.md
const isShared = (t) => !!t?.share?.id;
const shareFilter = (t) => (isShared(t) ? { company: t.company, 'share.id': t.share.id, 'share.removed': { $ne: true } } : { _id: t._id });
const applyAll = (t, update, extra = {}, opts = {}) => KraTask.updateMany({ ...shareFilter(t), ...extra }, update, opts);
const logPush = (byName, text) => ({ $each: [{ at: new Date(), byName, text }], $slice: -200 });
const isMember = (t, userId) => isShared(t) && !t.share.removed && (t.share.members || []).some((m) => String(m.person) === String(userId));
/** Each active member's record { _id, person } (a solo task: itself). */
const recordsOf = async (t) => (isShared(t) ? KraTask.find(shareFilter(t)).select('_id person company').lean() : [{ _id: t._id, person: t.person, company: t.company }]);
/** Tell every member on their own record (a solo task: the person), except `except`. */
async function tellMembers(t, title, message, except = null) {
  for (const rec of await recordsOf(t)) {
    if (except && String(rec.person) === String(except)) continue;
    await notify(() => notificationService.createNotification({ title, message, type: 'hrms', icon: 'clipboard', priority: 'medium', targetUserId: rec.person, targetCompanyId: rec.company, data: { kraTaskId: rec._id, view: 'mine' } }));
  }
}
/** Hours split equally, to 0.5 h where possible; the remainder goes to the first member. */
export function splitEqual(total, n) {
  let base = Math.floor((total / n) * 2) / 2;
  if (base <= 0) base = Math.floor((total / n) * 100) / 100;
  const out = Array(n).fill(base);
  out[0] = Math.round((total - base * (n - 1)) * 100) / 100;
  return out;
}
/** shares: [{ person, hours }] must name exactly these people, each > 0, adding up to the task's hours. */
function checkShares(shares, people, total) {
  const list = Array.isArray(shares) ? shares : [];
  const want = new Set(people.map(String));
  if (list.length !== want.size || !list.every((s) => want.has(String(s?.person)))) throw new TaskError(400, 'Give every member their hours.');
  const map = new Map();
  for (const s of list) {
    const h = Number(s.hours);
    if (!(h > 0)) throw new TaskError(400, "Each member's hours must be more than 0.");
    map.set(String(s.person), Math.round(h * 100) / 100);
  }
  const sum = [...map.values()].reduce((a, h) => a + h, 0);
  if (Math.abs(sum - total) > 0.01) throw new TaskError(400, `The members' hours add up to ${Math.round(sum * 100) / 100} h: they must add up to the task's ${total} h.`);
  return map;
}
/**
 * Re-writes a share's members list, hours and list flags on every active record. hours: Map(person → h),
 * or null to split the task's hours equally. primary = the first record; deptPrimary = the first per department.
 */
async function rewriteShare(company, shareId, hours = null) {
  const recs = await KraTask.find({ company, 'share.id': shareId, 'share.removed': { $ne: true } }).select('_id person personName kra.name department effortHours share.hours').sort({ _id: 1 }).lean();
  if (!recs.length) return;
  const eq = splitEqual(recs[0].effortHours, recs.length);
  const h = (r, i) => (hours ? hours.get(String(r.person)) : eq[i]);
  const members = recs.map((r, i) => ({ person: r.person, name: r.personName, kraName: r.kra?.name || '', hours: h(r, i), department: r.department?.name || '' }));
  const seen = new Set();
  await KraTask.bulkWrite(recs.map((r, i) => {
    const dk = String(r.department?._id || '');
    const deptPrimary = !seen.has(dk); seen.add(dk);
    return { updateOne: { filter: { _id: r._id }, update: { $set: { 'share.hours': h(r, i), 'share.members': members, 'share.primary': i === 0, 'share.deptPrimary': deptPrimary } } } };
  }));
}

// ── Seeing ──
async function roleOf(user, task, depts = null) {
  const r = { person: String(task.person) === String(user._id), giver: String(task.assignedBy) === String(user._id), admin: isTopAdmin(user), head: false };
  r.member = r.person ? false : isMember(task, user._id); // another member of a shared task (they work on it too)
  const members = await membersOf(task);
  r.manager = members.some((m) => reportsTo(m, user)); // feature 46: the reporting manager
  if (!r.person && !r.member && isHead(user)) {
    const d = await headDepartment(user, depts || await companyDepartments(user.companyId));
    r.head = !!d && String(task.department?._id || '') === String(d._id);
  }
  r.worker = r.person || r.member; // starts, ticks steps, submits, says it's blocked
  r.see = r.worker || r.giver || r.admin || r.head || r.manager;
  // Feature 46: HR's work is the Company Admin's to review; a department head reviews employees, not other heads.
  const own = members.find((m) => String(m._id) === String(task.person));
  r.review = !r.worker && !isMember(task, user._id) // never a member (decision B)
    && (members.some((m) => isHrRole(m.role)) ? isCompanyBoss(user) : r.giver || r.admin || r.manager || (r.head && !isHead(own)));
  r.manage = !r.worker && !isMember(task, user._id) && task.type !== 'routine' && (r.giver || r.admin); // edit, due date, cancel, members (not routine items)
  return r;
}

// ── Today, for daily updates (slice 3) ──
const OPEN = ['Assigned', 'InProgress', 'Rework'];
const UPDATE_SIZES = ['medium', 'long'];
/** People on approved leave today (a short list), across the company's people. */
async function leaveIdsOn(day) {
  return Leave.distinct('employee', { status: 'APPROVED', fromDate: { $lte: dayEnd(day) }, toDate: { $gte: dayStart(day) } });
}
/**
 * { today, working, leave: Set, leaveIds, onLeave: Set, off: Set } — is a daily update due today for anyone, and who
 * is away. Feature 71: "away" (leave / leaveIds) = on leave OR on their weekly off (their own days, or the company's);
 * onLeave / off say which.
 */
export async function dayCtx(companyId, day = todayIndia()) {
  const [cal, leave] = await Promise.all([calendarFor(companyId, day, 0), leaveIdsOn(day)]);
  const onLeaveSet = new Set(leave.map(String));
  if (cal.holidays.has(day)) return { today: day, working: false, leave: onLeaveSet, leaveIds: leave, onLeave: onLeaveSet, off: new Set() };
  const { off, anyWorks } = await weeklyOffOn(companyId, cal, day);
  const away = new Set([...onLeaveSet, ...off]);
  return { today: day, working: anyWorks, leave: away, leaveIds: [...away].map(oid), onLeave: onLeaveSet, off };
}
/** Is today's daily update still to write on this task? */
const needsUpdate = (o, ctx) => !!ctx && ctx.working && o.type !== 'routine' && UPDATE_SIZES.includes(o.size) && OPEN.includes(o.status)
  && (o.givenDay || '') < ctx.today && o.lastUpdateDay !== ctx.today && !ctx.leave.has(String(o.person));
const SEND_BACK_DAYS = 7;
async function load(user, id) {
  if (!mongoose.isValidObjectId(id)) throw new TaskError(404, 'Task not found.');
  const t = await KraTask.findOne({ _id: id, company: oid(user.companyId) });
  if (!t) throw new TaskError(404, 'Task not found.');
  const r = await roleOf(user, t);
  if (!r.see) throw new TaskError(403, "You can't see this task.");
  return { t, r };
}
const view = (t, r, ctx = null) => {
  const o = t.toObject ? t.toObject() : t;
  const steps = o.steps || [];
  const doneH = steps.filter((x) => x.done).reduce((a, x) => a + x.effortHours, 0);
  const routine = o.type === 'routine';
  const today = ctx?.today || todayIndia();
  const tickable = routine && (o.status === 'Assigned' ? (o.routine?.day || '') >= today : o.status === 'Rework' && (o.routine?.redoBy || '') >= today);
  return {
    ...o,
    progress: steps.length ? Math.round((doneH / o.effortHours) * 100) : (['Accepted', 'Submitted'].includes(o.status) ? 100 : o.lastPercent ?? 0),
    overdue: OPEN.includes(o.status) && new Date(o.dueAt) < new Date(),
    late: routine && !!o.doneAt && new Date(o.doneAt) > new Date(o.dueAt),
    needsUpdate: needsUpdate(o, ctx),
    shared: !!o.share?.id, members: o.share?.id ? (o.share.members || []) : [], myHours: o.share?.id ? o.share.hours : o.effortHours, // feature 36
    can: r ? {
      review: r.review && o.status === 'Submitted',
      manage: r.manage && !['Accepted', 'Cancelled'].includes(o.status),
      edit: r.manage && OPEN.includes(o.status),
      work: r.worker && !routine && OPEN.includes(o.status),
      update: r.person && !routine && UPDATE_SIZES.includes(o.size) && OPEN.includes(o.status),
      block: r.worker && OPEN.includes(o.status) && !o.blocker?.open,
      unblock: !!o.blocker?.open && (r.worker || r.giver || r.admin || r.head || r.manager),
      members: !!o.share?.id && r.manage && OPEN.includes(o.status), // feature 36: add / remove / change hours
      tick: r.person && tickable,
      sendBack: r.review && routine && ['Accepted', 'Submitted'].includes(o.status) && !!o.doneAt && Date.now() - new Date(o.doneAt).getTime() <= SEND_BACK_DAYS * 86400000,
    } : undefined,
  };
};
export async function getTask(user, id) {
  const { t, r } = await load(user, id);
  const v = view(t, r, await dayCtx(user.companyId));
  if (isShared(t)) { // feature 36: each member's own daily updates (decision E), one bounded query
    const recs = await KraTask.find(shareFilter(t)).select('person personName kra.name share.hours lastUpdateDay updates').sort({ _id: 1 }).lean();
    v.memberUpdates = recs.map((x) => ({ person: x.person, name: x.personName, kraName: x.kra?.name || '', hours: x.share?.hours, lastUpdateDay: x.lastUpdateDay || '', updates: (x.updates || []).slice(-30) }));
  }
  return v;
}

/** scope: mine | given | team | reports (who reports to me) | all. tab: open | review | overdue | noUpdate | blocked | routine (day) | done | all. */
/** department (30 Nov 2026): Everyone narrowed to one department (top admins); the departments come back with the list. */
export async function listTasks(user, { scope = 'mine', tab = 'open', type = '', kraItemId = '', person = '', search = '', day = '', page = 1, limit = 20, department = '' } = {}) {
  const C = oid(user.companyId);
  const base = { company: C };
  if (scope === 'mine') base.person = oid(user._id);
  else if (scope === 'given') base.assignedBy = oid(user._id);
  else if (scope === 'team') {
    const d = await headDepartment(user, await companyDepartments(user.companyId));
    if (!d && !isTopAdmin(user)) throw new TaskError(403, 'You have no department to see.');
    if (d) base['department._id'] = oid(d._id);
  } else if (scope === 'reports') {
    base.person = { $in: await reporteeIds(user.companyId, user._id) };
  } else if (scope === 'all') {
    if (!isTopAdmin(user)) throw new TaskError(403, 'Only HR and the top admins see every task.');
    if (department && mongoose.isValidObjectId(department)) base['department._id'] = oid(department);
  } else throw new TaskError(400, 'Unknown list.');
  const byDept = scope === 'team' || !!base['department._id']; // a shared task: one row per department it reaches
  // Feature 36: a shared task is one row (and counts once): its primary record in Given by me / Everyone,
  // one record per department in My department. My tasks shows each member their own record.
  // Feature 46: "reporting to me" lists people, so each of them shows their own record (as My tasks does).
  if (scope === 'reports') base['share.removed'] = { $ne: true };
  else if (scope !== 'mine') {
    base['share.removed'] = { $ne: true };
    base.$and = [{ $or: [{ 'share.id': null }, { [byDept ? 'share.deptPrimary' : 'share.primary']: true }] }];
  }
  if (kraItemId && mongoose.isValidObjectId(kraItemId)) base['kra.itemId'] = oid(kraItemId);
  if (person && mongoose.isValidObjectId(person) && scope !== 'mine') {
    if (scope !== 'reports') base.person = oid(person);
    else base.person = { $in: base.person.$in.filter((p) => String(p) === String(person)) };
  }
  if (String(search || '').trim()) {
    const re = new RegExp(esc(String(search).trim()), 'i');
    const num = String(search).trim().match(/^(?:t-?)?0*(\d{1,9})$/i); // feature 63: "T-42", "t-0042", "42"
    base.$or = [{ title: re }, { personName: re }, { 'share.members.name': re }, ...(num ? [{ number: Number(num[1]) }] : [])];
  } // a shared row is found by any member
  // Routine items (slice 3) are many and daily: kept out of the other tabs unless picked by type.
  const typed = ['oneTime', 'surprise', 'routine'].includes(type) ? type : null;
  const ctx = await dayCtx(user.companyId);
  const routineDay = /^\d{4}-\d{2}-\d{2}$/.test(String(day || '')) ? String(day) : ctx.today;
  if (tab === 'routine') base.type = 'routine';
  else if (tab === 'review' && !typed) delete base.type; // feature 46: daily duties wait for review too
  else base.type = typed || { $ne: 'routine' };
  const now = new Date();
  // A daily update is due on this task today (slice 3): open medium / long work given before today,
  // nothing written today, not on a day off, the person not on leave.
  const noUpdate = ctx.working
    ? { status: { $in: OPEN }, size: { $in: UPDATE_SIZES }, givenDay: { $lt: ctx.today }, lastUpdateDay: { $ne: ctx.today }, person: !base.person ? { $nin: ctx.leaveIds } : base.person.$in ? { ...base.person, $nin: ctx.leaveIds } : base.person }
    : { _id: null };
  if (base.person && ctx.leave.has(String(base.person))) Object.assign(noUpdate, { _id: null });
  const tabs = {
    open: { status: { $in: [...OPEN, 'Submitted'] } },
    review: { status: 'Submitted' },
    overdue: { status: { $in: OPEN }, dueAt: { $lt: now } },
    noUpdate,
    blocked: { status: { $in: OPEN }, 'blocker.open': true },
    routine: { 'routine.day': routineDay },
    done: { status: { $in: ['Accepted', 'Cancelled', 'Missed'] } },
    all: {},
  };
  const q = { ...base, ...(tabs[tab] || tabs.open) };
  // Feature 46: "To review" never lists the viewer's own work.
  const me = oid(user._id);
  if (tab === 'review' && scope !== 'mine') q.$and = [...(base.$and || []), { person: { $ne: me } }, { 'share.members.person': { $ne: me } }];
  const lim = Math.min(tab === 'routine' ? 100 : 50, Math.max(1, parseInt(limit, 10) || 20));
  const pg = Math.max(1, parseInt(page, 10) || 1);
  const sort = tab === 'routine' ? { personName: 1, dueAt: 1 } : tab === 'done' || tab === 'all' ? { dueAt: -1 } : { dueAt: 1 };
  const countBase = { ...base, type: typed && typed !== 'routine' ? typed : { $ne: 'routine' } };
  const leaveIds = ctx.leaveIds.map((x) => oid(x));
  const [rows, total, counts] = await Promise.all([
    KraTask.find(q).select('-comments -activity -submissions -reviews -dueChanges -updates -blockers').sort(sort).skip((pg - 1) * lim).limit(lim).lean(),
    KraTask.countDocuments(q),
    KraTask.aggregate([{ $match: { ...countBase, status: { $in: [...OPEN, 'Submitted'] } } }, { $group: {
      _id: null, open: { $sum: 1 },
      review: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'Submitted'] }, ...(scope === 'mine' ? [] : [{ $ne: ['$person', me] }, { $not: [{ $in: [me, { $ifNull: ['$share.members.person', []] }] }] }])] }, 1, 0] } },
      overdue: { $sum: { $cond: [{ $and: [{ $in: ['$status', OPEN] }, { $lt: ['$dueAt', now] }] }, 1, 0] } },
      blocked: { $sum: { $cond: [{ $and: [{ $in: ['$status', OPEN] }, { $eq: ['$blocker.open', true] }] }, 1, 0] } },
      noUpdate: { $sum: { $cond: [{ $and: [
        ctx.working, { $in: ['$status', OPEN] }, { $in: ['$size', UPDATE_SIZES] }, { $lt: [{ $ifNull: ['$givenDay', ''] }, ctx.today] },
        { $ne: ['$lastUpdateDay', ctx.today] }, { $not: [{ $in: ['$person', leaveIds] }] },
      ] }, 1, 0] } },
    } }]),
  ]);
  const c = counts[0] || {};
  // Feature 46: the "To review" number includes daily duties waiting (the other numbers stay without routine items).
  if (!typed || typed === 'routine') {
    c.review = (c.review || 0) + await KraTask.countDocuments({ ...base, type: 'routine', status: 'Submitted',
      ...(scope === 'mine' ? {} : { $and: [...(base.$and || []), { person: { $ne: me } }] }) });
  }
  return {
    items: rows.map((t) => view(t, null, ctx)), total, page: pg, limit: lim, day: routineDay,
    ...(scope === 'all' ? { departments: (await companyDepartments(user.companyId)).map((d) => ({ _id: d._id, name: d.name })) } : {}),
    counts: { open: c.open || 0, review: c.review || 0, overdue: c.overdue || 0, blocked: c.blocked || 0, noUpdate: c.noUpdate || 0 },
  };
}

// ── The task's life ──
const log = (t, byName, text) => { t.activity.push({ at: new Date(), byName, text }); if (t.activity.length > 200) t.activity.splice(0, t.activity.length - 200); };
// data.view (30 Nov 2026): the bell opens My Task for the person, Task Management for the giver / head.
const tell = (t, userId, title, message) => (!userId ? null : notify(() => notificationService.createNotification({ title, message, type: 'hrms', icon: 'clipboard', priority: 'medium', targetUserId: userId, targetCompanyId: t.company, data: { kraTaskId: t._id, view: String(userId) === String(t.person) ? 'mine' : 'board' } })));

/** Feature 46: everyone to tell that this task waits for review. */
const toReview = async (t) => (await reviewersFor(t.company, [t])).get(String(t._id)) || [];
const reload = async (t, r, ctx = null) => view(await KraTask.findById(t._id), r, ctx);
const stateWord = (t) => (t.status === 'Submitted' ? 'waiting for review' : t.status.toLowerCase());

export async function startTask(user, id) {
  const { t, r } = await load(user, id);
  if (!r.worker) throw new TaskError(403, 'Only the person it is for can start it.');
  if (t.type === 'routine') throw new TaskError(400, 'A routine item is ticked done, not started.');
  if (t.status !== 'Assigned') throw new TaskError(400, 'It has already started.');
  const by = await whoIs(user);
  const res = await applyAll(t, { $set: { status: 'InProgress', startedAt: new Date() }, $push: { activity: logPush(by, 'Started') } }, { status: 'Assigned' });
  if (!res.modifiedCount) throw new TaskError(400, 'It has already started.');
  return reload(t, r);
}

export async function toggleStep(user, id, stepId, done) {
  const { t, r } = await load(user, id);
  if (!r.worker) throw new TaskError(403, 'Only the person it is for ticks its steps.');
  if (!OPEN.includes(t.status)) throw new TaskError(400, `It is ${stateWord(t)}.`);
  const st = t.steps.find((x) => String(x.stepId) === String(stepId));
  if (!st) throw new TaskError(404, 'Step not found.');
  if (st.forPerson && String(st.forPerson) !== String(user._id)) throw new TaskError(403, `This step is ${st.forName || 'another member'}'s.`);
  if (!!st.done === !!done) return reload(t, r); // already so (a second click): nothing changes, nothing logged
  const by = await whoIs(user);
  const now = new Date();
  // Only this step's fields: two members ticking different steps at once both stay (feature 36).
  await applyAll(t, {
    $set: { 'steps.$[s].done': !!done, 'steps.$[s].doneAt': done ? now : null, 'steps.$[s].doneByName': done ? by : '' },
    $push: { activity: logPush(by, `${done ? 'Done' : 'Re-opened'}: ${st.title}`) },
  }, { status: { $in: OPEN } }, { arrayFilters: [{ 's.stepId': st.stepId }] });
  if (t.status === 'Assigned') await applyAll(t, { $set: { status: 'InProgress', startedAt: now } }, { status: 'Assigned' });
  return reload(t, r);
}

export async function submitTask(user, id, { note = '' } = {}, file = null) {
  const { t, r } = await load(user, id);
  if (!r.worker) throw new TaskError(403, 'Only the person it is for submits it.');
  if (t.type === 'routine') throw new TaskError(400, 'A routine item is ticked done, not submitted.');
  if (!OPEN.includes(t.status)) throw new TaskError(400, `It is ${t.status === 'Submitted' ? 'already waiting for review' : t.status.toLowerCase()}.`);
  const open = t.steps.filter((x) => !x.done);
  if (open.length) throw new TaskError(400, `Finish every step first: ${open.map((x) => x.title).join(', ')}.`);
  const by = await whoIs(user);
  const now = new Date();
  const again = t.reviews.some((x) => x.decision === 'Rework');
  const res = await applyAll(t, {
    $set: { status: 'Submitted', submittedAt: now, firstSubmittedAt: t.firstSubmittedAt || now, startedAt: t.startedAt || now },
    $push: { submissions: { at: now, byName: by, note: String(note || '').trim().slice(0, 2000), file: file ? { ...file, at: now, byName: by } : null }, activity: logPush(by, `Submitted${again ? ' again after rework' : ''}`) },
  }, { status: { $in: OPEN }, steps: { $not: { $elemMatch: { done: false } } } });
  if (!res.modifiedCount) throw new TaskError(400, 'It changed meanwhile: open it again.');
  const who = isShared(t) ? `${by} (shared task)` : t.personName;
  for (const to of await toReview(t)) await tell(t, to, `Task to review — ${t.title}`, `${who} submitted "${t.title}" (${t.kra.name})${now > t.dueAt ? ', after its due date' : ''}.`);
  return reload(t, r);
}

/** body: { decision: 'Accepted' | 'Rework', rating, severity, note } */
export async function reviewTask(user, id, body = {}) {
  const { t, r } = await load(user, id);
  if (!r.review) throw new TaskError(403, r.worker || isMember(t, user._id) ? "You can't review your own task." : "You can't review this task.");
  if (t.status !== 'Submitted') throw new TaskError(400, 'It is not waiting for review.');
  const by = await whoIs(user);
  const note = String(body.note || '').trim().slice(0, 2000);
  const now = new Date();
  // Feature 46: a daily duty is accepted without a rating (kept quick), or sent back as before.
  if (t.type === 'routine') {
    if (body.decision === 'Rework') return sendBackRoutine(user, id, body);
    if (body.decision !== 'Accepted') throw new TaskError(400, 'Accept it or send it back.');
    const res = await KraTask.updateOne({ _id: t._id, status: 'Submitted' }, { $set: { status: 'Accepted', acceptedAt: now }, $push: { reviews: { at: now, byName: by, decision: 'Accepted', rating: '', severity: '', note }, activity: logPush(by, 'Accepted') } });
    if (!res.modifiedCount) throw new TaskError(400, 'It is not waiting for review.');
    await tellMembers(t, `Accepted — ${t.title}`, `${by} accepted "${t.title}" (${t.routine.day})${note ? `. ${note}` : ''}`);
    return reload(t, r);
  }
  if (body.decision === 'Accepted') {
    if (!RATINGS[body.rating]) throw new TaskError(400, 'Rate it: Excellent, Good, Average or Poor.');
    const res = await applyAll(t, { $set: { status: 'Accepted', acceptedAt: now }, $push: { reviews: { at: now, byName: by, decision: 'Accepted', rating: body.rating, severity: '', note }, activity: logPush(by, `Accepted (${body.rating})`) } }, { status: 'Submitted' });
    if (!res.modifiedCount) throw new TaskError(400, 'It is not waiting for review.');
    await tellMembers(t, `Task accepted — ${t.title}`, `${by} accepted "${t.title}": ${body.rating}${note ? `. ${note}` : ''}`);
  } else if (body.decision === 'Rework') {
    if (!['Minor', 'Major'].includes(body.severity)) throw new TaskError(400, 'Say how much rework: Minor or Major.');
    if (note.length < 5) throw new TaskError(400, 'Say what needs reworking.');
    const res = await applyAll(t, { $set: { status: 'Rework' }, $push: { reviews: { at: now, byName: by, decision: 'Rework', rating: '', severity: body.severity, note }, activity: logPush(by, `Sent back for rework (${body.severity}): ${note}`) } }, { status: 'Submitted' });
    if (!res.modifiedCount) throw new TaskError(400, 'It is not waiting for review.');
    await tellMembers(t, `Rework — ${t.title}`, `${by} sent "${t.title}" back (${body.severity}): ${note}`);
  } else throw new TaskError(400, 'Accept it or send it back for rework.');
  return reload(t, r);
}

export async function changeDue(user, id, body = {}) {
  const { t, r } = await load(user, id);
  if (!r.manage) throw new TaskError(403, 'Only the one who gave the task can move its due date.');
  if (['Accepted', 'Cancelled'].includes(t.status)) throw new TaskError(400, `It is ${t.status.toLowerCase()}.`);
  const to = new Date(body.dueAt);
  if (Number.isNaN(to.getTime())) throw new TaskError(400, 'Give the new due date and time.');
  const reason = String(body.reason || '').trim();
  if (reason.length < 5) throw new TaskError(400, 'Say why the due date moves (it is kept on the task).');
  if (t.steps.some((x) => !x.done && x.dueAt > to)) throw new TaskError(400, 'A step is due after the new date: move or edit the steps first.');
  const by = await whoIs(user);
  await applyAll(t, { $set: { dueAt: to, escalatedAt: null }, $push: { dueChanges: { from: t.dueAt, to, reason, byName: by, at: new Date() }, activity: logPush(by, `Due date moved: ${reason}`) } });
  await tellMembers(t, `Due date moved — ${t.title}`, `${by} moved "${t.title}" to ${fmt(to)}: ${reason}`);
  return reload(t, r);
}

/** The giver edits the details and steps until it's submitted (the due date only through changeDue). */
export async function editTask(user, id, body = {}) {
  const { t, r } = await load(user, id);
  if (!r.manage) throw new TaskError(403, 'Only the one who gave the task can edit it.');
  if (!OPEN.includes(t.status)) throw new TaskError(400, `It can't be edited now: it is ${stateWord(t)}.`);
  const by = await whoIs(user);
  const s = await getSettings(user.companyId);
  const set = {};
  if (body.title !== undefined) { const v = String(body.title).trim(); if (v.length < 3) throw new TaskError(400, 'Give the task a title.'); set.title = v.slice(0, 200); }
  if (body.description !== undefined) set.description = String(body.description).trim().slice(0, 5000);
  if (body.priority !== undefined && ['Low', 'Medium', 'High', 'Critical'].includes(body.priority)) set.priority = body.priority;
  const members = isShared(t) ? new Map(t.share.members.map((m) => [String(m.person), m.name])) : null;
  if (body.steps !== undefined) {
    const rawSteps = (Array.isArray(body.steps) ? body.steps : []).filter((x) => x && (x.title || x.effortHours));
    const sum = rawSteps.reduce((a, x) => a + (Number(x.effortHours) || 0), 0);
    const effort = rawSteps.length ? sum : Number(body.effortHours ?? t.effortHours);
    const size = sizeOf(effort, s);
    const kept = new Map(t.steps.map((x) => [String(x.stepId), x]));
    set.steps = cleanSteps(rawSteps.map((x) => ({ ...x, ...(kept.get(String(x.stepId)) ? { done: kept.get(String(x.stepId)).done, doneAt: kept.get(String(x.stepId)).doneAt, doneByName: kept.get(String(x.stepId)).doneByName } : {}) })), t.dueAt, s, { required: size === 'long', members });
    set.effortHours = effort; set.size = size;
  } else if (body.effortHours !== undefined && !t.steps.length) {
    const effort = Number(body.effortHours);
    if (!(effort > 0)) throw new TaskError(400, 'Give the planned hours.');
    const size = sizeOf(effort, s);
    if (size === 'long') throw new TaskError(400, `${effort} h is long work: split it into steps.`);
    set.effortHours = effort; set.size = size;
  }
  // A shared task's hours changed: the members' shares follow (given, or split equally again).
  let hours;
  if (isShared(t) && set.effortHours !== undefined && set.effortHours !== t.effortHours) {
    hours = body.shares ? checkShares(body.shares, t.share.members.map((m) => m.person), set.effortHours) : null;
  } else if (isShared(t) && body.shares) hours = checkShares(body.shares, t.share.members.map((m) => m.person), set.effortHours ?? t.effortHours);
  await applyAll(t, { $set: set, $push: { activity: logPush(by, 'Edited') } });
  if (hours !== undefined) await rewriteShare(t.company, t.share.id, hours);
  return reload(t, r);
}

export async function cancelTask(user, id, body = {}) {
  const { t, r } = await load(user, id);
  if (!r.manage) throw new TaskError(403, 'Only the one who gave the task can cancel it.');
  if (['Accepted', 'Cancelled'].includes(t.status)) throw new TaskError(400, `It is already ${t.status.toLowerCase()}.`);
  const reason = String(body.reason || '').trim();
  if (reason.length < 5) throw new TaskError(400, 'Say why it is cancelled.');
  const by = await whoIs(user);
  await applyAll(t, { $set: { status: 'Cancelled', cancelledAt: new Date(), cancelReason: reason }, $push: { activity: logPush(by, `Cancelled: ${reason}`) } }, { status: { $nin: ['Accepted', 'Cancelled'] } });
  await tellMembers(t, `Task cancelled — ${t.title}`, `${by} cancelled "${t.title}": ${reason}`);
  return reload(t, r);
}

export async function commentTask(user, id, body = {}) {
  const { t, r } = await load(user, id);
  const text = String(body.text || '').trim();
  if (!text) throw new TaskError(400, 'Write the comment.');
  const by = await whoIs(user);
  await applyAll(t, { $push: { comments: { $each: [{ at: new Date(), byName: by, by: user._id, text: text.slice(0, 2000) }], $slice: -300 } } });
  // The members and the giver hear of it, not the one who wrote it.
  if (t.assignedBy && String(t.assignedBy) !== String(user._id)) await tell(t, t.assignedBy, `Comment — ${t.title}`, `${by}: ${text.slice(0, 200)}`);
  await tellMembers(t, `Comment — ${t.title}`, `${by}: ${text.slice(0, 200)}`, user._id);
  return reload(t, r);
}

// ── Feature 36: members of a shared task (the giver, until it's submitted) ──
async function loadForMembers(user, id) {
  const { t, r } = await load(user, id);
  if (!isShared(t)) throw new TaskError(400, 'Only a shared task has members.');
  if (!r.manage) throw new TaskError(403, 'Only the one who gave the task changes its members.');
  if (!OPEN.includes(t.status)) throw new TaskError(400, `Members can't change now: it is ${stateWord(t)}.`);
  return { t, r };
}
/** body: { person, kraItemId, shares?: [{ person, hours }] } — they join the task as it stands. */
export async function addMember(user, id, body = {}) {
  const { t, r } = await loadForMembers(user, id);
  if (!mongoose.isValidObjectId(body.person)) throw new TaskError(404, 'Person not found.');
  if (String(body.person) === String(user._id)) throw new TaskError(400, "You can't give yourself a task.");
  if (t.share.members.some((m) => String(m.person) === String(body.person))) throw new TaskError(400, 'They are already on this task.');
  const depts = await companyDepartments(user.companyId);
  const person = await User.findOne({ _id: body.person, companyId: companyMatch(user.companyId), isActive: { $ne: false } }).select('fullName username role departmentId canLogin reportingManager').lean();
  if (!person) throw new TaskError(404, 'Person not found.');
  const who = person.fullName || person.username;
  if (person.canLogin === false) throw new TaskError(400, `${who} has no login: tasks are for people who can open My tasks.`);
  if (!isTopAdmin(user) && !sameDept(person, await headDepartment(user, depts), depts) && !reportsTo(person, user)) throw new TaskError(403, `${who} isn't in your department.`);
  const kra = await kraOf(user.companyId, person);
  if (!kra || !kra.items.length) throw new TaskError(400, `${who} has no KRA yet: ask HR to set one first.`);
  const item = kra.items.find((i) => String(i.itemId) === String(body.kraItemId));
  if (!item) throw new TaskError(400, `That isn't one of ${who}'s KRAs. Pick one of: ${kra.items.filter((i) => i.builtIn !== 'stepWork').map((i) => i.name).join(', ')}.`);
  if (item.builtIn === 'stepWork') throw new TaskError(400, 'Step work is measured from Process Execution: pick another KRA for a task.');
  const people = [...t.share.members.map((m) => m.person), person._id];
  const hours = body.shares ? checkShares(body.shares, people, t.effortHours) : null;
  const by = await whoIs(user);
  const o = t.toObject();
  for (const k of ['_id', 'createdAt', 'updatedAt', '__v', 'updates', 'lastUpdateDay', 'lastPercent']) delete o[k];
  await KraTask.create({
    ...o, person: person._id, personName: who, department: departmentOf(person, depts) || { _id: null, name: '' }, givenDay: todayIndia(),
    kra: { setId: kra.set._id, version: kra.set.version, itemId: item.itemId, name: item.name },
    share: { id: t.share.id, hours: 0, removed: false, primary: false, deptPrimary: false, members: t.share.members },
  });
  await applyAll(t, { $push: { activity: logPush(by, `${who} joined (${item.name})`) } });
  await rewriteShare(t.company, t.share.id, hours);
  const mine = await KraTask.findOne({ company: t.company, 'share.id': t.share.id, person: person._id, 'share.removed': { $ne: true } }).select('_id share.hours').lean();
  await notify(() => notificationService.createNotification({ title: `New shared task — ${t.title}`, message: `${by} added you to "${t.title}" under "${item.name}" (your part ${mine?.share?.hours} h), due ${fmt(t.dueAt)}.`, type: 'hrms', icon: 'clipboard', priority: 'medium', targetUserId: person._id, targetCompanyId: t.company, data: { kraTaskId: mine?._id, view: 'mine' } }));
  return reload(t, r);
}
/** body: { reason?, shares?: [{ person, hours }] } — their part is cancelled (never scored); at least one member stays. */
export async function removeMember(user, id, personId, body = {}) {
  const { t } = await loadForMembers(user, id);
  if (!t.share.members.some((m) => String(m.person) === String(personId))) throw new TaskError(404, 'They are not on this task.');
  if (t.share.members.length <= 1) throw new TaskError(400, 'At least one member must stay: cancel the task instead.');
  const rest = t.share.members.filter((m) => String(m.person) !== String(personId));
  const hours = body.shares ? checkShares(body.shares, rest.map((m) => m.person), t.effortHours) : null;
  const by = await whoIs(user);
  const name = t.share.members.find((m) => String(m.person) === String(personId))?.name || '';
  const reason = String(body.reason || '').trim().slice(0, 500);
  const gone = await KraTask.findOneAndUpdate({ company: t.company, 'share.id': t.share.id, person: oid(personId), 'share.removed': { $ne: true } }, {
    $set: { status: 'Cancelled', cancelledAt: new Date(), cancelReason: `Removed from the shared task${reason ? `: ${reason}` : ''}`, 'share.removed': true, 'share.primary': false, 'share.deptPrimary': false },
    $push: { activity: logPush(by, `Removed from the shared task${reason ? `: ${reason}` : ''}`) },
  }, { new: true });
  await applyAll(t, { $set: { 'steps.$[s].forPerson': null, 'steps.$[s].forName': '' }, $push: { activity: logPush(by, `${name} removed${reason ? `: ${reason}` : ''}`) } }, {}, { arrayFilters: [{ 's.forPerson': oid(personId) }] });
  await rewriteShare(t.company, t.share.id, hours);
  if (gone) await notify(() => notificationService.createNotification({ title: `Removed from a task — ${t.title}`, message: `${by} took you off the shared task "${t.title}"${reason ? `: ${reason}` : ''}. It won't count for you.`, type: 'hrms', icon: 'clipboard', priority: 'medium', targetUserId: gone.person, targetCompanyId: t.company, data: { kraTaskId: gone._id, view: 'mine' } }));
  // The giver may have opened the removed member's record: answer with one still on the task.
  const keep = String(t.person) === String(personId)
    ? await KraTask.findOne({ company: t.company, 'share.id': t.share.id, 'share.removed': { $ne: true } }).sort({ _id: 1 })
    : await KraTask.findById(t._id);
  return view(keep, await roleOf(user, keep));
}
/** body: { shares: [{ person, hours }] } — the giver changes the members' hours (they add up to the task's). */
export async function setShares(user, id, body = {}) {
  const { t, r } = await loadForMembers(user, id);
  const hours = checkShares(body.shares, t.share.members.map((m) => m.person), t.effortHours);
  const by = await whoIs(user);
  await rewriteShare(t.company, t.share.id, hours);
  await applyAll(t, { $push: { activity: logPush(by, `Hours: ${t.share.members.map((m) => `${m.name} ${hours.get(String(m.person))} h`).join(', ')}`) } });
  return reload(t, r);
}

// ── Slice 3: daily updates, blockers, routine items, Today ──
/** The department head(s) of a task's person (for routine items, which have no giver). */
async function headsOf(t) {
  if (!t.department?._id) return [];
  const depts = await companyDepartments(t.company);
  const heads = await User.find({ companyId: companyMatch(t.company), isActive: { $ne: false }, $or: [{ role: { $in: HEAD_ROLES } }, { role: /Head$/ }] }).select('role departmentId').lean();
  return heads.filter((h) => isHead(h) && String(departmentOf(h, depts)?._id || '') === String(t.department._id)).map((h) => h._id);
}
const fmt = (d) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

// A blocker is on the whole task (feature 36: every member of a shared task sees it); the giver hears once.
const blockerSet = (by, reason) => ({
  $set: { blocker: { open: true, reason, at: new Date(), byName: by } },
  $push: { blockers: { $each: [{ reason, at: new Date(), byName: by }], $slice: -50 }, activity: logPush(by, `Blocked: ${reason}`) },
});
async function tellBlocked(t, by, reason) {
  const to = t.assignedBy ? [t.assignedBy] : await headsOf(t);
  const who = isShared(t) ? by : t.personName;
  for (const u of to) await tell(t, u, `Blocked — ${t.title}`, `${who} is blocked on "${t.title}": ${reason}`);
}

/** The person's daily update on medium / long work: { text, percent, blocker }. Writing again the same day replaces it.
 *  On a shared task each member writes their own (decision E): the update stays on their record. */
export async function writeUpdate(user, id, body = {}) {
  const { t, r } = await load(user, id);
  if (!r.person) throw new TaskError(403, isMember(t, user._id) ? 'Write your daily update on your own part of the task (My tasks).' : 'Only the person it is for writes its daily update.');
  if (t.type === 'routine' || !UPDATE_SIZES.includes(t.size)) throw new TaskError(400, 'Daily updates are for medium and long work.');
  if (!OPEN.includes(t.status)) throw new TaskError(400, `It is ${stateWord(t)}.`);
  const text = String(body.text || '').trim();
  if (text.length < 3) throw new TaskError(400, 'Write what you did today.');
  let percent = null;
  if (body.percent !== undefined && body.percent !== null && body.percent !== '') {
    if (t.steps.length) throw new TaskError(400, 'This task has steps: tick them instead of giving a %.');
    percent = Number(body.percent);
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) throw new TaskError(400, 'The % done is from 0 to 100.');
    percent = Math.round(percent);
  }
  const blocker = String(body.blocker || '').trim();
  if (blocker && blocker.length < 5) throw new TaskError(400, 'Say what blocks you (a few words).');
  const by = await whoIs(user);
  const day = todayIndia();
  const kept = t.updates.filter((u) => u.day !== day);
  kept.push({ day, at: new Date(), text: text.slice(0, 2000), percent, byName: by });
  await KraTask.updateOne({ _id: t._id }, { $set: { updates: kept.slice(-300), lastUpdateDay: day, ...(percent !== null ? { lastPercent: percent } : {}) } });
  await applyAll(t, { $push: { activity: logPush(by, 'Daily update') } });
  if (t.status === 'Assigned') await applyAll(t, { $set: { status: 'InProgress', startedAt: new Date() } }, { status: 'Assigned' }); // the first update starts it
  if (blocker.length >= 5 && !t.blocker?.open) {
    const res = await applyAll(t, blockerSet(by, blocker.slice(0, 1000)), { 'blocker.open': { $ne: true } });
    if (res.modifiedCount) await tellBlocked(t, by, blocker.slice(0, 1000));
  }
  return reload(t, r, await dayCtx(user.companyId));
}

export async function raiseBlocker(user, id, body = {}) {
  const { t, r } = await load(user, id);
  if (!r.worker) throw new TaskError(403, 'Only the person it is for says it is blocked.');
  if (!OPEN.includes(t.status)) throw new TaskError(400, `It is ${stateWord(t)}.`);
  if (t.blocker?.open) throw new TaskError(400, 'It is already marked blocked.');
  const reason = String(body.reason || '').trim();
  if (reason.length < 5) throw new TaskError(400, 'Say what blocks you.');
  const by = await whoIs(user);
  const res = await applyAll(t, blockerSet(by, reason.slice(0, 1000)), { 'blocker.open': { $ne: true } });
  if (!res.modifiedCount) throw new TaskError(400, 'It is already marked blocked.');
  await tellBlocked(t, by, reason.slice(0, 1000));
  return reload(t, r, await dayCtx(user.companyId));
}

export async function clearBlocker(user, id, body = {}) {
  const { t, r } = await load(user, id);
  if (!t.blocker?.open) throw new TaskError(400, 'It is not blocked.');
  if (!(r.worker || r.giver || r.admin || r.head || r.manager)) throw new TaskError(403, "You can't clear this blocker.");
  const by = await whoIs(user);
  const note = String(body.note || '').trim().slice(0, 1000);
  await applyAll(t, {
    $set: { blocker: { open: false, reason: '', at: null, byName: '' }, 'blockers.$[b].clearedAt': new Date(), 'blockers.$[b].clearedByName': by, 'blockers.$[b].clearNote': note },
    $push: { activity: logPush(by, `Blocker cleared${note ? `: ${note}` : ''}`) },
  }, { 'blocker.open': true }, { arrayFilters: [{ 'b.clearedAt': null }] });
  if (!r.worker) await tellMembers(t, `Unblocked — ${t.title}`, `${by} cleared the blocker on "${t.title}"${note ? `: ${note}` : ''}.`);
  return reload(t, r, await dayCtx(user.companyId));
}

/** The person ticks a routine item done (a file when the duty needs one); late after its due time. */
export async function tickRoutine(user, id, file = null) {
  const { t, r } = await load(user, id);
  if (!r.person) throw new TaskError(403, 'Only the person it is for ticks it.');
  if (t.type !== 'routine') throw new TaskError(400, 'Only routine items are ticked done.');
  const today = todayIndia();
  if (t.status === 'Missed') throw new TaskError(400, 'Its day has passed: it was missed.');
  if (t.status === 'Assigned' && (t.routine?.day || '') < today) throw new TaskError(400, 'Its day has passed: it was missed.');
  if (t.status === 'Rework' && (t.routine?.redoBy || '') < today) throw new TaskError(400, 'The time to redo it has passed.');
  if (!['Assigned', 'Rework'].includes(t.status)) throw new TaskError(400, 'It is already done.');
  if (t.routine?.needsFile && !file) throw new TaskError(400, 'This duty needs a file: attach it.');
  const by = await whoIs(user);
  const now = new Date();
  const again = t.status === 'Rework';
  const wait = !!t.routine?.needsReview; // feature 46: it counts as done now, and waits to be accepted
  t.status = wait ? 'Submitted' : 'Accepted'; t.doneAt = now; if (!t.firstDoneAt) t.firstDoneAt = now; if (!t.startedAt) t.startedAt = now;
  if (wait) { t.submittedAt = now; if (!t.firstSubmittedAt) t.firstSubmittedAt = now; }
  if (file) t.doneFile = { ...file, at: now, byName: by };
  log(t, by, `${again ? 'Done again after it was sent back' : 'Done'}${now > t.dueAt ? ' (late)' : ''}`);
  await t.save();
  if (wait) for (const to of await toReview(t)) await tell(t, to, `Task to review — ${t.title}`, `${t.personName} did "${t.title}" (${t.routine.day})${now > t.dueAt ? ', late' : ''}.`);
  return view(t, r, await dayCtx(user.companyId));
}

/** The head (or a top admin) sends a done routine item back within 7 days: { severity, note }. */
export async function sendBackRoutine(user, id, body = {}) {
  const { t, r } = await load(user, id);
  if (t.type !== 'routine') throw new TaskError(400, 'Only routine items are sent back this way.');
  if (!r.review) throw new TaskError(403, r.person ? "You can't send back your own item." : "You can't send this back.");
  if (!['Accepted', 'Submitted'].includes(t.status) || !t.doneAt) throw new TaskError(400, 'Only a done item can be sent back.');
  if (Date.now() - t.doneAt.getTime() > SEND_BACK_DAYS * 86400000) throw new TaskError(400, `It can be sent back within ${SEND_BACK_DAYS} days of being done.`);
  if (!['Minor', 'Major'].includes(body.severity)) throw new TaskError(400, 'Say how much rework: Minor or Major.');
  const note = String(body.note || '').trim();
  if (note.length < 5) throw new TaskError(400, 'Say what needs redoing.');
  const by = await whoIs(user);
  t.status = 'Rework';
  t.routine.redoBy = addDays(todayIndia(), 1);
  t.reviews.push({ at: new Date(), byName: by, decision: 'Rework', rating: '', severity: body.severity, note: note.slice(0, 2000) });
  log(t, by, `Sent back (${body.severity}): ${note}`);
  await t.save();
  await tell(t, t.person, `Sent back — ${t.title}`, `${by} sent "${t.title}" (${t.routine.day}) back (${body.severity}): ${note}. Redo it by tomorrow.`);
  return view(t, r, await dayCtx(user.companyId));
}

/** My tasks → Today: routine items, updates to write, due today / overdue, sent back, blocked. Bounded to open work. */
export async function todayFor(user) {
  const ctx = await dayCtx(user.companyId);
  const me = oid(user._id), C = oid(user.companyId);
  const light = '-comments -activity -submissions -dueChanges -updates -blockers';
  const [routine, open] = await Promise.all([
    KraTask.find({ company: C, person: me, type: 'routine', $or: [{ 'routine.day': ctx.today }, { status: 'Rework', 'routine.redoBy': { $gte: ctx.today } }] }).select(light).sort({ dueAt: 1 }).limit(100).lean(),
    KraTask.find({ company: C, person: me, type: { $ne: 'routine' }, status: { $in: OPEN } }).select(light).sort({ dueAt: 1 }).limit(300).lean(),
  ]);
  const r = { person: true, giver: false, admin: false, head: false, review: false, manage: false };
  const v = (t) => view(t, r, ctx);
  const endToday = dayEnd(ctx.today);
  return {
    today: ctx.today, working: ctx.working && !ctx.off?.has(String(user._id)), onLeave: (ctx.onLeave || ctx.leave).has(String(user._id)), weeklyOff: !!ctx.off?.has(String(user._id)), // feature 71
    routine: routine.map(v),
    updates: open.filter((t) => needsUpdate(t, ctx)).map(v),
    due: open.filter((t) => new Date(t.dueAt) <= endToday).map(v),
    sentBack: open.filter((t) => t.status === 'Rework').map(v),
    blocked: open.filter((t) => t.blocker?.open).map(v),
  };
}

// Before KRA (decision M) was removed 30 Nov 2026: the old tasks were dev test data only (deleted, backup
// D:\cs\db-backups\old-tasks-2026-11-30); the client's live server never had any.

