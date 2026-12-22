// Feature 66 slice 2 (16 Dec 2026): what people see of the Google figures. docs/client-features-2026-12/66-google-ads-slice2-plan.md
//   adsByCampaign       the Campaigns table's Google columns (per linked campaign, for the period)
//   googleCampaignsFor  the link dialog (the account's Google campaigns, the suggested one, who each is linked to)
//   campaignDaily       a campaign's day-by-day view, its ad groups and ads
//   notLinked           Google campaigns with cost in the period and no link (no spend goes missing)
//   adsOverview         the Ads tab (the client guide's cards, daily spend vs leads, by platform, campaign table)
//   reconciliation      a month: Google's cost, the locked entries, possible double hand entries, agency bills,
//                       Google's conversions next to our leads (decisions G, H). No bell.
// Google's figures are before GST (decision F). Every query is bounded by the company and a period / day window.
import mongoose from 'mongoose';
import AdObject from '../../models/AdObject.js';
import AdDailyMetric from '../../models/AdDailyMetric.js';
import Campaign from '../../models/Campaign.js';
import Lead from '../../models/Lead.js';
import MarketingExpense, { COUNTED } from '../../models/MarketingExpense.js';
import MarketingAgency from '../../models/MarketingAgency.js';
import { funnelReport } from '../salesFunnel/funnel.js';
import { funnelRange } from '../salesFunnel/ranges.js';
import { googleSettings, adsSettings, PLATFORMS, AdsError, ADS_CATEGORY, LINKABLE_PLATFORMS } from './adsSpend.js';
// Feature 67 slice 2 (19 Dec 2026): Meta too — the link dialog's list per platform, "on" per platform, the reconciliation
// per platform (docs/client-features-2026-12/67-meta-ads-slice2-plan.md). Google's answers keep their shape.

const TZ = 'Asia/Kolkata';
const DAY = 86400000;
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const r2 = (n) => Math.round((n || 0) * 100) / 100;
const per = (a, b) => (b ? r2(a / b) : null);
const pct = (a, b) => (b ? r2((a / b) * 100) : null);
export const indiaDay = (d = new Date()) => new Date(new Date(d).getTime() + 19800000).toISOString().slice(0, 10);
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const dayStart = (day) => new Date(`${day}T00:00:00+05:30`);
const isId = (v) => /^[0-9a-f]{24}$/i.test(String(v ?? ''));
const PLATFORM_NAME = { google: 'Google Ads', meta: 'Meta' };
const ZERO = () => ({ cost: 0, impressions: 0, clicks: 0, conversions: 0, conversionValue: 0 });
const SUMS = { cost: { $sum: '$cost' }, impressions: { $sum: '$impressions' }, clicks: { $sum: '$clicks' }, conversions: { $sum: '$conversions' }, conversionValue: { $sum: '$conversionValue' } };
const add = (a, b) => { for (const k of Object.keys(SUMS)) a[k] += b[k] || 0; return a; };
const tidy = (f) => ({ cost: r2(f.cost), impressions: f.impressions, clicks: f.clicks, conversions: r2(f.conversions), conversionValue: r2(f.conversionValue), ctr: pct(f.clicks, f.impressions), cpc: per(f.cost, f.clicks) });

/** The company's linked platform campaigns (campaign level). filter: { campaign?, platform? } */
async function allLinks(C, { campaign = null, platform = null } = {}) {
  const q = { company: oid(C), level: 'campaign', linkedCampaign: campaign ? oid(campaign) : { $ne: null } };
  if (platform) q.platform = platform;
  return AdObject.find(q).select('platform account extId name status servingStatus channelType linkedCampaign').lean();
}
/** $or of { platform, account, extId ∈ … } for the links (one per platform + account). */
function linkMatch(links) {
  const g = new Map();
  for (const l of links) { const k = `${l.platform}|${l.account}`; if (!g.has(k)) g.set(k, { platform: l.platform, account: l.account, extId: { $in: [] } }); g.get(k).extId.$in.push(l.extId); }
  return [...g.values()];
}
const keyOf = (r) => `${r.platform}|${r.account}|${r.extId}`;

