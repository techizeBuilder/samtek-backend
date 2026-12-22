// Feature 66 slice 2 (16 Dec 2026): an ads platform's daily cost becomes our campaign's spend. Feature 67 slice 2
// (19 Dec 2026): for Meta too — every function takes the platform ('google' when left out, so Google works as before).
// docs/client-features-2026-12/66-google-ads-slice2-plan.md (batch F decisions D, E, F; P and Q decided 16 Dec),
// 67-meta-ads-slice2-plan.md (decision O: Meta by Google's rules).
//   Linking:  a platform campaign (AdObject, level campaign) → one of our campaigns of a matching platform (Google: our
//             Google Ads / YouTube campaigns; Meta: our Meta campaigns). Several may share one of ours. Linking builds
//             the locked entries for EVERY stored day (P); moving the link moves them; unlinking deletes them (Q).
//   Entries:  one locked MarketingExpense "Ads Cost" per platform campaign per day (ads: platform/account/extId/date),
//             dated 12:00 India time, amount = the platform's cost before GST (F). Rewritten by each pull for its
//             window; a day at 0 or no longer returned is removed. A non-INR account makes none.
//   Refusal:  a new hand "Ads Cost" on a linked campaign, dated on or after the day a platform covers it from (E).
// Mongo is standalone: no transactions. Every step is idempotent, so a repeat (the next pull, or linking again) mends
// a half-done one.
import mongoose from 'mongoose';
import AdObject from '../../models/AdObject.js';
import AdDailyMetric from '../../models/AdDailyMetric.js';
import Campaign from '../../models/Campaign.js';
import MarketingExpense from '../../models/MarketingExpense.js';
import ApiSettings from '../../models/ApiSettings.js';
import { checkBudgetBell } from '../campaigns/alerts.js';

/** The platforms our campaigns can be linked to, and which of our campaign platforms each accepts. */
export const PLATFORMS = {
  google: { label: 'Google Ads', short: 'Google', linkable: ['Google Ads', 'YouTube'], settings: 'googleAdsReporting', accountField: 'customerId', setupPath: 'Google Ads reporting', accountWord: 'account number' },
  meta: { label: 'Meta', short: 'Meta', linkable: ['Meta'], settings: 'metaAdsReporting', accountField: 'adAccountId', setupPath: 'Meta ads reporting', accountWord: 'ad account id' },
};
export const LINKABLE_PLATFORMS = PLATFORMS.google.linkable; // feature 66 (Google's), kept for its callers
export const ADS_CATEGORY = 'Ads Cost';
const MAX_LINK = 50;
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const isId = (v) => mongoose.isValidObjectId(String(v ?? '')) && /^[0-9a-f]{24}$/i.test(String(v));
export const noonOf = (day) => new Date(`${day}T12:00:00+05:30`);
const indiaDay = (d = new Date()) => new Date(new Date(d).getTime() + 19800000).toISOString().slice(0, 10);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const dayText = (day) => `${+day.slice(8, 10)} ${MON[+day.slice(5, 7) - 1]} ${day.slice(0, 4)}`;
const inrOk = (cur) => !cur || cur === 'INR';

export class AdsError extends Error { constructor(status, message) { super(message); this.status = status; } }
const bad = (status, message) => { throw new AdsError(status, message); };
const platformOf = (p) => { const k = String(p || 'google'); if (!PLATFORMS[k]) bad(400, 'Unknown ads platform.'); return k; };

/** The company's Google reporting settings (read only; never makes the document). */
export async function googleSettings(C) {
  const d = await ApiSettings.findOne({ companyId: oid(C), perCompany: true }).select('googleAdsReporting').lean();
  return d?.googleAdsReporting || {};
}
/** A platform's reporting settings → { enabled, account, currency, accountName, lastPullTo } (read only; never the token). */
export async function adsSettings(C, platform = 'google') {
  const P = PLATFORMS[platformOf(platform)];
  const d = await ApiSettings.findOne({ companyId: oid(C), perCompany: true }).select(`${P.settings}.enabled ${P.settings}.${P.accountField} ${P.settings}.currency ${P.settings}.accountName ${P.settings}.lastPullTo`).lean();
  const s = d?.[P.settings] || {};
  return { enabled: !!s.enabled, account: s[P.accountField] || '', currency: s.currency || '', accountName: s.accountName || '', lastPullTo: s.lastPullTo || '' };
}

/** A campaign's linked platform campaigns (any account; every platform unless one is given). */
export const linksOf = (C, campaignId, platform = null) => AdObject.find({ company: oid(C), ...(platform ? { platform } : {}), level: 'campaign', linkedCampaign: oid(campaignId) })
  .select('platform account extId name status servingStatus channelType linkedAt linkedByName').lean();

