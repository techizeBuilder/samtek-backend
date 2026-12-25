// Feature 59 (14 Dec 2026): the Marketing Dashboard, "My work", and the Company Admin's Marketing card.
// docs/client-features-2026-12/59-marketing-dashboard-logic.md (decisions A–G).
//   Every figure comes from the Sales Funnel's own report, so it is the same on every page.
//   Money for the Marketing roles: spend and cost per lead only. Billed, Collected and ROAS stay on the server until the
//   client decides (decision B); the Company Admin's card has them (decision E, the money rule: Pakka only).
//   Each part is sent only to those who may see it (decision G): the Sales Funnel / Campaigns ticks, or the role.
import mongoose from 'mongoose';
import Campaign from '../../models/Campaign.js';
import AdminSettings from '../../models/AdminSettings.js';
import KraTask from '../../models/KraTask.js';
import ServiceTicket from '../../models/ComplaintServiceModel.js';
import { hasSalesFunnelAccess } from '../../middleware/permissions.js';
import { hasCampaignAccess, statusOf } from '../../routes/campaign.routes.js';
import { funnelReport } from '../salesFunnel/funnel.js';
import { periodRanges } from '../companyDashboard/month.js';
import { spendByCampaign, monthsTouched } from '../campaigns/spend.js';
import { ownerOf } from '../campaigns/editHistory.js';
import { monthKey, addMonth } from '../campaigns/alerts.js';
import { healthView } from '../integrations/integrationHealth.js';
import { disciplineContext } from '../leads/leadDiscipline.js';
import MarketingAsset from '../../models/MarketingAsset.js'; // feature 60 slice 4
import { notAskedCount } from './happyCustomers.js';
import { shortLastMonth } from './agencies.js'; // feature 62
import MarketingExpense from '../../models/MarketingExpense.js'; // feature 62 slice 2
import { userHasPermission } from '../../middleware/permissions.js';
import { listTasks } from '../kraTasks/kraTaskService.js';
import { todayIndia, addDays, dayEnd } from '../kraTasks/kraCalendar.js';
import AdDailyMetric from '../../models/AdDailyMetric.js'; // feature 66 slice 3: the Google Ads line
import AdObject from '../../models/AdObject.js';
import { adsSettings } from '../ads/adsSpend.js';
import { openProblems } from '../ads/adsAlerts.js';

const oid = (v) => new mongoose.Types.ObjectId(String(v));
const DAY = 86400000;
const MARKETING = ['Marketing Head', 'Marketing Employee'];
const OPEN_TASK = ['Assigned', 'InProgress', 'Rework'];
const companyIdOf = (user) => String(user.companyId?._id || user.companyId);
const inr = (n) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;
const pctOf = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
const pair = (cur, prev) => ({ cur, prev, change: prev && cur != null ? Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10 : null });
const points = (cur, prev) => ({ cur, prev, change: cur != null && prev != null ? Math.round((cur - prev) * 10) / 10 : null });

export const mayOpen = (user) => !!user?.companyId && (MARKETING.includes(user.role) || user.role === 'Company Admin');
/** What this person may see. */
export function partsFor(user) {
  const admin = user.role === 'Company Admin', head = user.role === 'Marketing Head';
  const funnel = admin || hasSalesFunnelAccess(user), campaigns = admin || hasCampaignAccess(user);
  // Feature 60 slice 4: the Library (approval waiting, happy customers): the Company Admin, or the Library View tick.
  const library = admin || userHasPermission(user, 'marketing', 'library', 'view');
  const agencies = admin || userHasPermission(user, 'marketing', 'agencies', 'view'); // feature 62
  return { funnel, campaigns, spend: funnel || campaigns, head: head || admin, team: head, mine: MARKETING.includes(user.role), library, agencies };
}

