// Feature 60 slice 2 (14 Dec 2026): nothing goes out of the library without approval.
// docs/client-features-2026-12/60-marketing-library-logic.md (decisions E, F, G), 60-marketing-library-slice2-plan.md
//   Draft → Waiting (for the Marketing Head, then for the types in adminKinds the Company Admin) → Approved, or Sent back
//   with a comment. No status = Approved (files from before this, and those brought in from a product).
//   Until it is approved a file lies in uploads/marketing-drafts, which index.js keeps closed: it is opened only through
//   GET /api/marketing/library/:id/file. The last approval moves it to uploads/marketing.
import fs from 'fs';
import path from 'path';
import MarketingAsset, { ASSET_KINDS } from '../../models/MarketingAsset.js';
import AdminSettings from '../../models/AdminSettings.js';
import MarketingShareLog from '../../models/MarketingShareLog.js';
import User from '../../models/User.js';
import { bellTo } from '../campaigns/alerts.js';

export const PUBLIC_DIR = 'uploads/marketing/', DRAFT_DIR = 'uploads/marketing-drafts/';
export const DEFAULT_ADMIN_KINDS = ['Brochure', 'Spec sheet'];
export const PLATFORMS = ['Facebook', 'Instagram', 'YouTube', 'LinkedIn', 'Website', 'Other'];
export const APPROVED = { status: { $in: [null, 'Approved'] } }; // a query's condition
export const isApproved = (a) => !a.status || a.status === 'Approved';
const HEAD = 'Marketing Head', ADMIN = 'Company Admin';

/** A refusal in plain words (library: the route answers it like LibraryError). */
class ApprovalError extends Error { constructor(status, message) { super(message); this.status = status; this.extra = {}; this.library = true; } }
const refuse = (status, m) => { throw new ApprovalError(status, m); };
const companyOf = (user) => user.companyId?._id || user.companyId;
const nameOf = (u) => u?.fullName || u?.username || 'someone';
const text = (v, max) => String(v ?? '').trim().slice(0, max);
const same = (a, b) => !!a && !!b && String(a?._id || a) === String(b?._id || b);
const peopleOf = async (C, role) => (await User.find({ companyId: { $in: [C, String(C)] }, role, isActive: { $ne: false } }).select('_id').lean()).map((u) => String(u._id));
const log = (user, a, what) => MarketingShareLog.create({ action: 'Edit', asset: a._id, assetName: text(`${a.fileName}: ${what}`, 200), performedBy: user._id, company: companyOf(user) })
  .catch((e) => console.error('[library] audit line failed:', e.message));
const slash = (u) => String(u || '').replace(/^\/+/, '');
const disk = (u) => path.join(process.cwd(), slash(u));

/** The types that also need the Company Admin (decision E; a setting). */
export async function adminKinds(C) {
  const s = (await AdminSettings.findOne({ companyId: C }).select('marketingApproval').lean())?.marketingApproval;
  return s?.adminKinds ? s.adminKinds.filter((k) => ASSET_KINDS.includes(k)) : DEFAULT_ADMIN_KINDS;
}
export async function saveAdminKinds(user, kinds) {
  if (user.role !== ADMIN) refuse(403, 'Only the Company Admin sets this.');
  if (!Array.isArray(kinds) || kinds.some((k) => !ASSET_KINDS.includes(k))) refuse(400, 'Pick from the types.');
  await AdminSettings.updateOne({ companyId: companyOf(user) }, { $set: { 'marketingApproval.adminKinds': [...new Set(kinds)] } }, { upsert: true });
  return { adminKinds: await adminKinds(companyOf(user)) };
}

/** Move a file between the closed and the public folder; returns its new address. Anything else: unchanged. */
export function moveFile(fileUrl, toDir) {
  const from = slash(fileUrl), fromDir = [PUBLIC_DIR, DRAFT_DIR].find((d) => from.startsWith(d));
  if (!fromDir || fromDir === toDir || from.includes('..')) return fileUrl;
  const to = toDir + path.basename(from);
  fs.mkdirSync(disk(toDir), { recursive: true });
  fs.renameSync(disk(from), disk(to));
  return to;
}

