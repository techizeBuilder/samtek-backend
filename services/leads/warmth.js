// Feature 55 (14 Dec 2026): a lead's first Hot / Warm / Cold label (the lead as Marketing delivered it) and its latest
// one. The label itself is the lead's status; Won and Lost write over the status, so both are kept beside it.
// docs/client-features-2026-12/55-first-label-lead-quality-logic.md (decisions A, B, F, G).
// Pure, imports nothing: models/Lead.js uses it in its save hook.
export const LABELS = ['Hot', 'Warm', 'Cold'];
const OF = { hot: 'Hot', warm: 'Warm', cold: 'Cold', 'star lead': 'Hot' };
/** The label a status stands for: Star Lead is Hot; New, Pending, Followup, Won and the lost reasons are none (''). */
export const labelOf = (status) => OF[String(status ?? '').trim().toLowerCase()] || '';
const dayIndia = (d) => new Date(new Date(d).getTime() + 5.5 * 3600000).toISOString().slice(0, 10);

/** One more label on top of { first, firstAt, last }: a change on the first label's own day (India) replaces it. */
function add(cur, label, at) {
  if (!label) return cur;
  if (!cur.first) return { first: label, firstAt: at, last: label };
  const first = dayIndia(cur.firstAt || at) === dayIndia(at) ? label : cur.first;
  return { first, firstAt: cur.firstAt || at, last: label };
}

/**
 * { first, firstAt, last } from the lead's history ('' when never labelled). Only status-change lines count ("Lead
 * Status Updated", the old system's "Lead Status Changed (old system)"), so a note quoting the words doesn't.
 */
export function labelsFromHistory(history = []) {
  let cur = { first: '', firstAt: null, last: '' };
  const lines = [...(history || [])].filter((h) => /^lead status (updated|changed)/i.test(String(h?.action || '')) && h.timestamp);
  lines.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  for (const h of lines) {
    for (const m of String(h.notes || '').matchAll(/status changed from\s+'[^']*'\s+to\s+'([^']*)'/gi)) cur = add(cur, labelOf(m[1]), h.timestamp);
  }
  return cur;
}

/** The latest label of a lead ('' when none), also for a lead saved before feature 55. */
export const latestLabel = (lead) => lead?.lastLabel || labelsFromHistory(lead?.history).last || labelOf(lead?.status);

/** A new lead or a changed status: keeps firstLabel / firstLabelAt / lastLabel right (the lead's save hook). */
export function applyLabel(lead, now = new Date()) {
  // A lead from before feature 55 starts from its history (this change's own line is already in it).
  let cur = lead.firstLabel ? { first: lead.firstLabel, firstAt: lead.firstLabelAt, last: lead.lastLabel || lead.firstLabel } : labelsFromHistory(lead.history);
  cur = add(cur, labelOf(lead.status), now);
  if (!cur.first) return;
  lead.firstLabel = cur.first; lead.firstLabelAt = cur.firstAt; lead.lastLabel = cur.last;
}
