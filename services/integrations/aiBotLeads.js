// Feature 77 (18 Dec 2026): a lead pushed in by the company's AI Bot → the Lead's fields.
// The contract given to the bot's developer: docs/client-features-2026-12/77-ai-bot-webhook-guide.html (v1);
// the decisions: 77-ai-bot-lead-webhook-logic.md. Change one → change the other.
//   aiBotLead(input, now)   → { ok: false, error } | { ok: true, botLeadId, fields }
//   productMatcher(companyId) → (text) => productPicks [] (one query per call; exactly one match → linked)
// Only the keys listed here are read: the ERP's own fields (status, owner, quotations, payments …) never come from the body.
import mongoose from 'mongoose';
import { Item } from '../../models/Inventory.js';
import RDPlant from '../../models/RDPlant.js';
import { productLabel, plantLabel } from '../../utils/productLabel.js';
import { realMobile } from '../leads/buyerKey.js'; // F2

export const MAX_LEADS = 100;
const IST_MS = 5.5 * 3600000;
const SHORT = 1000, LONG = 5000;
// key → max length. The Lead's own names (the guide's table).
const TEXT = {
  contactPerson: SHORT, companyName: SHORT, designation: SHORT, alternateMobile: SHORT, email: SHORT, alternateEmail: SHORT,
  address: SHORT, city: SHORT, state: SHORT, pincode: SHORT, country: SHORT, website: SHORT,
  customerType: SHORT, gstNumber: SHORT, pan: SHORT, iec: SHORT, tan: SHORT, cin: SHORT, profile: SHORT, reference: SHORT,
  productRequired: SHORT, describeRequirements: LONG, industry: SHORT, capacity: SHORT, budget: SHORT, purchaseTimeline: SHORT,
  source: SHORT,
};
const CONTACT_KEYS = ['contactPerson', 'designation', 'department', 'mobile', 'email', 'alternateMobile', 'alternateEmail'];
const LABELS = { hot: 'Hot', warm: 'Warm', cold: 'Cold' };

const text = (v, max = SHORT) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '');
/** Digits only, the last 10 ("+91 98765-43210" → "9876543210"). */
export const cleanMobileText = (v) => { const d = text(v).replace(/\D/g, ''); return d.length > 10 ? d.slice(-10) : d; };
const indiaDay = (d = new Date()) => new Date(new Date(d).getTime() + IST_MS).toISOString().slice(0, 10);
/** "YYYY-MM-DD" → that India day's midnight, or null when it isn't a real date. */
function indiaMidnight(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const t = Date.parse(`${s}T00:00:00+05:30`);
  return Number.isFinite(t) && new Date(t + IST_MS).toISOString().slice(0, 10) === s ? new Date(t) : null;
}

