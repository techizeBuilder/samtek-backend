// Feature 47 slice 1 (8 Dec 2026): lead discipline — the result (Open / Won / Lost / Nurture) with its lost reason,
// the follow-up rule, first contact and response time, reassigning with a reason, qualification.
// docs/client-features-2026-12/47-marketing-slice1-lead-discipline-logic.md (decisions A–G).
// Every change to a lead's result, owner, stage or follow-up date goes through applyLeadChange / setLeadResult.
import mongoose from 'mongoose';
import Lead from '../../models/Lead.js';
import AdminSettings from '../../models/AdminSettings.js';
import GlobalAdminSettings from '../../models/GlobalAdminSettings.js';
import { calendarFor, todayIndia, addDays } from '../kraTasks/kraCalendar.js';
import { indiaDate } from '../deviceSync/deviceProcess.js';

export class LeadRuleError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export const RESULTS = ['Open', 'Won', 'Lost', 'Nurture'];
export const DEFAULT_INDUSTRIES = ['Food', 'Masala / Spices', 'Chemical', 'Pharma', 'Agriculture', 'Other'];
export const DEFAULT_DISCIPLINE = { firstContactHours: 4, staleDays: 7, officeStart: '09:30', officeEnd: '18:30', qualifiedStage: 'Product Qualified',
  campaignNoLeadDays: 7, cplJumpPct: 50, cplJumpMinLeads: 5 }; // the last three: feature 47 slice 4 (campaign bells)
// Feature 47 slice 2 (9 Dec 2026): the funnel report's product groups, first match wins (Besan first, so "besan atta
// plant" is Besan). Keywords are matched as plain text (includes), never as a regex. Counted on test-1's 13,417 leads:
// these cover 93%. docs/client-features-2026-12/47-marketing-slice2-funnel-logic.md, part 3.
export const DEFAULT_PRODUCT_GROUPS = Object.freeze([
  { name: 'Besan', keywords: ['besan'] },
  { name: 'Flour mill / Atta', keywords: ['flour', 'atta', 'aata', 'chakki', 'wheat'] },
  { name: 'Masala / Spice', keywords: ['masala', 'spice', 'haldi', 'mirch', 'chilli', 'turmeric'] },
  { name: 'Pulverizer / Grinder', keywords: ['pulveri', 'grinder'] },
  { name: 'Seed cleaning', keywords: ['seed clean', 'seed grad', 'cleaning machine', 'winnower'] },
  { name: 'Dryer', keywords: ['dryer', 'drier'] },
  { name: 'Oil', keywords: ['oil', 'expeller'] },
  { name: 'Rice / Dal', keywords: ['rice', 'dal', 'pulse'] },
  { name: 'General enquiry', keywords: ['general enquiry'] },
].map((g) => Object.freeze({ ...g, keywords: Object.freeze(g.keywords) })));
/** The stage that counts as contacted / quotation: the one set, else found by name ('' when the company has none). */
export function resolveStage(set, stages, exact, pattern) {
  if (set && stages.includes(set)) return set;
  return stages.find((s) => s.toLowerCase() === exact) || stages.find((s) => pattern.test(s)) || '';
}
// Who may reopen a lost lead (decision D).
export const HEAD_ROLES = ['Sales Head', 'Manager', 'Company Admin', 'Super Admin', 'Superadmin'];
const OTHER = 'Other';
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const same = (a, b) => !!a && !!b && String(a?._id || a) === String(b?._id || b);
const text = (v) => String(v ?? '').trim();

// ── Settings ──
// Kept in step with adminSettingsController's DEFAULT_LEAD_REJECT_REASONS (old leads carry these word for word).
export const DEFAULT_LEAD_REJECT_REASONS = [
  'Payment Term Is Out Of Scope', 'Freight Charged Are High', 'Client Is Not Responding', 'Client Dropped His Purchase Requirement',
  'Quoted Price Is High', 'Purchased From Local Vendor', 'Irrelevant Product Enquiry', 'Low/ Retail Quantity',
  'Delivery Location Is Out Of Scope', 'Legal Issue', 'Junk Enquiry', 'Payment Not Received', 'Duplicate Leads',
  'Quoted But Delaying Decision', 'Invalid Contact Number', 'Not Potential',
];
/** Every reject reason a lead of this company may carry: the platform list, the company's own, the defaults (feature 45's rule). */
export async function rejectReasons(companyId = null) {
  const global = (await GlobalAdminSettings.findOne().select('leadRejectReasons').lean())?.leadRejectReasons?.map((r) => r.label);
  const base = global?.length ? global : DEFAULT_LEAD_REJECT_REASONS;
  if (!companyId) return base;
  const own = (await AdminSettings.findOne({ companyId }).select('leadRejectReasons').lean())?.leadRejectReasons?.map((r) => r.label) || [];
  return [...new Set([...base, ...own, ...DEFAULT_LEAD_REJECT_REASONS].filter(Boolean))];
}

