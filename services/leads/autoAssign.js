// Feature 49 (10 Dec 2026): auto-assign new leads. docs/client-features-2026-12/49-auto-assign-leads-logic.md
//   Called from the Lead save hook for a NEW lead with no owner (every door: IndiaMART pull / sync / push, website,
//   Google Ads, Facebook, IVR). insertMany / collection writes (imports) skip it; Add Lead always has an owner.
//   1. mode off → nothing.
//   2. A repeat enquiry (same mobile, an open lead of the last 60 days with an active owner) → that owner (H).
//   3. The row: equal → 'all'; source → the door; product → the product group of the buyer's text (the Sales
//      Funnel's keyword groups) (A, E). Its people: the ticked team, or the crunchers (C). Inactive / on approved
//      leave today are skipped (F). Nobody → the 'else' row (D). Nobody there either → unassigned + a bell to the head.
//   4. In turn: the next available person after the one who got the row's last lead (turns[row]), written with a
//      compare-and-set so two leads at once don't both read the same turn.
// Not importing models/Lead.js (the Lead hook imports this file): Lead is reached through mongoose.model.
import mongoose from 'mongoose';
import { buyerMatchQuery, isNoNumber } from './buyerKey.js'; // feature 51, F2
import AdminSettings from '../../models/AdminSettings.js';
import User from '../../models/User.js';
import { disciplineContext, resultFilter } from './leadDiscipline.js';
import { productGroupOf } from '../salesFunnel/clean.js';
import { onLeave, todayIndia } from '../kraTasks/kraCalendar.js';
import { userHasPermission } from '../../middleware/permissions.js';

export const MODES = ['off', 'equal', 'source', 'product'];
export const DOORS = [
  { key: 'indiamart', name: 'IndiaMART' },
  { key: 'website', name: 'Website' },
  { key: 'googleads', name: 'Google Ads' },
  { key: 'facebook', name: 'Facebook' },
  { key: 'ivr', name: 'IVR' },
  { key: 'aibot', name: 'AI Bot' }, // feature 77: leads pushed in by the company's AI Bot
];
export const ALL = 'all';
export const ELSE = 'else';
const REPEAT_DAYS = 60;
const CACHE_MS = 60 * 1000;

const cache = new Map(); // companyId → { at, value }
export const clearAutoAssignCache = (companyId) => (companyId ? cache.delete(String(companyId)) : cache.clear());

/** The company's setting (mode 'off' when none), cached for a minute. */
export async function autoAssignSettings(companyId) {
  const k = String(companyId);
  const hit = cache.get(k);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const s = (await AdminSettings.findOne({ companyId }).select('leadAutoAssign').lean())?.leadAutoAssign || {};
  const value = { mode: MODES.includes(s.mode) ? s.mode : 'off', rows: s.rows || [], turns: s.turns || {} };
  cache.set(k, { at: Date.now(), value });
  return value;
}

/** Which door a lead came by: the caller's word ($locals.door), else from the lead's own marks. */
export function doorOf(lead) {
  const given = lead?.$locals?.door;
  if (given) return given;
  if (lead?.indiamartQueryId) return 'indiamart';
  if (lead?.googleAdsLeadId) return 'googleads';
  if (lead?.facebookLeadId) return 'facebook';
  if (String(lead?.source || '').trim().toUpperCase() === 'IVR') return 'ivr';
  return 'other';
}

/** The row key a lead falls in for a mode (before the 'else' fallback). */
export function rowKeyOf(mode, lead, groups = []) {
  if (mode === 'equal') return ALL;
  if (mode === 'source') return doorOf(lead);
  if (mode === 'product') return productGroupOf(lead?.productRequired, groups);
  return null;
}

export const mobileTail = (m) => String(m || '').replace(/\D/g, '').slice(-10);
const mobileForms = (t) => [t, `+91${t}`, `91${t}`, `0${t}`, `+91 ${t}`, `+91-${t}`];

