// Feature 47 slice 1 (8 Dec 2026): follow-up bells. docs/client-features-2026-12/47-marketing-slice1-lead-discipline-logic.md part 4
//   runLeadMorning (9:30, working days): each salesperson (due today, overdue, no date, not yet contacted); the Sales
//     Head (overdue per person, unassigned too long, not contacted in time). Nobody on approved leave that day.
//   runLeadSweep (every 30 min, office hours of working days): late first contact → the Sales Head, once; an open
//     lead idle for N days → its owner and the Sales Head, once; a Nurture lead whose date has come → Open again.
// Every query is bounded to open / nurture work (and to the last 60 days where it looks back).
import mongoose from 'mongoose';
import Lead from '../../models/Lead.js';
import User from '../../models/User.js';
import notificationService from '../notificationService.js';
import { calendarFor, todayIndia, onLeave, dayStart } from '../kraTasks/kraCalendar.js';
import { indiaDate } from '../deviceSync/deviceProcess.js';
import { disciplineContext, resultFilter, officeMinutes, minutesText } from './leadDiscipline.js';
import { runCampaignMorning } from '../campaigns/alerts.js'; // feature 47 slice 4
import { runQualityBell } from '../campaigns/qualityBell.js'; // feature 58

const oid = (v) => new mongoose.Types.ObjectId(String(v));
const LOOK_BACK = 60;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const nameOf = (u) => u?.fullName || u?.username || 'someone';

/** The Sales Heads of a company (the Company Admin when there is none). */
async function headsOf(C) {
  const heads = await User.find({ companyId: { $in: [C, String(C)] }, role: 'Sales Head', isActive: { $ne: false } }).select('_id').lean();
  if (heads.length) return heads.map((h) => String(h._id));
  return (await User.find({ companyId: { $in: [C, String(C)] }, role: 'Company Admin', isActive: { $ne: false } }).select('_id').lean()).map((h) => String(h._id));
}
const bell = (send, out, userId, C, title, message, data = {}) => {
  out.push({ userId: String(userId), company: String(C), title, message });
  if (!send) return null;
  return notificationService.createNotification({ title, message, type: 'lead', icon: 'target', priority: 'medium', targetUserId: userId, targetCompanyId: C, data })
    .catch((e) => console.error('[leads] bell failed:', e.message));
};
const companiesWithLeads = async (companyId) => (companyId ? [oid(companyId)] : (await Lead.distinct('companyId')).filter(Boolean).map(oid));
const inOffice = (now, s) => { const m = (new Date(now.getTime() + 19800000).getUTCHours() * 60) + new Date(now.getTime() + 19800000).getUTCMinutes(); const [a, b] = [s.officeStart, s.officeEnd].map((x) => { const [h, mm] = x.split(':').map(Number); return h * 60 + mm; }); return m >= a && m <= b; };

/** The lists both runs need for one company. */
async function openWork(C, reasons, now) {
  const since = new Date(now.getTime() - LOOK_BACK * 86400000);
  const open = resultFilter('Open', reasons);
  const [owned, notContacted, unassigned] = await Promise.all([
    Lead.aggregate([
      { $match: { companyId: C, assignedTo: { $ne: null }, ...open } },
      { $group: {
        _id: '$assignedTo',
        today: { $sum: { $cond: [{ $and: [{ $gte: ['$nextFollowUpDate', dayStart(todayIndia())] }, { $lt: ['$nextFollowUpDate', new Date(dayStart(todayIndia()).getTime() + 86400000)] }] }, 1, 0] } },
        overdue: { $sum: { $cond: [{ $and: [{ $ne: [{ $ifNull: ['$nextFollowUpDate', null] }, null] }, { $lt: ['$nextFollowUpDate', dayStart(todayIndia())] }] }, 1, 0] } },
        noDate: { $sum: { $cond: [{ $eq: [{ $ifNull: ['$nextFollowUpDate', null] }, null] }, 1, 0] } },
      } },
    ]),
    Lead.find({ companyId: C, result: 'Open', assignedTo: { $ne: null }, assignedAt: { $gte: since }, firstContactAt: null })
      .select('leadCode companyName contactPerson assignedTo assignedAt alerted').limit(2000).lean(),
    Lead.find({ companyId: C, result: 'Open', assignedTo: null, createdAt: { $gte: since } }).select('createdAt').limit(2000).lean(),
  ]);
  return { owned, notContacted, unassigned };
}