/** { settings, reasons, stages } for one company. stages: names in their order. */
export async function disciplineContext(companyId) {
  const s = await AdminSettings.findOne({ companyId }).select('leadDiscipline leadStages').lean();
  const d = s?.leadDiscipline || {};
  const settings = {
    ...DEFAULT_DISCIPLINE,
    ...Object.fromEntries(Object.entries(d).filter(([k, v]) => v !== undefined && v !== null && !['industries', 'contactStage', 'quotationStage', 'productGroups'].includes(k))),
    industries: d.industries?.length ? d.industries : DEFAULT_INDUSTRIES,
  };
  const stages = [...(s?.leadStages || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((x) => x.name);
  // Feature 47 slice 2: what was saved ('' = found by name) and what applies.
  settings.contactStageSet = d.contactStage || '';
  settings.quotationStageSet = d.quotationStage || '';
  settings.contactStage = resolveStage(d.contactStage, stages, 'contacted', /contact/i);
  settings.quotationStage = resolveStage(d.quotationStage, stages, 'quotation sent', /qu[oa]tation/i);
  settings.productGroups = d.productGroups?.length ? d.productGroups.map((g) => ({ name: g.name, keywords: [...(g.keywords || [])] })) : DEFAULT_PRODUCT_GROUPS.map((g) => ({ name: g.name, keywords: [...g.keywords] }));
  settings.productGroupsDefault = !d.productGroups?.length;
  return { settings, reasons: await rejectReasons(companyId), stages };
}

// ── Result ──
/** A lead's result, also for leads saved before feature 47 (read from the old status). */
export function resultOf(lead, reasons = []) {
  if (lead?.result) return lead.result;
  if (lead?.status === 'Won') return 'Won';
  return reasons.includes(lead?.status) ? 'Lost' : 'Open';
}
/** A query condition for leads with this result, including older ones without the field. */
export function resultFilter(result, reasons = []) {
  const none = { result: { $exists: false } };
  if (result === 'Won') return { $or: [{ result: 'Won' }, { ...none, status: 'Won' }] };
  if (result === 'Lost') return { $or: [{ result: 'Lost' }, { ...none, status: { $in: reasons } }] };
  if (result === 'Nurture') return { result: 'Nurture' };
  return { $or: [{ result: 'Open' }, { ...none, status: { $nin: [...reasons, 'Won'] } }] };
}

// ── Office time ──
const minutesOf = (hhmm) => { const [h, m] = String(hhmm || '').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const minuteOfDayIndia = (d) => { const x = new Date(d.getTime() + 5.5 * 3600000); return x.getUTCHours() * 60 + x.getUTCMinutes() + x.getUTCSeconds() / 60; };

/** Office minutes between two moments: only office hours, only working days (cal.isWorking). Pure, for tests. */
export function officeMinutes(from, to, cal, officeStart = '09:30', officeEnd = '18:30') {
  if (!from || !to || to <= from) return 0;
  const open = minutesOf(officeStart), close = minutesOf(officeEnd);
  const firstDay = indiaDate(from), lastDay = indiaDate(to);
  let total = 0;
  for (let day = firstDay, n = 0; day <= lastDay && n < 400; day = addDays(day, 1), n++) {
    if (!cal.isWorking(day)) continue;
    const a = day === firstDay ? Math.max(open, minuteOfDayIndia(from)) : open;
    const b = day === lastDay ? Math.min(close, minuteOfDayIndia(to)) : close;
    if (b > a) total += b - a;
  }
  return Math.round(total);
}

/** The same, loading the company's calendar for the span (at most 60 days back). */
export async function officeMinutesBetween(companyId, from, to, settings = DEFAULT_DISCIPLINE) {
  if (!from || !to || to <= from) return 0;
  const days = Math.min(60, Math.ceil((to - from) / 86400000) + 1);
  const cal = await calendarFor(companyId, indiaDate(to), days);
  return officeMinutes(from, to, cal, settings.officeStart, settings.officeEnd);
}

// ── Contact ──
/** The owner's first contact after being assigned: response time in office minutes. Any contact keeps it fresh. */
async function noteContact(lead, user, settings, now = new Date()) {
  lead.lastActivityAt = now;
  if (lead.alerted) lead.alerted.stale = false;
  if (!lead.firstContactAt && lead.assignedAt && same(lead.assignedTo, user?._id)) {
    lead.firstContactAt = now;
    lead.responseMinutes = await officeMinutesBetween(lead.companyId, lead.assignedAt, now, settings);
    lead.history.push({ action: 'First Contact', notes: `First contact after ${minutesText(lead.responseMinutes)} of office time`, performedBy: user._id, timestamp: now });
  }
}
export const minutesText = (m) => (m == null ? '' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);

/** A meeting or a call on a lead (meetingController, call logs): counts as contact. Never fails the caller. */
export async function markContact(leadId, user) {
  try {
    if (!leadId || !user?._id) return;
    const lead = await Lead.findById(leadId);
    if (!lead) return;
    const { settings } = await disciplineContext(lead.companyId);
    await noteContact(lead, user, settings);
    await lead.save();
  } catch (e) { console.error('[leads] contact not recorded:', e.message); }
}

// ── Dates ──
/** A follow-up date as an India day 'YYYY-MM-DD' (a bare day from a date input stays that day). */
const dayOf = (v) => {
  if (!v) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return String(v);
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : indiaDate(d);
};
const qual = (lead, key, legacy) => text(lead.qualification?.[key]) || text(lead[legacy]);

/**
 * The rules for one lead update (updateLead), BEFORE the other fields are copied on.
 * body: the allowed fields; it may also carry assignReason. Changes the lead; throws LeadRuleError.
 */
export async function applyLeadChange(lead, body, user, ctx, now = new Date()) {
  const { settings, reasons, stages } = ctx;
  const today = todayIndia();
  let touched = false; // a change that needs the follow-up rule

  // An old screen still sends a reject reason as the status: that is Mark as Lost.
  if (body.status && reasons.includes(body.status) && resultOf(lead, reasons) !== 'Lost') {
    await setLeadResult(lead, { result: 'Lost', lostReason: body.status }, user, ctx, now);
    delete body.status;
  }

  // Owner (decision E)
  if (body.assignedTo !== undefined && !same(body.assignedTo, lead.assignedTo) && !(body.assignedTo == null && !lead.assignedTo)) {
    const to = body.assignedTo || null;
    const reason = text(body.assignReason);
    if (lead.assignedTo && to && reason.length < 3) throw new LeadRuleError(400, 'Say why the lead moves to someone else.');
    lead.assignments.push({ from: lead.assignedTo || null, to, by: user._id, byName: user.fullName || user.username || '', at: now, reason });
    lead.history.push({ action: 'Lead Assigned', notes: `${lead.assignedTo ? 'Moved' : 'Assigned'}${reason ? `: ${reason}` : ''}`, performedBy: user._id, timestamp: now });
    lead.assignedTo = to;
    lead.assignedAt = to ? now : null;
    lead.firstContactAt = null; lead.responseMinutes = null;
    lead.alerted = { lateContact: false, stale: false };
    touched = true;
  }
  delete body.assignedTo; delete body.assignReason;

  // Qualification (copied on here so the stage rule below sees it)
  if (body.qualification && typeof body.qualification === 'object') {
    const q = {};
    for (const k of ['industry', 'capacity', 'capacityUnit', 'material', 'output', 'machineMaterial', 'automation', 'budgetDecided', 'budgetRange', 'timeline', 'decisionMaker', 'readiness', 'projectType']) {
      if (body.qualification[k] !== undefined) q[k] = text(body.qualification[k]).slice(0, 200);
    }
    lead.qualification = { ...(lead.qualification?.toObject?.() || lead.qualification || {}), ...q };
  }
  delete body.qualification;

  // Stage: contact, and "Qualified" or later needs capacity + timeline (decision F)
  if (body.stage && body.stage !== lead.stage) {
    const at = stages.indexOf(body.stage), q = stages.indexOf(settings.qualifiedStage);
    if (q > -1 && at >= q && body.stage !== 'Deal Won' && (!qual(lead, 'capacity', 'capacity') || !qual(lead, 'timeline', 'purchaseTimeline'))) {
      throw new LeadRuleError(400, `"${body.stage}" means the lead is qualified: fill in its capacity and purchase timeline first.`);
    }
    await noteContact(lead, user, settings, now);
    touched = true;
  }

  // A new note is contact
  if (Array.isArray(body.notes) && body.notes.length > (lead.notes || []).length) await noteContact(lead, user, settings, now);

  // Follow-up date (part 2)
  if (body.nextFollowUpDate !== undefined) {
    const day = dayOf(body.nextFollowUpDate);
    const had = lead.nextFollowUpDate ? indiaDate(lead.nextFollowUpDate) : null;
    if (day && day !== had && day < today) throw new LeadRuleError(400, "The next follow-up date can't be in the past.");
    if (day !== had) { lead.lastActivityAt = now; if (lead.alerted) lead.alerted.stale = false; touched = true; }
    lead.nextFollowUpDate = day ? new Date(`${day}T00:00:00+05:30`) : null;
    delete body.nextFollowUpDate;
  }

  if (touched) requireFollowUp(lead, reasons, today);
}

/** An open lead with an owner must have a follow-up date, today or later (decision: part 2). */
function requireFollowUp(lead, reasons, today = todayIndia()) {
  if (resultOf(lead, reasons) !== 'Open' || !lead.assignedTo) return;
  if (!lead.nextFollowUpDate) throw new LeadRuleError(400, 'An open lead needs its next follow-up date.');
  if (indiaDate(lead.nextFollowUpDate) < today) throw new LeadRuleError(400, 'The next follow-up date has passed: set a new one.');
}

/**
 * Mark as Lost / Nurture / Reopen (POST /api/leads/:id/result, and old screens via applyLeadChange).
 * body: { result, lostReason, lostNote, nurtureUntil, reason, nextFollowUpDate }.
 */
export async function setLeadResult(lead, body, user, ctx, now = new Date()) {
  const { reasons } = ctx;
  const from = resultOf(lead, reasons);
  const to = body.result;
  const today = todayIndia();
  if (!RESULTS.includes(to)) throw new LeadRuleError(400, 'Pick Open, Lost or Nurture.');
  if (to === 'Won') throw new LeadRuleError(400, 'A lead is won through Deal Won (payment verified by Accounts).');
  if (from === 'Won') throw new LeadRuleError(400, 'This lead is already won.');
  if (to === from && to !== 'Nurture') throw new LeadRuleError(400, `It is already ${to.toLowerCase()}.`);
  const by = user.fullName || user.username || '';
  let line;
  if (to === 'Lost') {
    const reason = text(body.lostReason);
    const note = text(body.lostNote);
    if (!reason || (reason !== OTHER && !reasons.includes(reason))) throw new LeadRuleError(400, 'Pick why the lead is lost.');
    if (reason === OTHER && note.length < 3) throw new LeadRuleError(400, '"Other": write a short explanation.');
    lead.lostReason = reason; lead.lostNote = note.slice(0, 500);
    lead.status = reason; // older screens and reports read the reason from the status
    lead.nurtureUntil = null;
    line = `Lost: ${reason}${note ? ` (${note})` : ''}`;
  } else if (to === 'Nurture') {
    const day = dayOf(body.nurtureUntil);
    if (!day || day <= today) throw new LeadRuleError(400, 'Nurture: pick the date to come back to it (after today).');
    lead.nurtureUntil = new Date(`${day}T00:00:00+05:30`);
    lead.nextFollowUpDate = lead.nurtureUntil;
    lead.lostReason = ''; lead.lostNote = '';
    if (reasons.includes(lead.status)) lead.status = 'Pending';
    line = `Nurture until ${day}${text(body.reason) ? `: ${text(body.reason)}` : ''}`;
  } else { // Open again
    const why = text(body.reason);
    if (from === 'Lost') {
      if (!HEAD_ROLES.includes(user.role)) throw new LeadRuleError(403, 'Only the Sales Head reopens a lost lead.');
      if (why.length < 3) throw new LeadRuleError(400, 'Say why it is reopened.');
    }
    if (body.nextFollowUpDate !== undefined) {
      const day = dayOf(body.nextFollowUpDate);
      if (day && day < today) throw new LeadRuleError(400, "The next follow-up date can't be in the past.");
      lead.nextFollowUpDate = day ? new Date(`${day}T00:00:00+05:30`) : null;
    }
    lead.lostReason = ''; lead.lostNote = ''; lead.nurtureUntil = null;
    if (reasons.includes(lead.status)) lead.status = 'Pending';
    line = `Reopened${why ? `: ${why}` : ''}`;
  }
  lead.result = to;
  lead.resultAt = now;
  lead.history.push({ action: 'Result Changed', notes: line, performedBy: user._id, byName: by, timestamp: now });
  await noteContact(lead, user, ctx.settings, now);
  if (to === 'Open') requireFollowUp(lead, reasons, today);
}

/** Leads assigned at creation: when, so response time counts from then. */
export const stampAssigned = (doc) => { if (doc.assignedTo && !doc.assignedAt) doc.assignedAt = new Date(); return doc; };
export { oid };
