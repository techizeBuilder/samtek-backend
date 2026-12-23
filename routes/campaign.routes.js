// Feature 47 slice 3 (9 Dec 2026): campaigns and their spend. docs/client-features-2026-12/47-marketing-slice3-*.md
// Who (decision G): the Company Admin by role, or the "Campaigns" tick in Marketing (view to see; add / edit / delete
// to change). /options (names only) is open to every logged-in person of the company (the lead and expense forms).
import express from 'express';
import mongoose from 'mongoose';
import { authenticateToken } from '../middleware/auth.js';
import { userHasPermission } from '../middleware/permissions.js';
import { isObjectIdString } from '../middleware/validIds.js';
import Campaign, { CAMPAIGN_PLATFORMS, CAMPAIGN_OBJECTIVES } from '../models/Campaign.js';
import Lead from '../models/Lead.js';
import AdminSettings from '../models/AdminSettings.js';
import MarketingExpense, { MARKETING_EXPENSE_CATEGORIES, COUNTED } from '../models/MarketingExpense.js';
import { campaignName, uniqueName } from '../services/campaigns/naming.js';
import { spreadAmount } from '../services/campaigns/spread.js';
import { linkPastLeads, clearCampaignCache } from '../services/campaigns/match.js';
import { cleanSources, sourcesOf, sourceKeysOf, MAX_SOURCES } from '../services/campaigns/sources.js'; // 21 Dec 2026
import { sourceKey } from '../services/salesFunnel/clean.js';
import { funnelReport } from '../services/salesFunnel/funnel.js';
import { checkBudgetBell, bellTo, companyAdmins } from '../services/campaigns/alerts.js'; // slice 4
import User from '../models/User.js';
import { campaignChanges, changesOwner, ownerOf, OWNER_ROLES, HISTORY_KEEP } from '../services/campaigns/editHistory.js'; // feature 53
import { pageIdsByDay, inOrder } from '../services/marketing/expenseOrder.js'; // F10
import { FUNNEL_PERIODS, RangeError400 } from '../services/salesFunnel/ranges.js';
import { agencyForCampaign, AgencyError } from '../services/marketing/agencies.js'; // feature 62
import MarketingAgency from '../models/MarketingAgency.js';
// Feature 66 slice 2: Google Ads linked to campaigns (spend, figures, reconciliation).
import { linkGoogle, unlinkGoogle, linkAds, unlinkAds, refuseHandAdsCost, platformChangeRefusal, clearLinksOf, AdsError } from '../services/ads/adsSpend.js'; // feature 67 slice 2: + Meta
import { adsByCampaign, googleCampaignsFor, adsCampaignsFor, campaignDaily, notLinked, adsOverview, reconciliation } from '../services/ads/adsReport.js';

const router = express.Router();
router.use(authenticateToken);
router.use((req, res, next) => (req.user?.companyId ? next() : res.status(400).json({ success: false, message: 'This login has no company.' })));
const companyOf = (req) => new mongoose.Types.ObjectId(String(req.user.companyId?._id || req.user.companyId));

export const hasCampaignAccess = (u, action = 'view') => !!u && (u.role === 'Company Admin' || userHasPermission(u, 'marketing', 'campaigns', action));
const can = (action) => (req, res, next) => (hasCampaignAccess(req.user, action) ? next() : res.status(403).json({ success: false, message: 'Access denied' }));

class Bad extends Error {}
const fail = (res, err, what) => {
  if (err instanceof Bad || err instanceof RangeError400) return res.status(400).json({ success: false, message: err.message });
  if (err instanceof AdsError) return res.status(err.status).json({ success: false, message: err.message }); // feature 66 slice 2
  if (err?.code === 11000) return res.status(400).json({ success: false, message: 'A campaign with this name already exists.' });
  console.error(`[campaigns] ${what}`, err);
  return res.status(500).json({ success: false, message: 'Something went wrong.' });
};
const day = (s, end = false) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return null;
  const d = new Date(`${s}T${end ? '23:59:59.999' : '00:00:00'}+05:30`);
  return Number.isNaN(d.getTime()) ? null : d;
};
const text = (v, max, label) => {
  const t = String(v ?? '').trim();
  if (t.length > max) throw new Bad(`${label}: at most ${max} letters.`);
  return t;
};
export const statusOf = (c, now = new Date()) => (c.paused ? 'Paused'
  : new Date(c.startDate) > now ? 'Planned' : c.endDate && new Date(c.endDate) < now ? 'Ended' : 'Live');

