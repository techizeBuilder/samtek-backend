// Feature 66 slice 1 (15 Dec 2026): Google Ads reporting — the connection. docs/client-features-2026-12/66-google-ads-slice1-plan.md
// (batch F decisions A–O, 66-67-batch-f-ads-api-logic.md).
//   The ERP's key (Super Admin, sealed) · each company's account number (Company Admin) · Test connection ·
//   the daily pull (yesterday + the 7 days before; 90 days the first time) of campaign / ad group / ad figures and
//   statuses into AdDailyMetric / AdObject · every run on the integration health card (feature 50). Read only.
import mongoose from 'mongoose';
import AdsPlatformKey from '../../models/AdsPlatformKey.js';
import AdDailyMetric, { KEEP_MONTHS } from '../../models/AdDailyMetric.js';
import AdObject from '../../models/AdObject.js';
import ApiSettings from '../../models/ApiSettings.js';
import { integrationsOf } from '../integrations/companyIntegrations.js';
import { recordRun } from '../integrations/integrationHealth.js';
import { seal, open } from '../../utils/secretBox.js';
import { searchStream, clearTokenCache, GoogleAdsError } from './googleAdsClient.js';
import { syncSpend } from './adsSpend.js'; // feature 66 slice 2: linked campaigns' spend
import { runAdsAlerts } from './adsAlerts.js'; // feature 66 slice 3: the alerts

const PLATFORM = 'google', S = 'googleAdsReporting', CHANNEL = 'googleAdsReporting';
const DAY = 86400000, PULL_GAP_MS = 10 * 60 * 1000, FIRST_DAYS = 90, AGAIN_DAYS = 7;
export const LEVELS = ['campaign', 'adGroup', 'ad'];
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const plain = (x) => (x?.toObject ? x.toObject() : x || {});
const text = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const digits = (v) => String(v ?? '').replace(/[\s-]/g, '');
const num = (v) => { const n = Number(v ?? 0); return Number.isFinite(n) ? n : 0; };
const r2 = (n) => Math.round(n * 100) / 100;
export const indiaDay = (d = new Date()) => new Date(d.getTime() + 19800000).toISOString().slice(0, 10);
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

export class ReportingError extends Error { constructor(status, message) { super(message); this.status = status; } }
const bad = (status, message) => { throw new ReportingError(status, message); };

// ── The ERP's key (Super Admin) ──
export async function platformKeyView() {
  const d = await AdsPlatformKey.findOne({ platform: PLATFORM }).select('clientEmail projectId savedAt savedByName').lean();
  return d ? { saved: true, clientEmail: d.clientEmail, projectId: d.projectId, savedAt: d.savedAt, savedByName: d.savedByName } : { saved: false };
}