/** One lead from the bot → the Lead's fields (or why it can't be made). */
export function aiBotLead(input, now = new Date(), { retry = false, receivedAt = null } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'A lead must be an object' };
  const botLeadId = text(input.botLeadId, 101);
  if (!botLeadId) return { ok: false, error: 'botLeadId is required' };
  if (botLeadId.length > 100) return { ok: false, error: 'botLeadId is longer than 100 characters' };

  const f = {};
  for (const [k, max] of Object.entries(TEXT)) { const v = text(input[k], max); if (v) f[k] = v; }
  const mobile = realMobile(cleanMobileText(input.mobile)); // F2: a made-up number counts as none
  if (!mobile && !f.email) return { ok: false, error: 'Mobile or email is required' };
  const altMobile = cleanMobileText(input.alternateMobile);
  if (altMobile) f.alternateMobile = altMobile; else delete f.alternateMobile;

  // Dates: an India day; a wrong one fails the lead (the guide says so) rather than guessing.
  const today = indiaDay(now);
  let leadDate = null, followUp = null;
  // F18 (23 Dec 2026): leadDate keeps a time. Before, a day was stored as midnight, so every AI Bot lead read 12:00 AM.
  // - A date and time ("2026-12-23T14:35", seconds / a zone optional; no zone = India time) → that exact moment.
  // - A day only: the day it arrived → the moment it arrived (a retry: when it first arrived); an earlier day → 12:00
  //   noon that day (the time isn't known; the F1 rule for Add Lead). No leadDate → the moment it's saved (as before).
  const arrival = receivedAt ? new Date(receivedAt) : now;
  const ld = text(input.leadDate, 40);
  if (ld) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(ld)) {
      const mid = indiaMidnight(ld);
      if (!mid) return { ok: false, error: 'leadDate must be a date as YYYY-MM-DD, or a date and time like 2026-12-23T14:35:00+05:30' };
      if (ld > today) return { ok: false, error: 'leadDate is in the future' };
      leadDate = ld === indiaDay(arrival) ? new Date(arrival) : new Date(mid.getTime() + 12 * 3600 * 1000);
    } else if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:?\d{2})?$/.test(ld)) {
      const iso = ld.replace(' ', 'T');
      const t = Date.parse(/(Z|[+-]\d{2}:?\d{2})$/.test(iso) ? iso : `${iso}+05:30`);
      if (!Number.isFinite(t) || !indiaMidnight(iso.slice(0, 10))) return { ok: false, error: 'leadDate must be a date as YYYY-MM-DD, or a date and time like 2026-12-23T14:35:00+05:30' };
      if (t > now.getTime() + 10 * 60 * 1000) return { ok: false, error: 'leadDate is in the future' }; // 10 min for clocks a little ahead
      leadDate = new Date(t);
    } else return { ok: false, error: 'leadDate must be a date as YYYY-MM-DD, or a date and time like 2026-12-23T14:35:00+05:30' };
  }
  const fu = text(input.nextFollowUpDate, 20);
  if (fu) {
    followUp = indiaMidnight(fu);
    if (!followUp) return { ok: false, error: 'nextFollowUpDate must be a date as YYYY-MM-DD' };
    // A retry (feature 50) may run days after the send: a follow-up that was fine then is dropped, not a failure.
    if (fu < today) { if (retry) followUp = null; else return { ok: false, error: 'nextFollowUpDate is before today' }; }
  }

  const contacts = (Array.isArray(input.contacts) ? input.contacts : []).slice(0, 20).map((c) => {
    if (!c || typeof c !== 'object') return null;
    const o = {};
    for (const k of CONTACT_KEYS) { const v = /mobile/i.test(k) ? cleanMobileText(c[k]) : text(c[k]); if (v) o[k] = v; }
    return o.contactPerson ? o : null;
  }).filter(Boolean);

  const noteTexts = [text(input.summary, LONG), ...(Array.isArray(input.notes) ? input.notes.slice(0, 20).map((n) => text(n, LONG)) : [])].filter(Boolean);
  const aiLabel = LABELS[text(input.label, 20).toLowerCase()];

  const contactPerson = f.contactPerson || 'AI Bot Lead';
  const fields = {
    ...f,
    contactPerson,
    companyName: f.companyName || contactPerson,
    mobile: mobile || undefined, // F2: no made-up 0000000000
    country: f.country || 'India',
    productRequired: f.productRequired || 'General Enquiry',
    source: f.source || 'AI Bot',
    status: 'New',
    stage: 'N/A',
    botLeadId,
    viaBot: true,
    ...(aiLabel ? { aiLabel } : {}),
    ...(leadDate ? { leadDate } : {}),
    ...(followUp ? { nextFollowUpDate: followUp } : {}),
    ...(contacts.length ? { contacts } : {}),
    ...(noteTexts.length ? { notes: noteTexts.map((content) => ({ content, userName: 'AI Bot', createdAt: now })) } : {}),
    history: [{ action: 'Lead Created', notes: `Created by the AI Bot (bot id ${botLeadId})${aiLabel ? `, AI label ${aiLabel}` : ''}`, byName: 'AI Bot', timestamp: now }],
  };
  return { ok: true, botLeadId, fields };
}

const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * The company's products (not motors) and plants, once per call → text → productPicks.
 * Exactly one product / plant whose one-line label or name is the text (case and spaces ignored) → linked; else none.
 */
export async function productMatcher(companyId) {
  const C = String(companyId);
  const [items, plants] = await Promise.all([
    Item.find({ $or: [{ store: C }, { companyId: new mongoose.Types.ObjectId(C) }], productKind: { $ne: 'Motor' } }).select('name machineDetails.variant').lean(),
    RDPlant.find({ company: new mongoose.Types.ObjectId(C) }).select('name productionRate').lean(),
  ]);
  const all = [
    ...items.map((i) => ({ kind: 'Product', id: i._id, label: productLabel(i), names: [productLabel(i), i.name] })),
    ...plants.map((p) => ({ kind: 'Plant', id: p._id, label: plantLabel(p), names: [plantLabel(p), p.name] })),
  ];
  return (txt) => {
    const t = squash(txt);
    if (!t) return [];
    const byLabel = all.filter((x) => squash(x.label) === t);
    const hits = byLabel.length ? byLabel : all.filter((x) => x.names.some((n) => squash(n) === t));
    return hits.length === 1 ? [{ kind: hits[0].kind, id: hits[0].id, label: hits[0].label }] : [];
  };
}