const campaignsOf = (C) => Campaign.find({ companyId: C }).select('name platform startDate endDate paused monthlyBudget owner createdBy alerts budgetRequest.status').lean();
// F25 (24 Dec 2026): the budget of a period = each campaign's monthly budget for the months it ran inside the period
// (a campaign started in December adds nothing to November), set against the spend of those same campaigns (a campaign
// with no budget has nothing to be over). → { budget, budgetedSpend } (byCampaign: Map(id → spend in the period)).
export function periodBudget(camps, byCampaign, start, end) {
  let budget = 0, budgetedSpend = 0;
  for (const c of camps) {
    if (!(c.monthlyBudget > 0) || c.paused) continue; // feature 59: a paused campaign's budget is not counted (nor its spend here)
    const s = c.startDate && new Date(c.startDate) > start ? new Date(c.startDate) : start;
    const e = c.endDate && new Date(c.endDate) < end ? new Date(c.endDate) : end;
    if (s > e) continue; // did not run in the period
    budget += c.monthlyBudget * monthsTouched(s, e);
    budgetedSpend += byCampaign.get(String(c._id)) || 0;
  }
  return { budget, budgetedSpend: Math.round(budgetedSpend * 100) / 100 };
}

/** The lines that need somebody, only those that apply: [{ kind, tone, text, link? }]. */
async function attentionFor(user, parts, { C, camps, spend, now }) {
  const out = [];
  const [health, settings, ctx, team] = await Promise.all([
    parts.head ? healthView(C, now) : null,
    parts.funnel ? AdminSettings.findOne({ companyId: C }).select('qualityBellMonth qualityBellLines').lean() : null,
    parts.campaigns ? disciplineContext(C) : null,
    parts.team ? listTasks(user, { scope: 'team', limit: 1 }).catch(() => null) : null, // no department: no line
  ]);
  for (const c of health?.connections || []) {
    if (c.status === 'failing') out.push({ kind: 'connection', tone: 'red', text: `${c.label} leads are not coming in.`, since: c.since });
    if (c.status === 'quiet') out.push({ kind: 'connection', tone: 'amber', text: `No ${c.label} leads lately.`, since: c.since });
  }
  const last = addMonth(monthKey(now), -1);
  if (parts.campaigns) {
    const live = camps.filter((c) => statusOf(c, now) === 'Live');
    for (const c of camps) {
      const s = spend.get(String(c._id)) || 0;
      if (c.monthlyBudget > 0 && s >= c.monthlyBudget) out.push({ kind: 'budget', tone: 'red', text: `${c.name} has used ${Math.round((s / c.monthlyBudget) * 100)}% of its ${inr(c.monthlyBudget)} budget this month.`, link: 'campaigns' });
    }
    // Live campaigns started N days ago or more, with no new lead for N days (the same rule as the bell).
    const N = ctx.settings.campaignNoLeadDays || 7;
    const old = live.filter((c) => new Date(c.startDate).getTime() <= now.getTime() - N * DAY);
    const latest = old.length ? new Map((await mongoose.model('Lead').aggregate([
      { $match: { companyId: C, campaignId: { $in: old.map((c) => c._id) } } }, { $group: { _id: '$campaignId', at: { $max: '$createdAt' } } },
    ])).map((r) => [String(r._id), r.at])) : new Map();
    for (const c of old) {
      const from = Math.max(new Date(c.startDate).getTime(), latest.has(String(c._id)) ? new Date(latest.get(String(c._id))).getTime() : 0);
      const days = Math.floor((now.getTime() - from) / DAY);
      if (days >= N) out.push({ kind: 'noLeads', tone: 'amber', text: `${c.name} has brought no new lead for ${days} days.`, link: 'campaigns' });
    }
    for (const c of camps) if (c.alerts?.cplJump?.month === last) out.push({ kind: 'cpl', tone: 'amber', text: c.alerts.cplJump.text, link: 'campaigns' });
    const waiting = camps.filter((c) => c.budgetRequest?.status === 'pending').length;
    if (waiting) out.push({ kind: 'budgetWaiting', tone: 'slate', text: `${waiting} campaign budget${waiting === 1 ? '' : 's'} waiting for the Company Admin.`, link: 'campaigns' });
  }
  if (settings?.qualityBellMonth === last) for (const text of settings.qualityBellLines || []) out.push({ kind: 'quality', tone: 'amber', text: `Last month, ${text}`, link: 'funnel' });
  if (team?.counts?.overdue) out.push({ kind: 'tasks', tone: 'red', text: `${team.counts.overdue} of the team's tasks ${team.counts.overdue === 1 ? 'is' : 'are'} overdue.`, link: 'tasks' });
  if (team?.counts?.blocked) out.push({ kind: 'tasks', tone: 'amber', text: `${team.counts.blocked} of the team's tasks ${team.counts.blocked === 1 ? 'is' : 'are'} blocked.`, link: 'tasks' });
  // Feature 60 slice 4: the Library. Files waiting for this person's approval (the Marketing Head's step, or the Company
  // Admin's), and happy customers of the last 30 days nobody has asked for a testimonial.
  if (parts.library && ['Marketing Head', 'Company Admin'].includes(user.role)) {
    const admin = user.role === 'Company Admin';
    const n = await MarketingAsset.countDocuments({ company: C, status: 'Waiting', waitingFor: admin ? 'admin' : 'head' });
    if (n) out.push({ kind: 'approval', tone: 'amber', text: `${n} marketing file${n === 1 ? '' : 's'} waiting for ${admin ? 'you (Company Admin)' : 'your approval'}.`, link: 'approval' });
  }
  // Feature 62: last month's scope lines an agency didn't deliver in full.
  if (parts.agencies && parts.head) for (const text of await shortLastMonth(C, now)) out.push({ kind: 'agency', tone: 'amber', text, link: 'agencies' });
  // Feature 62 slice 2: agency bills waiting for the Company Admin (the Marketing Head; the Company Admin has their queue).
  if (parts.agencies && user.role === 'Marketing Head') {
    const [w] = await MarketingExpense.aggregate([{ $match: { companyId: C, 'bill.status': 'Waiting' } }, { $group: { _id: null, n: { $sum: 1 }, s: { $sum: '$amount' } } }]);
    if (w?.n) out.push({ kind: 'agencyBills', tone: 'slate', text: `${w.n} agency bill${w.n === 1 ? '' : 's'} waiting for the Company Admin (${inr(w.s)}).`, link: 'agencies' });
  }
  if (parts.library && parts.head) {
    const n = await notAskedCount(C, new Date(now.getTime() - 30 * DAY), now);
    if (n) out.push({ kind: 'happy', tone: 'slate', text: `${n} happy customer${n === 1 ? '' : 's'} from the last 30 days not asked for a testimonial yet.`, link: 'happy' });
  }
  return out;
}