/** The pasted key file (JSON text) → checked, only the needed fields kept, sealed. */
export async function savePlatformKey(user, keyText) {
  let k;
  try { k = JSON.parse(String(keyText || '')); } catch { bad(400, 'This is not a key file (it must be the JSON file Google gives for a service account key).'); }
  if (!k || k.type !== 'service_account' || !k.client_email || !/PRIVATE KEY/.test(String(k.private_key || ''))) {
    bad(400, 'This is not a service account\'s key file: it needs "type": "service_account", a client_email and a private_key.');
  }
  const tokenUri = k.token_uri || 'https://oauth2.googleapis.com/token';
  if (!/^https:\/\/oauth2\.googleapis\.com\//.test(tokenUri)) bad(400, 'The key file\'s token address is not Google\'s (oauth2.googleapis.com).');
  const keep = { type: k.type, project_id: k.project_id || '', private_key_id: k.private_key_id || '', private_key: k.private_key, client_email: k.client_email, client_id: k.client_id || '', token_uri: tokenUri };
  await AdsPlatformKey.updateOne({ platform: PLATFORM }, {
    $set: { keyEnc: seal(JSON.stringify(keep)), clientEmail: text(k.client_email), projectId: text(k.project_id), savedAt: new Date(), savedByName: text(user?.fullName || user?.username) },
  }, { upsert: true });
  clearTokenCache();
  return platformKeyView();
}

export async function removePlatformKey() {
  await AdsPlatformKey.deleteOne({ platform: PLATFORM });
  clearTokenCache();
  return platformKeyView();
}

async function loadKey() {
  const d = await AdsPlatformKey.findOne({ platform: PLATFORM }).lean();
  if (!d) throw new GoogleAdsError('notSetUp', 'Google Ads reporting is not set up for the ERP yet: the Super Admin saves the ERP\'s Google key (Settings → Ads reporting).');
  try { return JSON.parse(open(d.keyEnc)); } catch (e) { throw new GoogleAdsError('key', e.message); }
}

// ── A company's settings (Company Admin) ──
const settingsOf = async (companyId) => plain((await integrationsOf(companyId))?.[S]);
async function setFields(companyId, fields) {
  await ApiSettings.updateOne({ companyId: oid(companyId), perCompany: true }, { $set: Object.fromEntries(Object.entries(fields).map(([k, v]) => [`${S}.${k}`, v])) });
}

export async function settingsView(companyId, now = new Date()) {
  const s = await settingsOf(companyId);
  const key = await platformKeyView();
  let yesterdayCost = null;
// 19 Dec 2026 (walkthrough): the counts and "yesterday" only once a pull has worked (an empty nested record read as counts)
  const pulled = !!s.lastPullAt && Number.isFinite(s.lastPullCounts?.campaigns);
  if (s.customerId && pulled) {
    const [r] = await AdDailyMetric.aggregate([
      { $match: { company: oid(companyId), platform: PLATFORM, account: s.customerId, level: 'campaign', date: addDays(indiaDay(now), -1) } },
      { $group: { _id: null, cost: { $sum: '$cost' }, clicks: { $sum: '$clicks' } } },
    ]);
    yesterdayCost = r ? { cost: r2(r.cost), clicks: r.clicks } : { cost: 0, clicks: 0 };
  }
  return {
    settings: {
      enabled: !!s.enabled, customerId: s.customerId || '', managerId: s.managerId || '', accountName: s.accountName || '', currency: s.currency || '',
      timeZone: s.timeZone || '', testAccount: !!s.testAccount, lastTestAt: s.lastTestAt || null, lastTestOk: s.lastTestOk ?? null, lastTestMessage: s.lastTestMessage || '',
      lastPullAt: s.lastPullAt || null, lastPullFrom: s.lastPullFrom || '', lastPullTo: s.lastPullTo || '', lastPullCounts: pulled ? s.lastPullCounts : null, backfilledAt: s.backfilledAt || null,
    },
    platform: { ready: !!key.saved, clientEmail: key.clientEmail || '' },
    yesterday: yesterdayCost,
  };
}

const accountNo = (v, what) => {
  const d = digits(v);
  if (d && !/^\d{10}$/.test(d)) bad(400, `The ${what} has 10 digits (e.g. 123-456-7890).`);
  return d;
};

export async function saveSettings(companyId, body = {}) {
  const b = body && typeof body === 'object' ? body : {};
  const doc = await integrationsOf(companyId);
  if (!doc) bad(400, 'No company on this login.');
  const saved = plain(doc[S]);
  const customerId = accountNo(b.customerId, 'account number');
  const managerId = accountNo(b.managerId, 'manager account number');
  if (managerId && managerId === customerId) bad(400, 'The manager account number is another account (the one the agency uses), not this one.');
  const enabled = b.enabled === true;
  if (enabled && !customerId) bad(400, 'To switch it on, fill in the Google Ads account number.');
  const next = { ...saved, enabled, customerId, managerId };
  if (customerId !== (saved.customerId || '') || managerId !== (saved.managerId || '')) {
    // Another account: what was learned about the old one goes; the new one is read 90 days back.
    Object.assign(next, { accountName: '', currency: '', timeZone: '', testAccount: false, lastTestAt: null, lastTestOk: null, lastTestMessage: '', backfilledAt: null });
  }
  doc[S] = next;
  await doc.save();
  return settingsView(companyId);
}

const Q_CUSTOMER = 'SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.time_zone, customer.manager, customer.test_account FROM customer LIMIT 1';

/** Test connection → { ok, code, message, account?, warning? } (also kept on the settings). */
export async function testConnection(companyId, { fetchImpl, now = new Date() } = {}) {
  const s = await settingsOf(companyId);
  if (!s.customerId) bad(400, 'Fill in the Google Ads account number first, and save.');
  let out;
  try {
    const key = await loadKey();
    const rows = await searchStream(key, s.customerId, Q_CUSTOMER, { managerId: s.managerId, fetchImpl });
    const c = rows[0]?.customer || {};
    if (c.manager) {
      out = { ok: false, code: 'manager', message: 'This is a manager account: give the number of the advertiser account under it, and this one as the manager number.' };
    } else {
      const account = { name: text(c.descriptiveName, 120), currency: text(c.currencyCode, 8), timeZone: text(c.timeZone, 60), testAccount: !!c.testAccount };
      out = { ok: true, code: 'ok', message: `Connected: ${account.name || s.customerId}${account.testAccount ? ' (a test account: no real figures)' : ''}.`, account,
        warning: account.currency && account.currency !== 'INR' ? `The account's currency is ${account.currency}: its figures will be in ${account.currency}, not rupees.` : '' };
      await setFields(companyId, { accountName: account.name, currency: account.currency, timeZone: account.timeZone, testAccount: account.testAccount });
    }
  } catch (e) {
    if (!(e instanceof GoogleAdsError)) throw e;
    out = { ok: false, code: e.code, message: e.message };
  }
  await setFields(companyId, { lastTestAt: now, lastTestOk: out.ok, lastTestMessage: out.message });
  return out;
}

// ── The reports ──
const METRICS = 'metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions, metrics.conversions_value';
const FIELDS = {
  campaign: 'campaign.id, campaign.name, campaign.status, campaign.serving_status, campaign.advertising_channel_type',
  adGroup: 'campaign.id, ad_group.id, ad_group.name, ad_group.status',
  ad: 'campaign.id, ad_group.id, ad_group_ad.ad.id, ad_group_ad.ad.name, ad_group_ad.ad.type, ad_group_ad.status, ad_group_ad.policy_summary.approval_status, ad_group_ad.policy_summary.review_status',
};
const FROM = { campaign: 'campaign', adGroup: 'ad_group', ad: 'ad_group_ad' };
const STATUS = { campaign: 'campaign.status', adGroup: 'ad_group.status', ad: 'ad_group_ad.status' };
export const metricsQuery = (level, from, to) => `SELECT ${FIELDS[level]}, segments.date, ${METRICS} FROM ${FROM[level]} WHERE segments.date BETWEEN '${from}' AND '${to}'`;
export const statusQuery = (level) => `SELECT ${FIELDS[level]} FROM ${FROM[level]} WHERE ${STATUS[level]} != 'REMOVED'`;

/** A REST row (camelCase; int64 as text) → the object's fields. */
export function objectOf(level, row) {
  const camp = String(row.campaign?.id ?? '');
  if (level === 'campaign') {
    const c = row.campaign || {};
    return { extId: camp, campaignExtId: camp, adGroupExtId: '', name: text(c.name), status: text(c.status, 30), servingStatus: text(c.servingStatus, 30), channelType: text(c.advertisingChannelType, 40) };
  }
  const ag = String(row.adGroup?.id ?? '');
  if (level === 'adGroup') return { extId: ag, campaignExtId: camp, adGroupExtId: ag, name: text(row.adGroup?.name), status: text(row.adGroup?.status, 30) };
  const a = row.adGroupAd || {};
  return { extId: `${ag}~${a.ad?.id ?? ''}`, campaignExtId: camp, adGroupExtId: ag, name: text(a.ad?.name), adType: text(a.ad?.type, 40), status: text(a.status, 30), approval: text(a.policySummary?.approvalStatus, 40), reviewStatus: text(a.policySummary?.reviewStatus, 40) };
}
export const figuresOf = (row) => {
  const m = row.metrics || {};
  return { cost: r2(num(m.costMicros) / 1e6), impressions: num(m.impressions), clicks: num(m.clicks), conversions: r2(num(m.conversions)), conversionValue: r2(num(m.conversionsValue)) };
};
const expireOf = (day) => { const d = new Date(`${day}T00:00:00Z`); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + KEEP_MONTHS, d.getUTCDate())); };

