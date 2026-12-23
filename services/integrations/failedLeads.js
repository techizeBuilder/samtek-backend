// Feature 50 part (b) (12 Dec 2026): keep a lead that couldn't be saved, retry it, list it.
// docs/client-features-2026-12/50-no-silent-failure-logic.md (decisions B, F).
//   keepFailed()  — called by the webhooks: one row per company (a repeat of the same provider id updates it). Never throws.
//   runRetries()  — every 15 minutes: due rows are claimed (one server each) and retried through the same builders;
//                   after 24 hours a row becomes "failed" with a "Lead not saved" bell.
//   retryNow(), dismiss(), listFailed() — the Failed leads list (the Company Admin and the Sales Head).
// The provider's id (leadgen_id / lead_id / query id) is the resend check, so a retry never makes a second copy.
import mongoose from 'mongoose';
import FailedLead, { RETRY_MINUTES, RETRY_HOURS } from '../../models/FailedLead.js';
import Lead from '../../models/Lead.js';
import ApiSettings from '../../models/ApiSettings.js';
import { websiteLeadFields, googleAdsLeadFields, fetchFacebookLead, facebookLeadFields } from './leadBuilders.js';
import { aiBotLead, productMatcher } from './aiBotLeads.js'; // feature 77
import { indiamartLeadFields } from './indiamartLeads.js';
import { recordRun, integrationBell, labelOf } from './integrationHealth.js';

const oid = (v) => new mongoose.Types.ObjectId(String(v));
const MIN = 60000;
const short = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 300);
export class FailedLeadError extends Error { constructor(status, message) { super(message); this.status = status; } }

/** What is worth keeping of a website form (its own fields only; never the key). */
export function websitePayload(input = {}) {
  const out = {};
  for (const [k, v] of Object.entries(input || {})) if (k !== 'api_key' && (typeof v === 'string' || typeof v === 'number')) out[k] = String(v).slice(0, 2000);
  return out;
}

/** Keep one company's lead for retry. A repeat with the same provider id updates the open row. Never throws. */
export async function keepFailed({ companyId, channel, account = '', externalId = '', payload = {}, buyer = {}, error = '', now = new Date() } = {}) {
  try {
    const C = oid(companyId);
    if (externalId) {
      const open = await FailedLead.findOneAndUpdate({ companyId: C, channel, externalId: String(externalId), status: { $in: ['retrying', 'failed'] } },
        { $set: { lastError: short(error) } }, { new: true }).lean();
      if (open) return open;
    }
    return (await FailedLead.create({
      companyId: C, channel, account: String(account || ''), externalId: String(externalId || ''), payload,
      buyer: { name: String(buyer.name || '').slice(0, 120), mobile: String(buyer.mobile || '').slice(0, 20) },
      firstError: short(error), lastError: short(error), nextTryAt: new Date(now.getTime() + RETRY_MINUTES * MIN),
      until: new Date(now.getTime() + RETRY_HOURS * 60 * MIN),
    })).toObject();
  } catch (e) { console.error('[failed leads] could not keep a lead:', e.message); return null; }
}

/** One try. → { ok, lead } (lead = the one made, or the one already there) or { ok: false, error }. */
async function attempt(doc) {
  const { fanOutLeadToCompanies } = await import('../../controllers/leadController.js');
  const C = doc.companyId;
  const p = doc.payload || {};
  let fields, dedupeQuery = null, door = doc.channel;
  if (doc.channel === 'website') {
    ({ fields } = websiteLeadFields(p));
  } else if (doc.channel === 'googleAds') {
    const g = googleAdsLeadFields(p);
    fields = g.fields; door = 'googleads';
    if (g.leadId) dedupeQuery = { googleAdsLeadId: g.leadId };
  } else if (doc.channel === 'indiamart') {
    fields = indiamartLeadFields(p, { apiName: p.__apiName || 'Primary Account', via: 'retry of a lead that failed to save' });
    dedupeQuery = { indiamartQueryId: fields.indiamartQueryId };
  } else if (doc.channel === 'facebook') {
    const token = (await ApiSettings.findOne({ companyId: C }).select('facebook').lean())?.facebook?.pageAccessToken;
    const got = await fetchFacebookLead(doc.externalId, token);
    if (!got.ok) return { ok: false, error: got.error };
    ({ fields } = facebookLeadFields(got.leadData, doc.externalId, p.changeValue || {}));
    dedupeQuery = { facebookLeadId: doc.externalId };
  } else if (doc.channel === 'aiBot') { // feature 77: the bot's lead as it was sent (never its key)
    const b = aiBotLead(p, new Date(), { retry: true, receivedAt: doc.createdAt }); // F18: a day-only leadDate takes the first arrival's time
    if (!b.ok) return { ok: false, error: b.error };
    fields = b.fields; door = 'aibot';
    const picks = (await productMatcher(C))(fields.productRequired);
    if (picks.length) fields.productPicks = picks;
    dedupeQuery = { botLeadId: b.botLeadId };
  } else return { ok: false, error: `Unknown connection ${doc.channel}` };
  try {
    if (dedupeQuery) {
      const there = await Lead.findOne({ companyId: C, ...dedupeQuery }).select('_id leadCode').lean();
      if (there) return { ok: true, lead: there, already: true };
    }
    const created = await fanOutLeadToCompanies({ companyIds: [C], assignedUserIds: [], dedupeQuery, door, buildFields: () => fields });
    if (!created.length) return { ok: false, error: 'The lead was not created' };
    return { ok: true, lead: created[0], created };
  } catch (e) { return { ok: false, error: `The lead could not be saved: ${e.message}` }; }
}

