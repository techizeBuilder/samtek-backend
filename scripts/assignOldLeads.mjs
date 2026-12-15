// Feature 48 (10 Dec 2026): give the leads brought from the old PHP system (feature 45) to their old salespeople.
// docs/client-features-2026-12/48-assign-old-leads-{logic,changes}.md
//
//   node scripts/assignOldLeads.mjs --company <id> --map "Old Name=email;Other Name=email" [--db dev|prod] [--dry-run] [--yes]
//   node scripts/assignOldLeads.mjs --undo <run> --company <id> [--db dev|prod] [--yes]
//
// - The old owner: the lead's old-system history line ("Old lead #… · … · assigned to Amit Yadav · …"), matched to the
//   map (case ignored). Names not in the map stay unassigned (decision C).
// - Only old-system leads (legacyLeadId set) with NO owner; Open, Lost and Won alike (decision B).
// - Treated as already worked (decision D): assignedAt = firstContactAt = the lead's date, no response minutes, the
//   late-contact alert marked done. Open leads get lastActivityAt = now, so the 7-day idle bell can come (decision E).
// - No bell per lead: one per salesperson, one summary to the Sales Head(s) (decision F). Follow-up dates untouched (G).
// - Plain bulk writes (no save hooks, no per-lead bells), a backup first, every lead marked with assignRun for the undo.
//   No transactions (the databases are standalone). --db prod uses Production_DB and writes only with --yes.
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { EJSON } from 'bson';
import Lead from '../models/Lead.js';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import notificationService from '../services/notificationService.js';
import { disciplineContext, resultOf as readResult } from '../services/leads/leadDiscipline.js';

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const has = (k) => args.includes(k);
const DB = opt('--db') || 'dev';
const COMPANY = opt('--company');
const MAP = opt('--map');
const UNDO = opt('--undo');
const DRY = has('--dry-run');
const YES = has('--yes');
const BACKUP_ROOT = opt('--backup-root') || 'D:/cs/db-backups';
const BATCH_SIZE = 500;
export const REASON = 'Their lead in the old system';
const UNDO_FIELDS = ['assignedTo', 'assignedAt', 'firstContactAt', 'responseMinutes', 'lastActivityAt', 'alerted'];

const stamp = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
const key = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;

/** "Amit Yadav=a@x.com;Divya Maurya=d@x.com" → [[name, email], …] */
export const parseMap = (s) => String(s || '').split(';').map((p) => p.split('=').map((x) => x.trim())).filter(([n, e]) => n && e);

/** The old owner's name from the old-system history line, or '' when there is none. */
export function oldOwnerOf(lead) {
  for (const h of lead.history || []) {
    const m = /^Old lead #\S+ · .*?assigned to ([^·]+)/.exec(h?.notes || '');
    if (m) return m[1].trim();
  }
  return '';
}

/** The Sales Heads of a company (the Company Admin when there is none), as in services/leads/leadReminders.js. */
async function headsOf(C) {
  const heads = await User.find({ companyId: { $in: [C, String(C)] }, role: 'Sales Head', isActive: { $ne: false } }).select('_id').lean();
  if (heads.length) return heads.map((h) => h._id);
  return (await User.find({ companyId: { $in: [C, String(C)] }, role: 'Company Admin', isActive: { $ne: false } }).select('_id').lean()).map((h) => h._id);
}