/** The company's crunchers: active Sales Employees whose designation is Cruncher, in a stable order. */
export async function crunchersOf(companyId) {
  const users = await User.find({ companyId: { $in: [companyId, String(companyId)] }, role: 'Sales Employee', isActive: { $ne: false } })
    .select('designation designationId createdAt').sort({ createdAt: 1, _id: 1 }).lean();
  const ids = users.map((u) => u.designationId).filter(Boolean);
  const names = ids.length ? new Map((await mongoose.connection.db.collection('designations').find({ _id: { $in: ids } }, { projection: { name: 1 } }).toArray()).map((d) => [String(d._id), d.name])) : new Map();
  const isCruncher = (u) => /^cruncher$/i.test(String(names.get(String(u.designationId)) || '').trim()) || /^cruncher$/i.test(String(typeof u.designation === 'string' ? u.designation : '').trim());
  return users.filter(isCruncher).map((u) => String(u._id));
}

/** Can this person open the Leads page? Without it they would never see the lead (browser test 14 Dec, the user). */
export const hasLeadsPage = (user) => userHasPermission(user, 'sales', 'leads', 'view');

/** The people of a row who can take a lead today (active, with the Leads page, not on leave), in the row's order. */
async function available(companyId, row, day) {
  if (!row) return [];
  const listed = row.to === 'crunchers' ? await crunchersOf(companyId) : (row.team || []).map(String);
  if (!listed.length) return [];
  const active = new Set((await User.find({ _id: { $in: listed }, companyId: { $in: [companyId, String(companyId)] }, isActive: { $ne: false } }).select('role permissions').lean()).filter(hasLeadsPage).map((u) => String(u._id)));
  const away = await onLeave(listed.filter((id) => active.has(id)), day);
  return listed.filter((id) => active.has(id) && !away.has(id));
}

/** The next person after `last` in `order` who is in `free` (order = the row's full list, so skips stay fair). */
export function nextInTurn(order, free, last) {
  if (!free.length) return null;
  const freeSet = new Set(free);
  const start = last ? order.indexOf(String(last)) : -1;
  for (let i = 1; i <= order.length; i++) {
    const id = order[(start + i + order.length) % order.length];
    if (freeSet.has(id)) return id;
  }
  return free[0];
}

/** Take the row's turn: the person after the last one, saved so the next lead goes on from there. */
/** A row key as a safe field name for turns (a product group may hold "." or "$"). */
export const turnKey = (key) => String(key).replace(/[.$]/g, '_');

