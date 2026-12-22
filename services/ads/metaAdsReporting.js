// Feature 67 slice 1 (19 Dec 2026): Meta ads reporting (Facebook / Instagram) — the connection and the daily pull.
// docs/client-features-2026-12/67-meta-ads-slice1-plan.md (batch F decisions N, O: 66-67-batch-f-ads-api-logic.md).
//   Each company's own System User token (sealed; never sent back) + ad account id (Company Admin) · Test connection ·
//   the daily pull (6:40; yesterday + the 7 days before; 90 days the first time) of campaign / ad set / ad figures and
//   statuses into AdDailyMetric / AdObject (platform 'meta'; the ad set is the "adGroup" level, as Google's) · every run
//   on the integration health card (feature 50). Read only: nothing in Meta is ever changed.
//   Meta's leads = the "lead" action (else onsite_conversion.lead_grouped), kept as `conversions`.
import mongoose from 'mongoose';
import AdDailyMetric, { KEEP_MONTHS } from '../../models/AdDailyMetric.js';
import AdObject from '../../models/AdObject.js';
import ApiSettings from '../../models/ApiSettings.js';
import { integrationsOf } from '../integrations/companyIntegrations.js';
import { recordRun } from '../integrations/integrationHealth.js';
import { seal, open } from '../../utils/secretBox.js';
import { graphGet, graphObject, MetaAdsError } from './metaAdsClient.js';
import { syncSpend } from './adsSpend.js'; // feature 67 slice 2: linked campaigns' spend
import { runAdsAlerts } from './adsAlerts.js'; // feature 67 slice 2: the alerts

const PLATFORM = 'meta', S = 'metaAdsReporting', CHANNEL = 'metaAdsReporting';
const DAY = 86400000, PULL_GAP_MS = 10 * 60 * 1000, FIRST_DAYS = 90, AGAIN_DAYS = 7;
export const LEVELS = ['campaign', 'adGroup', 'ad'];
const EDGE = { campaign: 'campaigns', adGroup: 'adsets', ad: 'ads' };
const INSIGHT_LEVEL = { campaign: 'campaign', adGroup: 'adset', ad: 'ad' };
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const plain = (x) => (x?.toObject ? x.toObject() : x || {});
const text = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const num = (v) => { const n = Number(v ?? 0); return Number.isFinite(n) ? n : 0; };
const r2 = (n) => Math.round(n * 100) / 100;
export const indiaDay = (d = new Date()) => new Date(d.getTime() + 19800000).toISOString().slice(0, 10);
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const expireOf = (day) => { const d = new Date(`${day}T00:00:00Z`); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + KEEP_MONTHS, d.getUTCDate())); };

export class MetaReportingError extends Error { constructor(status, message) { super(message); this.status = status; } }
const bad = (status, message) => { throw new MetaReportingError(status, message); };

// Meta's account_status → why it can't be read (1 = active; the rest as Meta's documentation names them).
const ACCOUNT_STATUS = { 2: 'disabled', 3: 'unsettled (a payment is due)', 7: 'under risk review', 8: 'pending settlement', 9: 'in its grace period', 100: 'pending closure', 101: 'closed' };
const NOT_READABLE = [2, 101];

// ── A company's settings (Company Admin) ──
const settingsOf = async (companyId) => plain((await integrationsOf(companyId))?.[S]);
async function setFields(companyId, fields) {
  await ApiSettings.updateOne({ companyId: oid(companyId), perCompany: true }, { $set: Object.fromEntries(Object.entries(fields).map(([k, v]) => [`${S}.${k}`, v])) });
}
function tokenOf(s) {
  if (!s.tokenEnc) throw new MetaAdsError('notSetUp', 'No System User token saved yet (Company Settings → Integrations → Meta ads reporting).');
  try { return open(s.tokenEnc); } catch (e) { throw new MetaAdsError('token', 'The saved token can\'t be read: save it again.', e.message); }
}

