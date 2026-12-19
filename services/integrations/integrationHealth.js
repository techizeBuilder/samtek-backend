// Feature 50 (12 Dec 2026): no silent failure — the lead connections' log, health and bells.
// docs/client-features-2026-12/50-no-silent-failure-logic.md (decided A–H as recommended; IVR left out, not in use).
//
//   recordRun()     — every pull / webhook call of IndiaMART, Website, Google Ads, Facebook: a log row per company and
//                     the connection's health. "Not working" after N failures in a row (setting, default 2; at most once
//                     a day per connection); "working again" on the first success after it. Never throws.
//   runQuietCheck() — hourly: a connection that normally brings leads (≥ M in the last 30 days, default 5) with none
//                     for H hours (default 48) → "No <connection> leads since …", once until a lead comes.
//   healthView()    — the Company Admin's Integration health card.
// Bells: the Company Admins, Sales Heads and Marketing Heads of the company (decision C).
import mongoose from 'mongoose';
import IntegrationLog, { LOG_DAYS } from '../../models/IntegrationLog.js';
import IntegrationHealth from '../../models/IntegrationHealth.js';
import AdminSettings from '../../models/AdminSettings.js';
import ApiSettings from '../../models/ApiSettings.js';
import FailedLead from '../../models/FailedLead.js'; // part (b): the open count on the card
import User from '../../models/User.js';
import notificationService from '../notificationService.js';
import { indiaDate } from '../deviceSync/deviceProcess.js';

const DAY = 86400000;
const oid = (v) => new mongoose.Types.ObjectId(String(v));
export const HEALTH_DEFAULTS = { integrationFailRuns: 2, integrationQuietHours: 48, integrationQuietMinLeads: 5 };
const LABEL = { indiamart: 'IndiaMART', website: 'Website', googleAds: 'Google Ads', facebook: 'Facebook', aiBot: 'AI Bot', googleAdsReporting: 'Google Ads reporting', metaAdsReporting: 'Meta ads reporting' }; // feature 67 // aiBot: feature 77 // feature 66: the daily figures pull
// An IndiaMART account is keyed by its seller mobile (the same account may have a different name in each company);
// its name is passed separately for the bells and the card.
export const labelOf = (channel, account = '', name = '') => (channel === 'indiamart' && (name || account) ? `IndiaMART (${name || account})` : LABEL[channel] || channel);
const short = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 300);
export const istText = (d) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true });

/** The company's three thresholds (the Company Admin's lead rules card). */
export async function healthSettings(companyId) {
  const d = (await AdminSettings.findOne({ companyId }).select('leadDiscipline').lean())?.leadDiscipline || {};
  const pick = (k) => (Number.isFinite(d[k]) && d[k] > 0 ? d[k] : HEALTH_DEFAULTS[k]);
  return { integrationFailRuns: pick('integrationFailRuns'), integrationQuietHours: pick('integrationQuietHours'), integrationQuietMinLeads: pick('integrationQuietMinLeads') };
}

// ── Bells ──
const LINK = { 'Company Admin': '/hrms/CompanyAdmin/company-settings?tab=integrations', 'Sales Head': '/sales/leads', 'Marketing Head': '/marketing/campaigns' };
/** { userId → link } for the Company Admins, Sales Heads and Marketing Heads (a person is told once). */
export async function recipientsOf(companyId) {
  const people = await User.find({ companyId: { $in: [oid(companyId), String(companyId)] }, role: { $in: Object.keys(LINK) }, isActive: { $ne: false } }).select('_id role').lean();
  const map = new Map();
  for (const p of people) if (!map.has(String(p._id)) || p.role === 'Company Admin') map.set(String(p._id), LINK[p.role]);
  return map;
}
export async function integrationBell(companyId, title, message, opts) { return bell(companyId, title, message, opts); }
async function bell(companyId, title, message, { send = true, out = [] } = {}) {
  for (const [userId, link] of await recipientsOf(companyId)) {
    out.push({ userId, company: String(companyId), title, message });
    if (send) notificationService.createNotification({ title, message, type: 'lead', icon: 'alert', priority: 'high', targetUserId: userId, targetCompanyId: companyId, data: { link, integrations: true } })
      .catch((e) => console.error('[integrations] bell failed:', e.message));
  }
  return out;
}

// ── recordRun ──
/** Upsert that survives two servers creating the same row at once (unique index → retry once). */
async function upsertHealth(filter, update, opts) {
  try { return await IntegrationHealth.findOneAndUpdate(filter, update, { upsert: true, ...opts }).lean(); }
  catch (e) { if (e?.code === 11000) return IntegrationHealth.findOneAndUpdate(filter, update, { upsert: true, ...opts }).lean(); throw e; }
}

