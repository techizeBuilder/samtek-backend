// Feature 47 slice 2 (9 Dec 2026): the Sales Funnel report.
// docs/client-features-2026-12/47-marketing-slice2-funnel-logic.md (decided A–P as recommended).
//
// Which leads (A): those CREATED in the period, and how far each has got by today.
// The steps (B, N), each implying the ones before it:
//   Won        = result Won (older leads: status Won) or an order made from the lead (not cancelled / rejected)
//   Quotation  = won, or stage at/after the quotation stage, or a quotation sent from the ERP
//   Qualified  = quotation, or stage at/after the qualified stage
//   Contacted  = qualified, or the owner's first contact (slice 1), or stage at/after the contact stage
//   The stage NAME "Deal Won" alone is not won (the old system's stage was not reliable).
// Money (C, the 2 Dec rule): Billed = real Pakka bills (PAKKA_REAL) on the orders made from these leads; Collected =
// verified payments of the won leads. No deal value, no quotation amount, no cash.
// Speed: bounded by the period (at most 12 months): one grouped query over the period's leads; orders and quotations
// since the period began (neither can come before its lead); bills and payments of those few orders / won leads only.
import mongoose from 'mongoose';
import Lead from '../../models/Lead.js';
import Order from '../../models/Order.js';
import Sale from '../../models/Sale.js';
import User from '../../models/User.js';
import LeadPayment from '../../models/LeadPayment.js';
import LeadQuotationHistory from '../../models/LeadQuotationHistory.js';
import { PAKKA_REAL } from '../finance/financeSummary.js';
import { disciplineContext, groupOfReason, LOST_GROUPS } from '../leads/leadDiscipline.js';
import { funnelRange } from './ranges.js';
import Campaign from '../../models/Campaign.js';
import { spendByCampaign, monthsTouched } from '../campaigns/spend.js';
import {
  NOT_GIVEN, NOT_ASSIGNED, OTHER, sourceKey, productGroupOf, stateOf, capacityKgHr, capacityRange, CAPACITY_RANGES, median, pct,
} from './clean.js';
import { keyOf } from '../leads/buyerKey.js'; // feature 51
import { Item } from '../../models/Inventory.js'; // feature 80
import { productLabel } from '../../utils/productLabel.js'; // feature 80
import { LABELS } from '../leads/warmth.js'; // feature 55

const oid = (v) => new mongoose.Types.ObjectId(String(v));
const DAY = 86400000;
export const DEAD_ORDER = ['cancelled', 'rejected', 'rejected_by_service'];
// campaign / platform: feature 47 slice 3 (the lead's campaign, and that campaign's platform), with spend.
export const DIMENSIONS = ['source', 'product', 'capacity', 'region', 'industry', 'salesperson', 'campaign', 'platform', 'indiamartType', 'productPicked']; // feature 52: + IndiaMART's enquiry type; feature 80: + the Product Master product picked
export const NO_PICK = 'No product picked'; // feature 80
export const NO_CAMPAIGN = 'No campaign';
// Feature 56 (14 Dec 2026): a lead now lost for one of these was never a real enquiry, so lead quality leaves it out.
// docs/client-features-2026-12/56-valid-leads-report-footer-logic.md (decisions A, B, D).
export const NOT_VALID_REASONS = ['Junk Enquiry', 'Duplicate Leads', 'Invalid Contact Number'];
const r2 = (n) => Math.round((n || 0) * 100) / 100;
const per = (a, b) => (b ? r2(a / b) : null);

// ── The leads of the period, with the filters (they run in the database) ──
/**
 * The match for the period's leads. filters: { source, product, state, industry, owner } as the report labels them;
 * product / state / source are turned into the raw texts that clean to them (one distinct each, over the period).
 */