/**
 * Where a file stands when this person sends it: { status, waitingFor, approvals, sentAt }.
 * The Marketing Head's own file needs no second look, except the Company Admin's types (decision F).
 */
export async function nextState(user, kind, { send = true } = {}) {
  if (!send) return { status: 'Draft', waitingFor: null, approvals: [], sentAt: null };
  const C = companyOf(user);
  if (user.role === HEAD) {
    const approvals = [{ by: user._id, name: nameOf(user), role: HEAD, at: new Date() }];
    return (await adminKinds(C)).includes(kind)
      ? { status: 'Waiting', waitingFor: 'admin', approvals, sentAt: new Date() }
      : { status: 'Approved', waitingFor: null, approvals, sentAt: new Date() };
  }
  return { status: 'Waiting', waitingFor: (await peopleOf(C, HEAD)).length ? 'head' : 'admin', approvals: [], sentAt: new Date() };
}

/** May this person decide it now? The Marketing Head's turn, or the Company Admin's (also when no Marketing Head is left). */
export async function approvesNow(user, a) {
  if (a.status !== 'Waiting' || same(a.uploadedBy, user._id)) return false;
  if (a.waitingFor === 'admin') return user.role === ADMIN;
  if (user.role === HEAD) return true;
  return user.role === ADMIN && !(await peopleOf(companyOf(user), HEAD)).length;
}

/** The bell for whoever decides next: one for the files sent together. */
export async function tellNext(user, files) {
  const C = companyOf(user);
  for (const who of ['head', 'admin']) {
    const list = files.filter((f) => f.status === 'Waiting' && f.waitingFor === who);
    if (!list.length) continue;
    const people = (await peopleOf(C, who === 'head' ? HEAD : ADMIN)).filter((p) => !same(p, user._id));
    const message = list.length === 1 ? `${nameOf(user)}: "${list[0].fileName}" (${list[0].kind}).` : `${nameOf(user)}: ${list.length} files, like "${list[0].fileName}" (${list[0].kind}).`;
    bellTo(people, C, 'Marketing file waiting for approval', message, { data: { link: who === 'head' ? '/marketing/library?tab=approval' : '/hrms/CompanyAdmin/library?tab=approval' } });
  }
}
const tellOwner = (user, a, title, message) => {
  if (!same(a.uploadedBy, user._id)) bellTo([String(a.uploadedBy)], companyOf(user), title, message, { data: { link: '/marketing/library?tab=approval' } });
};

/** A draft, or a file sent back → sent. By the person who added it, or the Marketing Head (then it counts as seen). */
export async function sendFile(user, a) {
  if (!['Draft', 'Sent back'].includes(a.status)) refuse(400, 'It is not a draft.');
  if (!same(a.uploadedBy, user._id) && user.role !== HEAD) refuse(403, 'Only the person who added it, or the Marketing Head, sends it.');
  Object.assign(a, await nextState(user, a.kind), { sentBack: null });
  if (a.status === 'Approved' && a.fileUrl) a.fileUrl = moveFile(a.fileUrl, PUBLIC_DIR);
  await a.save();
  log(user, a, 'sent for approval');
  await tellNext(user, [a]);
}

const notYourTurn = (a) => refuse(403, a.waitingFor === 'admin' ? 'It waits for the Company Admin.' : 'It waits for the Marketing Head.');

