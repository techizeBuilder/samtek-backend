// Feature 47 slice 2 (9 Dec 2026): the funnel report's periods (decision J), India time. No "all time": at most 12 months.
import { periodRanges } from '../companyDashboard/month.js';
import { indiaDate } from '../deviceSync/deviceProcess.js';

export const FUNNEL_PERIODS = ['month', 'lastMonth', '3m', 'fy', 'custom'];
const DAY = 86400000;
const dayStart = (key) => new Date(`${key}T00:00:00+05:30`);

export class RangeError400 extends Error {}

/** { key, start, end } for a period; custom = from–to (YYYY-MM-DD, both days included, up to 366 days, not after today). */
export function funnelRange(period = 'month', { from, to, now = new Date() } = {}) {
  const key = FUNNEL_PERIODS.includes(period) ? period : 'month';
  if (key === 'fy') {
    const today = indiaDate(now);
    const y = +today.slice(0, 4), m = +today.slice(5, 7);
    return { key, start: dayStart(`${m >= 4 ? y : y - 1}-04-01`), end: now };
  }
  if (key === 'custom') {
    const ok = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !Number.isNaN(dayStart(s).getTime());
    if (!ok(from) || !ok(to)) throw new RangeError400('Give both dates, like 2026-11-01.');
    const today = indiaDate(now);
    if (from > to) throw new RangeError400('The first date must not be after the last.');
    if (to > today) throw new RangeError400('The last date can\'t be after today.');
    const start = dayStart(from), end = new Date(dayStart(to).getTime() + DAY - 1);
    if ((end.getTime() + 1 - start.getTime()) / DAY > 366) throw new RangeError400('Choose at most 12 months.');
    return { key, start, end, from, to };
  }
  const r = periodRanges(key, now);
  return { key, start: r.start, end: r.end };
}