export async function periodMatch(cid, range, { filters = {}, hideOld = false, ctx } = {}) {
  const match = { companyId: cid, createdAt: { $gte: range.start, $lte: range.end } };
  if (hideOld) match.importBatch = null;
  const f = filters || {};
  const base = { companyId: cid, createdAt: match.createdAt };
  const rawIn = async (field, wanted, clean) => {
    const raw = await Lead.distinct(field, base);
    const hit = raw.filter((v) => clean(v) === wanted);
    if (wanted === NOT_GIVEN || wanted === OTHER) hit.push(null, ''); // blank texts
    return [...new Set(hit)];
  };
  if (f.source) {
    const want = sourceKey(f.source);
    match.source = { $in: (await Lead.distinct('source', base)).filter((v) => sourceKey(v) === want) };
  }
  if (f.product) match.productRequired = { $in: await rawIn('productRequired', f.product, (v) => productGroupOf(v, ctx.settings.productGroups)) };
  if (f.state) match.state = { $in: await rawIn('state', f.state, stateOf) };
  // Industry: the qualification's (slice 1), else the one the website form sent (lead.industry). 9 Dec fix.
  if (f.industry) {
    const none = { $in: [null, ''] };
    match.$and = [f.industry === NOT_GIVEN
      ? { 'qualification.industry': none, industry: none }
      : { $or: [{ 'qualification.industry': f.industry }, { 'qualification.industry': none, industry: f.industry }] }];
  }
  if (f.owner) match.assignedTo = f.owner === 'none' ? null : oid(f.owner);
  if (f.campaign) match.campaignId = f.campaign === 'none' ? null : oid(f.campaign); // slice 3
  return match;
}

/** The per-lead flags, as aggregation stages. */
function flagStages({ stages, settings, reasons }, orderLeadIds, quotedIds) {
  const at = { $indexOfArray: [stages, '$stage'] };
  // No such stage → never (a bare false in $project would mean "leave the field out", so it is a literal).
  const atLeast = (name) => { const i = name ? stages.indexOf(name) : -1; return i < 0 ? { $literal: false } : { $gte: [at, i] }; };
  const noResult = { $eq: [{ $ifNull: ['$result', null] }, null] };
  const notQualReasons = Object.keys(settings.lostGroups || {}).filter((r) => groupOfReason(r, settings.lostGroups) === 'Not qualified'); // feature 55
  return [
    { $project: {
      createdAt: 1, source: 1, productRequired: 1, state: 1, city: 1, assignedTo: 1, responseMinutes: 1, campaignId: 1, enquiryType: 1,
      nurtureReason: 1, nurture: { $eq: ['$result', 'Nurture'] }, // feature 54
      firstLabel: 1, lastLabel: 1, // feature 55
      productPicks: 1, // feature 80
      // The qualification's industry / capacity (slice 1), else what the website form sent (lead.industry, lead.capacity).
      industry: { $cond: [{ $gt: ['$qualification.industry', ''] }, '$qualification.industry', { $ifNull: ['$industry', ''] }] },
      capQ: { $cond: [{ $gt: ['$qualification.capacity', ''] }, '$qualification.capacity', { $ifNull: ['$capacity', ''] }] },
      capU: { $cond: [{ $gt: ['$qualification.capacity', ''] }, { $ifNull: ['$qualification.capacityUnit', ''] }, ''] },
      won: { $or: [{ $eq: ['$result', 'Won'] }, { $and: [noResult, { $eq: ['$status', 'Won'] }] }, { $in: ['$_id', orderLeadIds] }] },
      // Only compared with '' (the field holds the quotation PDF); never sent on.
      sent: { $or: [{ $gt: ['$quotation', ''] }, { $in: ['$_id', quotedIds] }] },
      stageQuote: atLeast(settings.quotationStage), stageQual: atLeast(settings.qualifiedStage), stageContact: atLeast(settings.contactStage),
      touched: { $ne: [{ $ifNull: ['$firstContactAt', null] }, null] },
      lostNow: { $or: [{ $eq: ['$result', 'Lost'] }, { $and: [noResult, { $in: ['$status', reasons] }] }] },
      reason: { $cond: [{ $gt: ['$lostReason', ''] }, '$lostReason', '$status'] },
    } },
    { $addFields: { quoted: { $or: ['$won', '$stageQuote', '$sent'] } } },
    { $addFields: { qualified: { $or: ['$quoted', '$stageQual'] } } },
    { $addFields: { contacted: { $or: ['$qualified', '$touched', '$stageContact'] }, lost: { $and: [{ $not: ['$won'] }, '$lostNow'] } } },
    // Feature 55 (decision D): lost for a "Not qualified" reason counts as that only, whatever its label was.
    { $addFields: {
      notQual: { $and: ['$lost', { $in: [{ $trim: { input: { $ifNull: ['$reason', ''] } } }, notQualReasons] }] },
      notValid: { $and: ['$lost', { $in: [{ $trim: { input: { $ifNull: ['$reason', ''] } } }, NOT_VALID_REASONS] }] }, // feature 56
    } },
  ];
}