export async function settingsView(companyId, now = new Date()) {
  const s = await settingsOf(companyId);
  let yesterday = null;
// 19 Dec 2026 (walkthrough): the counts and "yesterday" only once a pull has worked (an empty nested record read as counts)
  const pulled = !!s.lastPullAt && Number.isFinite(s.lastPullCounts?.campaigns);
  if (s.adAccountId && pulled) {
    const [r] = await AdDailyMetric.aggregate([
      { $match: { company: oid(companyId), platform: PLATFORM, account: s.adAccountId, level: 'campaign', date: addDays(indiaDay(now), -1) } },
      { $group: { _id: null, cost: { $sum: '$cost' }, clicks: { $sum: '$clicks' }, leads: { $sum: '$conversions' } } },
    ]);
    yesterday = r ? { cost: r2(r.cost), clicks: r.clicks, leads: r.leads } : { cost: 0, clicks: 0, leads: 0 };
  }
  return {
    settings: {
      enabled: !!s.enabled, adAccountId: s.adAccountId || '', tokenSaved: !!s.tokenEnc, tokenSavedAt: s.tokenSavedAt || null,
      accountName: s.accountName || '', currency: s.currency || '', timeZone: s.timeZone || '', accountStatus: s.accountStatus ?? null,
      lastTestAt: s.lastTestAt || null, lastTestOk: s.lastTestOk ?? null, lastTestMessage: s.lastTestMessage || '',
      lastPullAt: s.lastPullAt || null, lastPullFrom: s.lastPullFrom || '', lastPullTo: s.lastPullTo || '', lastPullCounts: pulled ? s.lastPullCounts : null, backfilledAt: s.backfilledAt || null,
    },
    yesterday,
  };
}

/** "act_1234", "1234" → "1234"; '' when empty. */
export function cleanAccountId(v) {
  const t = String(v ?? '').trim().replace(/^act_/i, '').replace(/[\s-]/g, '');
  if (t && !/^\d{5,20}$/.test(t)) bad(400, 'The ad account id is a number (Ads Manager shows it, sometimes as act_…).');
  return t;
}

export async function saveSettings(companyId, body = {}) {
  const b = body && typeof body === 'object' ? body : {};
  const doc = await integrationsOf(companyId);
  if (!doc) bad(400, 'No company on this login.');
  const saved = plain(doc[S]);
  const adAccountId = cleanAccountId(b.adAccountId);
  const next = { ...saved, adAccountId };
  const token = String(b.token ?? '').trim();
  if (b.removeToken === true) Object.assign(next, { tokenEnc: '', tokenSavedAt: null });
  else if (token) {
    if (token.length < 20 || /\s/.test(token)) bad(400, 'That doesn\'t look like a Meta token (a long code with no spaces).');
    Object.assign(next, { tokenEnc: seal(token), tokenSavedAt: new Date() });
  }
  next.enabled = b.enabled === true;
  if (next.enabled && (!next.adAccountId || !next.tokenEnc)) bad(400, 'To switch it on, fill in the ad account id and the System User token.');
  if (adAccountId !== (saved.adAccountId || '')) {
    // Another account: what was learned about the old one goes; the new one is read 90 days back.
    Object.assign(next, { accountName: '', currency: '', timeZone: '', accountStatus: null, lastTestAt: null, lastTestOk: null, lastTestMessage: '', backfilledAt: null });
  }
  doc[S] = next;
  await doc.save();
  return settingsView(companyId);
}