/**
 * Feature 66 slice 3 (19 Dec 2026): the last pulled day on Google Ads (the current account's campaigns) and the ERP leads
 * of that India day on the linked campaigns, plus the Google problems still open. null when reporting is off / never pulled.
 */
// Feature 67 slice 2 (19 Dec 2026): the same for Meta (platform 'meta'; its "conversions" are Meta's leads).
async function adsYesterday(C, now, platform = 'google') {
  const g = await adsSettings(C, platform);
  if (!g.enabled || !g.account || !g.lastPullTo) return null;
  const day = g.lastPullTo, account = g.account;
  const [[m], links] = await Promise.all([
    AdDailyMetric.aggregate([
      { $match: { company: C, platform, account, level: 'campaign', date: day } },
      { $group: { _id: null, cost: { $sum: '$cost' }, clicks: { $sum: '$clicks' }, impressions: { $sum: '$impressions' }, conversions: { $sum: '$conversions' }, currency: { $first: '$currency' } } },
    ]),
    AdObject.find({ company: C, platform, account, level: 'campaign', linkedCampaign: { $ne: null } }).select('linkedCampaign').lean(),
  ]);
  const ids = [...new Set(links.map((l) => String(l.linkedCampaign)))].map(oid);
  const start = new Date(`${day}T00:00:00+05:30`), end = new Date(start.getTime() + DAY);
  const leads = ids.length ? await mongoose.model('Lead').countDocuments({ companyId: C, campaignId: { $in: ids }, createdAt: { $gte: start, $lt: end } }) : 0;
  return {
    line: { day, cost: Math.round((m?.cost || 0) * 100) / 100, clicks: m?.clicks || 0, impressions: m?.impressions || 0, leads, linked: ids.length, currency: m?.currency || g.currency || 'INR',
      ...(platform === 'meta' ? { platformLeads: Math.round((m?.conversions || 0) * 100) / 100 } : {}) },
    problems: await openProblems(C, account, day, now, platform),
  };
}

