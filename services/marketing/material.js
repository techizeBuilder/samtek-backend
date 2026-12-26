// Feature 60 slice 3 (15 Dec 2026): Sales sends the library's material — from the lead card (a lead) and from the
// Marketing Content page (no lead). docs/client-features-2026-12/60-marketing-library-slice3-logic.md, -plan.md
//   materialFor — the files to offer: this lead's answered Sales Requests, the product's (marked ones first, then the
//                 rest, and what the Product Master holds outside the library), the company's General files.
//                 Never an Ad design, a file not approved yet, or another company's.
//   sendMaterial — one WhatsApp message or email with a line (type · title · link) per file; the lead's history, the
//                 files' shareCount and a "Share" record each (the Marketing Reports page counts those).
//   askMarketing — "Ask Marketing": a Sales Request for the lead and product, the Marketing Head's bell.
// Bounded: one product's files (100), 50 General files, 10 requests, 20 files a send. All by indexed fields.
import mongoose from 'mongoose';
import MarketingAsset from '../../models/MarketingAsset.js';
import MarketingShareLog from '../../models/MarketingShareLog.js';
import MarketingRequest from '../../models/MarketingRequest.js';
import Lead from '../../models/Lead.js';
import { Company } from '../../models/Company.js';
import { Item } from '../../models/Inventory.js';
import { addressOf, MARKS } from './library.js';
import { APPROVED } from './approval.js';
import { sendWhatsAppText } from '../whatsappService.js';
import { sendMaterialEmail } from '../emailService.js';
import { isPlaceholderEmail, realMobile } from '../leads/buyerKey.js';
import notificationService from '../notificationService.js';

export class MaterialError extends Error { constructor(status, message) { super(message); this.status = status; } }
const bad = (message, status = 400) => { throw new MaterialError(status, message); };

export const NOT_FOR_BUYERS = ['Ad design']; // decision C: for the ads, not for buyers
// Slice 4: a Testimonial only once its customer agreed to be shown publicly (decision E).
const OFFERED = { ...APPROVED, $nor: [{ kind: { $in: NOT_FOR_BUYERS } }, { kind: 'Testimonial', consent: { $ne: true } }] };
const KIND_ORDER = ['Brochure', 'Photo', 'Video', 'Spec sheet', 'Certificate', 'Company profile', 'Testimonial'];
const MARK_LABEL = { brochure: 'Current brochure', photo: 'Main photo', video: 'Current video' };
const MARK_ORDER = ['brochure', 'photo', 'video'];
export const MAX_SEND = 20;
const PER_PRODUCT = 100, GENERAL_MAX = 50, REQUESTS_MAX = 10;

const text = (v, max) => String(v ?? '').trim().slice(0, max);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isId = (v) => /^[0-9a-f]{24}$/i.test(String(v || ''));
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const companyOf = (user) => user.companyId?._id || user.companyId;
const storeOf = (user) => String(companyOf(user));
const nameOf = (user) => user.fullName || user.username || 'someone';

// ── Which product a lead is about (decision B: suggested, never saved) ──
const STOP = new Set(['machine', 'machines', 'plant', 'with', 'and', 'for', 'the', 'per', 'type', 'new', 'best', 'price', 'automatic', 'fully', 'semi', 'commercial', 'india', 'samtek', 'inch', 'model', 'heavy', 'duty', 'kg', 'hr', 'hp']);
const wordsOf = (s) => [...new Set(String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !STOP.has(w)))].slice(0, 12);

/**
 * Up to 5 products for a lead. F30 (25 Dec 2026): first the products picked on the lead (feature 68, by id, in their
 * order), exactly; then the rest from the words of its product text (typed titles, old leads), as before.
 */
export async function suggestProducts(user, textOfLead, picks = []) {
  const shape = (i) => ({ id: String(i._id), name: i.name, code: i.code || '' });
  const pickIds = [...new Set((picks || []).filter((p) => p?.kind === 'Product' && p.id).map((p) => String(p.id)))].slice(0, 5);
  const picked = pickIds.length ? await Item.find({ _id: { $in: pickIds }, store: storeOf(user), type: 'Product' }).select('name code').lean() : [];
  const byId = new Map(picked.map((i) => [String(i._id), i]));
  const first = pickIds.map((id) => byId.get(id)).filter(Boolean).map(shape);
  const words = wordsOf(textOfLead);
  if (!words.length || first.length >= 5) return first;
  const items = await Item.find({ store: storeOf(user), type: 'Product', $or: words.map((w) => ({ name: new RegExp(esc(w), 'i') })) })
    .select('name code').limit(200).lean();
  const taken = new Set(first.map((x) => x.id));
  return [...first, ...items
    .filter((i) => !taken.has(String(i._id)))
    .map((i) => { const n = String(i.name || '').toLowerCase(); return { i, score: words.filter((w) => n.includes(w)).length }; })
    .sort((a, b) => b.score - a.score || String(a.i.name).length - String(b.i.name).length)
    .map(({ i }) => shape(i))].slice(0, 5);
}