/** The campaign fields from a request body (all checked). */
function readCampaign(b = {}) {
  if (!CAMPAIGN_PLATFORMS.includes(b.platform)) throw new Bad('Pick a platform.');
  const objective = b.objective || 'Leads';
  if (!CAMPAIGN_OBJECTIVES.includes(objective)) throw new Bad('Pick an objective.');
  const startDate = day(b.startDate);
  if (!startDate) throw new Bad('Give the start date.');
  const endDate = b.endDate ? day(b.endDate, true) : null;
  if (b.endDate && !endDate) throw new Bad('The end date is not a date.');
  if (endDate && endDate < startDate) throw new Bad('The end date must not be before the start.');
  const monthlyBudget = b.monthlyBudget === '' || b.monthlyBudget == null ? 0 : Number(b.monthlyBudget);
  if (!(monthlyBudget >= 0 && monthlyBudget <= 1e9)) throw new Bad('The monthly budget must be 0 or more.');
  // 21 Dec 2026: one or more sources (match.sources); an older client's single match.source is taken too.
  const sources = cleanSources(Array.isArray(b.match?.sources) ? b.match.sources : [b.match?.source]);
  if (!sources.length) throw new Bad('Pick at least one lead source for this campaign.');
  if (sources.length > MAX_SOURCES) throw new Bad(`At most ${MAX_SOURCES} sources.`);
  for (const x of sources) text(x, 80, 'Source');
  const rawIds = Array.isArray(b.match?.adIds) ? b.match.adIds : String(b.match?.adIds || '').split(',');
  const adIds = [...new Set(rawIds.map((x) => String(x ?? '').trim()).filter(Boolean))];
  if (adIds.length > 20 || adIds.some((x) => x.length > 80)) throw new Bad('At most 20 ad ids, 80 letters each.');
  return {
    platform: b.platform, objective, startDate, endDate, monthlyBudget,
    product: text(b.product, 60, 'Product') || 'All products',
    region: text(b.region, 60, 'Region') || 'All India',
    paused: !!b.paused, notes: text(b.notes, 500, 'Notes'), match: { sources, adIds },
  };
}
/** Feature 62: the campaign's agency (an active one of the company, '' to clear). */
async function agencyOf(cid, v, current = null) {
  try { return await agencyForCampaign(cid, v, current); } catch (e) { if (e instanceof AgencyError) throw new Bad(e.message); throw e; }
}
async function nameFor(cid, fields, exceptId = null) {
  const others = await Campaign.find({ companyId: cid, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }).select('name').lean();
  return uniqueName(campaignName(fields), others.map((o) => o.name));
}
// Feature 47 slice 4 (decision B): budgets set by anyone but the Company Admin (or Super Admin) wait for the Company
// Admin; the approved monthlyBudget applies meanwhile.
const decides = (u) => ['Company Admin', 'Super Admin', 'Superadmin'].includes(u?.role);
const who = (u) => u?.fullName || u?.username || 'someone';
const rupees = (n) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;
/** A budget asked for by someone who doesn't decide: set (or replace) the waiting request and tell the Company Admins. */
async function askBudget(c, amount, user) {
  if (c.budgetRequest?.status === 'pending') {
    if (c.budgetRequest.amount === amount) return false;
    c.budgetHistory.push({ amount: c.budgetRequest.amount, from: c.monthlyBudget, status: 'replaced', requestedByName: c.budgetRequest.requestedByName, requestedAt: c.budgetRequest.requestedAt, decidedByName: who(user), decidedAt: new Date() });
  }
  c.budgetRequest = { amount, status: 'pending', requestedBy: user._id, requestedByName: who(user), requestedAt: new Date() };
  return true;
}
const tellAdmins = async (c, user) => bellTo(await companyAdmins(c.companyId), c.companyId, 'Campaign budget waiting for you',
  `${who(user)} asks for a monthly budget of ${rupees(c.budgetRequest.amount)} on ${c.name} (now ${rupees(c.monthlyBudget)}).`, { data: { campaignId: String(c._id), link: '/hrms/CompanyAdmin/campaigns' } });