/** Per linked campaign of ours, the platform figures summed over the days (YYYY-MM-DD, both included). */
async function figuresByLink(C, links, fromDay, toDay, { byDate = false } = {}) {
  if (!links.length) return [];
  return AdDailyMetric.aggregate([
    { $match: { company: oid(C), level: 'campaign', date: { $gte: fromDay, $lte: toDay }, $or: linkMatch(links) } },
    { $group: { _id: { platform: '$platform', account: '$account', extId: '$extId', ...(byDate ? { date: '$date' } : {}) }, ...SUMS } },
  ]);
}

/** The Campaigns table's Google columns. → { on, byCampaign: { id: { linked, cost, impressions, clicks, conversions, ctr, cpc } } } */
export async function adsByCampaign(C, start, end) {
  const [s, m, links] = await Promise.all([googleSettings(C), adsSettings(C, 'meta'), allLinks(C)]);
  const by = new Map();
  for (const l of links) {
    const k = String(l.linkedCampaign);
    if (!by.has(k)) by.set(k, { linked: 0, linkedBy: { google: 0, meta: 0 }, f: ZERO() });
    by.get(k).linked += 1; by.get(k).linkedBy[l.platform] = (by.get(k).linkedBy[l.platform] || 0) + 1;
  }
  const linkOf = new Map(links.map((l) => [keyOf(l), l]));
  for (const r of await figuresByLink(C, links, indiaDay(start), indiaDay(end))) {
    const l = linkOf.get(keyOf(r._id));
    if (l) add(by.get(String(l.linkedCampaign)).f, r);
  }
  return { on: !!s.enabled || m.enabled, onBy: { google: !!s.enabled, meta: m.enabled }, byCampaign: Object.fromEntries([...by].map(([k, v]) => [k, { linked: v.linked, linkedBy: v.linkedBy, ...tidy(v.f) }])) };
}

/** The link dialog: the current account's Google campaigns (not removed, or linked), with the last 30 days' cost. */
export async function adsCampaignsFor(C, campaignId, { platform = 'google', now = new Date() } = {}) {
  C = oid(C);
  if (!PLATFORMS[platform]) throw new AdsError(400, 'Unknown ads platform.');
  if (!isId(campaignId)) throw new AdsError(400, 'Unknown campaign.');
  const c = await Campaign.findOne({ _id: campaignId, companyId: C }).select('name platform match').lean();
  if (!c) throw new AdsError(404, 'Campaign not found.');
  const s = await adsSettings(C, platform);
  const account = s.account || '';
  const gone = platform === 'meta' ? ['DELETED', 'ARCHIVED'] : ['REMOVED'];
  const objs = account ? await AdObject.find({ company: C, platform, account, level: 'campaign', $or: [{ status: { $nin: gone } }, { linkedCampaign: { $ne: null } }] })
    .select('account extId name status servingStatus channelType linkedCampaign').sort({ name: 1 }).limit(300).lean() : [];
  const other = await AdObject.find({ company: C, platform, level: 'campaign', linkedCampaign: c._id, account: { $ne: account } }).select('account extId name status linkedCampaign').lean();
  const today = indiaDay(now);
  const cost = account && objs.length ? await AdDailyMetric.aggregate([
    { $match: { company: C, platform, account, level: 'campaign', date: { $gte: addDays(today, -30), $lte: addDays(today, -1) }, extId: { $in: objs.map((o) => o.extId) } } },
    { $group: { _id: '$extId', cost: { $sum: '$cost' } } },
  ]) : [];
  const costOf = new Map(cost.map((r) => [r._id, r2(r.cost)]));
  const linkedIds = [...new Set([...objs, ...other].map((o) => o.linkedCampaign).filter(Boolean).map(String))];
  const names = new Map((linkedIds.length ? await Campaign.find({ _id: { $in: linkedIds } }).select('name').lean() : []).map((x) => [String(x._id), x.name]));
  const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const mine = norm(c.name);
  const hints = new Set((c.match?.adIds || []).map(norm));
  const view = (o) => {
    const n = norm(o.name);
    const linkedTo = o.linkedCampaign ? String(o.linkedCampaign) : '';
    return {
      extId: o.extId, account: o.account, name: o.name, status: o.status, servingStatus: o.servingStatus || '', channelType: o.channelType || '',
      cost30: costOf.get(o.extId) || 0, linkedTo, linkedToName: linkedTo ? names.get(linkedTo) || 'Removed campaign' : '', here: linkedTo === String(c._id),
      suggested: !linkedTo && !!n && (n === mine || (mine && (mine.includes(n) || n.includes(mine))) || hints.has(n) || hints.has(norm(o.extId))),
    };
  };
  return {
    platform, platformName: PLATFORMS[platform].label,
    campaign: { id: String(c._id), name: c.name, platform: c.platform, linkable: PLATFORMS[platform].linkable.includes(c.platform) },
    account, accountName: s.accountName || '', on: !!s.enabled, currency: s.currency || '',
    campaigns: objs.map(view), otherAccount: other.map(view),
  };
}
/** Feature 66's name (Google), kept for its route. */
export const googleCampaignsFor = (C, campaignId, opts = {}) => adsCampaignsFor(C, campaignId, { ...opts, platform: 'google' });