async function saveObjects(C, account, level, objs, at) {
  const ops = [...objs.values()].map((o) => ({ updateOne: { filter: { company: C, platform: PLATFORM, account, level, extId: o.extId }, update: { $set: { ...o, lastSeenAt: at } }, upsert: true } }));
  for (let i = 0; i < ops.length; i += 1000) await AdObject.bulkWrite(ops.slice(i, i + 1000), { ordered: false });
}

/** One level's daily rows: upserted; rows of the window Google no longer returns are removed. → rows saved. */
async function saveDaily(C, account, level, rows, { from, to, at, currency }) {
  const ops = [];
  const objs = new Map();
  for (const row of rows) {
    const o = objectOf(level, row);
    const date = String(row.segments?.date || '');
    if (!o.extId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    objs.set(o.extId, o);
    ops.push({ updateOne: {
      filter: { company: C, platform: PLATFORM, account, level, extId: o.extId, date },
      update: { $set: { campaignExtId: o.campaignExtId, adGroupExtId: o.adGroupExtId, ...figuresOf(row), currency, pulledAt: at, expireAt: expireOf(date) } }, upsert: true,
    } });
  }
  for (let i = 0; i < ops.length; i += 1000) await AdDailyMetric.bulkWrite(ops.slice(i, i + 1000), { ordered: false });
  await AdDailyMetric.deleteMany({ company: C, platform: PLATFORM, account, level, date: { $gte: from, $lte: to }, pulledAt: { $lt: at } });
  await saveObjects(C, account, level, objs, at);
  return { rows: ops.length, objects: objs };
}

/**
 * One company's pull. The window: yesterday + the 7 days before (90 days the first time, or `days`). A level whose report
 * fails keeps its rows; the run is recorded on the health card. → { ok, from, to, counts, error }.
 */
export async function pullCompany(companyId, { now = new Date(), fetchImpl, send = true, days = null, onlyStatusAlerts = false } = {}) {
  const C = oid(companyId);
  const s = await settingsOf(C);
  if (!s.enabled || !s.customerId) return { ok: false, skipped: true };
  const to = addDays(indiaDay(now), -1);
  const span = days || (s.backfilledAt ? AGAIN_DAYS + 1 : FIRST_DAYS);
  const from = addDays(to, -(span - 1));
  const at = new Date(now);
  const counts = { campaigns: 0, adGroups: 0, ads: 0, rows: 0 };
  const errors = [];
  let campaignSaved = false; // slice 2: the spend follows the campaign level only
  const statusSaved = new Set(); // slice 3: the alerts follow the statuses saved this run
  try {
    const key = await loadKey();
    const q = (sql) => searchStream(key, s.customerId, sql, { managerId: s.managerId, fetchImpl });
    const seen = { campaign: new Set(), adGroup: new Set(), ad: new Set() };
    for (const level of LEVELS) {
      try {
        const r = await saveDaily(C, s.customerId, level, await q(metricsQuery(level, from, to)), { from, to, at, currency: s.currency || '' });
        counts.rows += r.rows;
        if (level === 'campaign') campaignSaved = true;
        for (const id of r.objects.keys()) seen[level].add(id);
      } catch (e) { if (!(e instanceof GoogleAdsError)) throw e; errors.push(e); if (['key', 'notSetUp', 'permission', 'notFound', 'notApproved', 'disabled'].includes(e.code)) break; }
    }
    if (!errors.length || errors.every((e) => e.code === 'google' || e.code === 'unreachable' || e.code === 'limit')) {
      for (const level of LEVELS) {
        try {
          const objs = new Map();
          for (const row of await q(statusQuery(level))) { const o = objectOf(level, row); if (o.extId) objs.set(o.extId, o); }
          await saveObjects(C, s.customerId, level, objs, at);
          statusSaved.add(level);
          for (const id of objs.keys()) seen[level].add(id);
        } catch (e) { if (!(e instanceof GoogleAdsError)) throw e; errors.push(e); }
      }
    }
    // Slice 2: the linked campaigns' locked "Ads Cost" entries for the window (+ the budget bell). Never silent (feature 50).
    if (campaignSaved) {
      try { await syncSpend(C, { account: s.customerId, from, to, now: at, send }); }
      catch (e) { console.error('[google ads] spend sync failed:', e); errors.push(new GoogleAdsError('spend', `Google figures saved; campaign spend not updated: ${e.message}`)); }
    }
    // Slice 3: the alerts (status out of step, ads disapproved / limited, delivery dropped). Never silent, never stop the pull.
    if (statusSaved.has('campaign')) {
      try { await runAdsAlerts(C, { account: s.customerId, day: campaignSaved ? to : '', now: at, send, onlyStatus: onlyStatusAlerts }); }
      catch (e) { console.error('[google ads] alerts failed:', e); errors.push(new GoogleAdsError('alerts', `Google figures saved; alerts not checked: ${e.message}`)); }
    }
    Object.assign(counts, { campaigns: seen.campaign.size, adGroups: seen.adGroup.size, ads: seen.ad.size });
  } catch (e) { if (!(e instanceof GoogleAdsError)) throw e; errors.push(e); }

  const ok = errors.length === 0;
  if (ok) await setFields(C, { lastPullAt: at, lastPullFrom: from, lastPullTo: to, lastPullCounts: counts, ...(s.backfilledAt ? {} : { backfilledAt: at }) });
  await recordRun({ companyIds: [C], channel: CHANNEL, how: 'pull', ok, saved: 0, error: ok ? '' : errors[0].message, now: at, send });
  return { ok, from, to, counts, error: ok ? '' : errors[0].message, code: ok ? 'ok' : errors[0].code };
}

/** "Pull now" on the card: at most once every 10 minutes per company. */
export async function pullNow(companyId, { now = new Date(), fetchImpl } = {}) {
  const s = await settingsOf(companyId);
  if (!s.enabled || !s.customerId) bad(400, 'Switch Google Ads reporting on and fill in the account number first.');
  const claimed = await ApiSettings.updateOne(
    { companyId: oid(companyId), perCompany: true, $or: [{ [`${S}.pullNowAt`]: null }, { [`${S}.pullNowAt`]: { $lt: new Date(now.getTime() - PULL_GAP_MS) } }] },
    { $set: { [`${S}.pullNowAt`]: now } },
  );
  if (!claimed.modifiedCount) bad(429, 'A pull ran less than 10 minutes ago: wait a little and try again.');
  return pullCompany(companyId, { now, fetchImpl, onlyStatusAlerts: true }); // slice 3: a part-day, so no delivery-dropped check
}

/** The 6:30 job: every company with reporting on, one after another; one failing never stops the rest. */
export async function runGooglePulls({ now = new Date(), fetchImpl, send = true, companyIds = null } = {}) {
  const q = { perCompany: true, companyId: { $type: 'objectId' }, [`${S}.enabled`]: true, [`${S}.customerId`]: { $nin: ['', null] } };
  if (companyIds) q.companyId = { $in: companyIds.map(oid) };
  const docs = await ApiSettings.find(q).select('companyId').lean();
  const results = [];
  for (const d of docs) {
    try { results.push({ companyId: String(d.companyId), ...(await pullCompany(d.companyId, { now, fetchImpl, send })) }); }
    catch (e) { console.error(`[google ads] pull failed for ${d.companyId}:`, e.message); results.push({ companyId: String(d.companyId), ok: false, error: e.message }); }
  }
  return results;
}