/** The run, exported for the suite. Returns a summary; writes only when `write`. */
export async function runAssign({ companyId, map, write, run = `assign-${stamp()}`, backupDir = null, now = new Date(), log = console.log }) {
  const cid = new mongoose.Types.ObjectId(String(companyId));
  const pairs = Array.isArray(map) ? map : parseMap(map);
  if (!pairs.length) throw new Error('The map is empty.');
  const emails = [...new Set(pairs.map(([, e]) => e.toLowerCase()))];
  const users = await User.find({ companyId: { $in: [cid, String(cid)] }, email: { $in: emails }, isActive: { $ne: false } }).select('fullName username email role').lean();
  const byEmail = new Map(users.map((u) => [String(u.email).toLowerCase(), u]));
  const missing = emails.filter((e) => !byEmail.has(e));
  if (missing.length) throw new Error(`No active user of this company with: ${missing.join(', ')}. Nothing written.`);
  const userOfName = new Map(pairs.map(([n, e]) => [key(n), byEmail.get(e.toLowerCase())]));
  const nameOf = (u) => u.fullName || u.username || u.email;
  // Open / Lost / Won read the app's way: a lead with no result (never split) is Lost when its status is a lost reason.
  const { reasons } = await disciplineContext(cid);
  const resultOf = (l) => readResult(l, reasons);

  const leads = await Lead.collection.find({ companyId: cid, legacyLeadId: { $ne: null } }, { projection: { assignedTo: 1, assignedAt: 1, firstContactAt: 1, responseMinutes: 1, lastActivityAt: 1, alerted: 1, assignments: 1, history: 1, result: 1, status: 1, createdAt: 1, leadDate: 1 } }).toArray();
  const todo = [], leftOver = {}, perPerson = new Map();
  let alreadyOwned = 0;
  for (const l of leads) {
    if (l.assignedTo) { alreadyOwned += 1; continue; }
    const old = oldOwnerOf(l);
    const u = userOfName.get(key(old));
    if (!u) { const k = old || '(no old-system line)'; leftOver[k] = leftOver[k] || {}; leftOver[k][resultOf(l)] = (leftOver[k][resultOf(l)] || 0) + 1; continue; }
    todo.push({ l, u, old });
    const p = perPerson.get(String(u._id)) || { user: nameOf(u), email: u.email, Open: 0, Lost: 0, Won: 0, Nurture: 0 };
    p[resultOf(l)] = (p[resultOf(l)] || 0) + 1;
    perPerson.set(String(u._id), p);
  }
  const summary = {
    run, oldSystemLeads: leads.length, toAssign: todo.length, alreadyOwned,
    perPerson: [...perPerson.values()], leftUnassigned: leftOver,
    names: pairs.map(([n, e]) => `${n} → ${nameOf(byEmail.get(e.toLowerCase()))} (${e})`),
  };
  if (!write || !todo.length) return summary;

  if (backupDir) {
    fs.mkdirSync(backupDir, { recursive: true });
    // Only the fields the lead had, so the undo can tell "was null" from "wasn't there".
    fs.writeFileSync(path.join(backupDir, 'before.ejson'), EJSON.stringify(todo.map(({ l }) => ({
      _id: l._id, ...Object.fromEntries(UNDO_FIELDS.filter((k) => k in l).map((k) => [k, l[k]])),
      hadAssignments: Array.isArray(l.assignments), // none before (imported raw): the undo removes the list, not just the entry
    }))));
  }
  const ops = todo.map(({ l, u }) => {
    const at = l.createdAt || l.leadDate || now;
    const open = resultOf(l) === 'Open';
    // The whole `alerted` object: an imported lead may have none (or null), where a dotted path would fail.
    const set = { assignedTo: u._id, assignedAt: at, firstContactAt: at, responseMinutes: null, assignRun: run,
      alerted: { lateContact: true, stale: open ? false : !!l.alerted?.stale } };
    if (open) set.lastActivityAt = now;
    return { updateOne: {
      filter: { _id: l._id, assignedTo: null }, // never over someone assigned in the meantime
      update: {
        $set: set,
        $push: {
          assignments: { from: null, to: u._id, by: null, byName: 'System', at: now, reason: REASON },
          history: { _id: new mongoose.Types.ObjectId(), action: 'Lead Assigned', notes: `Assigned to ${nameOf(u)}: ${REASON.toLowerCase()}`, byName: 'System', timestamp: now },
        },
      },
    } };
  });
  let changed = 0;
  for (let i = 0; i < ops.length; i += BATCH_SIZE) {
    changed += (await Lead.collection.bulkWrite(ops.slice(i, i + BATCH_SIZE), { ordered: false })).modifiedCount;
    log(`  assigned ${Math.min(i + BATCH_SIZE, ops.length)} / ${ops.length}`);
  }
  summary.changed = changed;

  // Bells (decision F): one per salesperson, one summary to the head(s).
  const data = { link: '/sales/leads', assignRun: run };
  for (const [uid, p] of perPerson) {
    const closed = p.Lost + p.Won;
    await notificationService.createNotification({
      title: 'Leads from the old system', type: 'lead', icon: 'target', priority: 'medium', targetUserId: uid, targetCompanyId: cid, data,
      message: `${plural(p.Open, 'open lead')} from the old system ${p.Open === 1 ? 'is' : 'are'} now yours${closed ? ` (${plural(closed, 'closed one')} in your Lost / Won tabs)` : ''}. Their follow-up dates are as they were.`,
    }).catch((e) => log(`  bell failed: ${e.message}`));
  }
  const list = [...perPerson.values()].map((p) => `${p.user} ${p.Open.toLocaleString('en-IN')} open`).join(', ');
  const left = Object.entries(leftOver).map(([n, r]) => `${n} ${r.Open || 0} open`).filter((x) => !/ 0 open$/.test(x));
  for (const h of await headsOf(cid)) {
    await notificationService.createNotification({
      title: 'Old-system leads assigned', type: 'lead', icon: 'target', priority: 'medium', targetUserId: h, targetCompanyId: cid, data,
      message: `The old system's leads went back to their salespeople: ${list}.${left.length ? ` Still unassigned (no user for the old name): ${left.join(', ')}.` : ''}`,
    }).catch((e) => log(`  bell failed: ${e.message}`));
  }
  return summary;
}