const SUMS = {
  n: { $sum: 1 },
  c: { $sum: { $cond: ['$contacted', 1, 0] } },
  q: { $sum: { $cond: ['$qualified', 1, 0] } },
  o: { $sum: { $cond: ['$quoted', 1, 0] } },
  w: { $sum: { $cond: ['$won', 1, 0] } },
  l: { $sum: { $cond: ['$lost', 1, 0] } },
  // Feature 55: lead quality. nq = not qualified; f… / k… = the other leads by first / latest label; lb = labelled at all.
  nq: { $sum: { $cond: ['$notQual', 1, 0] } },
  lb: { $sum: { $cond: [{ $gt: ['$firstLabel', ''] }, 1, 0] } },
  // Feature 56: nv = not valid; nvq = not valid, though it had reached Qualified.
  nv: { $sum: { $cond: ['$notValid', 1, 0] } },
  nvq: { $sum: { $cond: [{ $and: ['$notValid', '$qualified'] }, 1, 0] } },
  ...Object.fromEntries(LABELS.flatMap((x) => [['f', '$firstLabel'], ['k', '$lastLabel']].map(([p, f]) => [p + x, { $sum: { $cond: [{ $and: [{ $not: ['$notQual'] }, { $eq: [f, x] }] }, 1, 0] } }]))),
};
/** Feature 55: one row's lead quality from its sums. Each view (first / current) + not qualified adds up to the leads. */
const QUALITY_SUMS = ['nq', 'lb', 'nv', 'nvq', ...LABELS.flatMap((x) => ['f' + x, 'k' + x])];
function qualityOf(s, leads) {
  const view = (p) => { const v = Object.fromEntries(LABELS.map((x) => [x, s[p + x] || 0])); return { ...v, none: leads - (s.nq || 0) - LABELS.reduce((a, x) => a + v[x], 0) }; };
  return { notQualified: s.nq || 0, labelled: s.lb || 0, first: view('f'), current: view('k') };
}
/** Feature 56: lead quality on the valid leads. The not-valid ones leave both sides, also those that had reached Qualified. */
function validOf(s, leads, qualified) {
  const validLeads = leads - (s.nv || 0), validQualified = qualified - (s.nvq || 0);
  return { validLeads, validQualified, leadQuality: pct(validQualified, validLeads) };
}
// The raw key of each breakdown (cleaned in JS: a few thousand distinct texts at most).
const RAW_KEY = {
  source: '$source',
  product: '$productRequired',
  capacity: { q: '$capQ', u: '$capU', p: { $cond: [{ $gt: ['$capQ', ''] }, null, '$productRequired'] } },
  region: '$state',
  industry: '$industry',
  salesperson: '$assignedTo',
  campaign: '$campaignId',
  platform: '$campaignId', // cleaned to the campaign's platform
  indiamartType: '$enquiryType', // feature 52
  productPicked: '$_pp', // feature 80: one document per distinct Product pick (PICK_STAGES below)
};
// Feature 80 (23 Dec 2026): docs/client-features-2026-12/80-funnel-product-master-breakdown-logic.md.
// A lead counts under each Product Master product it picked (decision A1), each id once; plants are left out (D2), so a
// lead with no Product pick keeps one document with no _pp and lands in the "No product picked" row (C1).
const PICK_STAGES = [
  { $addFields: { _pp: { $setUnion: [{ $map: { input: { $filter: { input: { $ifNull: ['$productPicks', []] }, cond: { $eq: ['$$this.kind', 'Product'] } } }, in: '$$this.id' } }] } } },
  { $unwind: { path: '$_pp', preserveNullAndEmptyArrays: true } },
];
const preStages = (dim) => (dim === 'productPicked' ? PICK_STAGES : []);
/** The distinct Product pick ids of a lead (as strings). */
const productPickIds = (l) => [...new Set((l.productPicks || []).filter((p) => p?.kind === 'Product' && p.id).map((p) => String(p.id)))];