/**
 * 21 Dec 2026 (decision E): the company's other campaigns that would take the same leads: a shared source, dates that
 * overlap, and neither with ad ids. Those leads fit both, so they'd go to "No campaign". A warning only; never refuses.
 */
async function overlapWarnings(c) {
  if ((c.match?.adIds || []).length) return [];
  const mine = sourceKeysOf(c);
  const start = new Date(c.startDate).getTime(), end = c.endDate ? new Date(c.endDate).getTime() : Infinity;
  const others = await Campaign.find({ companyId: c.companyId, _id: { $ne: c._id } }).select('name match startDate endDate').lean();
  const out = [];
  for (const o of others) {
    if ((o.match?.adIds || []).length) continue;
    const os = new Date(o.startDate).getTime(), oe = o.endDate ? new Date(o.endDate).getTime() : Infinity;
    if (os > end || oe < start) continue;
    const shared = sourcesOf(o).filter((x) => mine.has(sourceKey(x)));
    if (shared.length) out.push(`${o.name} also takes source ${shared.map((x) => `"${x}"`).join(', ')} over the same dates, so those leads would go to No campaign: give one an end date or ad ids.`);
  }
  return out;
}

async function own(req, res) {
  if (!isObjectIdString(req.params.id)) { res.status(400).json({ success: false, message: 'Unknown campaign.' }); return null; }
  const c = await Campaign.findOne({ _id: req.params.id, companyId: companyOf(req) });
  if (!c) res.status(404).json({ success: false, message: 'Campaign not found.' });
  return c;
}

// GET /options: names for the lead / expense / funnel pickers (any logged-in person of the company)
router.get('/options', async (req, res) => {
  try {
    const rows = await Campaign.find({ companyId: companyOf(req) }).select('name platform startDate endDate paused').sort({ startDate: -1 }).lean();
    res.json({ success: true, campaigns: rows.map((c) => ({ id: String(c._id), name: c.name, platform: c.platform, status: statusOf(c) })) });
  } catch (err) { fail(res, err, 'options'); }
});

// ── Feature 53: the owner ──
/** The company's people a campaign can be owned by (active; the 4 roles). */
const ownerCandidates = (cid) => User.find({ companyId: { $in: [cid, String(cid)] }, role: { $in: OWNER_ROLES }, isActive: { $ne: false } }).select('fullName username role').sort({ fullName: 1 }).lean();
const nameOfUser = (u) => u?.fullName || u?.username || 'someone';
/** A wanted owner id → the candidate, or a 400. */
async function pickOwner(cid, id) {
  const c = (await ownerCandidates(cid)).find((u) => String(u._id) === String(id));
  if (!c) throw new Bad('Pick the owner from the list (a Marketing Head / Employee, Sales Head or Company Admin).');
  return c;
}

// GET /owners: who a campaign can be owned by (feature 53)
router.get('/owners', can('view'), async (req, res) => {
  try {
    const rows = await ownerCandidates(companyOf(req));
    res.json({ success: true, owners: rows.map((u) => ({ id: String(u._id), name: nameOfUser(u), role: u.role })) });
  } catch (err) { fail(res, err, 'owners'); }
});

