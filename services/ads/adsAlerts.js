// Feature 66 slice 3 (19 Dec 2026): Google Ads alerts (batch F decision I) and the open problems for the Marketing
// Dashboard. docs/client-features-2026-12/66-google-ads-slice3-plan.md, 66-67-batch-f-ads-api-logic.md.
//   Only Google campaigns LINKED to one of ours (and the ads under them), on the company's current account.
//   1. Status out of step: our campaign Live while Google's isn't running, or ours Paused / Ended while Google's runs.
//      Once per change (AdObject.alerts.stepKey = the state pair that rang; '' when back in step).
//   2. An ad disapproved / limited by Google's policy. Once per change (alerts.approvalBelled; '' when approved again).
//   3. Delivery dropped: yesterday's impressions under adsDropPct % of the 7 days before's average, only when that
//      average is at least adsDropMinImpressions. Once per campaign per day (alerts.dropDay). Not on "Pull now".
//   Bells: the Marketing Heads (the Company Admins when there is none) + the campaign's owner (feature 53).
//   The thresholds: the Company Admin's lead rules card. Read only: nothing in Google is ever changed.
import mongoose from 'mongoose';
import AdObject from '../../models/AdObject.js';
import AdDailyMetric from '../../models/AdDailyMetric.js';
import Campaign from '../../models/Campaign.js';
import { statusOf } from '../../routes/campaign.routes.js';
import { bellTo, marketingHeads, ownerIds } from '../campaigns/alerts.js';
import { disciplineContext } from '../leads/leadDiscipline.js';

const PLATFORM = 'google';
const DAY = 86400000;
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const shortDay = (day) => `${+day.slice(8, 10)} ${MON[+day.slice(5, 7) - 1]}`;
const n0 = (n) => Math.round(n).toLocaleString('en-IN');
export const BAD_APPROVAL = ['DISAPPROVED', 'APPROVED_LIMITED'];

/** Is this Google campaign running (enabled and still serving)? */
export const googleOn = (o) => o?.status === 'ENABLED' && !['ENDED', 'SUSPENDED'].includes(o?.servingStatus || '');
/** Google's state in words. */
export const googleWord = (o) => (googleOn(o) ? 'running' : o?.status === 'REMOVED' ? 'removed' : o?.status === 'PAUSED' ? 'paused'
  : o?.servingStatus === 'ENDED' ? 'ended' : o?.servingStatus === 'SUSPENDED' ? 'suspended' : 'not running');
/** Our state × Google's → '' (in step), 'offInGoogle' (ours Live, Google's not) or 'onInGoogle' (ours Paused / Ended, Google's running). */
export function stepProblem(erp, o) {
  const on = googleOn(o);
  if (erp === 'Live' && !on) return 'offInGoogle';
  if ((erp === 'Paused' || erp === 'Ended') && on) return 'onInGoogle';
  return '';
}

async function linkedOf(C, account) {
  const links = await AdObject.find({ company: C, platform: PLATFORM, account, level: 'campaign', linkedCampaign: { $ne: null } })
    .select('extId name status servingStatus linkedCampaign alerts').lean();
  const ids = [...new Set(links.map((l) => String(l.linkedCampaign)))].map(oid);
  const camps = new Map((ids.length ? await Campaign.find({ _id: { $in: ids }, companyId: C }).select('name startDate endDate paused owner createdBy').lean() : [])
    .map((c) => [String(c._id), c]));
  return { links: links.filter((l) => camps.has(String(l.linkedCampaign))), camps };
}

/**
 * The checks after a pull. account = the current account; day = the pull's last day (yesterday).
 * onlyStatus: "Pull now" (a part-day): statuses and approvals only, no delivery drop. → out (the bells).
 */
