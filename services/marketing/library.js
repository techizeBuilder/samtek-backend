// Feature 60 slice 1 (14 Dec 2026): the Marketing Library.
// docs/client-features-2026-12/60-marketing-library-logic.md, -plan.md
//   One library, many files: each has a kind and its products, or is general. Nothing is replaced: marking another photo
//   keeps the old one, and a photo / brochure / video a product already had is brought in before it is taken off.
//   The marker ("Main photo (quotation)", "Current brochure", "Current video") is the product's own field; see MARKS.
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import MarketingAsset, { ASSET_KINDS } from '../../models/MarketingAsset.js';
import MarketingShareLog from '../../models/MarketingShareLog.js';
import { Item } from '../../models/Inventory.js';
import { getFileType } from '../../middleware/marketingUpload.js';
import { APPROVED, PUBLIC_DIR, DRAFT_DIR, isApproved, moveFile, nextState, approvesNow, tellNext, adminKinds } from './approval.js'; // slice 2
import { agencyForFile, AgencyError } from './agencies.js'; // feature 62
import MarketingAgency from '../../models/MarketingAgency.js';

export class LibraryError extends Error { constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; } }
const bad = (m) => { throw new LibraryError(400, m); };

const IMAGE = ['JPG', 'JPEG', 'PNG', 'WEBP'], VIDEO = ['MP4', 'MOV'], WORD = ['DOC', 'DOCX'];
/** What each kind takes. LINK = a YouTube / Google Drive address instead of a file. */
export const ACCEPTS = {
  Photo: IMAGE, Video: [...VIDEO, 'LINK'], Brochure: ['PDF'], 'Spec sheet': ['PDF', ...WORD], 'Ad design': [...IMAGE, ...VIDEO, 'PDF'],
  Certificate: ['PDF', ...IMAGE], 'Company profile': ['PDF', ...WORD], Testimonial: [...VIDEO, ...IMAGE, 'PDF', 'LINK'],
};
/** The markers: the product's field, and the kind that can carry it. */
export const MARKS = { photo: { field: 'image', kind: 'Photo' }, brochure: { field: 'brochureUrl', kind: 'Brochure' }, video: { field: 'videoUrl', kind: 'Video' } };
const markOf = (kind) => Object.keys(MARKS).find((k) => MARKS[k].kind === kind) || null;
const MARK_NAME = { photo: 'main photo', brochure: 'current brochure', video: 'current video' };
export const MAX_FILES = 10;
const PAGE = 24;

const text = (v, max) => String(v ?? '').trim().slice(0, max);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isId = (v) => /^[0-9a-f]{24}$/i.test(String(v || ''));
const companyOf = (user) => user.companyId?._id || user.companyId;
const storeOf = (user) => String(companyOf(user));
/** The address a product field holds for this file: "/uploads/marketing/x.jpg", or the link. */
export const addressOf = (a) => a.link || (a.fileUrl ? `/${String(a.fileUrl).replace(/^\/+/, '')}` : '');
const spellings = (url) => (url.startsWith('/') ? [url, url.slice(1)] : [url]);
const log = (user, action, assetName, asset = null) => MarketingShareLog.create({ action, asset, assetName: text(assetName, 200), performedBy: user._id, company: companyOf(user) })
  .catch((e) => console.error('[library] audit line failed:', e.message));
const onDisk = (url) => path.join(process.cwd(), url.replace(/^\/+/, ''));
export const dropFiles = (files = []) => { for (const f of files) { try { fs.unlinkSync(f.path); } catch { /* already gone */ } } };

