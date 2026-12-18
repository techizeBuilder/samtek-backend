// Feature 71 slice 3 (17 Dec 2026, decision I): fill the people already in the ERP from HR's Google Form responses.
// docs/client-features-2026-12/71-employee-details-logic.md
//
// The file: the form's response sheet (Google Sheets → File → Download → .xlsx), its first sheet, the form's question
// texts as the header. Each row is matched to a person of the company by its Mobile Number (last 10 digits); a person
// who answered more than once: the latest Timestamp wins. Rows matching nobody, or two people, are listed and skipped.
//   - A filled cell writes its value; a blank cell leaves the person's value alone.
//   - Name, date of birth, gender and joining date are HR's record: filled only where the person has none (a
//     different answer is listed as a note).
//   - Department, designation, the managers, the official email (= the login), the salary and the documents (Drive
//     links need a sign-in) are not imported: listed as such.
//   - Bank / PAN / Aadhaar go to the private record; the weekly off is an entry from the first day of this month
//     (or the first day after a month already paid).
//   - Every person written is recorded in `peopledetailsbatches` with their values before, so --undo puts them back.
// Check first: one bad cell in a matched row and nothing is imported (the same rule as the other imports).
import mongoose from 'mongoose';
import User from '../../models/User.js';
import EmployeePrivate from '../../models/EmployeePrivate.js';
import { ImportError, text, keyOf, readSheet, workbook, sortProblems, MAX_ROWS } from './common.js';
import { parseDay } from './peopleImport.js';
import { cleanDetails, cleanPrivate, cleanMobile, DETAIL_LABELS, PRIVATE_FIELDS } from '../people/employeeChecks.js';
import { cleanDays, describeDays, ownOffDays } from '../people/weeklyOff.js';
import { earliestWeeklyOffChange, nextWeeklyOff, duplicateWarnings } from '../people/employeeDetails.js';

const oid = (v) => new mongoose.Types.ObjectId(String(v));
const batches = () => mongoose.connection.collection('peopledetailsbatches');
const SHEET = 'Form Responses 1';
const EMPLOYMENT_TYPES = ['Full-Time', 'Part-Time', 'Intern', 'Contract'];
const GENDERS = ['Male', 'Female', 'Other'];

// The form's questions (17 Dec 2026, from HR's screenshots). `to`: where it goes; 'ignored' = listed, not imported.
export const COLUMNS = [
  { key: 'timestamp', title: 'Timestamp' },
  { key: 'fullName', title: 'Full Name', to: 'gap' },
  { key: 'dob', title: 'Date of Birth', to: 'gap' },
  { key: 'gender', title: 'Gender', to: 'gap' },
  { key: 'relativeName', title: 'Father/Mother/Spouse Name', to: 'user' },
  { key: 'maritalStatus', title: 'Marital Status', to: 'user' },
  { key: 'mobile', title: 'Mobile Number', required: true },
  { key: 'personalEmail', title: 'Email ID (Personal)', to: 'user' },
  { key: 'address', title: 'Current Address', to: 'user' },
  { key: 'permanentAddress', title: 'Permanent Address', to: 'user' },
  { key: 'emergencyName', title: 'Emergency Contact Person Name', to: 'user' },
  { key: 'emergencyRelation', title: 'Relation', to: 'user' },
  { key: 'emergencyMobile', title: 'Emergency Contact Number', to: 'user' },
  { key: 'bloodGroup', title: 'Blood Group', to: 'user' },
  { key: 'joiningDate', title: 'Date of Joining', to: 'gap' },
  { key: 'department', title: 'Department', to: 'ignored' },
  { key: 'designation', title: 'Designation', to: 'ignored' },
  { key: 'manager1', title: 'Reporting Manager 1', to: 'ignored' },
  { key: 'manager2', title: 'Reporting Manager 2', to: 'ignored' },
  { key: 'employmentType', title: 'Employment Type', to: 'user' },
  { key: 'officialEmail', title: 'Official Mail (Company) Allotted', to: 'ignored' },
  { key: 'officialMobile', title: 'Official Mobile Number (Company) Allotted', to: 'user' },
  { key: 'weeklyOff', title: 'Weekly Off', to: 'weekly' },
  { key: 'monthlySalary', title: 'Monthly Salary', to: 'ignored' },
  { key: 'bankName', title: 'Bank Name', to: 'private' },
  { key: 'accountNumber', title: 'Bank Account Number', to: 'private' },
  { key: 'ifsc', title: 'IFSC Code', to: 'private' },
  { key: 'pan', title: 'PAN Number', to: 'private' },
  { key: 'aadhaar', title: 'Aadhar Number', aliases: ['Aadhaar Number'], to: 'private' },
  { key: 'qualification', title: 'Highest Qualification', to: 'user' },
  { key: 'passingYear', title: 'Passing Year', to: 'user' },
  { key: 'previousCompany', title: 'Previous Company', to: 'user' },
  { key: 'previousDesignation', title: 'Previous Designation', to: 'user' },
  { key: 'experienceYears', title: 'Total Work Experience (Years)', aliases: ['Total Work Experience'], to: 'user' },
];
const TITLE = Object.fromEntries(COLUMNS.map((c) => [c.key, c.title]));
const IGNORED = COLUMNS.filter((c) => c.to === 'ignored').map((c) => c.title);
const masked = (m) => (m ? `••••••${String(m).slice(-4)}` : '');
const dayText = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');
const stamp = () => new Date(Date.now() + 19800000).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
const indiaToday = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
/** A Timestamp cell → a number to compare (Excel serial, or a parsed date); null when unreadable. */
const timeOf = (v) => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  const t = text(v);
  if (!t) return null;
  const x = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})[ T]?(\d{1,2})?:?(\d{2})?:?(\d{2})?/); // Google's d/m/yyyy or m/d/yyyy h:mm:ss
  if (x) return Date.UTC(+x[3], +x[2] - 1, +x[1], +(x[4] || 0), +(x[5] || 0), +(x[6] || 0)) / 86400000 + 25569;
  const p = Date.parse(t);
  return Number.isNaN(p) ? null : p / 86400000 + 25569;
};