/** The platforms a campaign of ours is linked to (e.g. ['meta']). */
export async function linkedPlatforms(C, campaignId) {
  return (await AdObject.distinct('platform', { company: oid(C), level: 'campaign', linkedCampaign: oid(campaignId) })).filter((p) => PLATFORMS[p]);
}
export const hasLinks = async (C, campaignId) => (await linkedPlatforms(C, campaignId)).length > 0;
/** Changing our campaign's platform to `next`: '' when fine, else why not (a linked platform doesn't take it). */
export async function platformChangeRefusal(C, campaignId, next) {
  const bad = (await linkedPlatforms(C, campaignId)).filter((p) => !PLATFORMS[p].linkable.includes(next));
  if (!bad.length) return '';
  const names = bad.map((p) => PLATFORMS[p].short).join(' and ');
  return `This campaign has linked ${names} campaigns: unlink them first (${names} campaigns button), then change the platform.`;
}

/** Deleting one of our campaigns (with no spend): its links go. */
export const clearLinksOf = (C, campaignId) => AdObject.updateMany({ company: oid(C), linkedCampaign: oid(campaignId) }, { $set: { linkedCampaign: null, linkedAt: null, linkedByName: '' } });

/**
 * Write the locked entries of a platform's linked campaigns from the stored daily figures.
 *   scope: { platform?, account?, extIds?, from?, to? } (no from/to = every stored day). Unlinked campaigns are never touched.
 * → { written, removed, touched: Map(campaignId → Set(day)) }. The budget bell runs for the touched campaigns.
 */
export async function syncSpend(C, { platform = 'google', account = null, extIds = null, from = null, to = null, now = new Date(), send = true } = {}) {
  C = oid(C);
  const PL = platformOf(platform), label = PLATFORMS[PL].label;
  const q = { company: C, platform: PL, level: 'campaign', linkedCampaign: { $ne: null } };
  if (account) q.account = account;
  if (extIds) q.extId = { $in: extIds.map(String) };
  const links = await AdObject.find(q).select('account extId name linkedCampaign').lean();
  const out = { written: 0, removed: 0, touched: new Map() };
  if (!links.length) return out;
  const byAccount = new Map();
  for (const l of links) { if (!byAccount.has(l.account)) byAccount.set(l.account, []); byAccount.get(l.account).push(l); }
  const dates = from || to ? { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) } : null;

  for (const [acc, ls] of byAccount) {
    const ids = ls.map((l) => l.extId);
    const linkOf = new Map(ls.map((l) => [l.extId, l]));
    const rows = await AdDailyMetric.find({ company: C, platform: PL, account: acc, level: 'campaign', extId: { $in: ids }, ...(dates ? { date: dates } : {}) })
      .select('extId date cost currency').lean();
    const keep = new Set();
    const ops = [];
    for (const r of rows) {
      if (!(r.cost > 0) || !inrOk(r.currency)) continue;
      const l = linkOf.get(r.extId);
      keep.add(`${r.extId}|${r.date}`);
      ops.push({ updateOne: {
        filter: { companyId: C, 'ads.platform': PL, 'ads.account': acc, 'ads.extId': r.extId, 'ads.date': r.date },
        update: { $set: { campaignId: l.linkedCampaign, category: ADS_CATEGORY, amount: Math.round(r.cost * 100) / 100, date: noonOf(r.date), notes: `${label}: ${l.name || r.extId} (before GST)` } },
        upsert: true,
      } });
      const k = String(l.linkedCampaign);
      if (!out.touched.has(k)) out.touched.set(k, new Set());
      out.touched.get(k).add(r.date);
    }
    for (let i = 0; i < ops.length; i += 1000) await MarketingExpense.bulkWrite(ops.slice(i, i + 1000), { ordered: false });
    out.written += ops.length;
    // Entries in scope with no figure any more (corrected to 0, or not returned): removed.
    const have = await MarketingExpense.find({ companyId: C, 'ads.platform': PL, 'ads.account': acc, 'ads.extId': { $in: ids }, ...(dates ? { 'ads.date': dates } : {}) })
      .select('ads').lean();
    const gone = have.filter((e) => !keep.has(`${e.ads.extId}|${e.ads.date}`)).map((e) => e._id);
    if (gone.length) out.removed += (await MarketingExpense.deleteMany({ _id: { $in: gone } })).deletedCount;
  }
  for (const [cid, days] of out.touched) await checkBudgetBell(cid, [...days].map(noonOf), { now, send });
  return out;
}

/** A platform's campaigns on the company's current account, by id → AdObject (campaign level). */
async function currentObjects(C, platform, extIds) {
  const P = PLATFORMS[platform];
  const s = await adsSettings(C, platform);
  if (!s.account) bad(400, `${P.label} reporting has no ${P.accountWord} yet (Company Settings → Integrations → ${P.setupPath}).`);
  const objs = await AdObject.find({ company: oid(C), platform, account: s.account, level: 'campaign', extId: { $in: extIds } }).lean();
  return { account: s.account, objs };
}