async function takeTurn(companyId, rowKey, order, free) {
  const key = turnKey(rowKey);
  const path = `leadAutoAssign.turns.${key}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const doc = await AdminSettings.findOne({ companyId }).select('leadAutoAssign.turns').lean();
    const last = doc?.leadAutoAssign?.turns?.[key] ? String(doc.leadAutoAssign.turns[key]) : null;
    const pick = nextInTurn(order, free, last);
    if (!pick) return null;
    const res = await AdminSettings.updateOne({ companyId, [path]: last ? last : { $in: [null] } }, { $set: { [path]: pick } });
    if (res.modifiedCount === 1 || res.matchedCount === 1) return pick;
  }
  return nextInTurn(order, free, null); // busy: still give the lead to someone (worst case: two to one person)
}

const ROW_NAME = (mode, key) => {
  if (key === ELSE) return 'everyone else';
  if (mode === 'equal') return 'equally';
  if (mode === 'source') return `by source: ${DOORS.find((d) => d.key === key)?.name || key}`;
  return `by product: ${key}`;
};

/**
 * Give a new, ownerless lead its owner. Changes the lead in memory (the save writes it); returns what happened:
 * { by: 'repeat'|'row'|'none'|null, userId, row, note }.
 */
export async function autoAssign(lead, now = new Date()) {
  if (!lead?.companyId || lead.assignedTo) return { by: null };
  const C = lead.companyId;
  const s = await autoAssignSettings(C);
  if (s.mode === 'off') return { by: null };
  const Lead = mongoose.model('Lead');
  const day = todayIndia();
  const give = (userId, note, by, row) => {
    lead.assignedTo = userId;
    lead.assignedAt = now;
    lead.assignments = [...(lead.assignments || []), { from: null, to: userId, by: null, byName: 'Auto-assign', at: now, reason: note }];
    lead.history = [...(lead.history || []), { action: 'Lead Assigned', notes: `Auto-assigned (${note})`, byName: 'Auto-assign', timestamp: now }];
    lead.$locals.autoAssigned = { userId: String(userId), note };
    return { by, userId: String(userId), row, note };
  };

  // 2. A repeat enquiry → the owner of the earlier open lead.
  const { settings, reasons } = await disciplineContext(C);
  const tail = mobileTail(lead.mobile);
  if (tail.length === 10 && !isNoNumber(tail)) { // F2: no number / a made-up one (0000000000 … 9999999999) is not the same customer
    // Feature 51: the buyer key (any spelling), or an old spelling of a lead not yet given a key.
    const earlier = await Lead.findOne({
      $and: [buyerMatchQuery(C, tail), resultFilter('Open', reasons)], assignedTo: { $ne: null },
      createdAt: { $gte: new Date(now.getTime() - REPEAT_DAYS * 86400000) }, _id: { $ne: lead._id },
    }).sort({ createdAt: -1 }).select('leadCode assignedTo').lean();
    if (earlier && hasLeadsPage(await User.findOne({ _id: earlier.assignedTo, isActive: { $ne: false } }).select('role permissions').lean())) {
      return give(earlier.assignedTo, `same customer as ${earlier.leadCode}`, 'repeat', null);
    }
  }

  // 3. The row, then 'else'.
  const rowOf = (key) => s.rows.find((r) => r.key === key);
  const first = rowKeyOf(s.mode, lead, settings.productGroups);
  for (const key of [first, ELSE]) {
    const row = rowOf(key);
    if (!row) continue;
    const order = row.to === 'crunchers' ? await crunchersOf(C) : (row.team || []).map(String);
    const free = await available(C, row, day);
    if (!free.length) continue;
    const pick = await takeTurn(C, key, order, free);
    if (pick) return give(pick, `${ROW_NAME(s.mode, key)}${row.to === 'crunchers' ? ', crunchers' : ''}`, 'row', key);
  }
  lead.$locals.autoAssignNone = { row: ROW_NAME(s.mode, first || ELSE) };
  return { by: 'none', row: first };
}

/** After the save: the usual "New Lead Assigned" bell, or the head's "could not be auto-assigned" bell. */
export async function autoAssignBells(lead) {
  const { default: notificationService } = await import('../notificationService.js');
  if (lead.$locals?.autoAssigned) {
    await notificationService.triggerSalesNotification({ action: 'lead_assigned', orderData: { _id: lead._id, leadCode: lead.leadCode, assignedTo: lead.assignedTo }, targetCompanyId: lead.companyId });
  } else if (lead.$locals?.autoAssignNone) {
    const C = lead.companyId;
    let heads = await User.find({ companyId: { $in: [C, String(C)] }, role: 'Sales Head', isActive: { $ne: false } }).select('_id').lean();
    if (!heads.length) heads = await User.find({ companyId: { $in: [C, String(C)] }, role: 'Company Admin', isActive: { $ne: false } }).select('_id').lean();
    for (const h of heads) {
      await notificationService.createNotification({
        title: 'Lead not auto-assigned', type: 'lead', icon: 'target', priority: 'high', targetUserId: h._id, targetCompanyId: C,
        message: `${lead.leadCode} could not be auto-assigned: nobody available (${lead.$locals.autoAssignNone.row}). Please assign it by hand.`,
        data: { leadId: lead._id, leadCode: lead.leadCode, link: '/sales/leads' },
      });
    }
  }
}