export async function runLeadMorning({ companyId = null, now = new Date(), send = true } = {}) {
  const bells = [];
  const day = indiaDate(now);
  for (const C of await companiesWithLeads(companyId)) {
    const cal = await calendarFor(C, day, LOOK_BACK);
    if (!cal.isWorking(day)) continue;
    const { settings, reasons } = await disciplineContext(C);
    const { owned, notContacted, unassigned } = await openWork(C, reasons, now);
    const limit = settings.firstContactHours * 60;
    const om = (from) => officeMinutes(from, now, cal, settings.officeStart, settings.officeEnd);
    const people = new Map(); // owner → lines
    const add = (u, t) => { const k = String(u); if (!people.has(k)) people.set(k, []); people.get(k).push(t); };
    for (const o of owned) {
      const p = [o.today && `${o.today} due today`, o.overdue && `${o.overdue} overdue`, o.noDate && `${plural(o.noDate, 'open lead')} with no follow-up date`].filter(Boolean);
      if (p.length) add(o._id, `Follow-ups: ${p.join(', ')}.`);
    }
    const waiting = new Map();
    for (const l of notContacted) waiting.set(String(l.assignedTo), (waiting.get(String(l.assignedTo)) || 0) + 1);
    for (const [u, n] of waiting) add(u, `${plural(n, 'new lead')} not contacted yet.`);
    const ids = [...new Set([...people.keys()])];
    const heads = await headsOf(C);
    const away = await onLeave([...new Set([...ids, ...heads])], day);
    for (const [u, lines] of people) if (!away.has(u)) bell(send, bells, u, C, 'Your leads today', lines.join(' '), { link: '/sales/leads' });
    // The head: overdue per person, unassigned too long, not contacted in time.
    const names = new Map((await User.find({ _id: { $in: owned.map((o) => o._id) } }).select('fullName username').lean()).map((u) => [String(u._id), nameOf(u)]));
    const overdue = owned.filter((o) => o.overdue).sort((a, b) => b.overdue - a.overdue).map((o) => `${names.get(String(o._id)) || 'someone'} ${o.overdue}`);
    const late = notContacted.filter((l) => om(l.assignedAt) >= limit).length;
    const longUnassigned = unassigned.filter((l) => om(l.createdAt) >= limit).length;
    const parts = [
      overdue.length && `Overdue follow-ups: ${overdue.slice(0, 8).join(', ')}${overdue.length > 8 ? ` and ${overdue.length - 8} more` : ''}.`,
      longUnassigned && `${plural(longUnassigned, 'lead')} unassigned for more than ${settings.firstContactHours} office hours.`,
      late && `${plural(late, 'lead')} not contacted within ${settings.firstContactHours} office hours.`,
    ].filter(Boolean);
    if (parts.length) for (const h of heads) if (!away.has(h)) bell(send, bells, h, C, 'Sales follow-ups today', parts.join(' '), { link: '/sales/leads' });
    // Feature 47 slice 4: the campaign bells (no leads lately, CPL jumped), on the same working days.
    await runCampaignMorning(C, settings, { now, send, out: bells }).catch((e) => console.error('[campaigns] morning bells failed:', e.message));
    // Feature 58: low lead quality, once a month (the first working day from the 8th, for the month before).
    await runQualityBell(C, settings, { now, salesHeads: heads, send, out: bells }).catch((e) => console.error('[campaigns] quality bell failed:', e.message));
  }
  return { bells };
}