/** Only YouTube and Google Drive, over https. */
function readLink(v) {
  let u; try { u = new URL(text(v, 500)); } catch { bad('Give the full link, like https://youtu.be/…'); }
  const host = u.hostname.toLowerCase().replace(/^(www|m)\./, '');
  if (u.protocol !== 'https:' || !['youtube.com', 'youtu.be', 'drive.google.com'].includes(host)) bad('Only a YouTube or Google Drive link (https).');
  return u.href;
}
const listOf = (v) => { if (Array.isArray(v)) return v; const s = text(v, 5000); if (!s) return []; if (s.startsWith('[')) { try { const a = JSON.parse(s); if (Array.isArray(a)) return a; } catch { /* a plain text */ } } return s.split(','); };
const tagsOf = (v) => [...new Set(listOf(v).map((t) => text(t, 40)).filter(Boolean))].slice(0, 20);
/** Feature 62: the agency and its scope line (checked: the company's, a library line of that agency). */
async function agencyOf(user, agency, line) {
  try { return await agencyForFile(companyOf(user), agency, line); } catch (e) { if (e instanceof AgencyError) bad(e.message); throw e; }
}
/** The own company's products of these ids. */
async function productsOf(user, raw) {
  const ids = [...new Set(listOf(raw).map((x) => String(x).trim()).filter(Boolean))];
  if (ids.length > 50) bad('At most 50 products on one file.');
  if (ids.some((id) => !isId(id))) bad('Unknown product.');
  const items = ids.length ? await Item.find({ _id: { $in: ids }, store: storeOf(user) }).select('name').lean() : [];
  if (items.length !== ids.length) bad('A product is not in your company.');
  return items;
}
export const own = async (user, id) => {
  const a = isId(id) ? await MarketingAsset.findOne({ _id: id, company: companyOf(user) }) : null;
  if (!a) throw new LibraryError(404, 'File not found.');
  return a;
};
const ownItem = async (user, id) => {
  const i = isId(id) ? await Item.findOne({ _id: id, store: storeOf(user) }).select('name code image brochureUrl videoUrl').lean() : null;
  if (!i) throw new LibraryError(404, 'Product not found.');
  return i;
};

/** The rows as the page shows them: the address, the products' names, and where each one is marked. */
export async function view(user, rows) {
  const ids = [...new Set(rows.flatMap((r) => (r.products || []).map(String)))];
  const items = ids.length ? await Item.find({ _id: { $in: ids }, store: storeOf(user) }).select('name code image brochureUrl videoUrl').lean() : [];
  const byId = new Map(items.map((i) => [String(i._id), i]));
  // Feature 62: the agency that made it.
  const agIds = [...new Set(rows.map((r) => r.agency).filter(Boolean).map(String))];
  const agNames = new Map((agIds.length ? await MarketingAgency.find({ _id: { $in: agIds } }).select('name').lean() : []).map((x) => [String(x._id), x.name]));
  const decides = new Set();
  for (const r of rows) if (r.status === 'Waiting' && await approvesNow(user, r)) decides.add(String(r._id));
  // F28 (25 Dec 2026): what "send" really does. The Marketing Head sending somebody else's file approves it (their send is
  // their approval): a photo goes public at once, a Company Admin type goes on to the Company Admin. The page words it so.
  const toAdmin = user.role === 'Marketing Head' && rows.some((r) => ['Draft', 'Sent back'].includes(r.status)) ? new Set(await adminKinds(companyOf(user))) : new Set();
  const sendAsOf = (r) => (user.role !== 'Marketing Head' || String(r.uploadedBy?._id || r.uploadedBy) === String(user._id) ? 'send' : toAdmin.has(r.kind) ? 'approveToAdmin' : 'approve');
  return rows.map((r) => {
    const url = addressOf(r), as = markOf(r.kind), mine = (r.products || []).map((p) => byId.get(String(p))).filter(Boolean);
    return {
      id: String(r._id), title: r.fileName, kind: r.kind || null, fileType: r.fileType, isLink: !!r.link,
      // Slice 2. Not approved yet: no public address, the page opens it through /:id/file.
      url: isApproved(r) || r.link ? url : null, status: r.status || 'Approved', waitingFor: r.status === 'Waiting' ? r.waitingFor : null,
      sentBack: r.status === 'Sent back' && r.sentBack ? { name: r.sentBack.name, at: r.sentBack.at, comment: r.sentBack.comment } : null,
      approvals: (r.approvals || []).map((x) => ({ name: x.name, role: x.role, at: x.at })), posts: (r.published || []).map((x) => ({ id: String(x._id), platform: x.platform, url: x.url, at: x.at, byName: x.byName })),
      canApprove: decides.has(String(r._id)), canSend: ['Draft', 'Sent back'].includes(r.status) && (String(r.uploadedBy?._id || r.uploadedBy) === String(user._id) || user.role === 'Marketing Head'), sendAs: sendAsOf(r), rev: new Date(r.updatedAt || r.createdAt || 0).getTime(), /* F29: changes when the file is swapped */ general: !!r.general, tags: r.tags || [], note: r.description || '',
      products: mine.map((i) => ({ id: String(i._id), name: i.name, code: i.code, marked: !!as && i[MARKS[as].field] === url })),
      markAs: as, uploadedBy: r.uploadedBy?.fullName || '', createdAt: r.createdAt,
      sentCount: r.shareCount || 0, lastSentAt: r.lastSharedAt || null, // slice 3: sent to buyers
      consent: !!r.consent, customerName: r.customerName || '', // slice 4: a testimonial's customer agreed
      agency: r.agency ? { id: String(r.agency), name: agNames.get(String(r.agency)) || '' } : null, agencyLine: r.agencyLine ? String(r.agencyLine) : null, // feature 62
    };
  });
}

