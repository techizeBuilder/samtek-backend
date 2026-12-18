// Feature 71 (17 Dec 2026): each person's own weekly off (decision E). Pure: no database.
// docs/client-features-2026-12/71-employee-details-logic.md
//
// A person's User.weeklyOff is a list of { days: [0..6], from: 'YYYY-MM-DD' } (0 = Sunday). On a day, the
// entry with the latest `from` on or before it applies; no entry (or one with no days) = the company's days
// (AttendancePolicy.weeklyOffDays). So a change "from 15 Dec" never touches the days before the 15th.

export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const weekdayOf = (day) => new Date(`${day}T00:00:00Z`).getUTCDay();

/** The entry in force on `day`, or null. Of two with the same `from`, the later one in the list. */
export function entryOn(weeklyOff, day) {
  let pick = null;
  for (const e of weeklyOff || []) {
    if (!e || !DAY_RE.test(String(e.from || '')) || e.from > day) continue;
    if (!pick || e.from >= pick.from) pick = e;
  }
  return pick;
}

/** The person's own days on `day`, or null when they follow the company's. */
export function ownOffDays(weeklyOff, day) {
  const e = entryOn(weeklyOff, day);
  return e && Array.isArray(e.days) && e.days.length ? e.days.map(Number) : null;
}

/** The weekly off days that apply to this person on `day`. */
export function offDaysOn(person, day, companyDays = [0]) {
  return ownOffDays(person?.weeklyOff, day) || (Array.isArray(companyDays) ? companyDays : [0]).map(Number);
}

/** Is `day` a weekly off for this person? */
export const isOffFor = (person, day, companyDays) => offDaysOn(person, day, companyDays).includes(weekdayOf(day));

/**
 * Days as HR sends them ([2], "2,4", ["Tuesday"], "Sat & Sun") → sorted unique 0..6, or null for "the company's"
 * (nothing given). { error } when a day isn't understood, or all seven are off.
 */
export function cleanDays(v) {
  if (v === undefined || v === null || v === '' || v === 'company') return { days: null };
  let list = v;
  if (typeof v === 'string') {
    try { list = JSON.parse(v); } catch { list = v.split(/[\s,;/&+]+|\band\b/i); }
  }
  if (!Array.isArray(list)) list = [list];
  const out = new Set();
  for (const raw of list) {
    const s = String(raw ?? '').trim();
    if (!s) continue;
    const d = /^\d$/.test(s) ? Number(s) : WEEKDAY_NAMES.findIndex((n) => n.toLowerCase().startsWith(s.toLowerCase().slice(0, 3)) && s.length >= 3);
    if (!(d >= 0 && d <= 6)) return { error: `"${s}" isn't a day of the week.` };
    out.add(d);
  }
  if (!out.size) return { days: null };
  if (out.size === 7) return { error: 'Someone can\'t be off all seven days.' };
  return { days: [...out].sort((a, b) => a - b) };
}

/** "Tuesday", "Saturday & Sunday", or "the company's (Sunday)". */
export function describeDays(days, companyDays = [0]) {
  const names = (d) => [...d].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((x) => WEEKDAY_NAMES[x]).join(' & '); // Monday-first
  return Array.isArray(days) && days.length ? names(days) : `the company's (${names(companyDays || [0]) || 'none'})`;
}
