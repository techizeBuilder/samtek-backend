// Feature 37 (1 Dec 2026): each company's own integrations (lead sources + WhatsApp), set by its
// Company Admin in Company Settings → Integrations. docs/client-features-2026-12/37-settings-to-company-admin-logic.md
//
// One ApiSettings document per company (companyId). The old shared document (companyId null) was
// copied into the companies once (copyApiSettingsToCompaniesOnce) and is never read again.
//   - integrationsOf(companyId): the company's document (made empty when it has none)
//   - companiesWithKey(query): every company document matching an incoming key: a key two
//     companies both saved sends the lead to both (decision D)
//   - integrationsView(doc) / saveChannel(...): what the page sees and saves. Secrets are never
//     sent back in full (decision E): "••••" + the last 4; a blank or masked value keeps the saved one.
import mongoose from 'mongoose';
import ApiSettings from '../../models/ApiSettings.js';
import User from '../../models/User.js';
import { Company } from '../../models/Company.js';

export const CHANNELS = ['indiamart', 'ivr', 'website', 'googleAds', 'facebook', 'whatsapp', 'aiBot']; // aiBot: feature 77
const oid = (v) => new mongoose.Types.ObjectId(String(v));
// Only per-company documents (never the old shared one, even though it carried a companyId).
const ONLY_COMPANY_DOCS = { perCompany: true, companyId: { $type: 'objectId' } };

/** The company's integrations document (made, empty, when it has none). */
export async function integrationsOf(companyId, { populate = [] } = {}) {
  if (!companyId || !mongoose.isValidObjectId(String(companyId))) return null;
  let q = ApiSettings.findOneAndUpdate({ companyId: oid(companyId), perCompany: true }, { $setOnInsert: { companyId: oid(companyId), perCompany: true } }, { upsert: true, new: true });
  for (const p of populate) q = q.populate(p, '_id fullName username companyId');
  return q;
}

/** Every company's document matching `query` (an incoming key). Never the old shared one. */
export async function companiesWithKey(query, { populate = [] } = {}) {
  let q = ApiSettings.find({ ...ONLY_COMPANY_DOCS, ...query });
  for (const p of populate) q = q.populate(p, '_id fullName username companyId');
  return q;
}

/** Every company document with a source switched on (the background pull). */
export async function companiesWith(query, { populate = [] } = {}) {
  return companiesWithKey(query, { populate });
}

// ─── What the page sees ────────────────────────────────────────────────────────
const mask = (v) => (v ? `••••${String(v).slice(-4)}` : '');
const isMasked = (v) => typeof v === 'string' && v.startsWith('••••');
// The secrets per channel. The three we GENERATE and hand out (website key, Google Ads key,
// Facebook verify token) can be shown in full on request (reveal), the rest never.
const SECRETS = { ivr: ['apiKey'], website: ['apiKey'], googleAds: ['webhookKey'], facebook: ['verifyToken', 'pageAccessToken'], whatsapp: ['accessToken'], aiBot: ['apiKey'] };
export const REVEALABLE = { website: ['website', 'apiKey'], googleAds: ['googleAds', 'webhookKey'], facebookVerify: ['facebook', 'verifyToken'], aiBot: ['aiBot', 'apiKey'] };

const plain = (x) => (x?.toObject ? x.toObject() : x || {});
const people = (list) => (list || []).filter((u) => u && u._id).map((u) => ({ _id: u._id, fullName: u.fullName || u.username || '' }));

/** The masked view the Company Admin's page gets. */
export function integrationsView(doc) {
  const d = plain(doc);
  const out = {};
  for (const ch of CHANNELS) {
    const c = { ...(d[ch] || {}) };
    delete c.assignedCompanyIds; // feature 37: a company's settings feed only that company
    delete c.lastAssignedIndex;
    for (const k of SECRETS[ch] || []) { c[`${k}Set`] = !!c[k]; c[k] = mask(c[k]); }
    if (ch === 'indiamart') {
      c.accounts = (c.accounts || []).map((a) => ({ _id: a._id, apiName: a.apiName || '', sellerMobile: a.sellerMobile || '', authKey: mask(a.authKey), authKeySet: !!a.authKey, lastSyncedAt: a.lastSyncedAt || null }));
      delete c.authKey; delete c.sellerMobile; // the old single account lives on as accounts[0]
    }
    if (c.assignedUserIds) c.assignedUserIds = people(c.assignedUserIds);
    out[ch] = c;
  }
  return out;
}