/** My open tasks due up to 7 days from now, and the campaigns I own. */
async function myWork(user, { C, camps, spend, R, now }) {
  const me = oid(user._id), today = todayIndia(), endToday = dayEnd(today);
  const base = { company: C, person: me, status: { $in: OPEN_TASK }, type: { $ne: 'routine' } };
  const until = dayEnd(addDays(today, 7));
  const mine = camps.filter((c) => String(ownerOf(c) || '') === String(me) && statusOf(c, now) !== 'Ended');
  const [tasks, overdue, dueToday, week, leads] = await Promise.all([
    KraTask.find({ ...base, dueAt: { $lte: until } }).select('title dueAt status priority blocker.open').sort({ dueAt: 1 }).limit(20).lean(),
    KraTask.countDocuments({ ...base, dueAt: { $lt: now } }),
    KraTask.countDocuments({ ...base, dueAt: { $gte: now, $lte: endToday } }),
    KraTask.countDocuments({ ...base, dueAt: { $gt: endToday, $gte: now, $lte: until } }),
    mine.length ? mongoose.model('Lead').aggregate([{ $match: { companyId: C, campaignId: { $in: mine.map((c) => c._id) }, createdAt: { $gte: R.start, $lte: R.end } } }, { $group: { _id: '$campaignId', n: { $sum: 1 } } }]) : [],
  ]);
  const n = new Map(leads.map((r) => [String(r._id), r.n]));
  // Feature 60 slice 4: my library files sent back, and my drafts not sent.
  const [sentBack, drafts] = await Promise.all([
    MarketingAsset.countDocuments({ company: C, uploadedBy: me, status: 'Sent back' }),
    MarketingAsset.countDocuments({ company: C, uploadedBy: me, status: 'Draft' }),
  ]);
  return {
    files: { sentBack, drafts },
    tasks: { overdue, today: dueToday, week, rows: tasks.map((t) => ({ id: String(t._id), title: t.title, dueAt: t.dueAt, status: t.status, priority: t.priority || '', blocked: !!t.blocker?.open, when: new Date(t.dueAt) < now ? 'overdue' : new Date(t.dueAt) <= endToday ? 'today' : 'week' })) },
    campaigns: mine.map((c) => ({ id: String(c._id), name: c.name, status: statusOf(c, now), leads: n.get(String(c._id)) || 0, spend: spend.get(String(c._id)) || 0, budget: c.monthlyBudget || 0 })),
  };
}