/** Files, the newest first, 24 a page. */
export async function listFiles(user, { kind, product, general, q, page, show } = {}) {
  // show=approval: everything not approved yet (waiting first, the longest waiting on top); otherwise the approved files.
  const open = show === 'approval', NOT_YET = { status: { $in: ['Waiting', 'Sent back', 'Draft'] } };
  const query = { company: companyOf(user), ...(open ? NOT_YET : APPROVED) };
  if (kind) { if (!ASSET_KINDS.includes(String(kind))) bad('Unknown type.'); query.kind = String(kind); }
  if (product) { if (!isId(product)) bad('Unknown product.'); query.products = product; }
  if (general === '1') query.general = true;
  const s = text(q, 80); if (s) { const re = new RegExp(esc(s), 'i'); query.$or = [{ fileName: re }, { tags: re }, { product: re }]; }
  const pg = Math.max(1, parseInt(page, 10) || 1);
  const [rows, total] = await Promise.all([
    MarketingAsset.find(query).sort(open ? { status: -1, sentAt: 1, _id: 1 } : { createdAt: -1, _id: -1 }).skip((pg - 1) * PAGE).limit(PAGE).populate('uploadedBy', 'fullName').lean(),
    MarketingAsset.countDocuments(query),
  ]);
  return { files: await view(user, rows), total, page: pg, pages: Math.max(1, Math.ceil(total / PAGE)), notApproved: await MarketingAsset.countDocuments({ company: companyOf(user), ...NOT_YET }) };
}

/** Products by name or code, with how many files each has. */
export async function searchProducts(user, { q, page } = {}) {
  const query = { store: storeOf(user), type: 'Product' };
  const s = text(q, 80); if (s) { const re = new RegExp(esc(s), 'i'); query.$or = [{ name: re }, { code: re }]; }
  const pg = Math.max(1, parseInt(page, 10) || 1);
  const [items, total] = await Promise.all([Item.find(query).select('name code image brochureUrl videoUrl').sort({ name: 1, _id: 1 }).skip((pg - 1) * 20).limit(20).lean(), Item.countDocuments(query)]);
  const n = new Map((await MarketingAsset.aggregate([{ $match: { company: new mongoose.Types.ObjectId(storeOf(user)), products: { $in: items.map((i) => i._id) } } }, { $unwind: '$products' }, { $group: { _id: '$products', n: { $sum: 1 } } }])).map((r) => [String(r._id), r.n]));
  return { products: items.map((i) => ({ id: String(i._id), name: i.name, code: i.code, image: i.image || '', photo: !!i.image, brochure: !!i.brochureUrl, video: !!i.videoUrl, files: n.get(String(i._id)) || 0 })), total, page: pg, pages: Math.max(1, Math.ceil(total / 20)) };
}

/** One product: its files, and what it uses that isn't one of them ("Set from the Product Master"). */
export async function productFiles(user, itemId) {
  const item = await ownItem(user, itemId);
  const rows = await MarketingAsset.find({ company: companyOf(user), products: item._id }).sort({ kind: 1, createdAt: -1 }).limit(200).populate('uploadedBy', 'fullName').lean();
  const have = new Set(rows.map(addressOf));
  const outside = Object.entries(MARKS).filter(([, m]) => item[m.field] && !have.has(item[m.field])).map(([as, m]) => ({ as, url: item[m.field] }));
  return { product: { id: String(item._id), name: item.name, code: item.code }, files: await view(user, rows), outside };
}