/** Save the outcome of a try on the row. */
async function settle(doc, r, { now = new Date(), byName = '', send = true, out = [] } = {}) {
  if (r.ok) {
    await FailedLead.updateOne({ _id: doc._id }, { $set: { status: 'saved', savedLeadId: r.lead._id, savedLeadCode: r.lead.leadCode || '', savedAt: now, savedByName: byName, nextTryAt: null, lastTriedAt: now } });
    if (r.created) await recordRun({ companyIds: [doc.companyId], channel: doc.channel, account: doc.account, how: 'retry', ok: true, created: r.created, streak: false, now, send });
    return { saved: true, leadCode: r.lead.leadCode || '' };
  }
  const expired = now >= doc.until;
  const $set = { lastError: short(r.error), lastTriedAt: now };
  if (expired && doc.status === 'retrying') Object.assign($set, { status: 'failed', nextTryAt: null });
  await FailedLead.updateOne({ _id: doc._id }, { $set });
  await recordRun({ companyIds: [doc.companyId], channel: doc.channel, account: doc.account, how: 'retry', ok: false, error: r.error, streak: false, now, send });
  if (expired && doc.status === 'retrying') {
    const label = labelOf(doc.channel, doc.account);
    const who = [doc.buyer?.name, doc.buyer?.mobile].filter(Boolean).join(', ') || (doc.externalId ? `id ${doc.externalId}` : 'no details');
    await integrationBell(doc.companyId, `${label} lead not saved`,
      `A ${label} lead (${who}) still could not be saved after ${RETRY_HOURS} hours: ${short(r.error)}. It is in Failed leads: fix the cause and press Retry now, or add it by hand.`, { send, out });
  }
  return { saved: false, error: short(r.error), failed: expired };
}

/** The 15-minute job: due rows (bounded), each claimed by one server, retried once. */
export async function runRetries({ now = new Date(), send = true, out = [], companyId = null } = {}) {
  const q = { status: 'retrying', nextTryAt: { $lte: now } };
  if (companyId) q.companyId = oid(companyId);
  const due = await FailedLead.find(q).sort({ nextTryAt: 1 }).limit(50).select('_id').lean();
  const results = [];
  for (const { _id } of due) {
    const doc = await FailedLead.findOneAndUpdate({ _id, status: 'retrying', nextTryAt: { $lte: now } },
      { $set: { nextTryAt: new Date(now.getTime() + RETRY_MINUTES * MIN) }, $inc: { attempts: 1 } }, { new: true }).lean();
    if (!doc) continue; // another server took it
    try { results.push({ id: String(_id), ...(await settle(doc, await attempt(doc), { now, send, out })) }); }
    catch (e) { console.error('[failed leads] retry failed:', e.message); }
  }
  return { results, bells: out };
}

/** Retry now (the list's button). */
export async function retryNow(companyId, id, user, { now = new Date(), send = true } = {}) {
  const doc = await FailedLead.findOneAndUpdate({ _id: oid(id), companyId: oid(companyId), status: { $in: ['retrying', 'failed'] } },
    { $inc: { attempts: 1 } }, { new: true }).lean();
  if (!doc) throw new FailedLeadError(404, 'Not found, or already saved / dismissed.');
  return settle({ ...doc, status: 'manual' }, await attempt(doc), { now, byName: user?.fullName || user?.username || '', send });
}

/** Dismiss with a reason. */
export async function dismiss(companyId, id, user, reason) {
  const why = String(reason || '').trim().slice(0, 300);
  if (!why) throw new FailedLeadError(400, 'Say why it is dismissed.');
  const r = await FailedLead.updateOne({ _id: oid(id), companyId: oid(companyId), status: { $in: ['retrying', 'failed'] } },
    { $set: { status: 'dismissed', dismissReason: why, dismissedByName: user?.fullName || user?.username || '', dismissedAt: new Date(), nextTryAt: null } });
  if (!r.modifiedCount) throw new FailedLeadError(404, 'Not found, or already saved / dismissed.');
  return { dismissed: true };
}

/** The list: status 'open' (retrying + failed, the default), 'saved' or 'dismissed'; server-side pages. */
export async function listFailed(companyId, { status = 'open', page = 1, limit = 20 } = {}) {
  const C = oid(companyId);
  const st = status === 'saved' ? ['saved'] : status === 'dismissed' ? ['dismissed'] : ['retrying', 'failed'];
  const lim = Math.min(Math.max(+limit || 20, 1), 100), pg = Math.max(+page || 1, 1);
  const q = { companyId: C, status: { $in: st } };
  const [rows, total, open] = await Promise.all([
    FailedLead.find(q).sort({ createdAt: -1 }).skip((pg - 1) * lim).limit(lim).select('-payload').lean(),
    FailedLead.countDocuments(q),
    FailedLead.countDocuments({ companyId: C, status: { $in: ['retrying', 'failed'] } }),
  ]);
  return {
    rows: rows.map((r) => ({ ...r, label: labelOf(r.channel, r.account) })),
    total, page: pg, pages: Math.max(1, Math.ceil(total / lim)), openCount: open,
  };
}

export const openCount = (companyId) => FailedLead.countDocuments({ companyId: oid(companyId), status: { $in: ['retrying', 'failed'] } });