export async function runAdsAlerts(companyId, { account, day = '', now = new Date(), send = true, out = [], onlyStatus = false, settings = null } = {}) {
  const C = oid(companyId);
  if (!account) return out;
  const { links, camps } = await linkedOf(C, account);
  if (!links.length) return out;
  const heads = await marketingHeads(C);
  const ring = async (c, title, message, data = {}) => bellTo([...heads, ...await ownerIds(c)], C, title, message, { send, out, data: { campaignId: String(c._id), ...data } });

  // 1. Status out of step (once per change).
  for (const l of links) {
    const c = camps.get(String(l.linkedCampaign));
    const erp = statusOf(c, now);
    const kind = stepProblem(erp, l);
    const key = kind ? `${erp}|${l.status || ''}|${l.servingStatus || ''}` : '';
    if ((l.alerts?.stepKey || '') === key) continue;
    await AdObject.updateOne({ _id: l._id }, { $set: { 'alerts.stepKey': key } });
    if (!kind) continue;
    const g = l.name || `Google campaign ${l.extId}`;
    await ring(c, 'Google Ads campaign out of step', kind === 'offInGoogle'
      ? `${g} is ${googleWord(l)} in Google Ads while ${c.name} runs in the ERP.`
      : `${g} is still running in Google Ads (spending) while ${c.name} is ${erp.toLowerCase()} in the ERP.`, { googleCampaign: l.extId });
  }

  // 2. Ads disapproved / limited (once per change).
  const byExt = new Map(links.map((l) => [l.extId, l]));
  const ads = await AdObject.find({ company: C, platform: PLATFORM, account, level: 'ad', campaignExtId: { $in: [...byExt.keys()] } })
    .select('extId campaignExtId name approval status alerts').lean();
  for (const a of ads) {
    const badNow = BAD_APPROVAL.includes(a.approval) && a.status !== 'REMOVED' ? a.approval : '';
    if ((a.alerts?.approvalBelled || '') === badNow) continue;
    await AdObject.updateOne({ _id: a._id }, { $set: { 'alerts.approvalBelled': badNow } });
    if (!badNow) continue;
    const l = byExt.get(a.campaignExtId), c = camps.get(String(l.linkedCampaign));
    const adName = a.name || `ad ${String(a.extId).split('~')[1] || a.extId}`;
    await ring(c, badNow === 'DISAPPROVED' ? 'Google Ads ad disapproved' : 'Google Ads ad limited',
      `An ad in ${c.name} ${badNow === 'DISAPPROVED' ? 'was disapproved' : 'is limited'} by Google (${adName}, Google campaign ${l.name || l.extId}).`, { googleAd: a.extId });
  }

  // 3. Delivery dropped (once per campaign per day; not on "Pull now").
  if (onlyStatus || !day) return out;
  const s = settings || (await disciplineContext(C)).settings;
  const pct = s.adsDropPct || 50, min = s.adsDropMinImpressions || 100;
  const rows = await AdDailyMetric.find({ company: C, platform: PLATFORM, account, level: 'campaign', extId: { $in: links.map((l) => l.extId) }, date: { $gte: addDays(day, -7), $lte: day } })
    .select('extId date impressions').lean();
  const by = new Map();
  for (const r of rows) { if (!by.has(r.extId)) by.set(r.extId, new Map()); by.get(r.extId).set(r.date, r.impressions || 0); }
  for (const l of links) {
    if (!googleOn(l) || l.alerts?.dropDay === day) continue;
    const m = by.get(l.extId) || new Map();
    let sum = 0;
    for (let i = 1; i <= 7; i++) sum += m.get(addDays(day, -i)) || 0;
    const avg = sum / 7, y = m.get(day) || 0;
    if (avg < min || y >= (avg * pct) / 100) continue;
    await AdObject.updateOne({ _id: l._id }, { $set: { 'alerts.dropDay': day } });
    const c = camps.get(String(l.linkedCampaign));
    await ring(c, 'Google Ads delivery dropped',
      `${l.name || `Google campaign ${l.extId}`} (${c.name}): ${n0(y)} impressions on ${shortDay(day)}, ${Math.round((y / avg) * 100)}% of the ${n0(avg)} a day of the week before.`,
      { googleCampaign: l.extId, day });
  }
  return out;
}

/** The problems still open (as the last checks left them), for the Marketing Dashboard: [{ kind, tone, text, link }]. */
export async function openProblems(companyId, account, day = '', now = new Date()) {
  const C = oid(companyId);
  if (!account) return [];
  const { links, camps } = await linkedOf(C, account);
  if (!links.length) return [];
  const lines = [];
  for (const l of links) {
    const c = camps.get(String(l.linkedCampaign)), g = l.name || `Google campaign ${l.extId}`;
    const kind = l.alerts?.stepKey ? stepProblem(statusOf(c, now), l) : '';
    if (kind) lines.push({ kind: 'googleStep', tone: 'red', link: 'campaigns', text: kind === 'offInGoogle' ? `${g} is ${googleWord(l)} in Google Ads while ${c.name} runs in the ERP.` : `${g} is still running in Google Ads while ${c.name} is ${statusOf(c, now).toLowerCase()} in the ERP.` });
    if (day && l.alerts?.dropDay === day) lines.push({ kind: 'googleDrop', tone: 'amber', link: 'campaigns', text: `${g} (${c.name}): Google Ads delivery dropped on ${shortDay(day)}.` });
  }
  const byExt = new Map(links.map((l) => [l.extId, l]));
  const bad = await AdObject.aggregate([
    { $match: { company: C, platform: PLATFORM, account, level: 'ad', campaignExtId: { $in: [...byExt.keys()] }, 'alerts.approvalBelled': { $in: BAD_APPROVAL } } },
    { $group: { _id: { c: '$campaignExtId', a: '$alerts.approvalBelled' }, n: { $sum: 1 } } },
  ]);
  for (const r of bad) {
    const l = byExt.get(r._id.c), c = camps.get(String(l.linkedCampaign));
    lines.push({ kind: 'googleAd', tone: r._id.a === 'DISAPPROVED' ? 'red' : 'amber', link: 'campaigns',
      text: `${r.n} ad${r.n === 1 ? '' : 's'} in ${c.name} ${r._id.a === 'DISAPPROVED' ? (r.n === 1 ? 'is disapproved' : 'are disapproved') : (r.n === 1 ? 'is limited' : 'are limited')} by Google.` });
  }
  return lines;
}