/** Lead counts per India day for the campaigns, between two days. */
async function leadsPerDay(C, campaignIds, fromDay, toDay) {
  if (!campaignIds.length) return new Map();
  const rows = await Lead.aggregate([
    { $match: { companyId: oid(C), campaignId: { $in: campaignIds.map(oid) }, createdAt: { $gte: dayStart(fromDay), $lt: dayStart(addDays(toDay, 1)) } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TZ } }, n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [r._id, r.n]));
}

/** A campaign's daily view: the last `days` days to yesterday, and its ad groups and ads. */
export async function campaignDaily(C, campaignId, { days = 30, now = new Date() } = {}) {
  C = oid(C);
  if (!isId(campaignId)) throw new AdsError(400, 'Unknown campaign.');
  const c = await Campaign.findOne({ _id: campaignId, companyId: C }).select('name platform').lean();
  if (!c) throw new AdsError(404, 'Campaign not found.');
  const n = Math.min(90, Math.max(7, parseInt(days, 10) || 30));
  const to = addDays(indiaDay(now), -1), from = addDays(to, -(n - 1));
  const links = await allLinks(C, { campaign: c._id });
  const [rows, leads] = await Promise.all([figuresByLink(C, links, from, to, { byDate: true }), leadsPerDay(C, [c._id], from, to)]);
  const perDay = new Map();
  for (const r of rows) { if (!perDay.has(r._id.date)) perDay.set(r._id.date, ZERO()); add(perDay.get(r._id.date), r); }
  const list = [];
  const total = ZERO();
  let leadTotal = 0;
  for (let d = to; d >= from; d = addDays(d, -1)) {
    const f = perDay.get(d) || ZERO();
    add(total, f);
    leadTotal += leads.get(d) || 0;
    list.push({ date: d, ...tidy(f), leads: leads.get(d) || 0 });
  }
  // Ad groups and ads under the linked campaigns (Performance Max has none: its figures are the campaign's).
  let adGroups = [], ads = [];
  if (links.length) {
    const under = linkMatch(links).map((m) => ({ platform: m.platform, account: m.account, campaignExtId: m.extId }));
    const [objs, figs] = await Promise.all([
      AdObject.find({ company: C, level: { $in: ['adGroup', 'ad'] }, $or: under }).select('level extId campaignExtId adGroupExtId name status adType approval reviewStatus').limit(500).lean(),
      AdDailyMetric.aggregate([
        { $match: { company: C, level: { $in: ['adGroup', 'ad'] }, date: { $gte: from, $lte: to }, $or: under } },
        { $group: { _id: { level: '$level', extId: '$extId' }, ...SUMS } },
      ]),
    ]);
    const figOf = new Map(figs.map((f) => [`${f._id.level}|${f._id.extId}`, f]));
    const camp = new Map(links.map((l) => [l.extId, l.name]));
    const groupName = new Map(objs.filter((o) => o.level === 'adGroup').map((o) => [o.extId, o.name]));
    const view = (o) => ({ extId: o.extId, name: o.name, status: o.status, campaign: camp.get(o.campaignExtId) || o.campaignExtId, ...tidy(add(ZERO(), figOf.get(`${o.level}|${o.extId}`) || {})) });
    adGroups = objs.filter((o) => o.level === 'adGroup').map(view).sort((a, b) => b.cost - a.cost);
    ads = objs.filter((o) => o.level === 'ad').map((o) => ({ ...view(o), adGroup: groupName.get(o.adGroupExtId) || o.adGroupExtId, adType: o.adType, approval: o.approval, reviewStatus: o.reviewStatus })).sort((a, b) => b.cost - a.cost);
  }
  return {
    campaign: { id: String(c._id), name: c.name, platform: c.platform },
    from, to, days: list, totals: { ...tidy(total), leads: leadTotal, cpl: per(total.cost, leadTotal) },
    googleCampaigns: links.map((l) => ({ platform: l.platform, platformName: PLATFORM_NAME[l.platform] || l.platform, extId: l.extId, account: l.account, name: l.name, status: l.status, servingStatus: l.servingStatus, channelType: l.channelType })),
    adGroups, ads,
  };
}