/** Undo one run: the backed-up fields back, the history line and assignment entry removed, the run's bells deleted. */
export async function undoAssign({ companyId, run, backupDir }) {
  const cid = new mongoose.Types.ObjectId(String(companyId));
  const f = path.join(backupDir, 'before.ejson');
  if (!fs.existsSync(f)) throw new Error(`No backup at ${f}`);
  const before = EJSON.parse(fs.readFileSync(f, 'utf8'));
  let restored = 0;
  for (let i = 0; i < before.length; i += BATCH_SIZE) {
    const ops = before.slice(i, i + BATCH_SIZE).map((b) => ({ updateOne: {
      filter: { _id: b._id, companyId: cid, assignRun: run },
      update: {
        ...(UNDO_FIELDS.some((k) => k in b) ? { $set: Object.fromEntries(UNDO_FIELDS.filter((k) => k in b).map((k) => [k, b[k]])) } : {}),
        $pull: {
          ...(b.hadAssignments ? { assignments: { reason: REASON, byName: 'System' } } : {}),
          history: { action: 'Lead Assigned', byName: 'System', notes: { $regex: `: ${REASON.toLowerCase()}$` } },
        },
        $unset: { assignRun: '', ...(b.hadAssignments ? {} : { assignments: '' }), ...Object.fromEntries(UNDO_FIELDS.filter((k) => !(k in b)).map((k) => [k, ''])) },
      },
    } }));
    restored += (await Lead.collection.bulkWrite(ops, { ordered: false })).modifiedCount;
  }
  const bells = await Notification.deleteMany({ targetCompanyId: cid, 'data.assignRun': run });
  return { restored, bellsRemoved: bells.deletedCount };
}

// ── command line ──────────────────────────────────────────────────────────────
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isMain) {
  if (!COMPANY || (!MAP && !UNDO)) {
    console.log('Usage: --company <id> --map "Old Name=email;…" [--db dev|prod] [--dry-run] [--yes]  |  --undo <run> --company <id> [--db dev|prod] [--yes]');
    process.exit(1);
  }
  const uri = DB === 'prod' ? process.env.Production_DB : process.env.MONGODB_URI;
  if (!uri) { console.log(`No connection for --db ${DB}`); process.exit(1); }
  const canWrite = !DRY && (DB !== 'prod' || YES);
  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  const company = await db.collection('companies').findOne({ _id: new mongoose.Types.ObjectId(COMPANY) }, { projection: { name: 1, companyName: 1 } });
  console.log(`Database: ${db.databaseName} (${DB}) · company: ${company ? (company.name || company.companyName) : 'NOT FOUND'} (${COMPANY})`);
  if (!company) { await mongoose.disconnect(); process.exit(1); }
  try {
    if (UNDO) {
      const dir = path.join(BACKUP_ROOT, `${DB}-f48-${UNDO}`);
      if (!canWrite) console.log(`Would undo run ${UNDO}: ${await Lead.countDocuments({ companyId: COMPANY, assignRun: UNDO })} lead(s). Add --yes on prod.`);
      else console.log('Undone:', JSON.stringify(await undoAssign({ companyId: COMPANY, run: UNDO, backupDir: dir })));
    } else {
      const run = `assign-${stamp()}`;
      const dir = path.join(BACKUP_ROOT, `${DB}-f48-${run}`);
      console.log(canWrite ? `Assigning, run ${run}; backup → ${dir}` : `DRY RUN${DB === 'prod' && !DRY ? ' (prod: add --yes to write)' : ''}: nothing is written`);
      const summary = await runAssign({ companyId: COMPANY, map: MAP, write: canWrite, run, backupDir: canWrite ? dir : null });
      console.log(JSON.stringify(summary, null, 1));
      if (canWrite && summary.changed) console.log(`Done. To undo: node scripts/assignOldLeads.mjs --undo ${run} --company ${COMPANY} --db ${DB}${DB === 'prod' ? ' --yes' : ''}`);
    }
  } finally {
    await new Promise((r) => setTimeout(r, 1500)); // let the bells' push settle
    await mongoose.disconnect();
  }
}
