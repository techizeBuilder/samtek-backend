// Feature 25, slice 3 (23 Nov 2026): working days for KRA tasks, the same way payroll counts
// them: the company's weekly off (AttendancePolicy, via weeklyOffDaysFor) and its active
// holidays; a person's approved leave covering the day.
import mongoose from 'mongoose';
import Holiday from '../../models/Holiday.js';
import Leave from '../../models/Leave.js';
import { weeklyOffDaysFor } from '../payroll/payrollService.js';
import { indiaDate } from '../deviceSync/deviceProcess.js';
import User from '../../models/User.js';
import { offDaysOn } from '../people/weeklyOff.js';

const oid = (v) => new mongoose.Types.ObjectId(String(v));
export const todayIndia = () => indiaDate(new Date());
/** 'YYYY-MM-DD' ± n days. */
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const weekdayOf = (day) => new Date(`${day}T00:00:00Z`).getUTCDay();
export const dayStart = (day) => new Date(`${day}T00:00:00+05:30`);
export const dayEnd = (day) => new Date(`${day}T23:59:59.999+05:30`);
/** A day's time ('HH:mm', India) as a Date. */
export const atTime = (day, hhmm) => new Date(`${day}T${/^\d{2}:\d{2}$/.test(hhmm || '') ? hhmm : '18:00'}:00+05:30`);

/**
 * The company's calendar around a day: { weeklyOff: Set(0..6), holidays: Set('YYYY-MM-DD'), isWorking(day) }.
 * Loads holidays from `back` days before to the day itself (one query).
 */
export async function calendarFor(companyId, day, back = 35) {
  const from = addDays(day, -back);
  const companyIds = [oid(companyId), String(companyId)];
  const [weeklyOff, hols] = await Promise.all([
    weeklyOffDaysFor(oid(companyId)),
    Holiday.find({ companyId: { $in: companyIds }, isActive: { $ne: false }, date: { $gte: new Date(dayStart(from).getTime() - 86400000), $lte: dayEnd(day) } }).select('date').lean(),
  ]);
  const off = new Set((weeklyOff || [0]).map(Number));
  const holidays = new Set(hols.map((h) => indiaDate(h.date)));
  const isWorking = (d) => !off.has(weekdayOf(d)) && !holidays.has(d);
  // Feature 71 (17 Dec 2026): a person with their own weekly off (User.weeklyOff, dated) works by their days;
  // holidays are everyone's. A person with none: the company's days (= isWorking).
  const isWorkingFor = (person, d) => !holidays.has(d) && !offDaysOn(person, d, [...off]).includes(weekdayOf(d));
  return { weeklyOff: off, holidays, isWorking, isWorkingFor };
}

/** The working day before `day` (looks back at most 31 days); null when none is found. Feature 71: for a person, theirs. */
export function previousWorkingDay(cal, day, person = null) {
  for (let i = 1; i <= 31; i++) { const d = addDays(day, -i); if (person ? cal.isWorkingFor(person, d) : cal.isWorking(d)) return d; }
  return null;
}

/** Feature 71: does anyone in the company have their own weekly off? (If not, the company's days are everyone's.) */
export const anyOwnWeeklyOff = async (companyId) => !!(await User.exists({ companyId: { $in: [oid(companyId), String(companyId)] }, isActive: { $ne: false }, 'weeklyOff.0': { $exists: true } }));

/**
 * Feature 71: who is on a weekly off on `day` (their own days, or the company's), and does anyone work.
 * personIds limits it to those people; else the company's active people (bounded by headcount). Not for a holiday.
 * → { off: Set(id string), anyWorks }.
 */
export async function weeklyOffOn(companyId, cal, day, personIds = null) {
  const own = cal.isWorking(day) && !personIds; // a company working day: only people with their own days can be off
  const q = personIds
    ? { _id: { $in: personIds.map(oid) } }
    : { companyId: { $in: [oid(companyId), String(companyId)] }, isActive: { $ne: false }, ...(own ? { 'weeklyOff.0': { $exists: true } } : {}) };
  const people = await User.find(q).select('weeklyOff').lean();
  const off = new Set(people.filter((p) => !cal.isWorkingFor(p, day)).map((p) => String(p._id)));
  const anyWorks = own ? true : people.length > off.size;
  return { off, anyWorks };
}

/** Of these people, those on approved leave covering the day: Set(personId string). One query. */
export async function onLeave(personIds, day) {
  if (!personIds.length) return new Set();
  const rows = await Leave.find({ employee: { $in: personIds.map(oid) }, status: 'APPROVED', fromDate: { $lte: dayEnd(day) }, toDate: { $gte: dayStart(day) } }).select('employee').lean();
  return new Set(rows.map((r) => String(r.employee)));
}