/** Test connection → { ok, code, message, account?, warning? } (also kept on the settings). */
export async function testConnection(companyId, { fetchImpl, now = new Date() } = {}) {
  const s = await settingsOf(companyId);
  if (!s.adAccountId || !s.tokenEnc) bad(400, 'Fill in the ad account id and the System User token first, and save.');
  let out;
  try {
    const a = await graphObject(`act_${s.adAccountId}`, { fields: 'name,currency,timezone_name,account_status' }, tokenOf(s), { fetchImpl });
    const account = { name: text(a.name, 120), currency: text(a.currency, 8), timeZone: text(a.timezone_name, 60), status: num(a.account_status) };
    await setFields(companyId, { accountName: account.name, currency: account.currency, timeZone: account.timeZone, accountStatus: account.status });
    if (NOT_READABLE.includes(account.status)) {
      out = { ok: false, code: 'disabled', message: `The ad account ${account.name || s.adAccountId} is ${ACCOUNT_STATUS[account.status]} in Meta.` };
    } else {
      const warn = [];
      if (account.currency && account.currency !== 'INR') warn.push(`The account's currency is ${account.currency}: its figures will be in ${account.currency}, not rupees.`);
      if (account.status && account.status !== 1) warn.push(`Meta says the account is ${ACCOUNT_STATUS[account.status] || `in status ${account.status}`}: its ads may not be running.`);
      out = { ok: true, code: 'ok', message: `Connected: ${account.name || `act_${s.adAccountId}`}.`, account, warning: warn.join(' ') };
    }
  } catch (e) {
    if (!(e instanceof MetaAdsError)) throw e;
    out = { ok: false, code: e.code, message: e.message };
  }
  await setFields(companyId, { lastTestAt: now, lastTestOk: out.ok, lastTestMessage: out.message });
  return out;
}

// ── The reports ──
const INSIGHT_IDS = { campaign: 'campaign_id,campaign_name', adGroup: 'campaign_id,adset_id,adset_name', ad: 'campaign_id,adset_id,ad_id,ad_name' };
const STATUS_FIELDS = { campaign: 'id,name,status,effective_status,objective', adGroup: 'id,name,campaign_id,status,effective_status', ad: 'id,name,campaign_id,adset_id,status,effective_status' };

/** Meta's leads in an "actions" list: the "lead" action, else the on-Facebook lead forms. */
export function leadsOf(actions = []) {
  const list = Array.isArray(actions) ? actions : [];
  const of = (t) => list.find((a) => a?.action_type === t);
  return num((of('lead') || of('onsite_conversion.lead_grouped'))?.value);
}
/** An insights row → the object's ids and name. */
export function insightObject(level, row) {
  const camp = String(row.campaign_id ?? '');
  if (level === 'campaign') return { extId: camp, campaignExtId: camp, adGroupExtId: '', name: text(row.campaign_name) };
  const set = String(row.adset_id ?? '');
  if (level === 'adGroup') return { extId: set, campaignExtId: camp, adGroupExtId: set, name: text(row.adset_name) };
  return { extId: String(row.ad_id ?? ''), campaignExtId: camp, adGroupExtId: set, name: text(row.ad_name) };
}
/** A status row (campaigns / adsets / ads) → the object's fields. */
export function statusObject(level, row) {
  const eff = text(row.effective_status, 40);
  const base = { extId: String(row.id ?? ''), name: text(row.name), status: text(row.status, 30), servingStatus: eff };
  if (level === 'campaign') return { ...base, campaignExtId: base.extId, adGroupExtId: '', channelType: text(row.objective, 40) };
  if (level === 'adGroup') return { ...base, campaignExtId: String(row.campaign_id ?? ''), adGroupExtId: base.extId };
  return { ...base, campaignExtId: String(row.campaign_id ?? ''), adGroupExtId: String(row.adset_id ?? ''), approval: ['DISAPPROVED', 'WITH_ISSUES'].includes(eff) ? eff : '' };
}

async function saveObjects(C, account, level, objs, at) {
  const ops = [...objs.values()].map((o) => ({ updateOne: { filter: { company: C, platform: PLATFORM, account, level, extId: o.extId }, update: { $set: { ...o, lastSeenAt: at } }, upsert: true } }));
  for (let i = 0; i < ops.length; i += 1000) await AdObject.bulkWrite(ops.slice(i, i + 1000), { ordered: false });
}