async function recordOne({ companyId, channel, account, accountName, how, ok, saved, skipped, error, streak, now, send, out }) {
  const C = oid(companyId);
  await IntegrationLog.create({ companyId: C, channel, account, how, ok, saved, skipped, error: ok ? '' : short(error), at: now, expireAt: new Date(now.getTime() + LOG_DAYS * DAY) });
  const filter = { companyId: C, channel, account };
  // streak false (IndiaMART push): only the account's last lead time moves; the pull's failure count is left alone,
  // so a working push can't hide a broken pull key.
  if (!streak) {
    if (ok && saved > 0) await upsertHealth(filter, { $set: { lastLeadAt: now, alertedQuietAt: null } }, { new: true });
    return;
  }
  const label = labelOf(channel, account, accountName);
  if (ok) {
    const $set = { lastOkAt: now, failStreak: 0, failSince: null, down: false };
    if (saved > 0) Object.assign($set, { lastLeadAt: now, alertedQuietAt: null });
    const before = await upsertHealth(filter, { $set }, { new: false });
    if (before?.down) {
      await bell(C, `${label} working again`, `${label} is working again (${istText(now)}).${before.failSince ? ` It had been failing since ${istText(before.failSince)}.` : ''}`, { send, out });
    }
    return;
  }
  const doc = await upsertHealth(filter, { $inc: { failStreak: 1 }, $set: { lastFailAt: now, lastError: short(error) } }, { new: true });
  if (!doc.failSince) await IntegrationHealth.updateOne({ _id: doc._id, failSince: null }, { $set: { failSince: now } });
  const since = doc.failSince || now;
  const { integrationFailRuns: runs } = await healthSettings(C);
  if (doc.failStreak < runs) return;
  // Claim the bell (one per connection per 24 hours, even with two servers).
  const claimed = await IntegrationHealth.updateOne(
    { _id: doc._id, $or: [{ alertedFailAt: null }, { alertedFailAt: { $lte: new Date(now.getTime() - DAY) } }] },
    { $set: { alertedFailAt: now, down: true } });
  if (!claimed.modifiedCount) return;
  await bell(C, `${label} not working`,
    `${label} has failed ${doc.failStreak} times in a row since ${istText(since)}: ${short(error) || 'no reason given'}. New leads from it are not coming in until this is fixed (Company Settings → Integrations).`, { send, out });
}

/**
 * One pull / webhook call. companyIds: the companies it was for. created: the leads it made (each counts for its own
 * company); or saved: one number for every company. Never throws: a log failure must not stop a lead being saved.
 */
export async function recordRun({ companyIds = [], channel, account = '', accountName = '', how, ok, created = null, saved = 0, skipped = 0, error = '', streak = true, now = new Date(), send = true, out = [] } = {}) {
  try {
    for (const companyId of [...new Set((companyIds || []).filter(Boolean).map(String))]) {
      const mine = Array.isArray(created) ? created.filter((l) => String(l.companyId) === companyId).length : saved;
      await recordOne({ companyId, channel, account: String(account || ''), accountName, how, ok: !!ok, saved: mine, skipped, error, streak, now, send, out });
    }
  } catch (e) { console.error('[integrations] could not record a run:', e.message); }
  return out;
}

// ── Which connections are switched on ──
/** [{ channel, account, name }] the company has on (IndiaMART: one per account with a mobile + key, keyed by the mobile). */
export function enabledConnections(doc) {
  if (!doc) return [];
  const list = [];
  if (doc.indiamart?.enabled) for (const a of doc.indiamart.accounts || []) if (a.sellerMobile && a.authKey) list.push({ channel: 'indiamart', account: a.sellerMobile, name: a.apiName || '' });
  if (doc.website?.enabled) list.push({ channel: 'website', account: '' });
  if (doc.googleAds?.enabled) list.push({ channel: 'googleAds', account: '' });
  if (doc.facebook?.enabled) list.push({ channel: 'facebook', account: '' });
  if (doc.aiBot?.enabled) list.push({ channel: 'aiBot', account: '' }); // feature 77
  // Feature 66: Google Ads reporting (figures, not leads: never "quiet", as its runs save 0 leads).
  if (doc.googleAdsReporting?.enabled && doc.googleAdsReporting?.customerId) list.push({ channel: 'googleAdsReporting', account: '' });
  if (doc.metaAdsReporting?.enabled && doc.metaAdsReporting?.adAccountId) list.push({ channel: 'metaAdsReporting', account: '' }); // feature 67
  return list;
}

// ── runQuietCheck ──
/** Leads saved through one connection since a time (log rows, bounded by company + channel + time). */
async function savedSince(companyId, channel, account, from) {
  const r = await IntegrationLog.aggregate([
    { $match: { companyId: oid(companyId), channel, at: { $gte: from }, account, saved: { $gt: 0 } } },
    { $group: { _id: null, n: { $sum: '$saved' } } },
  ]);
  return r[0]?.n || 0;
}

