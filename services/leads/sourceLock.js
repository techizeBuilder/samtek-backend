// Feature 52 (12 Dec 2026): a lead's source and lead date are locked once it is made (decision A): only the Company
// Admin / Sales Head (or Super Admin) correct them, and each correction is a history line, old → new (decision C).
// The same value sent back (the Edit form always sends the source) is accepted quietly. A real change by anyone else
// refuses the whole save (decision B). docs/client-features-2026-12/52-source-lock-enquiry-type-logic.md
import { LeadRuleError } from './leadDiscipline.js';
import { indiaDate } from '../deviceSync/deviceProcess.js';

export const SOURCE_HEADS = ['Company Admin', 'Sales Head', 'Super Admin', 'Superadmin'];
const DAY = 86400000;
const IST = 5.5 * 3600000;
const dayText = (d) => new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });

/** A corrected day keeps the old lead date's time of day (India time). */
function onDay(day, old) {
  const start = new Date(`${day}T00:00:00+05:30`).getTime();
  const tod = old ? ((new Date(old).getTime() + IST) % DAY + DAY) % DAY : 12 * 3600000;
  return new Date(start + tod);
}

/**
 * Checks and prepares updates.source / updates.leadDate (removes unchanged ones, normalises the date).
 * → { lines: history lines to add, sourceChanged }. Throws LeadRuleError (403 / 400).
 */
export function applySourceLock(lead, updates, user) {
  const lines = [];
  let sourceChanged = false;
  const head = SOURCE_HEADS.includes(user?.role);
  const byName = user?.fullName || user?.username || '';
  const refuse = (what) => { throw new LeadRuleError(403, `Only the Sales Head or Company Admin can correct the ${what}.`); };

  if ('source' in updates) {
    const v = String(updates.source ?? '').trim();
    if (!v || v === String(lead.source || '').trim()) delete updates.source;
    else {
      if (!head) refuse('source');
      updates.source = v.slice(0, 100);
      sourceChanged = true;
      lines.push({ action: 'Source Corrected', notes: `Source corrected: ${lead.source || '–'} → ${updates.source}`, performedBy: user?._id, byName });
    }
  }

  if ('leadDate' in updates) {
    const raw = updates.leadDate;
    if (raw === null || raw === '') { delete updates.leadDate; }
    else {
      const s = String(raw).trim();
      const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? onDay(s, lead.leadDate) : new Date(s);
      if (Number.isNaN(d.getTime())) throw new LeadRuleError(400, 'The lead date is not a valid date.');
      if (lead.leadDate && indiaDate(d) === indiaDate(lead.leadDate)) delete updates.leadDate;
      else {
        if (!head) refuse('lead date');
        if (d.getTime() > Date.now() + DAY) throw new LeadRuleError(400, 'The lead date cannot be in the future.');
        updates.leadDate = d;
        lines.push({ action: 'Lead Date Corrected', notes: `Lead date corrected: ${lead.leadDate ? dayText(lead.leadDate) : '–'} → ${dayText(d)}`, performedBy: user?._id, byName });
      }
    }
  }
  return { lines, sourceChanged };
}
