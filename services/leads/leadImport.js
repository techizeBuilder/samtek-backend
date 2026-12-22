// Feature 65 (15 Dec 2026): lead import from Excel / CSV. docs/client-features-2026-12/65-lead-import-plan.md
// (decisions I–O, 63-65-batch-e-logic.md).
//   Template → check (nothing saved) → import (the good rows only, in the background, one normal save per row so every
//   new-lead rule runs: cleaning, repeat-buyer link, label, auto-assign, campaign) → one bell per owner + a summary.
//   The Sales Head, the Marketing Head and the Company Admin; their own company. No undo (decision N).
import mongoose from 'mongoose';
import * as XLSX from 'xlsx';
import Lead from '../../models/Lead.js';
import LeadImport from '../../models/LeadImport.js';
import User from '../../models/User.js';
import GlobalAdminSettings from '../../models/GlobalAdminSettings.js';
import notificationService from '../notificationService.js';
import { ImportError, readSheet, workbook, text, openWorkbook, matchIn, sortProblems, MAX_ROWS } from '../bulkImport/common.js';
import { parseDay } from '../bulkImport/peopleImport.js';
import { keyOf, cleanEmail, isNoNumber, realMobile } from './buyerKey.js';
import { hasLeadsPage, autoAssignSettings } from './autoAssign.js';