/** Google campaigns with cost in the days and no link. */
async function notLinkedRows(C, fromDay, toDay) {
  const rows = await AdDailyMetric.aggregate([
    { $match: { company: oid(C), level: 'campaign', date: { $gte: fromDay, $lte: toDay } } },
    { $group: { _id: { platform: '$platform', account: '$account', extId: '$extId' }, ...SUMS } },
    { $match: { cost: { $gt: 0 } } },
  ]);
  if (!rows.length) return [];
  const objs = await AdObject.find({ company: oid(C), level: 'campaign', $or: linkMatch(rows.map((r) => r._id)) }).select('platform account extId name status linkedCampaign').lean();
  const objOf = new Map(objs.map((o) => [keyOf(o), o]));
  return rows.filter((r) => !objOf.get(keyOf(r._id))?.linkedCampaign)
    .map((r) => { const o = objOf.get(keyOf(r._id)) || {}; return { platform: r._id.platform, platformName: PLATFORM_NAME[r._id.platform] || r._id.platform, account: r._id.account, extId: r._id.extId, name: o.name || r._id.extId, status: o.status || '', ...tidy(r) }; })
    .sort((a, b) => b.cost - a.cost);
}

export async function notLinked(C, start, end) {
  const rows = await notLinkedRows(C, indiaDay(start), indiaDay(end));
  return { rows, total: r2(rows.reduce((a, r) => a + r.cost, 0)) };
}