/** Add one or more files, or one link. files: multer's. The caller removes the files when this throws. */
export async function addFiles(user, body = {}, files = []) {
  const kind = String(body.kind || '');
  if (!ASSET_KINDS.includes(kind)) bad('Pick what kind of file it is.');
  const items = await productsOf(user, body.products), general = body.general === true || body.general === 'true' || body.general === '1';
  if (!items.length && !general) bad('Pick the product(s), or General.');
  const ag = await agencyOf(user, body.agency || undefined, body.agencyLine || undefined); // feature 62: made by an agency
  const title = text(body.title, 120), common = { ...ag, kind, products: items.map((i) => i._id), product: items.map((i) => i.name).join(', ').slice(0, 1000), general, tags: tagsOf(body.tags), description: text(body.note, 500), uploadedBy: user._id, company: companyOf(user) };
  let docs;
  if (text(body.link, 500)) {
    if (files.length) bad('Give a file or a link, not both.');
    if (!ACCEPTS[kind].includes('LINK')) bad(`${kind}: a file, not a link.`);
    if (!title) bad('Give it a title.');
    docs = [{ ...common, fileName: title, fileType: 'LINK', link: readLink(body.link) }];
  } else {
    if (!files.length) bad('Choose a file.');
    const wrong = files.find((f) => !ACCEPTS[kind].includes(getFileType(f.mimetype)));
    if (wrong) bad(`${kind} takes ${ACCEPTS[kind].filter((x) => x !== 'LINK').join(', ')}; "${text(wrong.originalname, 60)}" is something else.`);
    docs = files.map((f, i) => ({ ...common, fileName: title ? (files.length > 1 ? `${title} ${i + 1}` : title) : text(path.parse(f.originalname).name, 120) || kind, titleFromFile: !title, originalName: text(f.originalname, 200), fileType: getFileType(f.mimetype), fileUrl: `${DRAFT_DIR}${f.filename}` })); // no leading slash, as the Sales Requests pages read it
  }
  // Slice 2: where it stands. An approved one (the Marketing Head's own) goes public at once.
  const state = await nextState(user, kind, { send: !(body.send === 'false' || body.send === false) });
  if (state.status === 'Approved') for (const d of docs) if (d.fileUrl) d.fileUrl = moveFile(d.fileUrl, PUBLIC_DIR);
  const made = await MarketingAsset.insertMany(docs.map((d) => ({ ...d, ...state })));
  for (const a of made) log(user, 'Upload', a.fileName, a._id);
  await tellNext(user, made);
  return { files: await view(user, made.map((a) => a.toObject())) };
}

