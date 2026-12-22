// Feature 58 (14 Dec 2026): the monthly bell for low lead quality.
// docs/client-features-2026-12/58-low-quality-bell-logic.md (decisions A–F).
//   Good leads % = qualified valid leads ÷ ALL the leads of the month (junk counts against the source), from the Sales
//   Funnel's own report, so the bell and the page always agree.
//   Rings once a month, on the first working day from the 8th (by then 98% of the leads that get qualified are), for the
//   month before: a source / campaign with ≥ qualityMinLeads leads whose good leads % is
//     - below qualityFloorPct, or
//     - qualityDropPct % or more under its own figure for the 3 months before together (≥ qualityMinLeads leads there).
// Called by runLeadMorning (services/leads/leadReminders.js), which runs on working days only.
import mongoose from 'mongoose';
import AdminSettings from '../../models/AdminSettings.js';
import Campaign from '../../models/Campaign.js';
import User from '../../models/User.js';
import { funnelReport } from '../salesFunnel/funnel.js';
import { sourceKey } from '../salesFunnel/clean.js';
import { sourceKeysOf } from './sources.js'; // 21 Dec 2026: one or more sources
import { indiaDate } from '../deviceSync/deviceProcess.js';
import { monthKey, monthStart, addMonth, marketingHeads, ownerIds, bellTo } from './alerts.js';

export const FROM_DAY = 8;
const MAX_LINES = 5;
const SAME_LEADS = 0.9; // a campaign with this share of its source's leads: the same leads, named once
const monthName = (key) => monthStart(key).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', month: 'long', year: 'numeric' });
const goodPct = (good, leads) => (leads ? (good / leads) * 100 : null);
const numbersOf = (r) => ({ leads: r?.leads || 0, good: r?.validQualified || 0, notValid: r ? r.leads - r.validLeads : 0 });

/** { low, fallen } for a month against the 3 months before: { leads, good } each. Pure, for tests. */
export function judge(now, before, { qualityFloorPct = 15, qualityDropPct = 25, qualityMinLeads = 20 } = {}) {
  if (now.leads < qualityMinLeads) return null;
  const pct = goodPct(now.good, now.leads);
  const usual = before.leads >= qualityMinLeads ? goodPct(before.good, before.leads) : null;
  const low = pct < qualityFloorPct;
  const fallen = usual != null && usual > 0 && pct <= usual * (1 - qualityDropPct / 100) + 1e-9;
  return low || fallen ? { pct, usual, low, fallen } : null;
}

/** The sources and campaigns with a problem in a month ('YYYY-MM'), the worst first. Only reads. */
export async function lowQuality(companyId, month, settings = {}) {
  const start = monthStart(month), end = new Date(monthStart(addMonth(month, 1)).getTime() - 1);
  const now = await funnelReport(companyId, { range: { start, end } });
  const min = settings.qualityMinLeads || 20;
  if (now.funnel.leads < min) return [];
  const before = await funnelReport(companyId, { range: { start: monthStart(addMonth(month, -3)), end: new Date(start.getTime() - 1) } });
  const check = (dim, skip) => now.breakdowns[dim].filter((r) => !skip(r)).map((r) => {
    const cur = numbersOf(r), j = judge(cur, numbersOf(before.breakdowns[dim].find((x) => x.key === r.key)), settings);
    return j && { kind: dim, key: r.key, name: r.label, ...cur, ...j };
  }).filter(Boolean);
  const campaigns = check('campaign', (r) => ['none', 'gone'].includes(r.key));
  let sources = check('source', (r) => !r.key);
  if (campaigns.length && sources.length) {
    const docs = await Campaign.find({ _id: { $in: campaigns.map((c) => c.key) } }).select('match').lean();
    const keysOf = new Map(docs.map((d) => [String(d._id), sourceKeysOf(d)]));
    sources = sources.filter((s) => !campaigns.some((c) => keysOf.get(c.key)?.has(s.key) && c.leads >= SAME_LEADS * s.leads));
  }
  return [...campaigns, ...sources].sort((a, b) => a.pct - b.pct || b.leads - a.leads);
}

