// Feature 66 slice 3 (19 Dec 2026): ads alerts (batch F decision I) and the open problems for the Marketing Dashboard.
// Feature 67 slice 2 (19 Dec 2026): Meta too (decision O) — every function takes the platform ('google' by default).
// docs/client-features-2026-12/66-google-ads-slice3-plan.md, 67-meta-ads-slice2-plan.md, 66-67-batch-f-ads-api-logic.md.
//   Only platform campaigns LINKED to one of ours (and the ads under them), on the company's current account.
//   1. Status out of step: our campaign Live while the platform's isn't running, or ours Paused / Ended while the
//      platform's runs. Once per change (AdObject.alerts.stepKey = the state pair that rang; '' when back in step).
//   2. An ad refused / restricted: Google DISAPPROVED / APPROVED_LIMITED; Meta DISAPPROVED / WITH_ISSUES. Once per change
//      (alerts.approvalBelled; '' when fine again).
//   3. Delivery dropped: yesterday's impressions under adsDropPct % of the 7 days before's average, only when that
//      average is at least adsDropMinImpressions. Once per campaign per day (alerts.dropDay). Not on "Pull now".
//   Bells: the Marketing Heads (the Company Admins when there is none) + the campaign's owner (feature 53).
//   The thresholds: the Company Admin's lead rules card (one setting for both platforms). Read only.
import mongoose from 'mongoose';
import AdObject from '../../models/AdObject.js';
import AdDailyMetric from '../../models/AdDailyMetric.js';
import Campaign from '../../models/Campaign.js';
import { statusOf } from '../../routes/campaign.routes.js';
import { bellTo, marketingHeads, ownerIds } from '../campaigns/alerts.js';
import { disciplineContext } from '../leads/leadDiscipline.js';

const DAY = 86400000;
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const shortDay = (day) => `${+day.slice(8, 10)} ${MON[+day.slice(5, 7) - 1]}`;
const n0 = (n) => Math.round(n).toLocaleString('en-IN');

// Each platform's words. bad: the approval values that ring → [title end, message verb, attention verb (1 / many)].
const P = {
  google: {
    label: 'Google Ads', short: 'Google',
    bad: { DISAPPROVED: ['ad disapproved', 'was disapproved', 'is disapproved', 'are disapproved'], APPROVED_LIMITED: ['ad limited', 'is limited', 'is limited', 'are limited'] },
  },
  meta: {
    label: 'Meta', short: 'Meta',
    bad: { DISAPPROVED: ['ad disapproved', 'was disapproved', 'is disapproved', 'are disapproved'], WITH_ISSUES: ['ad with issues', 'has issues', 'has issues', 'have issues'] },
  },
};
export const BAD_APPROVAL = P.google.bad ? Object.keys(P.google.bad) : []; // feature 66's export (Google's)
const words = (platform) => P[platform] || P.google;

/** Is this platform campaign running? Google: ENABLED and still serving. Meta: ACTIVE and its effective status not stopped. */
export function isOn(platform, o) {
  if (platform === 'meta') return o?.status === 'ACTIVE' && !['PAUSED', 'CAMPAIGN_PAUSED', 'DELETED', 'ARCHIVED'].includes(o?.servingStatus || '');
  return o?.status === 'ENABLED' && !['ENDED', 'SUSPENDED'].includes(o?.servingStatus || '');
}
export const googleOn = (o) => isOn('google', o);
/** The platform's state in words. */
export function stateWord(platform, o) {
  if (isOn(platform, o)) return 'running';
  if (platform === 'meta') {
    const s = o?.servingStatus || o?.status || '';
    return s === 'DELETED' || o?.status === 'DELETED' ? 'deleted' : s === 'ARCHIVED' || o?.status === 'ARCHIVED' ? 'archived' : /PAUSED/.test(s) || o?.status === 'PAUSED' ? 'paused' : 'not running';
  }
  return o?.status === 'REMOVED' ? 'removed' : o?.status === 'PAUSED' ? 'paused'
    : o?.servingStatus === 'ENDED' ? 'ended' : o?.servingStatus === 'SUSPENDED' ? 'suspended' : 'not running';
}
export const googleWord = (o) => stateWord('google', o);
/** Our state × the platform's → '' (in step), 'offInPlatform' (ours Live, theirs not) or 'onInPlatform' (ours Paused / Ended, theirs running). */
export function stepProblem(erp, o, platform = 'google') {
  const on = isOn(platform, o);
  if (erp === 'Live' && !on) return 'offInGoogle';
  if ((erp === 'Paused' || erp === 'Ended') && on) return 'onInGoogle';
  return '';
}
const removedAd = (platform, a) => (platform === 'meta' ? ['DELETED', 'ARCHIVED'].includes(a.status) : a.status === 'REMOVED');
const adName = (platform, a) => a.name || `ad ${platform === 'google' ? String(a.extId).split('~')[1] || a.extId : a.extId}`;