/** The Ads tab. platform: 'all' | 'google' | 'meta'; campaign: one of ours (linked) or ''. */
export async function adsOverview(C, { period = 'month', from, to, platform = 'all', campaign = '', now = new Date() } = {}) {
  C = oid(C);
  const range = funnelRange(period, { from, to, now });
  const fromDay = indiaDay(range.start), toDay = indiaDay(range.end);
  const p = ['google', 'meta'].includes(platform) ? platform : null;
  const camp = campaign && isId(campaign) ? campaign : null;
  const [s, m, links, rep] = await Promise.all([
    googleSettings(C), adsSettings(C, 'meta'), allLinks(C, { campaign: camp, platform: p }),
    funnelReport(String(C), { period: range.key, from, to, now }), // leads + Pakka billed per campaign, the Campaigns tab's rule
  ]);
  const linkOf = new Map(links.map((l) => [keyOf(l), l]));
  const ours = [...new Set(links.map((l) => String(l.linkedCampaign)))];
  const [rows, daily, leadsDay, unlinked, campDocs] = await Promise.all([
    figuresByLink(C, links, fromDay, toDay),
    figuresByLink(C, links, fromDay, toDay, { byDate: true }),
    leadsPerDay(C, ours, fromDay, toDay),
    camp ? Promise.resolve([]) : notLinkedRows(C, fromDay, toDay),
    ours.length ? Campaign.find({ _id: { $in: ours } }).select('name platform paused startDate endDate').lean() : [],
  ]);
  const funnelRow = new Map((rep.breakdowns?.campaign || []).map((r) => [String(r.key), r]));
  const total = ZERO();
  const perCamp = new Map(ours.map((id) => [id, ZERO()]));
  const perPlatform = new Map();
  for (const r of rows) {
    const l = linkOf.get(keyOf(r._id)); if (!l) continue;
    add(total, r); add(perCamp.get(String(l.linkedCampaign)), r);
    if (!perPlatform.has(l.platform)) perPlatform.set(l.platform, { f: ZERO(), campaigns: new Set() });
    add(perPlatform.get(l.platform).f, r); perPlatform.get(l.platform).campaigns.add(String(l.linkedCampaign));
  }
  const leadsOf = (id) => funnelRow.get(id)?.leads || 0;
  const billedOf = (id) => funnelRow.get(id)?.billed || 0;
  const leads = ours.reduce((a, id) => a + leadsOf(id), 0);
  const billed = ours.reduce((a, id) => a + billedOf(id), 0);
  const byDay = new Map();
  const byDayP = new Map(); // feature 67 slice 2: spend per platform per day
  for (const r of daily) {
    if (!linkOf.has(keyOf(r._id))) continue;
    if (!byDay.has(r._id.date)) byDay.set(r._id.date, 0); byDay.set(r._id.date, byDay.get(r._id.date) + r.cost);
    const k = `${r._id.platform}|${r._id.date}`; byDayP.set(k, (byDayP.get(k) || 0) + r.cost);
  }
  const series = [];
  for (let d = fromDay; d <= toDay; d = addDays(d, 1)) series.push({ date: d, spend: r2(byDay.get(d) || 0), google: r2(byDayP.get(`google|${d}`) || 0), meta: r2(byDayP.get(`meta|${d}`) || 0), leads: leadsDay.get(d) || 0 });
  const status = new Map();
  for (const l of links) { const k = String(l.linkedCampaign); if (!status.has(k)) status.set(k, []); status.get(k).push({ platform: l.platform, extId: l.extId, name: l.name, status: l.status, servingStatus: l.servingStatus || '' }); }
  const name = new Map(campDocs.map((d) => [String(d._id), d]));
  const unlinkedTotal = r2(unlinked.filter((u) => !p || u.platform === p).reduce((a, u) => a + u.cost, 0));
  return {
    on: !!s.enabled, currency: s.currency || '', period: { key: range.key, start: range.start, end: range.end, from: fromDay, to: toDay },
    platformsOn: { google: { on: !!s.enabled, currency: s.currency || '' }, meta: { on: m.enabled, currency: m.currency || '' } }, // feature 67 slice 2
    platform: p || 'all',
    cards: { ...tidy(total), leads, cpl: per(total.cost, leads), roas: total.cost ? r2(billed / total.cost) : null, billed: r2(billed), notLinkedSpend: unlinkedTotal },
    daily: series,
    platforms: [...perPlatform].map(([k, v]) => {
      const ls = [...v.campaigns].reduce((a, id) => a + leadsOf(id), 0);
      return { platform: k, name: PLATFORM_NAME[k] || k, ...tidy(v.f), leads: ls, cpl: per(v.f.cost, ls) };
    }),
    campaigns: ours.map((id) => {
      const f = perCamp.get(id), d = name.get(id), ls = leadsOf(id);
      return { id, name: d?.name || 'Removed campaign', platform: d?.platform || '', google: status.get(id) || [], ...tidy(f), leads: ls, cpl: per(f.cost, ls) };
    }).sort((a, b) => b.cost - a.cost),
    notLinked: unlinked.filter((u) => !p || u.platform === p),
  };
}