const TYPE_OF_EXT = { '.jpg': 'JPG', '.jpeg': 'JPG', '.png': 'PNG', '.webp': 'WEBP', '.mp4': 'MP4', '.mov': 'MOV', '.pdf': 'PDF' };
/** What a product uses now, brought into the library if it isn't there, so taking it off the product loses nothing. */
async function bringIn(user, item, as, url) {
  if (!url || await MarketingAsset.exists({ company: companyOf(user), $or: [{ fileUrl: { $in: spellings(url) } }, { link: url }] })) return;
  const local = /^\/uploads\/[^?#]+$/.test(url) && !url.includes('..'), fileType = local ? TYPE_OF_EXT[path.extname(url).toLowerCase()] : /^https:\/\//.test(url) && as === 'video' ? 'LINK' : null;
  if (!fileType) return; // a picture kept inside the record, or a type the library doesn't hold
  await MarketingAsset.create({ fileName: `${item.name} (${MARKS[as].kind.toLowerCase()} used before)`, kind: MARKS[as].kind, fileType, ...(fileType === 'LINK' ? { link: url } : { fileUrl: url.slice(1) }), products: [item._id], product: item.name, status: 'Approved', uploadedBy: user._id, company: companyOf(user) });
}

/** Make this file the product's main photo / current brochure / current video. */
export async function markFile(user, id, itemId) {
  const a = await own(user, id), as = markOf(a.kind);
  if (!as) bad(`A ${String(a.kind || 'file').toLowerCase()} can't be marked: only a photo, a brochure or a video.`);
  if (!isApproved(a)) bad('It has to be approved first.');
  const item = await ownItem(user, itemId), field = MARKS[as].field, url = addressOf(a);
  if (item[field] !== url) {
    await bringIn(user, item, as, item[field]);
    await Item.updateOne({ _id: item._id, store: storeOf(user) }, { $set: { [field]: url } });
    log(user, 'Edit', `${a.fileName}: ${MARK_NAME[as]} of ${item.name}`, a._id);
  }
  if (!a.products.some((p) => String(p) === String(item._id))) { a.products.push(item._id); a.product = [a.product, item.name].filter(Boolean).join(', ').slice(0, 1000); await a.save(); }
  return productFiles(user, itemId);
}

/** The products that use this file now. */
async function usesOf(user, a) {
  const as = markOf(a.kind); if (!as) return [];
  return (await Item.find({ store: storeOf(user), [MARKS[as].field]: addressOf(a) }).select('name').limit(200).lean()).map((i) => ({ id: String(i._id), name: i.name }));
}

/** Title, type, products, general, tags, note. A marked file keeps its type and the products that use it. */
export async function editFile(user, id, body = {}) {
  const a = await own(user, id), uses = await usesOf(user, a);
  let again = false; // needs the Company Admin again
  if (body.title !== undefined) { const t = text(body.title, 120); if (!t) bad('Give it a title.'); if (t !== a.fileName) a.titleFromFile = false; a.fileName = t; } // F29: a changed title is a typed one
  if (body.kind !== undefined && body.kind !== a.kind) {
    if (!ASSET_KINDS.includes(String(body.kind)) || !ACCEPTS[body.kind].includes(a.fileType)) bad('This file can\'t be of that type.');
    if (uses.length) bad(`It is the ${MARK_NAME[markOf(a.kind)]} of ${uses[0].name}: mark another file there first.`);
    a.kind = body.kind;
    // Slice 2: an approved file turned into one of the Company Admin's types needs their approval too.
    again = isApproved(a) && (await adminKinds(companyOf(user))).includes(a.kind);
  }
  if (body.products !== undefined || body.general !== undefined) {
    const items = body.products !== undefined ? await productsOf(user, body.products) : await Item.find({ _id: { $in: a.products }, store: storeOf(user) }).select('name').lean();
    const general = body.general !== undefined ? body.general === true || body.general === 'true' : a.general;
    if (!items.length && !general) bad('Pick the product(s), or General.');
    const left = uses.find((u) => !items.some((i) => String(i._id) === u.id));
    if (left) bad(`It is the ${MARK_NAME[markOf(a.kind)]} of ${left.name}: mark another file there first.`);
    a.products = items.map((i) => i._id); a.product = items.map((i) => i.name).join(', ').slice(0, 1000); a.general = general;
  }
  if (body.tags !== undefined) a.tags = tagsOf(body.tags);
  if (body.agency !== undefined || body.agencyLine !== undefined) Object.assign(a, await agencyOf(user, body.agency !== undefined ? body.agency : (a.agency ? String(a.agency) : ''), body.agencyLine)); // feature 62
  if (body.note !== undefined) a.description = text(body.note, 500);
  if (again) { Object.assign(a, { status: 'Waiting', waitingFor: 'admin', sentAt: new Date() }); if (a.fileUrl) a.fileUrl = moveFile(a.fileUrl, DRAFT_DIR); }
  await a.save(); log(user, 'Edit', a.fileName, a._id);
  if (again) await tellNext(user, [a]);
  return { files: await view(user, [a.toObject()]) };
}

/** Slice 2: another file (or link) in place of one that isn't approved yet. The old one was never out. */
export async function replaceFile(user, id, body = {}, files = []) {
  const a = await own(user, id);
  if (!['Draft', 'Sent back'].includes(a.status)) bad('Only a draft, or a file that was sent back, can be swapped.');
  if (String(a.uploadedBy) !== String(user._id) && user.role !== 'Marketing Head') throw new LibraryError(403, 'Only the person who added it, or the Marketing Head, swaps the file.');
  const old = a.fileUrl;
  // F29: a title copied from the old file's name follows the new file (one typed stays). Files from before the mark: the
  // title still equals the old file's name.
  const fromFile = a.titleFromFile === true || (a.titleFromFile == null && !!a.originalName && a.fileName === text(path.parse(a.originalName).name, 120));
  if (text(body.link, 500)) {
    if (files.length || !ACCEPTS[a.kind].includes('LINK')) bad('Give one file.');
    Object.assign(a, { link: readLink(body.link), fileUrl: '', fileType: 'LINK', originalName: '' });
  } else {
    if (files.length !== 1) bad('Choose one file.');
    const type = getFileType(files[0].mimetype);
    if (!ACCEPTS[a.kind].includes(type)) bad(`${a.kind} takes ${ACCEPTS[a.kind].filter((x) => x !== 'LINK').join(', ')}.`);
    Object.assign(a, { link: '', fileUrl: `${DRAFT_DIR}${files[0].filename}`, fileType: type, originalName: text(files[0].originalname, 200) });
    if (fromFile) { const t = text(path.parse(files[0].originalname).name, 120); if (t) Object.assign(a, { fileName: t, titleFromFile: true }); }
  }
  await a.save(); log(user, 'Edit', `${a.fileName}: file swapped`, a._id);
  if (old && old !== a.fileUrl && old.startsWith(DRAFT_DIR)) fs.promises.unlink(onDisk(old)).catch(() => { /* already gone */ });
  return { files: await view(user, [a.toObject()]) };
}

/** Slice 2: the file itself, for the people who may see the library (one not approved yet has no public address). */
export async function fileOnDisk(user, id) {
  const a = await own(user, id), url = addressOf(a);
  if (a.link || !/^\/uploads\/(marketing|marketing-drafts|items|rd-docs)\//.test(url) || url.includes('..')) throw new LibraryError(404, 'There is no file here.');
  return path.resolve(onDisk(url));
}

/** Delete. A file a product uses needs `next`: another file of the same type, or 'none'. */
export async function removeFile(user, id, next) {
  const a = await own(user, id), as = markOf(a.kind), uses = await usesOf(user, a), url = addressOf(a);
  if (uses.length) {
    if (!next) {
      const choices = await MarketingAsset.find({ company: companyOf(user), ...APPROVED, kind: a.kind, products: { $in: uses.map((u) => u.id) }, _id: { $ne: a._id } }).select('fileName').sort({ createdAt: -1 }).limit(50).lean();
      throw new LibraryError(409, `It is the ${MARK_NAME[as]} of ${uses.map((u) => u.name).slice(0, 3).join(', ')}${uses.length > 3 ? ' and others' : ''}. Pick which file comes next, or none.`, { uses, choices: choices.map((c) => ({ id: String(c._id), title: c.fileName })) });
    }
    let to = null;
    if (next !== 'none') {
      const b = await own(user, next);
      if (b.kind !== a.kind || String(b._id) === String(a._id)) bad('Pick another file of the same type.');
      if (!isApproved(b)) bad('That one is not approved yet.');
      to = addressOf(b);
      await MarketingAsset.updateOne({ _id: b._id }, { $addToSet: { products: { $each: uses.map((u) => new mongoose.Types.ObjectId(u.id)) } } });
    }
    await Item.updateMany({ store: storeOf(user), [MARKS[as].field]: url }, { $set: { [MARKS[as].field]: to } });
  }
  await a.deleteOne(); log(user, 'Delete', a.fileName);
  // The file itself goes only when it is Marketing's and nothing else points at it.
  if (/^\/uploads\/marketing(-drafts)?\//.test(url) && !url.includes('..')) {
    const still = await Item.exists({ $or: [{ image: url }, { brochureUrl: url }, { videoUrl: url }] }) || await MarketingAsset.exists({ fileUrl: { $in: spellings(url) } });
    if (!still) fs.promises.unlink(onDisk(url)).catch((e) => { if (e.code !== 'ENOENT') console.error('[library] file not removed:', e.message); });
  }
  return { deleted: true };
}
