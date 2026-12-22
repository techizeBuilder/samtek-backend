// Feature 47 slice 3 (9 Dec 2026): which campaign a lead belongs to (decision C).
//   A campaign FITS a lead when: the lead's source is the campaign's source (case and spaces ignored), the lead was
//   created within the campaign's dates, and — if the campaign lists ad ids — the lead carries one of them
//   (lead.adRef: Google Ads campaign id / name, Facebook form id / ad id).
//   chooseCampaign: exactly one fitting campaign WITH ad ids → it (two → none); else exactly one fitting campaign
//   WITHOUT ad ids → it (two → none). "None" leaves the lead in "No campaign", to be picked by hand.
//   A campaign picked by hand (campaignBy 'hand') is never changed here.
// Not importing models/Lead.js: Lead's save hook imports this file (pickCampaign), so Lead is reached lazily.
import mongoose from 'mongoose';
import Campaign from '../../models/Campaign.js';
import { sourceKey } from '../salesFunnel/clean.js';
import { sourceKeysOf } from './sources.js'; // 21 Dec 2026: one or more sources

const idStr = (v) => (v == null ? '' : String(v).trim().toLowerCase());
const leadAdIds = (lead) => {
  const a = lead?.adRef || {};
  return [a.campaignId, a.campaignName, a.formId, a.adId].map(idStr).filter(Boolean);
};

/** Does the campaign fit the lead? → 'ad' (fits by an ad id), 'source' (fits by source only) or null. Pure. */
export function fits(campaign, lead) {
  if (!campaign || !lead) return null;
  if (!sourceKey(lead.source) || !sourceKeysOf(campaign).has(sourceKey(lead.source))) return null; // any of its sources
  const at = new Date(lead.createdAt || Date.now()).getTime();
  if (at < new Date(campaign.startDate).getTime()) return null;
  if (campaign.endDate && at > new Date(campaign.endDate).getTime()) return null;
  const want = (campaign.match?.adIds || []).map(idStr).filter(Boolean);
  if (!want.length) return 'source';
  const have = new Set(leadAdIds(lead));
  return want.some((w) => have.has(w)) ? 'ad' : null;
}

/** The one campaign for the lead, or null (none fits, or two fit equally). Pure. */
export function chooseCampaign(campaigns, lead) {
  const byAd = [], bySource = [];
  for (const c of campaigns || []) {
    const how = fits(c, lead);
    if (how === 'ad') byAd.push(c); else if (how === 'source') bySource.push(c);
  }
  if (byAd.length) return byAd.length === 1 ? byAd[0] : null;
  return bySource.length === 1 ? bySource[0] : null;
}

// The company's campaigns, kept 60 seconds (a new lead must not cost a query each when many arrive together).
const cache = new Map();
const TTL = 60 * 1000;
export function clearCampaignCache(companyId = null) { if (companyId) cache.delete(String(companyId)); else cache.clear(); }
async function campaignsOf(companyId) {
  const k = String(companyId);
  const hit = cache.get(k);
  if (hit && Date.now() - hit.at < TTL) return hit.list;
  const list = await Campaign.find({ companyId }).select('match startDate endDate').lean();
  cache.set(k, { at: Date.now(), list });
  return list;
}

/** For a new lead (Lead's save hook): set its campaign when one fits. Never throws (a lead must always save). */
export async function pickCampaign(lead) {
  try {
    if (!lead?.companyId || lead.campaignId) return;
    const c = chooseCampaign(await campaignsOf(lead.companyId), lead);
    if (c) { lead.campaignId = c._id; lead.campaignBy = 'auto'; lead.campaignAt = new Date(); }
  } catch (e) {
    console.error('[campaigns] could not pick a campaign for a new lead:', e.message);
  }
}

/**
 * "Link past leads" on a campaign: its automatic links are cleared, then every lead within its dates with its
 * source and no campaign is checked against ALL the company's campaigns; those that choose this one are linked.
 * Hand links are never touched. → { linked, ambiguous } (ambiguous: fit this campaign, but another fits equally).
 */
export async function linkPastLeads(campaign, now = new Date()) {
  const Lead = mongoose.model('Lead');
  const companyId = campaign.companyId;
  await Lead.updateMany({ companyId, campaignId: campaign._id, campaignBy: 'auto' }, { $unset: { campaignId: '', campaignBy: '', campaignAt: '' } });
  const range = { $gte: new Date(campaign.startDate), $lte: campaign.endDate ? new Date(campaign.endDate) : now };
  const want = sourceKeysOf(campaign);
  const rawSources = (await Lead.distinct('source', { companyId, createdAt: range })).filter((s) => want.has(sourceKey(s)));
  if (!rawSources.length) return { linked: 0, ambiguous: 0 };
  // No campaign, and not cleared by hand (campaignBy 'hand' with no campaign stays as the head left it).
  const candidates = await Lead.find({ companyId, createdAt: range, source: { $in: rawSources }, campaignId: null, campaignBy: { $ne: 'hand' } })
    .select('_id createdAt source adRef').lean();
  const all = await Campaign.find({ companyId }).select('match startDate endDate').lean();
  const mine = [];
  let ambiguous = 0;
  for (const l of candidates) {
    if (!fits(campaign, l)) continue;
    const c = chooseCampaign(all, l);
    if (c && String(c._id) === String(campaign._id)) mine.push(l._id); else if (!c) ambiguous++;
  }
  let linked = 0;
  for (let i = 0; i < mine.length; i += 5000) {
    const r = await Lead.updateMany({ _id: { $in: mine.slice(i, i + 5000) }, campaignId: null }, { $set: { campaignId: campaign._id, campaignBy: 'auto', campaignAt: now } });
    linked += r.modifiedCount;
  }
  return { linked, ambiguous };
}