/** GET /api/marketing/dashboard. The caller has checked mayOpen(user). */
export async function marketingDashboard(user, now = new Date()) {
  const cid = companyIdOf(user), C = oid(cid), parts = partsFor(user), R = periodRanges('month', now);
  const figures = parts.spend;
  const [cur, prev, camps, spent, machines] = await Promise.all([
    figures ? funnelReport(cid, { range: { start: R.start, end: R.end } }) : null,
    figures ? funnelReport(cid, { range: { start: R.prevStart, end: R.prevEnd } }) : null,
    campaignsOf(C),
    spendByCampaign(C, R.start, R.end),
    parts.head ? ServiceTicket.aggregate([
      { $match: { companyId: C, createdAt: { $gte: new Date(now.getTime() - 90 * DAY) } } },
      { $group: { _id: { $toLower: { $trim: { input: { $ifNull: ['$machine.machineType', ''] } } } }, name: { $first: '$machine.machineType' }, n: { $sum: 1 } } },
      { $sort: { n: -1, _id: 1 } }, { $limit: 5 },
    ]) : null,
  ]);
  const [attention, mine, google, meta] = await Promise.all([
    attentionFor(user, parts, { C, camps, spend: spent.byCampaign, now }),
    parts.mine ? myWork(user, { C, camps, spend: spent.byCampaign, R, now }) : null,
    parts.campaigns ? adsYesterday(C, now, 'google') : null, // feature 66 slice 3 (decision J: the Campaigns people)
    parts.campaigns ? adsYesterday(C, now, 'meta') : null, // feature 67 slice 2
  ]);
  if (meta?.problems?.length) attention.unshift(...meta.problems);
  if (google?.problems?.length) attention.unshift(...google.problems);
  const { budget, budgetedSpend } = periodBudget(camps, spent.byCampaign, R.start, R.end); // F25
  return {
    period: { start: R.start, end: R.end },
    can: { funnel: parts.funnel, campaigns: parts.campaigns, tasks: parts.team, library: parts.library, approval: parts.library, happy: parts.library, agencies: parts.agencies },
    ...(parts.funnel ? {
      leads: { ...pair(cur.funnel.leads, prev.funnel.leads), qualified: cur.funnel.qualified },
      quality: { ...points(cur.kpis.leadQuality, prev.kpis.leadQuality), validLeads: cur.kpis.validLeads, validQualified: cur.kpis.validQualified },
      hot: { ...points(cur.hotPct, prev.hotPct), hot: cur.quality.first.Hot, labelled: cur.quality.labelled },
      sources: cur.breakdowns.source.slice(0, 8).map((r) => ({ name: r.label, leads: r.leads, qualified: r.qualified, quality: r.leadQuality })),
    } : {}),
    ...(parts.spend ? {
      spend: { ...pair(cur.kpis.spend, prev.kpis.spend), other: cur.generalSpend, budget, budgetedSpend, used: pctOf(budgetedSpend, budget) },
      cpl: pair(cur.kpis.cpl, prev.kpis.cpl), qualifiedCpl: pair(cur.kpis.qualifiedCpl, prev.kpis.qualifiedCpl),
    } : {}),
    ...(machines ? { machines: machines.map((m) => ({ name: String(m.name || '').trim() || 'Not given', count: m.n })) } : {}),
    attention,
    ...(google ? { googleYesterday: google.line } : {}),
    ...(meta ? { metaYesterday: meta.line } : {}),
    ...(mine ? { mine } : {}),
  };
}

/** The Company Admin's Marketing card, for the dashboard's period (GET /api/company-dashboard/marketing). */
export async function marketingCard(companyId, period = 'month', now = new Date()) {
  const R = periodRanges(period, now);
  const [r, camps, spent] = await Promise.all([funnelReport(companyId, { range: { start: R.start, end: R.end } }), campaignsOf(oid(companyId)), spendByCampaign(oid(companyId), R.start, R.end)]);
  const { budget, budgetedSpend } = periodBudget(camps, spent.byCampaign, R.start, R.end); // F25
  return {
    period: { key: R.key, start: R.start, end: R.end },
    spend: r.kpis.spend, budget, budgetedSpend, used: pctOf(budgetedSpend, budget),
    leads: r.funnel.leads, qualified: r.funnel.qualified, orders: r.funnel.won,
    billed: r.funnel.billed, collected: r.funnel.collected, roas: r.kpis.roas,
  };
}