export const IMPORT_ROLES = ['Sales Head', 'Marketing Head', 'Company Admin'];
const PAGE = 50, LIST_PAGE = 20, PREVIEW = 50, PROGRESS_EVERY = 25, STALE_MS = 2 * 60 * 1000;
// Add Lead's list when the platform list was never saved (adminSettingsController's DEFAULT_LEAD_SOURCES).
const DEFAULT_SOURCES = ['Direct Visit', 'IndiaMART', 'TradeIndia', 'Website', 'LinkedIn', 'Indiamart Direct Enquiries', 'Reference'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const isId = (v) => /^[0-9a-f]{24}$/i.test(String(v || ''));
const cut = (v, max) => text(v).slice(0, max);
const lower = (v) => text(v).toLowerCase();
const indiaDay = (d = new Date()) => new Date(d.getTime() + 19800000).toISOString().slice(0, 10);
const bad = (status, message) => { throw new ImportError(status, message); };

export const COLUMNS = [
  { key: 'name', title: 'Contact name *', required: true, aliases: ['Contact name', 'Contact person', 'Name'], max: 120, help: 'Required: the person who asked.' },
  { key: 'mobile', title: 'Mobile *', required: true, aliases: ['Mobile', 'Mobile number', 'Phone'], max: 40, help: 'A mobile or an email is needed. 10 digits; +91, 0, spaces and dashes are fine.' },
  { key: 'email', title: 'Email', aliases: ['Email id', 'E-mail'], max: 120, help: 'Optional (needed when there is no mobile).' },
  { key: 'company', title: 'Company name', aliases: ['Company'], max: 200, help: 'Optional: the contact name is used when it is empty.' },
  { key: 'product', title: 'Product needed *', required: true, aliases: ['Product needed', 'Product', 'Product required'], max: 200, help: 'Required: the machine or product they asked about.' },
  { key: 'requirement', title: 'Requirement', aliases: ['Requirements', 'Details'], max: 2000, help: 'Optional: what they want, in their words.' },
  { key: 'city', title: 'City', max: 80, help: 'Optional.' },
  { key: 'state', title: 'State', max: 80, help: 'Optional.' },
  { key: 'date', title: 'Lead date', aliases: ['Date', 'Enquiry date'], help: 'Optional: the day they asked, e.g. 15-12-2026. Empty = today. Not a future day.' },
  { key: 'assigned', title: 'Assigned to', aliases: ['Assign to', 'Salesperson'], max: 120, help: 'Optional: the salesperson\'s email or login name (see the Salespeople sheet). Empty = auto-assign when it is on, else no owner.' },
];
const TITLE = Object.fromEntries(COLUMNS.map((c) => [c.key, c.title.replace(/\s*\*$/, '')]));
const MAX = Object.fromEntries(COLUMNS.map((c) => [c.key, c.max || 120]));

/** The caller's company (the three roles only). */
function companyOf(user) {
  if (!IMPORT_ROLES.includes(user?.role)) bad(403, 'Only the Sales Head, the Marketing Head or the Company Admin can import leads.');
  const c = user.companyId?._id || user.companyId;
  if (!c) bad(400, 'No company on this login.');
  return oid(c);
}

/** The platform's lead sources (Add Lead's list). */
export async function sourceList() {
  const g = await GlobalAdminSettings.findOne().select('leadSources').lean();
  const names = (g?.leadSources || []).map((s) => text(s?.name)).filter(Boolean);
  return names.length ? names : DEFAULT_SOURCES;
}

/** The company's people who can own a lead: active, can sign in, have the Leads page. */
async function salespeople(C, extra = {}) {
  const users = await User.find({ companyId: { $in: [C, String(C)] }, isActive: { $ne: false }, canLogin: { $ne: false }, ...extra })
    .select('fullName username email role permissions').lean();
  return users.filter((u) => hasLeadsPage(u));
}

/** The template: Leads, How to fill, Salespeople. */
export async function buildTemplate(user) {
  const C = companyOf(user);
  const people = await salespeople(C);
  return workbook([
    { name: 'Leads', rows: [COLUMNS.map((c) => c.title)], widths: [22, 16, 26, 26, 26, 36, 14, 14, 12, 26] },
    {
      name: 'How to fill', widths: [18, 90], rows: [
        ['Column', 'What to put'], ...COLUMNS.map((c) => [TITLE[c.key], c.help]), [],
        ['One row', 'One enquiry. The source (e.g. Exhibition) and a note are picked for the whole file in the import window.'],
        ['Repeats', 'The same mobile twice in the file: the second row is skipped. A number already on a lead is linked to it ("Came again").'],
        ['Limits', `Up to ${MAX_ROWS} rows and 5 MB a file. An .xlsx, or a .csv with the same headers.`],
        ['Check first', 'The Check button reads every row and saves nothing; the rows with a problem are listed with the reason and skipped at import.'],
      ],
    },
    { name: 'Salespeople', widths: [26, 30, 22, 18], rows: [['Name', 'Email', 'Login name', 'Role'], ...people.map((u) => [u.fullName || '', u.email || '', u.username || '', u.role || ''])] },
  ]);
}

/** An .xlsx / .xls, or a CSV read as text (no guessing of dates or numbers: "05-12-2026" stays 5 Dec). */
function openFile(buffer, fileName) {
  if (/\.csv$/i.test(fileName || '')) {
    try { return XLSX.read(buffer.toString('utf8').replace(/^﻿/, ''), { type: 'string', raw: true }); } catch { return null; }
  }
  return openWorkbook(buffer);
}

/** A mobile → 10 digits ('' when none, or a made-up 0000000000 … 9999999999: F2), or null when it isn't one. */
function mobileOf(raw) {
  const t = text(raw).replace(/\.0$/, '');
  if (!t) return '';
  const m = t.replace(/[\s\-().]/g, '').match(/^(?:\+?91|0)?(\d{10})$/);
  if (m && isNoNumber(m[1])) return ''; // F2 (21 Dec 2026): a made-up number is no number (the row then needs an email)
  return m ? m[1] : null;
}

/** A row's lead date: the day at noon (India), now for today; null when unreadable, 'future' when after today. */
function leadDateOf(raw, now) {
  if (text(raw) === '') return now;
  const d = parseDay(raw);
  if (!d) return null;
  const day = d.toISOString().slice(0, 10);
  if (day > indiaDay(now)) return 'future';
  return day === indiaDay(now) ? now : new Date(`${day}T12:00:00+05:30`);
}

/**
 * Reads and checks every row; saves nothing.
 * → { total, toMake, problems, skipped, preview, counts, source, sameName, good } (good: the rows to save; not sent out).
 */
export async function check(user, buffer, { fileName = '', source = '' } = {}, now = new Date()) {
  const C = companyOf(user);
  const src = matchIn(source, await sourceList());
  if (!src) bad(400, 'Pick the source for the whole file (Lead Settings\' list).');
  const wb = openFile(buffer, fileName);
  if (!wb) bad(400, 'This file could not be read: use the template (.xlsx) or a .csv with the same headers.');
  const { rows, fileProblems } = readSheet(wb, 'Leads', COLUMNS);
  if (fileProblems.length) bad(400, fileProblems.join(' '));

  // Bounded reads: the "Assigned to" people by email / login name, and the buyers already on a lead.
  const typed = [...new Set(rows.map((r) => lower(r.values.assigned)).filter(Boolean))];
  const people = typed.length ? await salespeople(C, { $or: [{ email: { $in: typed } }, { username: { $in: [...typed, ...rows.map((r) => text(r.values.assigned)).filter(Boolean)] } }] }) : [];
  const byLogin = new Map();
  for (const u of people) { if (u.email) byLogin.set(lower(u.email), u); if (u.username) byLogin.set(lower(u.username), u); }
  const mode = (await autoAssignSettings(C)).mode;

  const problems = [], good = [], seen = new Map();
  for (const { row, values: v } of rows) {
    const mine = [];
    const say = (key, message) => mine.push({ row, column: TITLE[key] || key, message });
    const name = cut(v.name, MAX.name), product = cut(v.product, MAX.product);
    const mobile = mobileOf(v.mobile), email = cleanEmail(cut(v.email, MAX.email)) || '';
    if (!name) say('name', 'No contact name.');
    if (!product) say('product', 'No product needed.');
    if (mobile === null) say('mobile', `"${text(v.mobile)}" is not a 10-digit mobile.`);
    if (email && !EMAIL_RE.test(email)) say('email', `"${email}" is not an email.`);
    if (mobile === '' && !email) say('mobile', 'No mobile and no email.');
    const leadDate = leadDateOf(v.date, now);
    if (leadDate === null) say('date', `"${text(v.date)}" is not a date (e.g. 15-12-2026).`);
    if (leadDate === 'future') say('date', 'The lead date is in the future.');
    let owner = null;
    if (text(v.assigned)) {
      owner = byLogin.get(lower(v.assigned)) || null;
      if (!owner) say('assigned', `"${text(v.assigned)}" is not a salesperson of this company (an active login with the Leads page).`);
    }
    const key = mobile ? keyOf(mobile) : email ? `e:${email}` : '';
    if (!mine.length && key) {
      if (seen.has(key)) say(mobile ? 'mobile' : 'email', `Repeated in the file (row ${seen.get(key)}).`);
      else seen.set(key, row);
    }
    if (mine.length) { problems.push(...mine); continue; }
    good.push({
      row, key: mobile ? keyOf(mobile) : '', owner,
      doc: {
        contactPerson: name, companyName: cut(v.company, MAX.company) || name, mobile: mobile || undefined, email: email || undefined,
        productRequired: product, describeRequirements: cut(v.requirement, MAX.requirement) || undefined,
        city: cut(v.city, MAX.city) || undefined, state: cut(v.state, MAX.state) || undefined, leadDate, assignedTo: owner?._id || undefined,
      },
    });
  }

  const keys = good.map((g) => g.key).filter(Boolean);
  const known = new Set(keys.length ? await Lead.distinct('mobileKey', { companyId: C, mobileKey: { $in: keys } }) : []);
  for (const g of good) g.repeat = !!g.key && known.has(g.key);
  const skippedRows = new Map();
  for (const p of sortProblems(problems)) skippedRows.set(p.row, [...(skippedRows.get(p.row) || []), `${p.column}: ${p.message}`]);
  const fromFile = good.filter((g) => g.owner).length;
  const last = fileName ? await LeadImport.findOne({ company: C, fileName }).sort({ createdAt: -1 }).select('createdAt byName made').lean() : null;
  return {
    total: rows.length, toMake: good.length, problems,
    skipped: [...skippedRows].map(([row, reasons]) => ({ row, reason: reasons.join('; ') })),
    preview: good.slice(0, PREVIEW).map((g) => ({
      row: g.row, name: g.doc.contactPerson, company: g.doc.companyName, mobile: g.doc.mobile || '', email: g.doc.email || '',
      product: g.doc.productRequired, city: g.doc.city || '', state: g.doc.state || '', leadDate: g.doc.leadDate, repeat: g.repeat,
      owner: g.owner ? (g.owner.fullName || g.owner.username) : mode === 'off' ? 'No owner' : 'Auto-assign',
    })),
    counts: { make: good.length, skipped: skippedRows.size, repeat: good.filter((g) => g.repeat).length, fromFile, auto: mode === 'off' ? 0 : good.length - fromFile, unassigned: mode === 'off' ? good.length - fromFile : 0 },
    autoAssign: mode, source: src,
    sameName: last ? { at: last.createdAt, byName: last.byName, made: last.made } : null,
    good,
  };
}

/** Imports left "Running" by a stopped server (no progress for 2 minutes) → "Stopped". At start and before a new import. */
export async function stopStale(company = null, now = new Date()) {
  const q = { status: 'Running', updatedAt: { $lt: new Date(now.getTime() - STALE_MS) } };
  if (company) q.company = company;
  const r = await LeadImport.updateMany(q, { $set: { status: 'Stopped', finishedAt: now } });
  return r.modifiedCount || 0;
}

/** The company's highest LD-number (as the Add Lead form's generateLeadCode reads it). */
async function maxLeadNumber(C) {
  const [agg] = await Lead.aggregate([
    { $match: { companyId: C, leadCode: /^LD-\d+$/ } },
    { $group: { _id: null, max: { $max: { $toLong: { $substrCP: ['$leadCode', 3, 20] } } } } },
  ]);
  return Number(agg?.max || 0);
}
const codeOf = (n) => `LD-${String(n).padStart(4, '0')}`;

/** Checks again, records the import and starts it in the background. → { id, toMake }. */
export async function startImport(user, buffer, { fileName = '', source = '', note = '' } = {}) {
  const C = companyOf(user);
  const c = await check(user, buffer, { fileName, source });
  if (!c.good.length) bad(400, 'Nothing to import: every row has a problem.');
  await stopStale(C);
  let rec;
  try {
    rec = await LeadImport.create({
      company: C, by: user._id, byName: user.fullName || user.username || '', byRole: user.role, fileName: cut(fileName, 150), source: c.source,
      note: cut(note, 200), rows: c.total, toMake: c.good.length, skipped: c.skipped,
    });
  } catch (e) {
    if (e?.code === 11000) bad(409, 'An import is already running for this company: wait for it to finish.');
    throw e;
  }
  setImmediate(() => runImport(rec, c.good, user).catch((e) => console.error('[lead import] failed:', e.message)));
  return { id: String(rec._id), toMake: c.good.length };
}

/** Saves the good rows in turn (each a normal save: every new-lead rule runs), then the bells. Exported for the tests. */
export async function runImport(rec, good, user) {
  const C = rec.company;
  const byName = rec.byName;
  const line = `Imported from ${rec.fileName || 'a file'} by ${byName}${rec.note ? ` (${rec.note})` : ''}`;
  const owners = new Map(), failed = [];
  let made = 0, repeat = 0, unassigned = 0, done = 0, lastRow = 0;
  let next = (await maxLeadNumber(C)) + 1;
  const progress = () => LeadImport.updateOne({ _id: rec._id }, { $set: { made, repeat, unassigned, done, lastRow } });

  for (const g of good) {
    let saved = null, err = null;
    for (let attempt = 0; attempt < 5 && !saved; attempt++) {
      const lead = new Lead({
        ...g.doc, companyId: C, source: rec.source, leadCode: codeOf(next), leadImport: rec._id,
        history: [{ action: 'Lead Created', notes: line, performedBy: user._id, byName }],
      });
      lead.$locals.quietBells = true; // decision O: one summary bell per owner at the end
      try { await lead.save(); saved = lead; next += 1; } catch (e) {
        if (e?.code === 11000 && /leadCode/.test(String(e.message))) { next = Math.max(next + 1, (await maxLeadNumber(C)) + 1); continue; }
        err = e; break;
      }
    }
    done += 1; lastRow = g.row;
    if (saved) {
      made += 1;
      if (saved.repeatOf?.leadId) repeat += 1;
      if (saved.assignedTo) owners.set(String(saved.assignedTo), (owners.get(String(saved.assignedTo)) || 0) + 1);
      else unassigned += 1;
    } else failed.push({ row: g.row, reason: `Not saved: ${String(err?.message || 'the lead number was taken').slice(0, 200)}` });
    if (done % PROGRESS_EVERY === 0) await progress();
  }
  await LeadImport.updateOne({ _id: rec._id }, {
    $set: { made, repeat, unassigned, done, lastRow, status: 'Done', finishedAt: new Date() },
    ...(failed.length ? { $push: { skipped: { $each: failed } } } : {}),
  });
  await importBells(rec, owners, { made, unassigned }, user).catch((e) => console.error('[lead import] bells failed:', e.message));
  return { made, repeat, unassigned, failed: failed.length };
}

/** One bell per owner; one summary to the Sales Head(s) (else the Company Admin), never to the one who imported. */
async function importBells(rec, owners, { made, unassigned }, user) {
  const C = rec.company, link = `/sales/leads?import=${rec._id}`, me = String(user._id);
  const file = rec.fileName || 'a file';
  for (const [owner, n] of owners) {
    if (owner === me) continue;
    await notificationService.createNotification({
      title: 'Imported leads', type: 'lead', icon: 'target', priority: 'medium', targetUserId: owner, targetCompanyId: C,
      message: `${n} imported lead${n === 1 ? ' was' : 's were'} given to you (${file}, source ${rec.source}).`, data: { link, leadImport: String(rec._id) },
    });
  }
  let heads = await User.find({ companyId: { $in: [C, String(C)] }, role: 'Sales Head', isActive: { $ne: false } }).select('_id').lean();
  if (!heads.length) heads = await User.find({ companyId: { $in: [C, String(C)] }, role: 'Company Admin', isActive: { $ne: false } }).select('_id').lean();
  for (const h of heads) {
    if (String(h._id) === me) continue;
    await notificationService.createNotification({
      title: 'Leads imported', type: 'lead', icon: 'target', priority: unassigned ? 'high' : 'medium', targetUserId: h._id, targetCompanyId: C,
      message: `${rec.byName} imported ${made} lead${made === 1 ? '' : 's'} from ${file} (source ${rec.source})${unassigned ? `; ${unassigned} have no owner yet` : ''}.`,
      data: { link, leadImport: String(rec._id) },
    });
  }
}

const shape = (r) => ({
  id: String(r._id), at: r.createdAt, byName: r.byName, fileName: r.fileName, source: r.source, note: r.note, status: r.status,
  rows: r.rows, toMake: r.toMake, made: r.made, done: r.done, repeat: r.repeat, unassigned: r.unassigned, lastRow: r.lastRow,
  skippedCount: r.skippedCount ?? (r.skipped || []).length, finishedAt: r.finishedAt,
});

/** GET /api/lead-imports?page — newest first, 20 a page (without the skipped rows). */
export async function listImports(user, { page } = {}) {
  const C = companyOf(user);
  const pg = Math.max(1, parseInt(page, 10) || 1);
  const [rows, total] = await Promise.all([
    LeadImport.aggregate([
      { $match: { company: C } }, { $sort: { createdAt: -1 } }, { $skip: (pg - 1) * LIST_PAGE }, { $limit: LIST_PAGE },
      { $addFields: { skippedCount: { $size: '$skipped' } } }, { $project: { skipped: 0 } },
    ]),
    LeadImport.countDocuments({ company: C }),
  ]);
  return { imports: rows.map(shape), total, page: pg, pages: Math.max(1, Math.ceil(total / LIST_PAGE)) };
}

async function ownImport(user, id) {
  const C = companyOf(user);
  if (!isId(id)) bad(404, 'Import not found.');
  const r = await LeadImport.findOne({ _id: oid(id), company: C }).lean();
  if (!r) bad(404, 'Import not found.');
  return { C, r };
}

/** GET /api/lead-imports/:id — the report (the page polls it while it runs). */
export async function importView(user, id) {
  const { r } = await ownImport(user, id);
  return { import: { ...shape(r), skipped: r.skipped || [] } };
}

/** GET /api/lead-imports/:id/leads?page — the leads it made, in file order, 50 a page. */
export async function importLeads(user, id, { page } = {}) {
  const { C, r } = await ownImport(user, id);
  const q = { companyId: C, leadImport: r._id };
  const pg = Math.max(1, parseInt(page, 10) || 1);
  const [rows, total] = await Promise.all([
    Lead.find(q).sort({ createdAt: 1, _id: 1 }).skip((pg - 1) * PAGE).limit(PAGE)
      .select('leadCode contactPerson companyName mobile email productRequired assignedTo repeatOf').populate('assignedTo', 'fullName username').lean(),
    Lead.countDocuments(q),
  ]);
  return {
    leads: rows.map((l) => ({
      id: String(l._id), leadCode: l.leadCode, contact: l.contactPerson, company: l.companyName, mobile: realMobile(l.mobile), email: l.email || '',
      product: l.productRequired, owner: l.assignedTo ? (l.assignedTo.fullName || l.assignedTo.username) : '', repeatOf: l.repeatOf?.leadCode || '',
    })),
    total, page: pg, pages: Math.max(1, Math.ceil(total / PAGE)),
  };
}