// GET /sources: the lead sources to pick from (the company's list + those used on leads in the last 12 months)
router.get('/sources', can('view'), async (req, res) => {
  try {
    const cid = companyOf(req);
    // 21 Dec 2026 (decision D): each source with its leads of the last 12 months (one bounded aggregate), merged by
    // spelling (case / spaces), shown as its most-used spelling; the company's own list adds the rest with 0.
    const [s, used] = await Promise.all([
      AdminSettings.findOne({ companyId: cid }).select('leadSources').lean(),
      Lead.aggregate([{ $match: { companyId: new mongoose.Types.ObjectId(String(cid)), createdAt: { $gte: new Date(Date.now() - 365 * 86400000) } } }, { $group: { _id: '$source', n: { $sum: 1 } } }]),
    ]);
    const byKey = new Map(); // key → { name, leads, top }
    for (const u of used) {
      const t = String(u._id ?? '').trim().replace(/\s+/g, ' '), k = sourceKey(t);
      if (!k) continue;
      const r = byKey.get(k) || { name: t, leads: 0, top: 0 };
      r.leads += u.n; if (u.n > r.top || (u.n === r.top && /[A-Z]/.test(t) && !/[A-Z]/.test(r.name))) { r.top = u.n; r.name = t; }
      byKey.set(k, r);
    }
    // The company's own list adds its sources with 0, and its spelling is the one shown.
    for (const l of s?.leadSources || []) { const t = String(l.name || '').trim().replace(/\s+/g, ' '), k = sourceKey(t); if (!k) continue; if (byKey.has(k)) byKey.get(k).name = t; else byKey.set(k, { name: t, leads: 0, top: 0 }); }
    const sourceCounts = [...byKey.values()].map(({ name, leads }) => ({ name, leads })).sort((a, b) => b.leads - a.leads || a.name.localeCompare(b.name));
    res.json({ success: true, sources: sourceCounts.map((x) => x.name).sort((a, b) => a.localeCompare(b)), sourceCounts, platforms: CAMPAIGN_PLATFORMS, objectives: CAMPAIGN_OBJECTIVES, categories: MARKETING_EXPENSE_CATEGORIES });
  } catch (err) { fail(res, err, 'sources'); }
});

// GET /: the register
router.get('/', can('view'), async (req, res) => {
  try {
    const rows = await Campaign.find({ companyId: companyOf(req) }).sort({ startDate: -1 }).lean();
    // Feature 53: the owner's name (owner, else the creator), one query for the listed people.
    const ids = [...new Set(rows.map((c) => ownerOf(c)).filter(Boolean).map(String))];
    const people = ids.length ? await User.find({ _id: { $in: ids } }).select('fullName username').lean() : [];
    const names = new Map(people.map((u) => [String(u._id), nameOfUser(u)]));
    // Feature 62: the agency's name (one query for the listed agencies).
    const agIds = [...new Set(rows.map((c) => c.agency).filter(Boolean).map(String))];
    const agNames = new Map((agIds.length ? await MarketingAgency.find({ _id: { $in: agIds } }).select('name').lean() : []).map((a) => [String(a._id), a.name]));
    res.json({ success: true, campaigns: rows.map((c) => { const o = ownerOf(c); return { ...c, status: statusOf(c), ownerId: o ? String(o) : null, ownerName: o ? names.get(String(o)) || 'Someone no longer here' : '', agencyName: c.agency ? agNames.get(String(c.agency)) || '' : '' }; }) });
  } catch (err) { fail(res, err, 'list'); }
});

// GET /results?period=…: per campaign for the period (the Sales Funnel's campaign rows: spend, CPL, ROAS …)
router.get('/results', can('view'), async (req, res) => {
  try {
    const period = req.query.period === undefined ? 'month' : String(req.query.period);
    if (!FUNNEL_PERIODS.includes(period)) throw new Bad('Unknown period.');
    const rep = await funnelReport(String(companyOf(req)), { period, from: req.query.from, to: req.query.to, hideOld: req.query.hideOld === '1' });
    const ads = await adsByCampaign(companyOf(req), rep.period.start, rep.period.end); // feature 66 slice 2: the Google columns
    res.json({ success: true, period: rep.period, rows: rep.breakdowns.campaign, platforms: rep.breakdowns.platform, kpis: rep.kpis, funnel: rep.funnel, generalSpend: rep.generalSpend, ads });
  } catch (err) { fail(res, err, 'results'); }
});