/** Link a platform's campaigns to one of ours. move: take ones linked to another of ours (their entries move too). */
export async function linkAds(C, user, campaignId, platform, extIds, { move = false, now = new Date(), send = true } = {}) {
  C = oid(C);
  const PL = platformOf(platform), P = PLATFORMS[PL];
  if (!isId(campaignId)) bad(400, 'Unknown campaign.');
  const c = await Campaign.findOne({ _id: campaignId, companyId: C }).select('name platform').lean();
  if (!c) bad(404, 'Campaign not found.');
  if (!P.linkable.includes(c.platform)) {
    bad(400, PL === 'google' ? `Only a Google Ads or YouTube campaign can be linked to Google (this one is ${c.platform}).` : `Only a Meta campaign can be linked to Meta (this one is ${c.platform}).`);
  }
  const ids = [...new Set((Array.isArray(extIds) ? extIds : []).map((x) => String(x ?? '').trim()).filter(Boolean))];
  if (!ids.length) bad(400, `Pick at least one ${P.short} campaign.`);
  if (ids.length > MAX_LINK || ids.some((x) => !/^\d{1,30}$/.test(x))) bad(400, `At most ${MAX_LINK} ${P.short} campaigns, by their number.`);
  const { account, objs } = await currentObjects(C, PL, ids);
  if (objs.length !== ids.length) bad(400, `Not one of this ${P.label} account's campaigns (pull the figures first, or check the ${P.accountWord}).`);
  const elsewhere = objs.filter((o) => o.linkedCampaign && String(o.linkedCampaign) !== String(c._id));
  if (elsewhere.length && !move) {
    const other = await Campaign.findById(elsewhere[0].linkedCampaign).select('name').lean();
    bad(409, `${elsewhere[0].name || elsewhere[0].extId} is linked to ${other?.name || 'another campaign'}: choose "Move here" to move it with its spend.`);
  }
  const by = String(user?.fullName || user?.username || '').slice(0, 120);
  await AdObject.updateMany({ company: C, platform: PL, account, level: 'campaign', extId: { $in: ids } }, { $set: { linkedCampaign: c._id, linkedAt: now, linkedByName: by } });
  if (elsewhere.length) {
    await MarketingExpense.updateMany({ companyId: C, 'ads.platform': PL, 'ads.account': account, 'ads.extId': { $in: elsewhere.map((o) => o.extId) } }, { $set: { campaignId: c._id } });
  }
  const r = await syncSpend(C, { platform: PL, account, extIds: ids, now, send });
  return { linked: ids.length, moved: elsewhere.length, entries: r.written };
}

/** Unlink one platform campaign from ours: its locked entries are deleted (Q). */
export async function unlinkAds(C, campaignId, platform, extId) {
  C = oid(C);
  const PL = platformOf(platform), P = PLATFORMS[PL];
  if (!isId(campaignId) || !/^\d{1,30}$/.test(String(extId ?? ''))) bad(400, 'Unknown link.');
  const o = await AdObject.findOne({ company: C, platform: PL, level: 'campaign', extId: String(extId), linkedCampaign: oid(campaignId) }).select('account extId').lean();
  if (!o) bad(404, `This ${P.short} campaign is not linked to this campaign.`);
  const del = await MarketingExpense.deleteMany({ companyId: C, 'ads.platform': PL, 'ads.account': o.account, 'ads.extId': o.extId });
  await AdObject.updateOne({ _id: o._id }, { $set: { linkedCampaign: null, linkedAt: null, linkedByName: '' } });
  return { removed: del.deletedCount };
}

/** Feature 66's names (Google), kept for their callers. */
export const linkGoogle = (C, user, campaignId, extIds, opts) => linkAds(C, user, campaignId, 'google', extIds, opts);
export const unlinkGoogle = (C, campaignId, extId) => unlinkAds(C, campaignId, 'google', extId);

/** The day a platform covers a campaign from (each linked platform's earliest stored day, else the day linked). → { day, platforms } or null. */
async function coverage(C, campaignId) {
  if (!campaignId || !isId(campaignId)) return null;
  const links = await linksOf(C, campaignId);
  if (!links.length) return null;
  let first = null;
  const platforms = new Set();
  for (const l of links) {
    const r = await AdDailyMetric.findOne({ company: oid(C), platform: l.platform, account: l.account, level: 'campaign', extId: l.extId }).sort({ date: 1 }).select('date').lean();
    const d = r?.date || (l.linkedAt ? indiaDay(l.linkedAt) : null);
    if (!d) continue;
    platforms.add(l.platform);
    if (!first || d < first) first = d;
  }
  return first ? { day: first, platforms: [...platforms] } : null;
}
/** The day the platforms cover a campaign from. null = no link. */
export async function coveredFrom(C, campaignId) { return (await coverage(C, campaignId))?.day || null; }

/** Throws (400) when a hand "Ads Cost" on this campaign falls on a day a linked platform covers. */
export async function refuseHandAdsCost(C, campaignId, category, dates = []) {
  if (category !== ADS_CATEGORY || !campaignId) return;
  const cov = await coverage(C, campaignId);
  if (!cov) return;
  if (dates.some((d) => indiaDay(d) >= cov.day)) {
    const who = cov.platforms.map((p) => PLATFORMS[p]?.label || p).join(' and ');
    bad(400, `${who} ${cov.platforms.length > 1 ? 'bring' : 'brings'} this campaign's ad cost from ${dayText(cov.day)}. Other costs (agency fee, design, video) go under their own category.`);
  }
}