/** The clean row label of a raw key, per breakdown. */
function cleaner(dim, ctx, names, camps = new Map()) {
  switch (dim) {
    case 'campaign': return (k) => (k ? (camps.has(String(k)) ? String(k) : 'gone') : 'none');
    case 'platform': return (k) => (k ? camps.get(String(k))?.platform || NO_CAMPAIGN : NO_CAMPAIGN);
    case 'source': return (k) => sourceKey(k) || '';
    case 'product': return (k) => productGroupOf(k, ctx.settings.productGroups);
    case 'capacity': return (k) => capacityRange(capacityKgHr(k?.q, k?.u, k?.p));
    case 'region': return (k) => stateOf(k);
    case 'industry': return (k) => String(k || '').trim() || NOT_GIVEN;
    case 'salesperson': return (k) => (k ? (names.get(String(k)) ? String(k) : 'unknown') : 'none');
    case 'indiamartType': return (k) => String(k || '').trim() || NOT_INDIAMART; // feature 52
    case 'productPicked': return (k) => (k ? String(k) : 'none'); // feature 80
    default: return () => OTHER;
  }
}

const NOT_INDIAMART = 'Not IndiaMART / no type'; // feature 52
const emptyRow = (key, label) => ({ key, label, leads: 0, contacted: 0, qualified: 0, quotation: 0, won: 0, lost: 0, billed: 0, collected: 0, ordersBilled: 0, reasons: {}, sums: {} });

/**
 * The report. → { period, settings, funnel, kpis, breakdowns: { source: rows, … }, lostReasons, response, options }
 * filters: { source, product, state, industry, owner }.
 */