/** Products by name or code (the window's search). */
export async function findProducts(user, q) {
  const s = text(q, 80);
  const query = { store: storeOf(user), type: 'Product' };
  if (s) { const re = new RegExp(esc(s), 'i'); query.$or = [{ name: re }, { code: re }]; }
  const items = await Item.find(query).select('name code').sort({ name: 1, _id: 1 }).limit(20).lean();
  return { products: items.map((i) => ({ id: String(i._id), name: i.name, code: i.code || '' })) };
}

const ownItem = async (user, id) => {
  const i = isId(id) ? await Item.findOne({ _id: id, store: storeOf(user), type: 'Product' }).select('name code image brochureUrl videoUrl').lean() : null;
  if (!i) bad('Product not found.', 404);
  return i;
};

/** One library file as the window shows it. */
const row = (a, item) => {
  const url = addressOf(a);
  const as = item ? MARK_ORDER.find((k) => MARKS[k].kind === a.kind && item[MARKS[k].field] === url) : null;
  return { id: String(a._id), title: a.fileName, kind: a.kind || 'File', url, isLink: !!a.link, marked: as ? MARK_LABEL[as] : null, sentCount: a.shareCount || 0, from: 'library' };
};
const sortFiles = (files) => files.sort((a, b) => {
  const ma = a.marked ? MARK_ORDER.indexOf(Object.keys(MARK_LABEL).find((k) => MARK_LABEL[k] === a.marked)) : 9;
  const mb = b.marked ? MARK_ORDER.indexOf(Object.keys(MARK_LABEL).find((k) => MARK_LABEL[k] === b.marked)) : 9;
  if (ma !== mb) return ma - mb;
  const ka = KIND_ORDER.indexOf(a.kind), kb = KIND_ORDER.indexOf(b.kind);
  return (ka < 0 ? 99 : ka) - (kb < 0 ? 99 : kb);
});

/** The product's photo / brochure / video kept in the Product Master and not in the library ("From the Product Master"). */
const outsideOf = (item, have) => MARK_ORDER.filter((as) => item[MARKS[as].field] && !have.has(item[MARKS[as].field]))
  .map((as) => ({ id: `pm:${item._id}:${as}`, title: `${item.name} – ${MARK_LABEL[as].toLowerCase()}`, kind: MARKS[as].kind, url: item[MARKS[as].field],
    isLink: /^https?:/i.test(item[MARKS[as].field]), marked: MARK_LABEL[as], sentCount: 0, from: 'productMaster' }));

/** This lead's Sales Requests (newest first) with the files Marketing sent, if still offered. */
async function requestsOf(user, lead) {
  const reqs = await MarketingRequest.find({ company: companyOf(user), lead: lead._id }).sort({ createdAt: -1 }).limit(REQUESTS_MAX)
    .select('productName notes status rejectReason sentAssets createdAt resolvedAt').lean();
  const ids = [...new Set(reqs.flatMap((r) => (r.sentAssets || []).map(String)))];
  const assets = ids.length ? await MarketingAsset.find({ _id: { $in: ids }, company: companyOf(user), ...OFFERED }).lean() : [];
  const byId = new Map(assets.map((a) => [String(a._id), a]));
  return reqs.map((r) => ({
    id: String(r._id), product: r.productName, notes: r.notes || '', status: r.status, rejectReason: r.rejectReason || '', at: r.createdAt, answeredAt: r.resolvedAt || null,
    files: (r.sentAssets || []).map((x) => byId.get(String(x))).filter(Boolean).map((a) => row(a, null)),
  }));
}

/** The buyer's details the window starts from (never a placeholder number or email). */
const buyerOf = (lead) => (lead ? {
  name: lead.contactPerson || lead.companyName || '',
  mobile: realMobile(lead.mobile), // F2: no made-up number offered
  email: isPlaceholderEmail(lead.email) ? '' : (lead.email || ''),
} : null);