export async function runQuietCheck({ companyId = null, now = new Date(), send = true, out = [] } = {}) {
  const q = { lastLeadAt: { $ne: null }, alertedQuietAt: null };
  if (companyId) q.companyId = oid(companyId);
  const rows = await IntegrationHealth.find(q).limit(2000).lean();
  const byCompany = new Map();
  for (const r of rows) { const k = String(r.companyId); if (!byCompany.has(k)) byCompany.set(k, []); byCompany.get(k).push(r); }
  for (const [C, list] of byCompany) {
    try {
      const s = await healthSettings(C);
      const quietBefore = new Date(now.getTime() - s.integrationQuietHours * 3600000);
      const on = enabledConnections(await ApiSettings.findOne({ companyId: oid(C) }).lean());
      for (const r of list) {
        if (!(r.lastLeadAt <= quietBefore)) continue;
        if (!on.some((c) => c.channel === r.channel && c.account === r.account)) continue; // switched off: not "quiet"
        const n = await savedSince(C, r.channel, r.account, new Date(now.getTime() - 30 * DAY));
        if (n < s.integrationQuietMinLeads) continue;
        const claimed = await IntegrationHealth.updateOne({ _id: r._id, alertedQuietAt: null }, { $set: { alertedQuietAt: now } });
        if (!claimed.modifiedCount) continue;
        const label = labelOf(r.channel, r.account, on.find((c) => c.channel === r.channel && c.account === r.account)?.name);
        await bell(C, `No ${label} leads since ${istText(r.lastLeadAt)}`,
          `No new lead from ${label} for ${s.integrationQuietHours} hours (the last one came ${istText(r.lastLeadAt)}). It brought ${n} lead${n === 1 ? '' : 's'} in the last 30 days: check that the connection and the form are still working.`, { send, out });
      }
    } catch (e) { console.error(`[integrations] quiet check failed for ${C}:`, e.message); }
  }
  return out;
}

// ── healthView ──
/** The Integration health card: one row per connection the company has (on or off). */
export async function healthView(companyId, now = new Date()) {
  const C = oid(companyId);
  const [doc, rows, s, failedOpen] = await Promise.all([
    ApiSettings.findOne({ companyId: C }).lean(),
    IntegrationHealth.find({ companyId: C }).lean(),
    healthSettings(C),
    FailedLead.countDocuments({ companyId: C, status: { $in: ['retrying', 'failed'] } }),
  ]);
  const todayStart = new Date(`${indiaDate(now)}T00:00:00+05:30`);
  const today = await IntegrationLog.aggregate([
    { $match: { companyId: C, at: { $gte: todayStart } } },
    { $group: { _id: { channel: '$channel', account: '$account' }, saved: { $sum: '$saved' } } },
  ]);
  const todayOf = (ch, acc) => today.find((t) => t._id.channel === ch && t._id.account === acc)?.saved || 0;
  const on = enabledConnections(doc);
  const all = [...on.map((c) => ({ ...c, enabled: true }))];
  for (const ch of ['website', 'googleAds', 'facebook', 'aiBot']) if (!all.some((c) => c.channel === ch)) all.push({ channel: ch, account: '', enabled: false }); // aiBot: feature 77
  if (!all.some((c) => c.channel === 'indiamart')) all.unshift({ channel: 'indiamart', account: '', enabled: false });
  return {
    settings: s,
    failedOpen,
    connections: all.map(({ channel, account, name = '', enabled }) => {
      const r = rows.find((x) => x.channel === channel && x.account === account);
      let status = 'ok', since = null;
      if (!enabled) status = 'off';
      else if (r && (r.down || r.failStreak >= s.integrationFailRuns)) { status = 'failing'; since = r.failSince || r.lastFailAt; }
      // 15 Dec (browser test): the last call failed, but not yet enough times in a row for the bell: never "Working".
      else if (r?.failStreak > 0) status = 'failed';
      else if (r?.alertedQuietAt) { status = 'quiet'; since = r.lastLeadAt; }
      else if (!r) status = 'nodata';
      return {
        channel, account, label: labelOf(channel, account, name), enabled, status, since, kind: ['googleAdsReporting', 'metaAdsReporting'].includes(channel) ? 'report' : 'leads', // feature 66 / 67
        lastOkAt: r?.lastOkAt || null, lastFailAt: r?.lastFailAt || null, lastError: r?.lastError || '',
        failStreak: r?.failStreak || 0, lastLeadAt: r?.lastLeadAt || null, leadsToday: todayOf(channel, account),
      };
    }),
  };
}