async function linkedOf(C, platform, account) {
  const links = await AdObject.find({ company: C, platform, account, level: 'campaign', linkedCampaign: { $ne: null } })
    .select('extId name status servingStatus linkedCampaign alerts').lean();
  const ids = [...new Set(links.map((l) => String(l.linkedCampaign)))].map(oid);
  const camps = new Map((ids.length ? await Campaign.find({ _id: { $in: ids }, companyId: C }).select('name startDate endDate paused owner createdBy').lean() : [])
    .map((c) => [String(c._id), c]));
  return { links: links.filter((l) => camps.has(String(l.linkedCampaign))), camps };
}
const stepText = (platform, kind, l, c, erp) => {
  const w = words(platform), g = l.name || `${w.short} campaign ${l.extId}`;
  return kind === 'offInGoogle'
    ? `${g} is ${stateWord(platform, l)} in ${w.label} while ${c.name} runs in the ERP.`
    : `${g} is still running in ${w.label} (spending) while ${c.name} is ${erp.toLowerCase()} in the ERP.`;
};

/**
 * The checks after a pull. platform: 'google' | 'meta'; account = the current account; day = the pull's last day.
 * onlyStatus: "Pull now" (a part-day): statuses and ads only, no delivery drop. → out (the bells).
 */
export async function runAdsAlerts(companyId, { platform = 'google', account, day = '', now = new Date(), send = true, out = [], onlyStatus = false, settings = null } = {}) {
  const C = oid(companyId), w = words(platform);
  if (!account) return out;
  const { links, camps } = await linkedOf(C, platform, account);
  if (!links.length) return out;
  const heads = await marketingHeads(C);
  const ring = async (c, title, message, data = {}) => bellTo([...heads, ...await ownerIds(c)], C, title, message, { send, out, data: { campaignId: String(c._id), platform, ...data } });

  // 1. Status out of step (once per change).
  for (const l of links) {
    const c = camps.get(String(l.linkedCampaign));
    const erp = statusOf(c, now);
    const kind = stepProblem(erp, l, platform);
    const key = kind ? `${erp}|${l.status || ''}|${l.servingStatus || ''}` : '';
    if ((l.alerts?.stepKey || '') === key) continue;
    await AdObject.updateOne({ _id: l._id }, { $set: { 'alerts.stepKey': key } });
    if (!kind) continue;
    await ring(c, `${w.label} campaign out of step`, stepText(platform, kind, l, c, erp), { [platform === 'google' ? 'googleCampaign' : 'platformCampaign']: l.extId });
  }

  // 2. Ads refused / restricted (once per change).
  const byExt = new Map(links.map((l) => [l.extId, l]));
  const ads = await AdObject.find({ company: C, platform, account, level: 'ad', campaignExtId: { $in: [...byExt.keys()] } })
    .select('extId campaignExtId name approval status alerts').lean();
  for (const a of ads) {
    const badNow = w.bad[a.approval] && !removedAd(platform, a) ? a.approval : '';
    if ((a.alerts?.approvalBelled || '') === badNow) continue;
    await AdObject.updateOne({ _id: a._id }, { $set: { 'alerts.approvalBelled': badNow } });
    if (!badNow) continue;
    const l = byExt.get(a.campaignExtId), c = camps.get(String(l.linkedCampaign));
    const [titleEnd, verb] = w.bad[badNow];
    await ring(c, `${w.label} ${titleEnd}`,
      `An ad in ${c.name} ${verb} by ${w.short} (${adName(platform, a)}, ${w.short} campaign ${l.name || l.extId}).`, { [platform === 'google' ? 'googleAd' : 'platformAd']: a.extId });
  }

  // 3. Delivery dropped (once per campaign per day; not on "Pull now").
  if (onlyStatus || !day) return out;
  const s = settings || (await disciplineContext(C)).settings;
  const pct = s.adsDropPct || 50, min = s.adsDropMinImpressions || 100;
  const rows = await AdDailyMetric.find({ company: C, platform, account, level: 'campaign', extId: { $in: links.map((l) => l.extId) }, date: { $gte: addDays(day, -7), $lte: day } })
    .select('extId date impressions').lean();
  const by = new Map();
  for (const r of rows) { if (!by.has(r.extId)) by.set(r.extId, new Map()); by.get(r.extId).set(r.date, r.impressions || 0); }
  for (const l of links) {
    if (!isOn(platform, l) || l.alerts?.dropDay === day) continue;
    const m = by.get(l.extId) || new Map();
    let sum = 0;
    for (let i = 1; i <= 7; i++) sum += m.get(addDays(day, -i)) || 0;
    const avg = sum / 7, y = m.get(day) || 0;
    if (avg < min || y >= (avg * pct) / 100) continue;
    await AdObject.updateOne({ _id: l._id }, { $set: { 'alerts.dropDay': day } });
    const c = camps.get(String(l.linkedCampaign));
    await ring(c, `${w.label} delivery dropped`,
      `${l.name || `${w.short} campaign ${l.extId}`} (${c.name}): ${n0(y)} impressions on ${shortDay(day)}, ${Math.round((y / avg) * 100)}% of the ${n0(avg)} a day of the week before.`,
      { [platform === 'google' ? 'googleCampaign' : 'platformCampaign']: l.extId, day });
  }
  return out;
}