// ── Feature 66 slice 2: Google Ads (the Ads tab, Not linked, the reconciliation; Campaigns view) ──
const periodOf = (q) => { const period = q.period === undefined ? 'month' : String(q.period); if (!FUNNEL_PERIODS.includes(period)) throw new Bad('Unknown period.'); return period; };
// GET /ads/overview?period=&from=&to=&platform=&campaign=
router.get('/ads/overview', can('view'), async (req, res) => {
  try {
    res.json({ success: true, ...(await adsOverview(companyOf(req), { period: periodOf(req.query), from: req.query.from, to: req.query.to, platform: String(req.query.platform || 'all'), campaign: String(req.query.campaign || '') })) });
  } catch (err) { fail(res, err, 'ads overview'); }
});
// GET /ads/not-linked?period=…
router.get('/ads/not-linked', can('view'), async (req, res) => {
  try {
    const rep = await adsOverview(companyOf(req), { period: periodOf(req.query), from: req.query.from, to: req.query.to });
    res.json({ success: true, period: rep.period, rows: rep.notLinked, total: rep.cards.notLinkedSpend });
  } catch (err) { fail(res, err, 'ads not linked'); }
});
// GET /ads/reconciliation?month=YYYY-MM
router.get('/ads/reconciliation', can('view'), async (req, res) => {
  try { res.json({ success: true, ...(await reconciliation(companyOf(req), req.query.month)) }); } catch (err) { fail(res, err, 'ads reconciliation'); }
});
// GET /:id/google-campaigns: the link dialog's list
router.get('/:id/google-campaigns', can('view'), async (req, res) => {
  try { res.json({ success: true, ...(await googleCampaignsFor(companyOf(req), req.params.id)) }); } catch (err) { fail(res, err, 'google campaigns'); }
});
// POST /:id/google-links { extIds: [...], move }: link (moving from another campaign only when asked)
router.post('/:id/google-links', can('edit'), async (req, res) => {
  try { res.json({ success: true, ...(await linkGoogle(companyOf(req), req.user, req.params.id, req.body?.extIds, { move: req.body?.move === true })) }); } catch (err) { fail(res, err, 'google link'); }
});
// DELETE /:id/google-links/:extId: unlink (its locked spend entries go)
router.delete('/:id/google-links/:extId', can('edit'), async (req, res) => {
  try { res.json({ success: true, ...(await unlinkGoogle(companyOf(req), req.params.id, req.params.extId)) }); } catch (err) { fail(res, err, 'google unlink'); }
});
// Feature 67 slice 2 (19 Dec 2026): the same for any platform (google | meta). The /google-… routes above stay.
// GET /:id/ad-campaigns?platform=meta: the link dialog's list
router.get('/:id/ad-campaigns', can('view'), async (req, res) => {
  try { res.json({ success: true, ...(await adsCampaignsFor(companyOf(req), req.params.id, { platform: String(req.query.platform || 'google') })) }); } catch (err) { fail(res, err, 'ad campaigns'); }
});
// POST /:id/ad-links { platform, extIds: [...], move }
router.post('/:id/ad-links', can('edit'), async (req, res) => {
  try { res.json({ success: true, ...(await linkAds(companyOf(req), req.user, req.params.id, String(req.body?.platform || 'google'), req.body?.extIds, { move: req.body?.move === true })) }); } catch (err) { fail(res, err, 'ad link'); }
});
// DELETE /:id/ad-links/:platform/:extId: unlink (its locked spend entries go)
router.delete('/:id/ad-links/:platform/:extId', can('edit'), async (req, res) => {
  try { res.json({ success: true, ...(await unlinkAds(companyOf(req), req.params.id, req.params.platform, req.params.extId)) }); } catch (err) { fail(res, err, 'ad unlink'); }
});
// GET /:id/ads?days=30: the day-by-day view, its ad groups and ads
router.get('/:id/ads', can('view'), async (req, res) => {
  try { res.json({ success: true, ...(await campaignDaily(companyOf(req), req.params.id, { days: req.query.days })) }); } catch (err) { fail(res, err, 'campaign ads'); }
});