/** Approve. The Marketing Head's step may lead to the Company Admin's; the last one makes the file public. */
export async function approveFile(user, a) {
  if (a.status !== 'Waiting') refuse(400, 'It is not waiting for approval.');
  if (same(a.uploadedBy, user._id)) refuse(403, "You can't approve your own file.");
  if (!(await approvesNow(user, a))) notYourTurn(a);
  const stage = a.waitingFor;
  const toAdmin = stage === 'head' && user.role === HEAD && (await adminKinds(companyOf(user))).includes(a.kind);
  // Claimed in the database, so two people deciding at once count once.
  const now = await MarketingAsset.findOneAndUpdate({ _id: a._id, status: 'Waiting', waitingFor: stage }, {
    $set: toAdmin ? { waitingFor: 'admin', sentAt: new Date() } : { status: 'Approved', waitingFor: null },
    $push: { approvals: { by: user._id, name: nameOf(user), role: user.role, at: new Date() } },
  }, { new: true });
  if (!now) refuse(409, 'Somebody has just decided it. Reload the page.');
  if (!toAdmin && now.fileUrl) {
    try { now.fileUrl = moveFile(now.fileUrl, PUBLIC_DIR); await now.save(); } catch (e) {
      console.error('[library] approved file not moved:', e.message);
      await MarketingAsset.updateOne({ _id: a._id }, { $set: { status: 'Waiting', waitingFor: stage }, $pop: { approvals: 1 } });
      refuse(500, 'The file could not be opened on the server, so it was not approved.');
    }
  }
  log(user, a, toAdmin ? 'approved, now with the Company Admin' : 'approved');
  if (toAdmin) await tellNext(user, [now]);
  else tellOwner(user, a, 'Marketing file approved', `"${a.fileName}" is approved by ${nameOf(user)} and can be used.`);
  return now;
}

/** Send back, with what has to change. */
export async function sendBackFile(user, a, comment) {
  const why = text(comment, 500);
  if (a.status !== 'Waiting') refuse(400, 'It is not waiting for approval.');
  if (!(await approvesNow(user, a))) notYourTurn(a);
  if (why.length < 3) refuse(400, 'Say what has to change.');
  const now = await MarketingAsset.findOneAndUpdate({ _id: a._id, status: 'Waiting', waitingFor: a.waitingFor }, {
    $set: { status: 'Sent back', waitingFor: null, approvals: [], sentBack: { by: user._id, name: nameOf(user), at: new Date(), comment: why } },
  }, { new: true });
  if (!now) refuse(409, 'Somebody has just decided it. Reload the page.');
  log(user, a, `sent back: ${why}`);
  tellOwner(user, a, 'Marketing file sent back', `"${a.fileName}": ${why} (${nameOf(user)})`);
  return now;
}

/** An approved file posted somewhere: where, when, the web address. */
export async function addPost(user, a, { platform, url, date } = {}) {
  if (!isApproved(a)) refuse(400, 'Only an approved file can be marked as posted.');
  // Slice 4 (decision E): a testimonial goes out only with its customer's agreement.
  if (a.kind === 'Testimonial' && !a.consent) refuse(400, "The customer's agreement isn't recorded: link this testimonial to its happy customer first (Library → Happy customers).");
  if (!PLATFORMS.includes(platform)) refuse(400, 'Pick where it was posted.');
  let link = '';
  if (text(url, 500)) {
    let u = null; try { u = new URL(text(url, 500)); } catch { /* refused below */ }
    if (!u || !['http:', 'https:'].includes(u.protocol)) refuse(400, 'The web address is not right: it starts with https://');
    link = u.href;
  }
  const at = /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) ? new Date(`${date}T12:00:00+05:30`) : null;
  if (!at || Number.isNaN(at.getTime())) refuse(400, 'Give the date it was posted.');
  if (at.getTime() > Date.now() + 86400000) refuse(400, 'The date is in the future.');
  if ((a.published || []).length >= 50) refuse(400, 'At most 50 posts on one file.');
  a.published.push({ platform, url: link, at, byName: nameOf(user) });
  await a.save();
  log(user, a, `posted on ${platform}`);
}
export async function removePost(user, a, postId) {
  const n = a.published.length;
  a.published = a.published.filter((p) => String(p._id) !== String(postId));
  if (a.published.length === n) refuse(404, 'Post not found.');
  await a.save();
  log(user, a, 'a post removed');
}