/** The template: the form's columns, for HR who'd rather type than download the responses. */
export async function buildTemplate() {
  return workbook([
    { name: SHEET, rows: [COLUMNS.map((c) => c.title)], widths: COLUMNS.map(() => 22) },
    { name: 'How to fill', rows: [
      ['Best: in the Google Form\'s response sheet, File → Download → Microsoft Excel (.xlsx), and upload that file as it is.'],
      ['Each row is matched to a person already in the ERP by "Mobile Number". New people: add them with Add User first.'],
      ['A filled cell is saved; a blank cell leaves what the ERP has. Name, date of birth, gender and joining date only fill blanks.'],
      [`Not imported (set them on the profile): ${IGNORED.join(', ')}, and the documents.`],
      ['Weekly Off: day names, e.g. "Sunday" or "Saturday, Sunday".'],
    ] },
  ]);
}

/**
 * Checks the file. → { total, problems, preview, counts, skipped, ignored, plans } (plans: what the import writes).
 */
export async function check(companyId, buffer) {
  const { rows, fileProblems } = readSheet(buffer, SHEET, COLUMNS, { maxRows: MAX_ROWS });
  if (fileProblems.length) return { total: rows.length, problems: fileProblems.map((m) => ({ row: 0, column: '', message: m })), preview: [], counts: { people: 0 }, skipped: [], ignored: IGNORED, plans: [] };
  const cid = oid(companyId);
  const people = await User.find({ companyId: { $in: [cid, String(companyId)] }, isActive: { $ne: false } })
    .select('fullName username employeeId mobile dob gender joiningDate weeklyOff').lean(); // bounded by headcount
  const byMobile = new Map();
  for (const p of people) { const m = cleanMobile(p.mobile); if (m) byMobile.set(m, [...(byMobile.get(m) || []), p]); }

  // The latest answer per person.
  const skipped = [], latest = new Map(); // personId → { row, values, time }
  rows.forEach((r, i) => {
    const m = cleanMobile(r.values.mobile);
    const name = text(r.values.fullName);
    if (!m) { skipped.push({ row: r.row, name, why: 'No readable 10-digit mobile number.' }); return; }
    const found = byMobile.get(m) || [];
    if (!found.length) { skipped.push({ row: r.row, name, mobile: masked(m), why: 'Nobody in the ERP has this mobile: add them with Add User first.' }); return; }
    if (found.length > 1) { skipped.push({ row: r.row, name, mobile: masked(m), why: `${found.length} people have this mobile (${found.map((p) => p.employeeId || p.fullName).join(', ')}): fill these on their profiles.` }); return; }
    const p = found[0];
    const t = timeOf(r.values.timestamp) ?? i / 1e6; // no timestamp: the later row
    const prev = latest.get(String(p._id));
    if (prev && prev.time > t) { skipped.push({ row: r.row, name, mobile: masked(m), why: `An older answer: row ${prev.row} is newer.` }); return; }
    if (prev) skipped.push({ row: prev.row, name: text(prev.values.fullName), mobile: masked(m), why: `An older answer: row ${r.row} is newer.` });
    latest.set(String(p._id), { row: r.row, values: r.values, time: t, person: p });
  });

  const problems = [], preview = [], plans = [];
  const monthStart = `${indiaToday().slice(0, 7)}-01`;
  for (const { row, values: v, person: p } of [...latest.values()].sort((a, b) => a.row - b.row)) {
    const add = (key, message) => problems.push({ row, column: TITLE[key] || key, message });
    const notes = [];
    // On the person: the form's other details. Blank cells aren't sent (left alone).
    const sent = {};
    for (const c of COLUMNS.filter((x) => x.to === 'user')) if (text(v[c.key]) !== '') sent[c.key] = text(v[c.key]);
    const empType = sent.employmentType;
    delete sent.employmentType;
    const address = sent.address;
    delete sent.address;
    const det = cleanDetails(sent);
    for (const [k, msg] of Object.entries(det.errors)) add(k.startsWith('emergencyContact.') ? { name: 'emergencyName', relation: 'emergencyRelation', mobile: 'emergencyMobile' }[k.split('.')[1]] : k, msg);
    const set = { ...det.set };
    if (address) set.address = address.slice(0, 500);
    if (empType) set.employeeType = EMPLOYMENT_TYPES.find((t) => keyOf(t) === keyOf(empType)) || empType.slice(0, 40);
    // HR's record: only where the person has none.
    const gap = (key, have, value, show = (x) => x) => {
      if (value === null || value === undefined || value === '') return;
      if (!have) set[key] = value;
      else if (String(show(have)).toLowerCase().replace(/\s+/g, ' ').trim() !== String(show(value)).toLowerCase().replace(/\s+/g, ' ').trim()) notes.push(`${TITLE[key]}: the ERP keeps "${show(have)}" (form: "${show(value)}")`);
    };
    gap('fullName', p.fullName, text(v.fullName));
    if (text(v.gender)) { const g = GENDERS.find((x) => keyOf(x) === keyOf(v.gender)); if (!g) add('gender', 'Gender is Male, Female or Other.'); else gap('gender', p.gender, g); }
    for (const k of ['dob', 'joiningDate']) {
      if (text(v[k]) === '') continue;
      const d = parseDay(v[k]);
      if (!d) add(k, `${TITLE[k]} isn't a date.`); else gap(k, p[k], d, dayText);
    }
    // Bank / PAN / Aadhaar.
    const privIn = {};
    for (const k of PRIVATE_FIELDS) if (text(v[k]) !== '') privIn[k] = v[k];
    const pv = cleanPrivate(privIn);
    for (const [k, msg] of Object.entries(pv.errors)) add(k, msg);
    // Weekly off.
    let weekly = null;
    if (text(v.weeklyOff)) {
      const w = cleanDays(text(v.weeklyOff));
      if (w.error) add('weeklyOff', `Weekly Off: ${w.error} Use day names, e.g. "Sunday" or "Saturday, Sunday".`);
      else if (w.days) {
        const nowDays = ownOffDays(p.weeklyOff, indiaToday());
        if (JSON.stringify(nowDays) !== JSON.stringify(w.days)) weekly = { days: w.days };
      }
    }
    const fields = Object.keys(set).length + Object.keys(det.unset).length + Object.keys(pv.set).length + (weekly ? 1 : 0);
    plans.push({ row, personId: p._id, set, privateSet: pv.set, weekly });
    preview.push({ row, name: p.fullName || p.username, employeeId: p.employeeId || '', fields, weekly: weekly ? describeDays(weekly.days) : '', notes });
  }
  // The weekly-off start (after any month already paid), per person with a change.
  for (const pl of plans.filter((x) => x.weekly)) {
    const earliest = await earliestWeeklyOffChange(pl.personId);
    pl.weekly.from = earliest && earliest > monthStart ? earliest : monthStart;
    const pr = preview.find((x) => x.row === pl.row);
    if (pr) pr.weekly = `${pr.weekly} from ${pl.weekly.from}`;
  }
  return {
    total: rows.length, problems: sortProblems(problems), preview, plans, ignored: IGNORED,
    skipped: skipped.sort((a, b) => a.row - b.row),
    counts: { people: plans.length, skipped: skipped.length, fields: preview.reduce((t, x) => t + x.fields, 0) },
  };
}