// POST /: a new campaign (its name is built)
router.post('/', can('add'), async (req, res) => {
  try {
    const cid = companyOf(req);
    const f = readCampaign(req.body);
    const asked = f.monthlyBudget;
    // Feature 53: the owner is the creator, unless the Company Admin / Marketing Head picks someone.
    const owner = changesOwner(req.user) && req.body.owner ? (await pickOwner(cid, req.body.owner))._id : req.user._id;
    const agency = req.body.agency !== undefined ? await agencyOf(cid, req.body.agency) : null; // feature 62
    const c = new Campaign({ ...f, monthlyBudget: decides(req.user) ? asked : 0, companyId: cid, name: await nameFor(cid, f), createdBy: req.user._id, owner, agency });
    const waits = !decides(req.user) && asked > 0 && await askBudget(c, asked, req.user);
    await c.save();
    clearCampaignCache(cid);
    if (waits) await tellAdmins(c, req.user);
    res.status(201).json({ success: true, campaign: { ...c.toObject(), status: statusOf(c) }, warnings: await overlapWarnings(c) });
  } catch (err) { fail(res, err, 'create'); }
});

// PUT /:id: change it (the name follows the fields)
router.put('/:id', can('edit'), async (req, res) => {
  try {
    const c = await own(req, res); if (!c) return;
    const f = readCampaign(req.body);
    // Feature 66 slice 2 / 67 slice 2: a linked platform takes only its own kinds of campaign (Google: Google Ads /
    // YouTube; Meta: Meta).
    if (f.platform !== c.platform) { const why = await platformChangeRefusal(c.companyId, c._id, f.platform); if (why) throw new Bad(why); }
    const asked = f.monthlyBudget;
    let waits = false;
    if (asked !== c.monthlyBudget && !decides(req.user)) {
      waits = await askBudget(c, asked, req.user);
      f.monthlyBudget = c.monthlyBudget; // the approved one stays until the Company Admin decides
    } else if (asked !== c.monthlyBudget && decides(req.user)) {
      if (c.budgetRequest?.status === 'pending') {
        c.budgetHistory.push({ amount: c.budgetRequest.amount, from: c.monthlyBudget, status: 'replaced', requestedByName: c.budgetRequest.requestedByName, requestedAt: c.budgetRequest.requestedAt, decidedByName: who(req.user), decidedAt: new Date() });
        c.budgetRequest = { amount: null, status: null };
      }
      c.budgetHistory.push({ amount: asked, from: c.monthlyBudget, status: 'approved', reason: 'Set by the Company Admin', requestedByName: who(req.user), requestedAt: new Date(), decidedByName: who(req.user), decidedAt: new Date() });
    }
    // Feature 53: an owner change (the Company Admin / Marketing Head only), then the edit history (old → new).
    const curOwner = ownerOf(c) ? String(ownerOf(c)) : '';
    let ownerFrom = '', ownerTo = '';
    if (req.body.owner !== undefined && req.body.owner !== null && req.body.owner !== '' && String(req.body.owner) !== curOwner) {
      if (!changesOwner(req.user)) return res.status(403).json({ success: false, message: 'Only the Company Admin or Marketing Head can change the owner.' });
      const next = await pickOwner(c.companyId, req.body.owner);
      const prev = curOwner ? await User.findById(curOwner).select('fullName username').lean() : null;
      ownerFrom = prev ? nameOfUser(prev) : ''; ownerTo = nameOfUser(next);
      c.owner = next._id;
    }
    const changes = campaignChanges(c, f, { ownerFrom, ownerTo });
    if (changes.length) {
      c.editHistory.push({ at: new Date(), byName: who(req.user), changes });
      if (c.editHistory.length > HISTORY_KEEP) c.editHistory.splice(0, c.editHistory.length - HISTORY_KEEP);
    }
    if (req.body.agency !== undefined) c.agency = await agencyOf(c.companyId, req.body.agency, c.agency); // feature 62
    Object.assign(c, f, { name: await nameFor(c.companyId, f, c._id) });
    if (c.match?.source !== undefined) c.set('match.source', undefined); // 21 Dec 2026: the list replaces the old single source
    await c.save();
    clearCampaignCache(c.companyId);
    if (waits) await tellAdmins(c, req.user);
    if (decides(req.user) && asked > 0) await checkBudgetBell(c._id, [new Date()]);
    res.json({ success: true, campaign: { ...c.toObject(), status: statusOf(c) }, warnings: await overlapWarnings(c) });
  } catch (err) { fail(res, err, 'update'); }
});