export async function funnelReport(companyId, { period = 'month', from, to, filters = {}, hideOld = false, now = new Date(), range: given = null } = {}) {
  const cid = oid(companyId);
  // given: { start, end } from the dashboard (the same days of last month); otherwise the chosen period.
  const range = given ? { key: 'range', start: given.start, end: given.end } : funnelRange(period, { from, to, now });
  // The settings, the orders made from leads and the ERP quotations since the period began, together.
  const ctxP = disciplineContext(cid);
  const [ctx, orders, quotedIds, match, campList, spend] = await Promise.all([
    ctxP,
    Order.find({ companyId: cid, leadId: { $ne: null }, createdAt: { $gte: range.start }, status: { $nin: DEAD_ORDER } }).select('leadId createdAt').lean(),
    LeadQuotationHistory.distinct('leadId', { companyId: cid, sentAt: { $gte: range.start } }),
    ctxP.then((c) => periodMatch(cid, range, { filters, hideOld, ctx: c })),
    Campaign.find({ companyId: cid }).select('name platform monthlyBudget').lean(), // slice 3: a handful per company
    spendByCampaign(cid, range.start, range.end),
  ]);
  // Slice 3: spend follows only the Campaign filter. Any other filter (source, product, state, industry, salesperson,
  // old-system leads) can't split a campaign's spend, so the spend figures are left out ("–") rather than set against
  // part of the leads. With a Campaign filter, only that campaign's spend counts.
  const f0 = filters || {};
  const spendHidden = !!(f0.source || f0.product || f0.state || f0.industry || f0.owner || hideOld);
  if (spendHidden) { spend.byCampaign = new Map(); spend.total = 0; }
  else if (f0.campaign) {
    const only = f0.campaign === 'none' ? 0 : spend.byCampaign.get(String(f0.campaign)) || 0;
    spend.byCampaign = new Map(only ? [[String(f0.campaign), only]] : []);
    spend.total = only;
  }
  const camps = new Map(campList.map((c) => [String(c._id), c]));
  const orderLeadIds = [...new Set(orders.map((o) => String(o.leadId)))].map(oid);

  const groupFacet = (dim) => [...preStages(dim), { $group: { _id: RAW_KEY[dim], ...SUMS } }];
  const lostFacet = (dim) => [{ $match: { lost: true } }, ...preStages(dim), { $group: { _id: { k: RAW_KEY[dim], r: '$reason' }, n: { $sum: 1 } } }];
  const [agg] = await Lead.aggregate([
    { $match: match },
    ...flagStages(ctx, orderLeadIds, quotedIds),
    { $facet: {
      total: [{ $group: { _id: null, ...SUMS } }],
      // Platform groups by the same key as Campaign (the lead's campaign), so it is built from the campaign groups below.
      ...Object.fromEntries(DIMENSIONS.filter((d) => d !== 'platform').flatMap((d) => [[d, groupFacet(d)], [`${d}Lost`, lostFacet(d)]])),
      lostReasons: [{ $match: { lost: true } }, { $group: { _id: '$reason', n: { $sum: 1 } } }, { $sort: { n: -1 } }],
      nurtureReasons: [{ $match: { nurture: true } }, { $group: { _id: '$nurtureReason', n: { $sum: 1 } } }, { $sort: { n: -1 } }], // feature 54
      won: [{ $match: { won: true } }, { $project: { createdAt: 1, source: 1, productRequired: 1, state: 1, industry: 1, assignedTo: 1, capQ: 1, capU: 1, campaignId: 1, enquiryType: 1, productPicks: 1 } }],
      response: [{ $match: { responseMinutes: { $ne: null } } }, { $group: { _id: '$assignedTo', m: { $push: '$responseMinutes' } } }],
    } },
  ]).allowDiskUse(true);

  // Money of the won leads (a short list).
  const wonIds = agg.won.map((l) => l._id);
  const wonSet = new Set(wonIds.map(String));
  const myOrders = orders.filter((o) => wonSet.has(String(o.leadId)));
  const [bills, payments] = await Promise.all([
    myOrders.length ? Sale.aggregate([
      { $match: { companyId: cid, order: { $in: myOrders.map((o) => o._id) }, ...PAKKA_REAL } },
      { $group: { _id: '$order', s: { $sum: '$totalAmount' } } },
    ]) : [],
    wonIds.length ? LeadPayment.aggregate([
      { $match: { companyId: cid, leadId: { $in: wonIds }, status: 'Verified' } },
      { $group: { _id: '$leadId', s: { $sum: '$amount' } } },
    ]) : [],
  ]);
  const billedOf = new Map(bills.map((b) => [String(b._id), b.s]));
  const leadBilled = new Map(), leadOrdersBilled = new Map(), firstOrderAt = new Map();
  for (const o of myOrders) {
    const k = String(o.leadId), b = billedOf.get(String(o._id)) || 0;
    leadBilled.set(k, (leadBilled.get(k) || 0) + b);
    if (b) leadOrdersBilled.set(k, (leadOrdersBilled.get(k) || 0) + 1);
    if (!firstOrderAt.has(k) || o.createdAt < firstOrderAt.get(k)) firstOrderAt.set(k, o.createdAt);
  }
  const leadPaid = new Map(payments.map((p) => [String(p._id), p.s]));

  // Owner names (only this company's people).
  const ownerIds = [...new Set(agg.salesperson.map((r) => r._id).filter(Boolean).map(String))];
  const people = ownerIds.length ? await User.find({ _id: { $in: ownerIds }, companyId: cid }).select('fullName username').lean() : [];
  const names = new Map(people.map((u) => [String(u._id), u.fullName || u.username || 'Unknown']));
  // Feature 80: the picked products' current labels (one query, bounded by the products picked in the period).
  const pickIds = [...new Set(agg.productPicked.map((r) => r._id).filter(Boolean).map(String))];
  const pickItems = pickIds.length ? await Item.find({ _id: { $in: pickIds }, $or: [{ store: String(cid) }, { companyId: cid }] }).select('name machineDetails.variant').lean() : [];
  const pickLabel = new Map(pickItems.map((i) => [String(i._id), productLabel(i)]));

  // Rows per breakdown: merge the raw rows into the clean ones.
  const breakdowns = {};
  for (const dim of DIMENSIONS) {
    const clean = cleaner(dim, ctx, names, camps);
    const rows = new Map();
    const spell = new Map(); // source: the commonest spelling is the label
    const rowOf = (raw) => {
      const key = clean(raw);
      if (!rows.has(key)) rows.set(key, emptyRow(key, key));
      return rows.get(key);
    };
    const src = dim === 'platform' ? 'campaign' : dim;
    for (const r of agg[src]) {
      const row = rowOf(r._id);
      row.leads += r.n; row.contacted += r.c; row.qualified += r.q; row.quotation += r.o; row.won += r.w; row.lost += r.l;
      for (const k of QUALITY_SUMS) row.sums[k] = (row.sums[k] || 0) + r[k]; // feature 55
      if (dim === 'source') {
        const s = spell.get(row.key) || new Map();
        s.set(r._id ?? '', (s.get(r._id ?? '') || 0) + r.n); spell.set(row.key, s);
      }
    }
    for (const r of agg[`${src}Lost`]) { const row = rowOf(r._id.k); row.reasons[r._id.r || OTHER] = (row.reasons[r._id.r || OTHER] || 0) + r.n; }
    for (const l of agg.won) {
      if (dim === 'productPicked') { // feature 80: the money counts under each product the lead picked
        const k = String(l._id), ids = productPickIds(l);
        for (const id of ids.length ? ids : [null]) {
          const row = rowOf(id);
          row.billed += leadBilled.get(k) || 0; row.collected += leadPaid.get(k) || 0; row.ordersBilled += leadOrdersBilled.get(k) || 0;
        }
        continue;
      }
      const raw = dim === 'capacity' ? { q: l.capQ, u: l.capU, p: l.capQ ? null : l.productRequired }
        : dim === 'product' ? l.productRequired : dim === 'region' ? l.state : dim === 'salesperson' ? l.assignedTo
          : dim === 'campaign' || dim === 'platform' ? l.campaignId : dim === 'indiamartType' ? l.enquiryType : l[dim];
      const row = rowOf(raw), k = String(l._id);
      row.billed += leadBilled.get(k) || 0; row.collected += leadPaid.get(k) || 0; row.ordersBilled += leadOrdersBilled.get(k) || 0;
    }
    // Slice 3: campaigns (and their platforms) with spend in the period show even with no lead.
    if (dim === 'campaign') for (const id of spend.byCampaign.keys()) if (camps.has(id)) rowOf(id);
    if (dim === 'platform') for (const id of spend.byCampaign.keys()) if (camps.has(id)) rowOf(id);
    breakdowns[dim] = [...rows.values()].map((row) => {
      let label = row.key;
      let money = {};
      if (dim === 'campaign' || dim === 'platform') {
        const ids = dim === 'campaign' ? [row.key] : campList.filter((c) => c.platform === row.key).map((c) => String(c._id));
        const s = r2(ids.reduce((a, id) => a + (spend.byCampaign.get(id) || 0), 0));
        const none = row.key === 'none' || row.key === NO_CAMPAIGN;
        money = none || spendHidden ? { spend: null, cpl: null, qualifiedCpl: null, costPerOrder: null, roas: null } : {
          spend: s, cpl: s ? per(s, row.leads) : null, qualifiedCpl: s ? per(s, row.qualified) : null,
          costPerOrder: s ? per(s, row.won) : null, roas: s ? r2(row.billed / s) : null,
        };
        if (dim === 'campaign') {
          const c = camps.get(row.key);
          label = row.key === 'none' ? NO_CAMPAIGN : c ? c.name : 'Removed campaign';
          if (c) money.budgetUsed = c.monthlyBudget ? pct(s, c.monthlyBudget * monthsTouched(range.start, range.end)) : null;
          if (c) money.platform = c.platform;
        }
      }
      if (dim === 'source') {
        const best = [...(spell.get(row.key) || new Map()).entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
        label = String(best || '').trim() || NOT_GIVEN;
      } else if (dim === 'salesperson') label = row.key === 'none' ? NOT_ASSIGNED : names.get(row.key) || 'Someone no longer here';
      else if (dim === 'productPicked') label = row.key === 'none' ? NO_PICK : pickLabel.get(row.key) || 'Removed product'; // feature 80
      const top = Object.entries(row.reasons).sort((a, b) => b[1] - a[1])[0];
      const { reasons, sums, ...rest } = row;
      const quality = qualityOf(sums, row.leads); // feature 55
      // Feature 54: the row's lost leads in the 4 groups.
      const lostGroups = Object.fromEntries(LOST_GROUPS.map((x) => [x, 0]));
      for (const [r, n] of Object.entries(reasons)) lostGroups[groupOfReason(r, ctx.settings.lostGroups)] += n;
      return { ...rest, ...money, label, leadToOrder: pct(row.won, row.leads), topLostReason: top ? { reason: top[0], count: top[1] } : null, lostGroups, quality, hotPct: pct(quality.first.Hot, row.leads), ...validOf(sums, row.leads, row.qualified) };
    }).sort(dim === 'capacity'
      ? (a, b) => CAPACITY_RANGES.indexOf(a.key) - CAPACITY_RANGES.indexOf(b.key)
      : dim === 'campaign' || dim === 'platform'
        ? (a, b) => (a.label === NO_CAMPAIGN) - (b.label === NO_CAMPAIGN) || (b.spend || 0) - (a.spend || 0) || b.leads - a.leads || a.label.localeCompare(b.label)
        : dim === 'productPicked' // feature 80: "No product picked" last
          ? (a, b) => (a.key === 'none') - (b.key === 'none') || b.leads - a.leads || a.label.localeCompare(b.label)
          : (a, b) => b.leads - a.leads || a.label.localeCompare(b.label));
  }

  // The funnel and the KPIs.
  const t = agg.total[0] || { n: 0, c: 0, q: 0, o: 0, w: 0, l: 0 };
  let billed = 0, collected = 0, stillToCollect = 0, ordersBilled = 0;
  for (const id of wonIds.map(String)) {
    const b = leadBilled.get(id) || 0, p = leadPaid.get(id) || 0;
    billed += b; collected += p; ordersBilled += leadOrdersBilled.get(id) || 0;
    if (b) stillToCollect += Math.max(0, b - p); // never below 0, so a payment above the bill shows nothing
  }
  // Feature 54: the lost reasons in their 4 groups (the company's map; a reason not grouped is Other), overall and per
  // breakdown row; and the period's Nurture leads per reason.
  const gmap = ctx.settings.lostGroups;
  const toGroups = (pairs) => { const g = Object.fromEntries(LOST_GROUPS.map((x) => [x, 0])); for (const [r, n] of pairs) g[groupOfReason(r, gmap)] += n; return g; };
  const lostGroupTotals = toGroups(agg.lostReasons.map((r) => [r._id || OTHER, r.n]));
  // Feature 51: buyers = different buyers among the period's leads (the key, else the last 10 digits for a lead not yet
  // given a key, else the lead itself). Bounded by the period; two fields per lead.
  const buyerRows = await Lead.find(match).select('mobile mobileKey').lean();
  const buyers = new Set(buyerRows.map((l) => l.mobileKey || keyOf(l.mobile) || String(l._id))).size; // keyOf skips the 0000000000 placeholder
  const daysToWin = median(agg.won.filter((l) => firstOrderAt.has(String(l._id)))
    .map((l) => Math.max(0, (new Date(firstOrderAt.get(String(l._id))).getTime() - new Date(l.createdAt).getTime()) / DAY)));
  const limit = (ctx.settings.firstContactHours || 4) * 60;
  const respOf = (list) => ({ median: median(list), within: list.filter((m) => m <= limit).length, count: list.length, withinPct: pct(list.filter((m) => m <= limit).length, list.length) });
  const allResp = agg.response.flatMap((r) => r.m);

  const quality = qualityOf(t, t.n); // feature 55
  const valid = validOf(t, t.n, t.q); // feature 56
  return {
    period: { key: range.key, start: range.start, end: range.end, from: range.from, to: range.to },
    settings: {
      contactStage: ctx.settings.contactStage, qualifiedStage: ctx.settings.qualifiedStage, quotationStage: ctx.settings.quotationStage,
      firstContactHours: ctx.settings.firstContactHours, productGroups: ctx.settings.productGroups.map((g) => g.name),
    },
    funnel: {
      leads: t.n, buyers, contacted: t.c, qualified: t.q, quotation: t.o, won: t.w, lost: t.l, open: t.n - t.w - t.l,
      billed: Math.round(billed * 100) / 100, ordersBilled, collected: Math.round(collected * 100) / 100, stillToCollect: Math.round(stillToCollect * 100) / 100,
    },
    kpis: {
      contactRate: pct(t.c, t.n), leadQuality: valid.leadQuality, validLeads: valid.validLeads, validQualified: valid.validQualified, quotationRate: pct(t.o, t.q), quotationToOrder: pct(t.w, t.o),
      leadToOrder: pct(t.w, t.n), winRateClosed: pct(t.w, t.w + t.l), daysToWin,
      response: respOf(allResp),
      // Slice 3: campaign spend of the period (all leads in the "per lead" figures; Pakka billed for ROAS).
      spend: spend.total, cpl: spend.total ? per(spend.total, t.n) : null, qualifiedCpl: spend.total ? per(spend.total, t.q) : null,
      costPerOrder: spend.total ? per(spend.total, t.w) : null, roas: spend.total ? r2(billed / spend.total) : null,
    },
    generalSpend: spend.general,
    quality, hotPct: pct(quality.first.Hot, t.n), // feature 55
    spendHidden,
    breakdowns,
    lostReasons: agg.lostReasons.map((r) => ({ reason: r._id || OTHER, count: r.n, share: pct(r.n, t.l), group: groupOfReason(r._id || OTHER, gmap) })),
    lostGroups: LOST_GROUPS.map((g) => ({ group: g, count: lostGroupTotals[g], share: pct(lostGroupTotals[g], t.l) })), // feature 54
    nurtureReasons: agg.nurtureReasons.map((r) => ({ reason: String(r._id || '').trim() || 'Not given', count: r.n })), // feature 54
    response: agg.response.map((r) => ({
      person: r._id ? String(r._id) : 'none',
      name: r._id ? names.get(String(r._id)) || 'Someone no longer here' : NOT_ASSIGNED,
      ...respOf(r.m),
    })).sort((a, b) => (a.median ?? 1e9) - (b.median ?? 1e9)),
  };
}

/** The filter choices for the period (no filters applied): sources, product groups, states, industries, salespeople. */
export async function funnelOptions(companyId, { period = 'month', from, to, now = new Date() } = {}) {
  const cid = oid(companyId);
  const range = funnelRange(period, { from, to, now });
  const ctx = await disciplineContext(cid);
  const base = { companyId: cid, createdAt: { $gte: range.start, $lte: range.end } };
  const [sources, products, states, industries, owners] = await Promise.all([
    Lead.distinct('source', base), Lead.distinct('productRequired', base), Lead.distinct('state', base),
    // The industry each lead counts under: the qualification's, else the website form's.
    Lead.aggregate([{ $match: base }, { $group: { _id: { $cond: [{ $gt: ['$qualification.industry', ''] }, '$qualification.industry', { $ifNull: ['$industry', ''] }] } } }]).then((r) => r.map((x) => x._id)),
    Lead.distinct('assignedTo', base),
  ]);
  const people = await User.find({ _id: { $in: owners.filter(Boolean) }, companyId: cid }).select('fullName username').lean();
  const uniq = (a) => [...new Set(a)].sort((x, y) => x.localeCompare(y));
  const srcByKey = new Map();
  for (const s of sources) { const k = sourceKey(s); if (k && !srcByKey.has(k)) srcByKey.set(k, String(s).trim()); }
  return {
    sources: [...srcByKey.values()].sort((a, b) => a.localeCompare(b)),
    products: uniq(products.map((p) => productGroupOf(p, ctx.settings.productGroups))),
    states: uniq(states.map(stateOf)),
    industries: uniq([...industries.map((i) => String(i || '').trim() || NOT_GIVEN), ...(industries.length ? [] : [NOT_GIVEN])]),
    salespeople: [...people.map((u) => ({ id: String(u._id), name: u.fullName || u.username })).sort((a, b) => a.name.localeCompare(b.name)),
      ...(owners.some((o) => !o) ? [{ id: 'none', name: NOT_ASSIGNED }] : [])],
  };
}

/** Cities inside one state (the drill-down): the top 20 by leads, the rest as "Other cities". */
export async function funnelCities(companyId, { period = 'month', from, to, filters = {}, hideOld = false, state, now = new Date() } = {}) {
  const cid = oid(companyId);
  const range = funnelRange(period, { from, to, now });
  const ctx = await disciplineContext(cid);
  const [orders, quotedIds, match] = await Promise.all([
    Order.find({ companyId: cid, leadId: { $ne: null }, createdAt: { $gte: range.start }, status: { $nin: DEAD_ORDER } }).select('leadId').lean(),
    LeadQuotationHistory.distinct('leadId', { companyId: cid, sentAt: { $gte: range.start } }),
    periodMatch(cid, range, { filters: { ...filters, state }, hideOld, ctx }),
  ]);
  const rows = await Lead.aggregate([
    { $match: match },
    ...flagStages(ctx, [...new Set(orders.map((o) => String(o.leadId)))].map(oid), quotedIds),
    { $group: { _id: { $toLower: { $trim: { input: { $ifNull: ['$city', ''] } } } }, label: { $first: '$city' }, ...SUMS } },
    { $sort: { n: -1 } },
  ]);
  const shape = (r, label) => ({ label, leads: r.n, contacted: r.c, qualified: r.q, quotation: r.o, won: r.w, lost: r.l });
  const named = rows.filter((r) => r._id);
  const top = named.slice(0, 20).map((r) => shape(r, String(r.label).trim()));
  const rest = [...named.slice(20), ...rows.filter((r) => !r._id)];
  if (rest.length) {
    const sum = rest.reduce((a, r) => { for (const k of ['n', 'c', 'q', 'o', 'w', 'l']) a[k] += r[k]; return a; }, { n: 0, c: 0, q: 0, o: 0, w: 0, l: 0 });
    top.push(shape(sum, named.length > 20 ? 'Other cities / not given' : NOT_GIVEN));
  }
  return { state, rows: top };
}