/** The window's content. lead: the lead (or null on Marketing Content); productId: the product picked. */
export async function materialFor(user, { lead = null, productId = '' } = {}) {
  const suggestions = lead ? await suggestProducts(user, lead.productRequired, lead.productPicks) : []; // F30: the picks first
  const pid = productId || suggestions[0]?.id || '';
  const item = pid ? await ownItem(user, pid) : null;
  const C = companyOf(user);
  const [own, general, requests] = await Promise.all([
    item ? MarketingAsset.find({ company: C, ...OFFERED, products: item._id }).sort({ createdAt: -1 }).limit(PER_PRODUCT).lean() : [],
    MarketingAsset.find({ company: C, ...OFFERED, general: true }).sort({ createdAt: -1 }).limit(GENERAL_MAX).lean(),
    lead ? requestsOf(user, lead) : [],
  ]);
  const productFiles = item ? sortFiles([...own.map((a) => row(a, item)), ...outsideOf(item, new Set(own.map(addressOf)))]) : [];
  return {
    suggestions,
    product: item ? { id: String(item._id), name: item.name, code: item.code || '' } : null,
    productFiles,
    generalFiles: sortFiles(general.filter((a) => !own.some((o) => String(o._id) === String(a._id))).map((a) => row(a, null))),
    requests,
    buyer: buyerOf(lead),
  };
}

/** The files a send may carry, checked again here: own company, offered, and the product's / General / this lead's answers. */
async function resolveFiles(user, { lead, productId, ids }) {
  const C = companyOf(user);
  const item = productId ? await ownItem(user, productId) : null;
  const libIds = ids.filter((x) => isId(x));
  const pm = ids.filter((x) => String(x).startsWith('pm:'));
  if (libIds.length + pm.length !== ids.length) bad('A file was not found.');
  const answered = lead ? new Set((await MarketingRequest.find({ company: C, lead: lead._id, status: 'Approved' }).select('sentAssets').limit(REQUESTS_MAX).lean()).flatMap((r) => (r.sentAssets || []).map(String))) : new Set();
  const assets = libIds.length ? await MarketingAsset.find({ _id: { $in: libIds.map(oid) }, company: C, ...OFFERED }).lean() : [];
  const files = [];
  for (const id of libIds) {
    const a = assets.find((x) => String(x._id) === id);
    const fits = a && (a.general || (item && (a.products || []).some((p) => String(p) === String(item._id))) || answered.has(id));
    if (!fits) bad('A file was not found, or it is not for this product.');
    files.push({ id, asset: a, title: a.fileName, kind: a.kind || 'File', url: addressOf(a) });
  }
  for (const key of pm) {
    const [, itemId, as] = String(key).split(':');
    if (!item || itemId !== String(item._id) || !MARKS[as] || !item[MARKS[as].field]) bad('A file was not found, or it is not for this product.');
    files.push({ id: key, asset: null, title: `${item.name} – ${MARK_LABEL[as].toLowerCase()}`, kind: MARKS[as].kind, url: item[MARKS[as].field] });
  }
  files.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); // in the order they were ticked
  return { item, files };
}