export class IntegrationError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const str = (v, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const bool = (v) => v === true;
/** A secret box: blank or still masked keeps the saved value; anything else replaces it. */
const secret = (incoming, saved) => (typeof incoming !== 'string' || !incoming.trim() || isMasked(incoming) ? (saved || '') : incoming.trim().slice(0, 500));

/** The assignees: only this company's active people (ids from the page are never trusted). */
async function ownPeople(companyId, ids) {
  const list = (Array.isArray(ids) ? ids : []).map((x) => String(x?._id || x)).filter((x) => mongoose.isValidObjectId(x));
  if (!list.length) return [];
  const found = await User.find({ _id: { $in: list.map(oid) }, companyId: oid(companyId), isActive: { $ne: false } }).select('_id').lean();
  return found.map((u) => u._id);
}

/** The assignees: the saved ones unless the page sends a new list (then only this company's people). */
const keepOrOwn = async (companyId, b, saved) => (b.assignedUserIds === undefined ? (saved.assignedUserIds || []) : ownPeople(companyId, b.assignedUserIds));

/** Saves one channel of the company's integrations from the page's form. Returns the masked view. */
export async function saveChannel(companyId, channel, body = {}) {
  if (!CHANNELS.includes(channel)) throw new IntegrationError(400, 'Unknown integration.');
  const b = body && typeof body === 'object' ? body : {};
  const doc = await integrationsOf(companyId);
  const saved = plain(doc[channel]);
  let next;
  if (channel === 'indiamart') {
    const savedAccounts = saved.accounts || [];
    const accounts = (Array.isArray(b.accounts) ? b.accounts : []).slice(0, 20).map((a) => {
      const was = a?._id ? savedAccounts.find((x) => String(x._id) === String(a._id)) : null;
      return { ...(was ? { _id: was._id, lastSyncedAt: was.lastSyncedAt } : {}), apiName: str(a?.apiName, 100), sellerMobile: str(a?.sellerMobile, 20), authKey: secret(a?.authKey, was?.authKey) };
    });
    const bad = accounts.find((a) => !a.sellerMobile || !a.authKey);
    if (bad) throw new IntegrationError(400, 'Each IndiaMART account needs its seller mobile and API key.');
    next = {
      ...saved, enabled: bool(b.enabled), accounts,
      // The old single-account fields mirror the first account (older readers use them).
      sellerMobile: accounts[0]?.sellerMobile || '', authKey: accounts[0]?.authKey || '',
      assignmentRule: ['round_robin', 'random'].includes(b.assignmentRule) ? b.assignmentRule : (saved.assignmentRule || 'round_robin'),
      assignedUserIds: await keepOrOwn(companyId, b, saved),
    };
  } else if (channel === 'ivr') {
    next = { ...saved, enabled: bool(b.enabled), apiKey: secret(b.apiKey, saved.apiKey), callerID: str(b.callerID, 30),
      assignmentRule: [1, 2, 3].includes(Number(b.assignmentRule)) ? Number(b.assignmentRule) : (saved.assignmentRule || 2),
      assignedUserIds: await keepOrOwn(companyId, b, saved) };
  } else if (channel === 'website' || channel === 'aiBot') { // aiBot (feature 77): the same shape as the website key
    next = { ...saved, enabled: bool(b.enabled), apiKey: secret(b.apiKey, saved.apiKey), assignedUserIds: await keepOrOwn(companyId, b, saved) };
  } else if (channel === 'googleAds') {
    next = { ...saved, enabled: bool(b.enabled), webhookKey: secret(b.webhookKey, saved.webhookKey), assignedUserIds: await keepOrOwn(companyId, b, saved) };
  } else if (channel === 'facebook') {
    next = { ...saved, enabled: bool(b.enabled), verifyToken: secret(b.verifyToken, saved.verifyToken), pageAccessToken: secret(b.pageAccessToken, saved.pageAccessToken),
      pageId: str(b.pageId, 60), assignedUserIds: await keepOrOwn(companyId, b, saved) };
  } else {
    next = { ...saved, enabled: bool(b.enabled), phoneNumberId: str(b.phoneNumberId, 60), accessToken: secret(b.accessToken, saved.accessToken) };
  }
  delete next.assignedCompanyIds;
  if (next.enabled) {
    const need = { ivr: ['apiKey'], website: ['apiKey'], aiBot: ['apiKey'], googleAds: ['webhookKey'], facebook: ['verifyToken', 'pageAccessToken', 'pageId'], whatsapp: ['phoneNumberId', 'accessToken'] }[channel] || [];
    const missing = need.filter((k) => !next[k]);
    if (channel === 'indiamart' && !next.accounts.length) missing.push('an account');
    if (missing.length) throw new IntegrationError(400, `To switch it on, fill in: ${missing.join(', ')}.`);
  }
  doc[channel] = next;
  await doc.save();
  return integrationsView(await integrationsOf(companyId, { populate: channel === 'whatsapp' ? [] : [`${channel}.assignedUserIds`] }));
}

/** One generated key in full, for the Company Admin to paste into the website / Google / Meta. */
export async function revealKey(companyId, which, accountId = null) {
  const doc = await integrationsOf(companyId);
  // An IndiaMART account's key goes into the webhook URL given to IndiaMART, so it can be shown too.
  if (which === 'indiamart') {
    const acc = (plain(doc.indiamart).accounts || []).find((a) => String(a._id) === String(accountId));
    if (!acc) throw new IntegrationError(404, 'That IndiaMART account isn\'t saved.');
    return acc.authKey || '';
  }
  const path = REVEALABLE[which];
  if (!path) throw new IntegrationError(400, 'Only the website key, the AI Bot key, the Google Ads key, the Facebook verify token and an IndiaMART account\'s key can be shown.');
  return plain(doc[path[0]])[path[1]] || '';
}

/**
 * Once, for the whole platform: the old shared document is copied into the companies.
 * Each lead source goes to every company it sent leads to (assignedCompanyIds), with its
 * assignees cut to that company's people; WhatsApp goes to every company. Then it's marked moved.
 */
export async function copyApiSettingsToCompaniesOnce() {
  // Before feature 37 every reader used ApiSettings.findOne(): the first document was the one in use.
  const legacy = await ApiSettings.find({ perCompany: { $ne: true } }).sort({ _id: 1 }).lean();
  if (!legacy.length || legacy[0].movedToCompaniesAt) return { copied: 0 };
  const shared = legacy[0];
  const owner = shared.companyId ? String(shared.companyId) : null; // the company that first created it
  // Take every old document out of the way (its companyId would clash with that company's own).
  for (const d of legacy) {
    await ApiSettings.updateOne({ _id: d._id }, { $set: { legacyCompanyId: d.companyId || null, movedToCompaniesAt: new Date() }, $unset: { companyId: '' } });
  }
  const companies = await Company.find({}).select('_id').lean();
  const userCompany = new Map();
  const allUserIds = CHANNELS.flatMap((ch) => (shared[ch]?.assignedUserIds || []).map(String));
  if (allUserIds.length) {
    for (const u of await User.find({ _id: { $in: allUserIds.map(oid) } }).select('_id companyId').lean()) userCompany.set(String(u._id), String(u.companyId || ''));
  }
  let copied = 0;
  for (const c of companies) {
    const cid = String(c._id);
    const set = {};
    for (const ch of CHANNELS) {
      const src = shared[ch];
      if (!src) continue;
      const assigned = (src.assignedCompanyIds || []).map(String);
      // Where it fed leads: its chosen companies. A source with none chosen fed no automatic leads
      // (only the manual Sync button), so it goes to its original owner only. WhatsApp: every company.
      const feeds = ch === 'whatsapp' || assigned.includes(cid) || (!assigned.length && owner === cid);
      if (!feeds) continue;
      const { assignedCompanyIds, ...rest } = src;
      if (rest.assignedUserIds) rest.assignedUserIds = rest.assignedUserIds.filter((u) => userCompany.get(String(u)) === cid);
      if (ch === 'indiamart' && !(rest.accounts || []).length && rest.authKey) {
        rest.accounts = [{ apiName: 'Primary Account', sellerMobile: rest.sellerMobile || '', authKey: rest.authKey, lastSyncedAt: rest.lastSyncedAt || null }];
      }
      set[ch] = rest;
    }
    if (!Object.keys(set).length) continue;
    await ApiSettings.updateOne({ companyId: c._id, perCompany: true }, { $set: set, $setOnInsert: { companyId: c._id, perCompany: true } }, { upsert: true });
    copied += 1;
  }
  console.log(`[Feature 37] Copied the shared integrations into ${copied} compan${copied === 1 ? 'y' : 'ies'}.`);
  return { copied };
}