/** Imports what check() planned, all of it or nothing (refused when check finds a problem). */
export async function importFile(companyId, user, buffer) {
  const c = await check(companyId, buffer);
  if (c.problems.length) {
    const e = new ImportError(400, 'The file has problems: nothing was imported.');
    e.problems = c.problems;
    throw e;
  }
  const plans = c.plans.filter((p) => Object.keys(p.set).length || Object.keys(p.privateSet).length || p.weekly);
  if (!plans.length) return { imported: 0, batch: null, skipped: c.skipped, warnings: [] };
  const batch = `pdetails-${stamp()}`;
  const ids = plans.map((p) => p.personId);
  const [befores, privs] = await Promise.all([
    User.find({ _id: { $in: ids } }).lean(),
    EmployeePrivate.find({ user: { $in: ids } }).lean(),
  ]);
  const beforeOf = new Map(befores.map((u) => [String(u._id), u]));
  const privOf = new Map(privs.map((p) => [String(p.user), p]));
  const getPath = (o, path) => path.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);

  // What each person had, for the undo (written first, so a failure part-way can still be undone).
  await batches().insertMany(plans.map((p) => {
    const u = beforeOf.get(String(p.personId)) || {};
    const pr = privOf.get(String(p.personId));
    return {
      batch, companyId: oid(companyId), user: p.personId, at: new Date(), by: user?._id || null,
      before: Object.fromEntries(Object.keys(p.set).map((k) => [k, getPath(u, k) ?? null])),
      weeklyOffBefore: p.weekly ? (u.weeklyOff || null) : undefined,
      privateBefore: Object.keys(p.privateSet).length ? (pr ? Object.fromEntries(Object.keys(p.privateSet).map((k) => [k, pr[k] ?? ''])) : null) : undefined,
    };
  }));

  const userOps = plans.filter((p) => Object.keys(p.set).length || p.weekly).map((p) => {
    const $set = { ...p.set };
    if (p.weekly) $set.weeklyOff = nextWeeklyOff(beforeOf.get(String(p.personId))?.weeklyOff, p.weekly.days, p.weekly.from, user);
    return { updateOne: { filter: { _id: p.personId }, update: { $set } } };
  });
  const by = { at: new Date(), by: user?._id || null, byName: user?.fullName || user?.username || 'Import', };
  const privOps = plans.filter((p) => Object.keys(p.privateSet).length).map((p) => {
    const cur = privOf.get(String(p.personId));
    const changed = Object.keys(p.privateSet).filter((k) => String(p.privateSet[k]) !== String(cur?.[k] ?? ''));
    if (!changed.length) return null;
    return { updateOne: { filter: { user: p.personId }, upsert: true, update: {
      $set: { ...Object.fromEntries(changed.map((k) => [k, p.privateSet[k]])), companyId: oid(companyId) },
      $setOnInsert: Object.fromEntries(PRIVATE_FIELDS.filter((k) => !changed.includes(k)).map((k) => [k, ''])),
      $push: { changes: { $each: [{ ...by, fields: changed, batch }], $slice: -50 } },
    } } };
  }).filter(Boolean);
  if (userOps.length) await User.bulkWrite(userOps, { ordered: false });
  if (privOps.length) await EmployeePrivate.bulkWrite(privOps, { ordered: false });

  const warnings = [];
  for (const p of plans.filter((x) => x.privateSet.pan || x.privateSet.aadhaar)) {
    const w = await duplicateWarnings(companyId, p.personId, p.privateSet);
    if (w.length) warnings.push(`${beforeOf.get(String(p.personId))?.fullName || ''}: ${w.join(' ')}`);
  }
  return { imported: plans.length, batch, skipped: c.skipped, warnings, codes: [] };
}

/** Puts back what one import wrote (its people only). → { people }. */
export async function undoBatch(companyId, batch) {
  const rows = await batches().find({ batch, companyId: oid(companyId) }).toArray();
  for (const r of rows) {
    const $set = {}, $unset = {};
    for (const [k, v] of Object.entries(r.before || {})) (v === null || v === undefined ? ($unset[k] = '') : ($set[k] = v));
    if (r.weeklyOffBefore !== undefined) (r.weeklyOffBefore ? ($set.weeklyOff = r.weeklyOffBefore) : ($unset.weeklyOff = ''));
    if (Object.keys($set).length || Object.keys($unset).length) await User.updateOne({ _id: r.user }, { ...(Object.keys($set).length ? { $set } : {}), ...(Object.keys($unset).length ? { $unset } : {}) });
    if (r.privateBefore === null) await EmployeePrivate.deleteOne({ user: r.user });
    else if (r.privateBefore) await EmployeePrivate.updateOne({ user: r.user }, { $set: r.privateBefore, $pull: { changes: { batch } } });
  }
  await batches().deleteMany({ batch, companyId: oid(companyId) });
  return { people: rows.length };
}