/** The page's own media address (the one it shows pictures from): an http(s) origin only. */
function originOf(base) {
  let u; try { u = new URL(text(base, 300)); } catch { bad('The page did not say where the files are.'); }
  if (!['http:', 'https:'].includes(u.protocol)) bad('The page did not say where the files are.');
  return u.origin;
}
const fullUrl = (url, origin) => (/^https?:\/\//i.test(url) ? url : `${origin}/${String(url).replace(/^\/+/, '')}`);

/**
 * Send. body: { files: [ids], method: 'WhatsApp' | 'Email', name, mobile, email, product, base }.
 * → { how: 'sent' | 'opened' | 'mailto', waMeUrl?, mailto?, recorded }
 */
export async function sendMaterial(user, { lead = null, body = {} } = {}) {
  const method = body.method === 'Email' ? 'Email' : body.method === 'WhatsApp' ? 'WhatsApp' : bad('Pick WhatsApp or Email.');
  const ids = [...new Set((Array.isArray(body.files) ? body.files : []).map((x) => String(x || '').trim()).filter(Boolean))];
  if (!ids.length) bad('Pick at least one file.');
  if (ids.length > MAX_SEND) bad(`At most ${MAX_SEND} files at once.`);
  const name = text(body.name, 80) || bad("Give the buyer's name.");
  const mobile = text(body.mobile, 20), email = text(body.email, 120).toLowerCase();
  if (method === 'WhatsApp' && String(mobile).replace(/\D/g, '').length < 10) bad('Give the mobile number.');
  if (method === 'Email') {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) bad('Give a correct email.');
    if (isPlaceholderEmail(email)) bad('That is a placeholder email, not the buyer\'s.');
  }
  const origin = originOf(body.base);
  const { item, files } = await resolveFiles(user, { lead, productId: text(body.product, 30), ids });
  const company = await Company.findById(companyOf(user)).select('name').lean();
  const companyName = company?.name || 'Our company';
  const lines = files.map((f) => ({ kind: f.kind, title: f.title, url: fullUrl(f.url, origin) }));
  const about = item?.name || lead?.productRequired || 'our products';
  const message = `Hi ${name}, here are the details of ${about} from ${companyName}:\n${lines.map((l) => `• ${l.kind} – ${l.title}: ${l.url}`).join('\n')}`;

  let how, waMeUrl = null, mailto = null;
  if (method === 'WhatsApp') {
    const r = await sendWhatsAppText({ companyId: companyOf(user), to: mobile, message });
    if (r.success) how = 'sent'; else { how = 'opened'; waMeUrl = r.waMeUrl || null; }
  } else {
    const r = await sendMaterialEmail({ companyId: companyOf(user), to: email, customerName: name, companyName, productName: about, files: lines });
    if (r.success) how = 'sent';
    else if (r.skipped) { how = 'mailto'; mailto = { to: email, subject: `${about} – ${companyName}`, body: message }; }
    else bad(`The email could not be sent: ${r.error || 'the mail server refused it'}.`, 502);
  }

  // The records. "opened" / "mailto": the app was opened with it ready; we can't know it went.
  const list = files.map((f) => `${f.kind} – ${f.title}`).join('; ');
  const recorded = how === 'sent' ? `Material sent by ${method}: ${list}`
    : `${method === 'WhatsApp' ? 'WhatsApp' : 'Email app'} opened to send: ${list}`;
  const by = nameOf(user), now = new Date();
  const lib = files.filter((f) => f.asset);
  await Promise.all([
    lead ? Lead.updateOne({ _id: lead._id, companyId: lead.companyId }, { $push: { history: { action: 'Material Sent', notes: recorded.slice(0, 1000), performedBy: user._id, byName: by, timestamp: now } } }) : null,
    lib.length ? MarketingAsset.updateMany({ _id: { $in: lib.map((f) => f.asset._id) } }, { $inc: { shareCount: 1 }, $set: { lastSharedAt: now } }) : null,
    lib.length ? MarketingShareLog.insertMany(lib.map((f) => ({ action: 'Share', asset: f.asset._id, assetName: f.title.slice(0, 200), performedBy: user._id, shareMethod: method, customerName: name,
      customerPhone: method === 'WhatsApp' ? mobile : '', customerEmail: method === 'Email' ? email : '', company: companyOf(user), lead: lead?._id || null }))) : null,
  ]);
  return { how, waMeUrl, mailto, recorded };
}

/** "Ask Marketing": a Sales Request for this lead. body: { product (id, optional), productName, notes }. */
export async function askMarketing(user, lead, body = {}) {
  const item = body.product ? await ownItem(user, body.product) : null;
  const productName = item?.name || text(body.productName, 120) || bad('Say which product.');
  const notes = text(body.notes, 500);
  const request = await MarketingRequest.create({ lead: lead._id, productId: item?._id || null, productName, notes, requestedBy: user._id, company: companyOf(user) });
  await Lead.updateOne({ _id: lead._id, companyId: lead.companyId }, { $push: { history: { action: 'Material Asked', notes: `Asked Marketing for material: ${productName}${notes ? ` (${notes})` : ''}`.slice(0, 1000), performedBy: user._id, byName: nameOf(user), timestamp: new Date() } } });
  try {
    await notificationService.createNotification({
      title: 'New Marketing Content Request',
      message: `${nameOf(user)} asks for material on "${productName}" (Lead ${lead.leadCode})${notes ? `: ${notes}` : ''}`,
      type: 'marketing', icon: 'megaphone', priority: 'high',
      targetRole: 'Marketing Head', targetCompanyId: companyOf(user),
      data: { requestId: request._id, leadId: lead._id, leadCode: lead.leadCode, productName, link: '/marketing/sales-requests' },
    });
  } catch (e) { console.error('[material] request bell failed:', e.message); }
  return { request: { id: String(request._id), product: productName, notes, status: request.status, at: request.createdAt } };
}

/** The lead the lead-card addresses work on (own company; ownLeadParam already checked who may open it). */
export async function leadFor(user, id) {
  const lead = isId(id) ? await Lead.findOne({ _id: id, companyId: companyOf(user) }).select('companyId leadCode contactPerson companyName mobile email productRequired productPicks assignedTo observer').lean() : null; // F30: + productPicks
  if (!lead) bad('Lead not found.', 404);
  return lead;
}
