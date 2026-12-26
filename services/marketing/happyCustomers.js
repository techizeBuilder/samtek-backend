// Feature 60 slice 4 (15 Dec 2026): happy customers → testimonials.
// docs/client-features-2026-12/60-marketing-library-slice4-logic.md, -plan.md
//   Happy customers are read live from where the ERP already knows them:
//     installation — the customer rated the installed machine 4 or 5 stars (DispatchOrder.feedback)
//     complaint    — the customer closed the complaint as satisfied from their email link (ServiceTicket.closure)
//   What Marketing did is kept in MarketingHappyCustomer (no record = "To ask"). "Got it" links a Testimonial of the
//   library and records that the customer agreed to be shown publicly (decision E): only such a testimonial is offered
//   to Sales and can be marked as posted.
// Bounded: the period (90 days by default) by the date indexes, at most page × 20 rows of each source per page.
import mongoose from 'mongoose';
import DispatchOrder from '../../models/DispatchOrder.js';
import ServiceTicket from '../../models/ComplaintServiceModel.js';
import MarketingAsset from '../../models/MarketingAsset.js';
import MarketingHappyCustomer from '../../models/MarketingHappyCustomer.js';
import { LibraryError } from './library.js';

export const AUTO_TEXT = 'Customer was satisfied with the service.'; // what a complaint gets when the customer typed nothing
export const MIN_STARS = 4;
export const STATUSES = ['To ask', 'Asked', 'Got it', 'Said no'];
const SOURCES = ['installation', 'complaint'];
const PAGE = 20, MAX_PAGE = 50, DAY = 86400000, ASKED_MAX = 5000;

const bad = (message, status = 400) => { throw new LibraryError(status, message); };
const text = (v, max) => String(v ?? '').trim().slice(0, max);
const isId = (v) => /^[0-9a-f]{24}$/i.test(String(v || ''));
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const companyOf = (user) => oid(user.companyId?._id || user.companyId);
const nameOf = (u) => u?.fullName || u?.username || 'someone';
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const indiaDay = (d) => new Date(new Date(d).getTime() + 19800000).toISOString().slice(0, 10);

/** { start, end } from "YYYY-MM-DD" (India days); the last 90 days when not given. */
export function rangeOf({ from, to } = {}, now = new Date()) {
  const end = isDay(to) ? new Date(`${to}T23:59:59.999+05:30`) : now;
  const start = isDay(from) ? new Date(`${from}T00:00:00+05:30`) : new Date(end.getTime() - 90 * DAY);
  if (start > end) bad('"From" must be before "To".');
  return { start, end };
}

const instQuery = (C, R) => ({ company: C, 'feedback.rating': { $gte: MIN_STARS }, 'feedback.collectedAt': { $gte: R.start, $lte: R.end } });
const compQuery = (C, R) => ({ companyId: C, 'closure.isSatisfied': true, 'closure.closedAt': { $gte: R.start, $lte: R.end } });
const COMP_FIELDS = 'customer.name customer.mobileNumber customer.email machine.machineType machine.model tokenId closure.feedbackComments closure.closedAt';