// DELETE /:id: only with no spend (else end it); its leads lose the link
router.delete('/:id', can('delete'), async (req, res) => {
  try {
    const c = await own(req, res); if (!c) return;
    if (await MarketingExpense.exists({ companyId: c.companyId, campaignId: c._id })) throw new Bad('This campaign has spend: give it an end date instead of deleting it.');
    await clearLinksOf(c.companyId, c._id); // feature 66 slice 2
    const r = await Lead.updateMany({ companyId: c.companyId, campaignId: c._id }, { $unset: { campaignId: '', campaignBy: '', campaignAt: '' } });
    await c.deleteOne();
    clearCampaignCache(c.companyId);
    res.json({ success: true, unlinked: r.modifiedCount });
  } catch (err) { fail(res, err, 'delete'); }
});

// POST /:id/spend { amount, category, date | fromMonth + toMonth, notes }: saved as marketing expense(s) of this campaign
router.post('/:id/spend', can('edit'), async (req, res) => {
  try {
    const c = await own(req, res); if (!c) return;
    const b = req.body || {};
    const category = b.category || 'Ads Cost';
    if (!MARKETING_EXPENSE_CATEGORIES.includes(category)) throw new Bad('Unknown expense category.');
    const notes = text(b.notes, 500, 'Notes');
    let rows;
    if (b.fromMonth || b.toMonth) {
      try { rows = spreadAmount(b.amount, b.fromMonth, b.toMonth); } catch (e) { throw new Bad(e.message); }
    } else {
      const amount = Number(b.amount);
      if (!(amount > 0)) throw new Bad('The amount must be more than 0.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.date || ''))) throw new Bad('Give the date.');
      rows = [{ date: new Date(`${b.date}T12:00:00+05:30`), amount: Math.round(amount * 100) / 100 }];
    }
    await refuseHandAdsCost(c.companyId, c._id, category, rows.map((r) => r.date)); // feature 66 slice 2: Google brings its ad cost
    const spreadGroup = rows.length > 1 ? String(new mongoose.Types.ObjectId()) : undefined;
    const saved = await MarketingExpense.insertMany(rows.map((r) => ({
      companyId: c.companyId, campaignId: c._id, category, amount: r.amount, date: r.date, addedBy: req.user._id,
      // F9 (22 Dec 2026): an empty note stays empty (it repeated the campaign's name, already shown as the entry's tag); a spread says so.
      notes: notes || (spreadGroup ? `Spread ${b.fromMonth} – ${b.toMonth}` : ''), ...(spreadGroup ? { spreadGroup } : {}),
    })));
    await checkBudgetBell(c._id, rows.map((r) => r.date)); // slice 4
    res.status(201).json({ success: true, expenses: saved.length, total: Math.round(rows.reduce((s, r) => s + r.amount, 0) * 100) / 100 });
  } catch (err) { fail(res, err, 'spend'); }
});

// GET /:id/spend?page=: its expenses, newest first
router.get('/:id/spend', can('view'), async (req, res) => {
  try {
    const c = await own(req, res); if (!c) return;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const q = { companyId: c.companyId, campaignId: c._id };
    const [rows, total, sum] = await Promise.all([
      pageIdsByDay(q, (page - 1) * 50, 50).then(async (ids) => inOrder(ids, await MarketingExpense.find({ _id: { $in: ids } }).populate('addedBy', 'fullName username').lean())), // F10: day order
      MarketingExpense.countDocuments(q),
      MarketingExpense.aggregate([{ $match: { ...q, ...COUNTED } }, { $group: { _id: null, s: { $sum: '$amount' } } }]), // feature 62 slice 2: approved spend only
    ]);
    res.json({ success: true, expenses: rows, total, amount: Math.round((sum[0]?.s || 0) * 100) / 100, page, pages: Math.ceil(total / 50) });
  } catch (err) { fail(res, err, 'spend list'); }
});

// ── Feature 47 slice 4: the Company Admin decides a waiting budget; the asker (or a Campaigns editor) may withdraw it ──
async function decide(req, res, status) {
  try {
    if (status !== 'withdrawn' && !decides(req.user)) return res.status(403).json({ success: false, message: 'Only the Company Admin decides budgets.' });
    const c = await own(req, res); if (!c) return;
    if (c.budgetRequest?.status !== 'pending') throw new Bad('No budget is waiting on this campaign.');
    if (status === 'withdrawn' && !decides(req.user) && String(c.budgetRequest.requestedBy) !== String(req.user._id) && !hasCampaignAccess(req.user, 'edit')) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    const reason = text(req.body?.reason, 300, 'Reason');
    if (status === 'rejected' && !reason) throw new Bad('Say why it is rejected.');
    // F8 (22 Dec 2026): a plain copy. Clearing c.budgetRequest below reuses the same object, so reading it afterwards
    // gave an empty amount (the bell said "₹0 a month approved").
    const br = c.budgetRequest;
    const r = { amount: br.amount, requestedBy: br.requestedBy, requestedByName: br.requestedByName, requestedAt: br.requestedAt };
    c.budgetHistory.push({ amount: r.amount, from: c.monthlyBudget, status, reason, requestedByName: r.requestedByName, requestedAt: r.requestedAt, decidedByName: who(req.user), decidedAt: new Date() });
    if (status === 'approved') c.monthlyBudget = r.amount;
    const asker = r.requestedBy;
    c.budgetRequest = { amount: null, status: null };
    await c.save();
    if (status !== 'withdrawn' && asker) {
      bellTo([String(asker)], c.companyId, status === 'approved' ? 'Campaign budget approved' : 'Campaign budget not approved',
        `${c.name}: ${rupees(r.amount)} a month ${status === 'approved' ? 'approved' : `not approved (${reason})`} by ${who(req.user)}.`, { data: { campaignId: String(c._id), link: '/marketing/campaigns' } });
    }
    if (status === 'approved') await checkBudgetBell(c._id, [new Date()]);
    res.json({ success: true, campaign: { ...c.toObject(), status: statusOf(c) } });
  } catch (err) { fail(res, err, `budget ${status}`); }
}
router.post('/:id/budget/approve', (req, res) => decide(req, res, 'approved'));
router.post('/:id/budget/reject', (req, res) => decide(req, res, 'rejected'));
router.post('/:id/budget/withdraw', (req, res) => decide(req, res, 'withdrawn'));

// POST /:id/link: "Link past leads" (its automatic links redone; hand links kept)
// F12 (23 Dec 2026): one run per campaign at a time. Two at once (seen: 7 ms apart) each counted only its own leads, so
// the message said "4865 linked" for 7,454. The campaign is marked in the database while it runs (works across server
// processes); a mark older than 10 minutes is taken as left over from a crash.
router.post('/:id/link', can('edit'), async (req, res) => {
  let marked = false, cid = null;
  try {
    const c = await own(req, res); if (!c) return;
    cid = c._id;
    const now = new Date();
    const r = await Campaign.updateOne({ _id: c._id, $or: [{ linkingAt: null }, { linkingAt: { $lt: new Date(now.getTime() - 10 * 60 * 1000) } }] }, { $set: { linkingAt: now } });
    if (!r.modifiedCount) return res.status(409).json({ success: false, message: 'Already linking this campaign: try again in a moment.' });
    marked = true;
    res.json({ success: true, ...(await linkPastLeads(c.toObject())) });
  } catch (err) { fail(res, err, 'link'); }
  finally { if (marked) await Campaign.updateOne({ _id: cid }, { $set: { linkingAt: null } }).catch(() => {}); }
});

export default router;