/** One level's daily rows: upserted; rows of the window Meta no longer returns are removed. → { rows, objects }. */
async function saveDaily(C, account, level, rows, { from, to, at, currency }) {
  const ops = [];
  const objs = new Map();
  for (const row of rows) {
    const o = insightObject(level, row);
    const date = String(row.date_start || '');
    if (!o.extId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    objs.set(o.extId, o);
    ops.push({ updateOne: {
      filter: { company: C, platform: PLATFORM, account, level, extId: o.extId, date },
      update: { $set: { campaignExtId: o.campaignExtId, adGroupExtId: o.adGroupExtId, cost: r2(num(row.spend)), impressions: num(row.impressions), clicks: num(row.clicks), conversions: leadsOf(row.actions), conversionValue: 0, currency, pulledAt: at, expireAt: expireOf(date) } },
      upsert: true,
    } });
  }
  for (let i = 0; i < ops.length; i += 1000) await AdDailyMetric.bulkWrite(ops.slice(i, i + 1000), { ordered: false });
  await AdDailyMetric.deleteMany({ company: C, platform: PLATFORM, account, level, date: { $gte: from, $lte: to }, pulledAt: { $lt: at } });
  await saveObjects(C, account, level, objs, at);
  return { rows: ops.length, objects: objs };
}

const STOP = ['token', 'notSetUp', 'permission', 'notFound'];
const PASSING = ['meta', 'unreachable', 'limit'];

/**
 * One company's pull. The window: yesterday + the 7 days before (90 days the first time, or `days`). A level whose report
 * fails keeps its rows; the run is recorded on the health card. → { ok, from, to, counts, error, code }.
 */
export async function pullCompany(companyId, { now = new Date(), fetchImpl, send = true, days = null, onlyStatusAlerts = false } = {}) {
  const C = oid(companyId);
  const s = await settingsOf(C);
  if (!s.enabled || !s.adAccountId) return { ok: false, skipped: true };
  const to = addDays(indiaDay(now), -1);
  const span = days || (s.backfilledAt ? AGAIN_DAYS + 1 : FIRST_DAYS);
  const from = addDays(to, -(span - 1));
  const at = new Date(now);
  const counts = { campaigns: 0, adGroups: 0, ads: 0, rows: 0 };
  const errors = [];
  let campaignSaved = false; // slice 2: the spend follows the campaign level only
  const statusSaved = new Set(); // slice 2: the alerts follow the statuses saved this run
  try {
    const token = tokenOf(s);
    const acc = `act_${s.adAccountId}`;
    const seen = { campaign: new Set(), adGroup: new Set(), ad: new Set() };
    for (const level of LEVELS) {
      try {
        const rows = await graphGet(`${acc}/insights`, {
          level: INSIGHT_LEVEL[level], time_increment: 1, time_range: { since: from, until: to },
          fields: `${INSIGHT_IDS[level]},spend,impressions,clicks,actions`, limit: 500,
        }, token, { fetchImpl });
        const r = await saveDaily(C, s.adAccountId, level, rows, { from, to, at, currency: s.currency || '' });
        counts.rows += r.rows;
        if (level === 'campaign') campaignSaved = true;
        for (const id of r.objects.keys()) seen[level].add(id);
      } catch (e) { if (!(e instanceof MetaAdsError)) throw e; errors.push(e); if (STOP.includes(e.code)) break; }
    }
    if (!errors.length || errors.every((e) => PASSING.includes(e.code))) {
      for (const level of LEVELS) {
        try {
          const objs = new Map();
          for (const row of await graphGet(`${acc}/${EDGE[level]}`, { fields: STATUS_FIELDS[level], limit: 500 }, token, { fetchImpl })) {
            const o = statusObject(level, row);
            if (o.extId) objs.set(o.extId, o);
          }
          await saveObjects(C, s.adAccountId, level, objs, at);
          statusSaved.add(level);
          for (const id of objs.keys()) seen[level].add(id);
        } catch (e) { if (!(e instanceof MetaAdsError)) throw e; errors.push(e); }
      }
    }
    // Slice 2: the linked campaigns' locked "Ads Cost" entries for the window (+ the budget bell), then the alerts.
    // Never silent (feature 50), never stop the pull.
    if (campaignSaved) {
      try { await syncSpend(C, { platform: PLATFORM, account: s.adAccountId, from, to, now: at, send }); }
      catch (e) { console.error('[meta ads] spend sync failed:', e); errors.push(new MetaAdsError('spend', `Meta figures saved; campaign spend not updated: ${e.message}`)); }
    }
    if (statusSaved.has('campaign')) {
      try { await runAdsAlerts(C, { platform: PLATFORM, account: s.adAccountId, day: campaignSaved ? to : '', now: at, send, onlyStatus: onlyStatusAlerts }); }
      catch (e) { console.error('[meta ads] alerts failed:', e); errors.push(new MetaAdsError('alerts', `Meta figures saved; alerts not checked: ${e.message}`)); }
    }
    Object.assign(counts, { campaigns: seen.campaign.size, adGroups: seen.adGroup.size, ads: seen.ad.size });
  } catch (e) { if (!(e instanceof MetaAdsError)) throw e; errors.push(e); }

  const ok = errors.length === 0;
  if (ok) await setFields(C, { lastPullAt: at, lastPullFrom: from, lastPullTo: to, lastPullCounts: counts, ...(s.backfilledAt ? {} : { backfilledAt: at }) });
  await recordRun({ companyIds: [C], channel: CHANNEL, how: 'pull', ok, saved: 0, error: ok ? '' : errors[0].message, now: at, send });
  return { ok, from, to, counts, error: ok ? '' : errors[0].message, code: ok ? 'ok' : errors[0].code };
}

/** "Pull now" on the card: at most once every 10 minutes per company. */
export async function pullNow(companyId, { now = new Date(), fetchImpl } = {}) {
  const s = await settingsOf(companyId);
  if (!s.enabled || !s.adAccountId) bad(400, 'Switch Meta ads reporting on and fill in the ad account id and token first.');
  const claimed = await ApiSettings.updateOne(
    { companyId: oid(companyId), perCompany: true, $or: [{ [`${S}.pullNowAt`]: null }, { [`${S}.pullNowAt`]: { $lt: new Date(now.getTime() - PULL_GAP_MS) } }] },
    { $set: { [`${S}.pullNowAt`]: now } },
  );
  if (!claimed.modifiedCount) bad(429, 'A pull ran less than 10 minutes ago: wait a little and try again.');
  return pullCompany(companyId, { now, fetchImpl, onlyStatusAlerts: true }); // slice 2: a part-day, so no delivery-dropped check
}

/** The 6:40 job: every company with reporting on, one after another; one failing never stops the rest. */
export async function runMetaPulls({ now = new Date(), fetchImpl, send = true, companyIds = null } = {}) {
  const q = { perCompany: true, companyId: { $type: 'objectId' }, [`${S}.enabled`]: true, [`${S}.adAccountId`]: { $nin: ['', null] } };
  if (companyIds) q.companyId = { $in: companyIds.map(oid) };
  const docs = await ApiSettings.find(q).select('companyId').lean();
  const results = [];
  for (const d of docs) {
    try { results.push({ companyId: String(d.companyId), ...(await pullCompany(d.companyId, { now, fetchImpl, send })) }); }
    catch (e) { console.error(`[meta ads] pull failed for ${d.companyId}:`, e.message); results.push({ companyId: String(d.companyId), ok: false, error: e.message }); }
  }
  return results;
}