// F32 (25 Dec 2026): one row per customer and order, not per installed machine (an order of 2 Aata machines and a
// generator was 3 rows). Grouped in the database over the period: the newest machine's id is the row's id (what Marketing
// marks), the machines in one line, the lowest rating, the customer's words joined.
const machinesText = (names) => {
  const n = new Map(); for (const x of names) { const k = String(x || '').trim() || 'Machine'; n.set(k, (n.get(k) || 0) + 1); }
  return [...n].map(([k, c]) => (c > 1 ? `${k} ×${c}` : k)).join(', ');
};
const instRow = (g) => {
  const c = [...new Set((g.comments || []).map((x) => text(x, 2000)).filter(Boolean))].join(' · ').slice(0, 2000);
  return { source: 'installation', id: String(g.rep), units: (g.ids || []).map(String), customer: g.customer || '', phone: g.phone || '', email: g.email || '',
    machine: machinesText(g.machines || []), stars: g.stars ?? null, comment: c, ownWords: !!c, at: g.at || null, ref: g.ref || '' };
};
/** The installation groups of a period: [{ rep, ids, customer, phone, email, machines, stars, comments, at, ref }], newest first. */
const instGroups = (iq, idMatch, { limit } = {}) => DispatchOrder.aggregate([
  { $match: iq },
  { $sort: { 'feedback.collectedAt': -1, _id: -1 } },
  { $group: {
    _id: { o: { $ifNull: ['$orderId', '$_id'] }, c: '$customerName' },
    rep: { $first: '$_id' }, ids: { $push: '$_id' }, customer: { $first: '$customerName' }, phone: { $first: '$customerContact' }, email: { $first: '$customerEmail' },
    machines: { $push: { $ifNull: ['$machineName', '$machineCode'] } }, stars: { $min: '$feedback.rating' }, comments: { $push: '$feedback.comments' },
    at: { $max: '$feedback.collectedAt' }, ref: { $first: '$orderId' },
  } },
  ...(idMatch ? [{ $match: { ids: idMatch } }] : []),
  { $sort: { at: -1, rep: -1 } },
  { $facet: { rows: limit ? [{ $limit: limit }] : [], n: [{ $count: 'n' }] } },
]);
const compRow = (t) => {
  const c = text(t.closure?.feedbackComments, 2000), own = !!c && c !== AUTO_TEXT;
  return { source: 'complaint', id: String(t._id), customer: t.customer?.name || '', phone: t.customer?.mobileNumber || '', email: t.customer?.email || '',
    machine: [...new Set([t.machine?.machineType, t.machine?.model].map((x) => String(x || '').trim()).filter(Boolean))].join(' · '), /* 25 Dec 2026: once when type = model */ stars: null, comment: own ? c : '', ownWords: own, at: t.closure?.closedAt || null, ref: t.tokenId || '' };
};

/** The ids Marketing has a record for: { installation: [], complaint: [] } (of one status, or any). */
async function recordedIds(C, status = null) {
  const recs = await MarketingHappyCustomer.find({ company: C, ...(status ? { status } : {}) }).select('source sourceId').limit(ASKED_MAX).lean();
  return { installation: recs.filter((r) => r.source === 'installation').map((r) => r.sourceId), complaint: recs.filter((r) => r.source === 'complaint').map((r) => r.sourceId) };
}

/** GET /library/happy?from&to&status&page → { rows, total, page, pages, range } */
export async function listHappy(user, { from, to, status, page } = {}, now = new Date()) {
  const C = companyOf(user), R = rangeOf({ from, to }, now);
  const cq = compQuery(C, R);
  let instIds = null; // F32: an order counts as marked when any of its machines is
  if (status) {
    if (!STATUSES.includes(status)) bad('Unknown status.');
    if (status === 'To ask') { const ids = await recordedIds(C); instIds = { $nin: ids.installation }; cq._id = { $nin: ids.complaint }; }
    else { const ids = await recordedIds(C, status); instIds = { $in: ids.installation }; cq._id = { $in: ids.complaint }; }
  }
  const pg = Math.min(MAX_PAGE, Math.max(1, parseInt(page, 10) || 1)), need = pg * PAGE;
  const [[ig], comp, nc] = await Promise.all([
    instGroups(instQuery(C, R), instIds, { limit: need }),
    ServiceTicket.find(cq).select(COMP_FIELDS).sort({ 'closure.closedAt': -1, _id: -1 }).limit(need).lean(),
    ServiceTicket.countDocuments(cq),
  ]);
  const ni = ig?.n?.[0]?.n || 0;
  const rows = [...(ig?.rows || []).map(instRow), ...comp.map(compRow)].sort((a, b) => new Date(b.at) - new Date(a.at)).slice((pg - 1) * PAGE, pg * PAGE);
  // What Marketing did, for this page's rows only (an order: any of its machines, its own row's id first).
  const idsOf = (r) => (r.units?.length ? r.units : [r.id]);
  const recs = rows.length ? await MarketingHappyCustomer.find({ company: C, $or: SOURCES.map((s) => ({ source: s, sourceId: { $in: rows.filter((r) => r.source === s).flatMap(idsOf).map(oid) } })) })
    .populate('asset', 'fileName status kind').lean() : [];
  const rec = new Map(recs.map((r) => [`${r.source}:${r.sourceId}`, r]));
  const total = ni + nc;
  return {
    rows: rows.map(({ units, ...r }) => {
      const m = [r.id, ...(units || [])].map((x) => rec.get(`${r.source}:${x}`)).find(Boolean);
      return { ...r, status: m?.status || 'To ask', note: m?.note || '', byName: m?.byName || '', statusAt: m?.at || null,
        testimonial: m?.asset ? { id: String(m.asset._id), title: m.asset.fileName, status: m.asset.status || 'Approved' } : null };
    }),
    total, page: pg, pages: Math.max(1, Math.min(MAX_PAGE, Math.ceil(total / PAGE))), range: { from: indiaDay(R.start), to: indiaDay(R.end) },
  };
}