/** The problems still open (as the last checks left them), for the Marketing Dashboard: [{ kind, tone, text, link }]. */
export async function openProblems(companyId, account, day = '', now = new Date(), platform = 'google') {
  const C = oid(companyId), w = words(platform);
  if (!account) return [];
  const { links, camps } = await linkedOf(C, platform, account);
  if (!links.length) return [];
  const lines = [];
  for (const l of links) {
    const c = camps.get(String(l.linkedCampaign)), g = l.name || `${w.short} campaign ${l.extId}`;
    const kind = l.alerts?.stepKey ? stepProblem(statusOf(c, now), l, platform) : '';
    if (kind) lines.push({ kind: platform === 'google' ? 'googleStep' : `${platform}Step`, tone: 'red', link: 'campaigns', text: stepText(platform, kind, l, c, statusOf(c, now)).replace(' (spending)', '') });
    if (day && l.alerts?.dropDay === day) lines.push({ kind: platform === 'google' ? 'googleDrop' : `${platform}Drop`, tone: 'amber', link: 'campaigns', text: `${g} (${c.name}): ${w.label} delivery dropped on ${shortDay(day)}.` });
  }
  const byExt = new Map(links.map((l) => [l.extId, l]));
  const badAds = await AdObject.aggregate([
    { $match: { company: C, platform, account, level: 'ad', campaignExtId: { $in: [...byExt.keys()] }, 'alerts.approvalBelled': { $in: Object.keys(w.bad) } } },
    { $group: { _id: { c: '$campaignExtId', a: '$alerts.approvalBelled' }, n: { $sum: 1 } } },
  ]);
  for (const r of badAds) {
    const l = byExt.get(r._id.c), c = camps.get(String(l.linkedCampaign));
    const [, , one, many] = w.bad[r._id.a];
    lines.push({ kind: platform === 'google' ? 'googleAd' : `${platform}Ad`, tone: r._id.a === 'DISAPPROVED' ? 'red' : 'amber', link: 'campaigns',
      text: `${r.n} ad${r.n === 1 ? '' : 's'} in ${c.name} ${r.n === 1 ? one : many} by ${w.short}.` });
  }
  return lines;
}