/** One month (YYYY-MM): what Google charged against what the ERP holds. */
export async function reconciliation(C, month, { now = new Date() } = {}) {
  C = oid(C);
  const m = String(month || indiaDay(now).slice(0, 7));
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) throw new AdsError(400, 'Give the month like 2026-12.');
  const fromDay = `${m}-01`, toDay = `${m}-31`;
  const start = dayStart(fromDay);
  const [y, mo] = m.split('-').map(Number);
  const next = `${mo === 12 ? y + 1 : y}-${String(mo === 12 ? 1 : mo + 1).padStart(2, '0')}-01`;
  const end = dayStart(next);
  const links = await allLinks(C);
  const ours = [...new Set(links.map((l) => String(l.linkedCampaign)))];
  const linkOf = new Map(links.map((l) => [keyOf(l), l]));
  const [linkedRows, unlinked, locked, hand, bills, leadRows, campDocs] = await Promise.all([
    figuresByLink(C, links, fromDay, toDay),
    notLinkedRows(C, fromDay, toDay),
    MarketingExpense.aggregate([{ $match: { companyId: C, date: { $gte: start, $lt: end }, 'ads.extId': { $exists: true } } }, { $group: { _id: null, s: { $sum: '$amount' }, n: { $sum: 1 } } }]),
    ours.length ? MarketingExpense.find({ companyId: C, campaignId: { $in: ours.map(oid) }, category: ADS_CATEGORY, 'ads.extId': { $exists: false }, date: { $gte: start, $lt: end }, ...COUNTED })
      .select('date amount campaignId notes addedBy').populate('addedBy', 'fullName username').sort({ date: 1 }).limit(200).lean() : [],
    MarketingExpense.aggregate([{ $match: { companyId: C, forMonth: m, 'bill.status': 'Approved', agency: { $ne: null } } }, { $group: { _id: '$agency', s: { $sum: '$amount' }, n: { $sum: 1 } } }]),
    ours.length ? Lead.aggregate([{ $match: { companyId: C, campaignId: { $in: ours.map(oid) }, createdAt: { $gte: start, $lt: end } } }, { $group: { _id: '$campaignId', n: { $sum: 1 } } }]) : [],
    ours.length ? Campaign.find({ _id: { $in: ours } }).select('name agency').lean() : [],
  ]);
  const perCamp = new Map(ours.map((id) => [id, ZERO()]));
  const linkedTotal = ZERO();
  const linkedBy = { google: ZERO(), meta: ZERO() }; // feature 67 slice 2: each platform its own block
  const campPlatforms = new Map();
  for (const r of linkedRows) {
    const l = linkOf.get(keyOf(r._id)); if (!l) continue;
    add(linkedTotal, r); add(perCamp.get(String(l.linkedCampaign)), r);
    if (linkedBy[l.platform]) add(linkedBy[l.platform], r);
  }
  for (const l of links) { const k = String(l.linkedCampaign); if (!campPlatforms.has(k)) campPlatforms.set(k, new Set()); campPlatforms.get(k).add(l.platform); }
  const unlinkedTotal = r2(unlinked.reduce((a, u) => a + u.cost, 0));
  const unlinkedOf = (p) => r2(unlinked.filter((u) => u.platform === p).reduce((a, u) => a + u.cost, 0));
  const block = (p) => ({ total: r2(linkedBy[p].cost + unlinkedOf(p)), linked: r2(linkedBy[p].cost), notLinked: unlinkedOf(p) });
  const lockedTotal = r2(locked[0]?.s || 0);
  const nameOf = new Map(campDocs.map((d) => [String(d._id), d.name]));
  const linkedAgencies = new Set(campDocs.map((d) => d.agency).filter(Boolean).map(String));
  const agencies = bills.length ? await MarketingAgency.find({ _id: { $in: bills.map((b) => b._id) } }).select('name').lean() : [];
  const agName = new Map(agencies.map((a) => [String(a._id), a.name]));
  const leadsOf = new Map(leadRows.map((r) => [String(r._id), r.n]));
  const handTotal = r2(hand.reduce((a, e) => a + e.amount, 0));
  return {
    month: m, beforeGst: true,
    google: block('google'), meta: block('meta'), all: { total: r2(linkedTotal.cost + unlinkedTotal), linked: r2(linkedTotal.cost), notLinked: unlinkedTotal },
    locked: { total: lockedTotal, entries: locked[0]?.n || 0, differs: Math.abs(lockedTotal - r2(linkedTotal.cost)) >= 1 },
    possibleDoubles: { total: handTotal, rows: hand.map((e) => ({ id: String(e._id), date: indiaDay(e.date), amount: e.amount, campaign: nameOf.get(String(e.campaignId)) || '', notes: e.notes || '', by: e.addedBy?.fullName || e.addedBy?.username || '' })) },
    agencyBills: { total: r2(bills.reduce((a, b) => a + b.s, 0)), rows: bills.map((b) => ({ agency: agName.get(String(b._id)) || 'Removed agency', amount: r2(b.s), bills: b.n, runsLinked: linkedAgencies.has(String(b._id)) })).sort((a, b) => b.amount - a.amount) },
    notLinked: unlinked,
    campaigns: ours.map((id) => { const f = perCamp.get(id); return { id, name: nameOf.get(id) || 'Removed campaign', platforms: [...(campPlatforms.get(id) || [])], cost: r2(f.cost), conversions: r2(f.conversions), leads: leadsOf.get(id) || 0 }; }).sort((a, b) => b.cost - a.cost),
  };
}