export async function runLeadSweep({ companyId = null, now = new Date(), send = true, anyTime = false } = {}) {
  const bells = [];
  const day = indiaDate(now);
  for (const C of await companiesWithLeads(companyId)) {
    const cal = await calendarFor(C, day, LOOK_BACK);
    const { settings, reasons } = await disciplineContext(C);
    if (!anyTime && (!cal.isWorking(day) || !inOffice(now, settings))) continue;
    const heads = await headsOf(C);
    const om = (from) => officeMinutes(from, now, cal, settings.officeStart, settings.officeEnd);

    // 1. Not contacted within the limit → the Sales Head, once per assignment.
    const { notContacted } = await openWork(C, reasons, now);
    const late = notContacted.filter((l) => !l.alerted?.lateContact && om(l.assignedAt) >= settings.firstContactHours * 60);
    if (late.length) {
      const owners = new Map((await User.find({ _id: { $in: late.map((l) => l.assignedTo) } }).select('fullName username').lean()).map((u) => [String(u._id), nameOf(u)]));
      const list = late.slice(0, 5).map((l) => `${l.leadCode} (${l.companyName || l.contactPerson || 'customer'}) with ${owners.get(String(l.assignedTo)) || 'someone'}`).join('; ');
      for (const h of heads) bell(send, bells, h, C, 'Lead not contacted in time', `${plural(late.length, 'lead')} not contacted within ${settings.firstContactHours} office hours: ${list}${late.length > 5 ? ` and ${late.length - 5} more` : ''}.`, { link: '/sales/leads' });
      await Lead.updateMany({ _id: { $in: late.map((l) => l._id) } }, { $set: { 'alerted.lateContact': true } });
    }

    // 2. An open lead idle for N days → its owner and the Sales Head, once per idle spell. Only leads worked under
    //    these rules (lastActivityAt or assignedAt set), so leads untouched since before feature 47 stay quiet.
    const cutoff = new Date(now.getTime() - settings.staleDays * 86400000);
    const stale = await Lead.find({
      companyId: C, result: 'Open', assignedTo: { $ne: null }, 'alerted.stale': { $ne: true },
      $or: [{ lastActivityAt: { $lt: cutoff } }, { lastActivityAt: null, assignedAt: { $lt: cutoff, $gte: new Date(now.getTime() - LOOK_BACK * 86400000) } }],
    }).select('leadCode companyName contactPerson assignedTo').limit(500).lean();
    if (stale.length) {
      const byOwner = new Map();
      for (const l of stale) { const k = String(l.assignedTo); if (!byOwner.has(k)) byOwner.set(k, []); byOwner.get(k).push(l); }
      const owners = new Map((await User.find({ _id: { $in: [...byOwner.keys()] } }).select('fullName username').lean()).map((u) => [String(u._id), nameOf(u)]));
      for (const [u, ls] of byOwner) bell(send, bells, u, C, 'Leads with no activity', `${plural(ls.length, 'open lead')} with nothing done for ${settings.staleDays} days: ${ls.slice(0, 5).map((l) => l.leadCode).join(', ')}${ls.length > 5 ? ' …' : ''}.`, { link: '/sales/leads' });
      const summary = [...byOwner].map(([u, ls]) => `${owners.get(u) || 'someone'} ${ls.length}`).join(', ');
      for (const h of heads) bell(send, bells, h, C, 'Leads with no activity', `Open leads with nothing done for ${settings.staleDays} days: ${summary}.`, { link: '/sales/leads' });
      await Lead.updateMany({ _id: { $in: stale.map((l) => l._id) } }, { $set: { 'alerted.stale': true } });
    }

    // 3. Nurture until today → Open again, the owner told.
    const back = await Lead.find({ companyId: C, result: 'Nurture', nurtureUntil: { $lte: now } }).select('leadCode assignedTo nurtureUntil').limit(500).lean();
    for (const l of back) {
      await Lead.updateOne({ _id: l._id, result: 'Nurture' }, {
        $set: { result: 'Open', resultAt: now, nextFollowUpDate: dayStart(day), lastActivityAt: now, 'alerted.stale': false },
        $push: { history: { action: 'Result Changed', notes: 'Back from Nurture: its date has come', byName: 'System', timestamp: now } },
      });
      if (l.assignedTo) bell(send, bells, l.assignedTo, C, 'Lead back from Nurture', `${l.leadCode}: its come-back date is today. Follow up.`, { leadId: l._id, leadCode: l.leadCode });
    }
  }
  return { bells };
}

export { minutesText };