/** The source the row comes from, still a happy customer of this company. */
async function sourceOf(user, source, id) {
  if (!SOURCES.includes(source) || !isId(id)) bad('Customer not found.', 404);
  const C = companyOf(user);
  const doc = source === 'installation'
    ? await DispatchOrder.findOne({ _id: id, company: C, 'feedback.rating': { $gte: MIN_STARS } }).select('customerName').lean()
    : await ServiceTicket.findOne({ _id: id, companyId: C, 'closure.isSatisfied': true }).select('customer.name').lean();
  if (!doc) bad('Customer not found.', 404);
  return { C, name: source === 'installation' ? doc.customerName : doc.customer?.name };
}
/** A testimonial no longer of this customer: off the file (the agreement stays: the customer gave it). */
const unlink = (C, assetId) => (assetId ? MarketingAsset.updateOne({ _id: assetId, company: C }, { $set: { happyCustomer: null } }) : null);

/** POST /library/happy/:source/:id { status: 'To ask' | 'Asked' | 'Said no', note } */
export async function setStatus(user, source, id, { status, note } = {}) {
  const { C } = await sourceOf(user, source, id);
  if (!['To ask', 'Asked', 'Said no'].includes(status)) bad('Pick To ask, Asked or Said no. "Got it" is set by linking the testimonial.');
  const key = { company: C, source, sourceId: oid(id) };
  const old = await MarketingHappyCustomer.findOne(key).select('asset').lean();
  if (status === 'To ask') { await MarketingHappyCustomer.deleteOne(key); await unlink(C, old?.asset); return { status }; }
  await MarketingHappyCustomer.updateOne(key, { $set: { status, note: text(note, 500), by: user._id, byName: nameOf(user), at: new Date(), asset: null } }, { upsert: true });
  await unlink(C, old?.asset);
  return { status };
}

/** POST /library/happy/:source/:id/link { asset, consent: true } → "Got it", the testimonial marked as agreed. */
export async function linkTestimonial(user, source, id, { asset, consent, note } = {}) {
  const { C, name } = await sourceOf(user, source, id);
  if (consent !== true && consent !== 'true') bad('Tick that the customer agreed to be shown publicly.');
  const a = isId(asset) ? await MarketingAsset.findOne({ _id: asset, company: C, kind: 'Testimonial' }).select('happyCustomer').lean() : null;
  if (!a) bad('Pick a Testimonial of the library.');
  const key = { company: C, source, sourceId: oid(id) };
  const old = await MarketingHappyCustomer.findOne(key).select('_id asset note').lean();
  if (a.happyCustomer && String(a.happyCustomer) !== String(old?._id || '')) bad('That testimonial belongs to another customer.');
  const rec = await MarketingHappyCustomer.findOneAndUpdate(key, { $set: { status: 'Got it', note: note !== undefined ? text(note, 500) : (old?.note || ''), by: user._id, byName: nameOf(user), at: new Date(), asset: a._id } },
    { upsert: true, new: true }).lean();
  if (old?.asset && String(old.asset) !== String(a._id)) await unlink(C, old.asset);
  await MarketingAsset.updateOne({ _id: a._id }, { $set: { consent: true, happyCustomer: rec._id, customerName: text(name, 120) } });
  return { status: 'Got it' };
}

/** The Marketing Dashboard: happy customers since `since` that Marketing hasn't acted on. */
export async function notAskedCount(C, since, now = new Date()) {
  const R = { start: since, end: now };
  const [[ig], comp] = await Promise.all([
    instGroups(instQuery(C, R), null, { limit: 500 }), // F32: per customer and order
    ServiceTicket.find(compQuery(C, R)).select('_id').limit(500).lean(),
  ]);
  const groups = [...(ig?.rows || []).map((g) => g.ids), ...comp.map((d) => [d._id])];
  if (!groups.length) return 0;
  const done = new Set((await MarketingHappyCustomer.find({ company: C, sourceId: { $in: groups.flat() } }).select('sourceId').lean()).map((r) => String(r.sourceId)));
  return groups.filter((ids) => !ids.some((id) => done.has(String(id)))).length;
}