/** One line of the bell. */
export function lineOf(r) {
  const n = (v) => v.toLocaleString('en-IN');
  return `${r.name}: ${n(r.good)} of ${n(r.leads)} leads were good (${Math.round(r.pct)}%)${r.usual != null ? `, usually ${Math.round(r.usual)}%` : ''}.${r.notValid ? ` ${n(r.notValid)} ${r.notValid === 1 ? 'was junk, a duplicate or a wrong number' : 'were junk, duplicates or wrong numbers'}.` : ''}`;
}
const textOf = (rows) => `${rows.slice(0, MAX_LINES).map(lineOf).join(' ')}${rows.length > MAX_LINES ? ` And ${rows.length - MAX_LINES} more.` : ''}`;

const FUNNEL = { 'Sales Head': '/sales/funnel', 'Company Admin': '/hrms/CompanyAdmin/sales-funnel' };
const rolesOf = async (ids) => new Map((await User.find({ _id: { $in: ids } }).select('role').lean()).map((u) => [String(u._id), u.role]));

/** The month's check for one company (working days only: the caller's day check). salesHeads: ids. */
export async function runQualityBell(C, settings = {}, { now = new Date(), salesHeads = [], send = true, out = [] } = {}) {
  if (+indiaDate(now).slice(8, 10) < FROM_DAY) return out;
  const month = addMonth(monthKey(now), -1);
  const doc = await AdminSettings.findOne({ companyId: C }).select('qualityBellMonth').lean();
  if (doc?.qualityBellMonth === month) return out;
  const min = settings.qualityMinLeads || 20;
  const enough = await mongoose.model('Lead').countDocuments({ companyId: C, createdAt: { $gte: monthStart(month), $lt: monthStart(addMonth(month, 1)) } }, { limit: min }) >= min;
  const rows = enough ? await lowQuality(C, month, settings) : [];
  // Noted before ringing, so the month is checked once; a failure above leaves it for the next working day.
  await AdminSettings.updateOne({ companyId: C }, { $set: { qualityBellMonth: month, qualityBellLines: rows.slice(0, MAX_LINES).map(lineOf) } }, { upsert: true }); // the lines: feature 59's dashboard
  if (!rows.length) return out;

  const title = `Low lead quality in ${monthName(month)}`;
  const last = indiaDate(new Date(monthStart(addMonth(month, 1)).getTime() - 1));
  const period = `?period=custom&from=${month}-01&to=${last}`;
  const heads = [...new Set([...await marketingHeads(C), ...salesHeads].map(String))];
  const roles = await rolesOf(heads);
  for (const h of heads) bellTo([h], C, title, textOf(rows), { send, out, data: { link: `${FUNNEL[roles.get(h)] || '/marketing/funnel'}${period}`, month } });
  // A campaign's owner who isn't one of them: only their own campaigns.
  const camps = rows.filter((r) => r.kind === 'campaign');
  const mine = new Map();
  for (const c of camps.length ? await Campaign.find({ _id: { $in: camps.map((r) => r.key) } }).select('owner createdBy').lean() : []) {
    for (const o of await ownerIds(c)) if (!heads.includes(o)) mine.set(o, [...(mine.get(o) || []), camps.find((r) => r.key === String(c._id))]);
  }
  const ownerRoles = mine.size ? await rolesOf([...mine.keys()]) : new Map();
  for (const [o, list] of mine) {
    const link = ownerRoles.get(o) === 'Company Admin' ? '/hrms/CompanyAdmin/campaigns' : '/marketing/campaigns';
    bellTo([o], C, title, textOf(list.sort((a, b) => a.pct - b.pct)), { send, out, data: { link, month } });
  }
  return out;
}
