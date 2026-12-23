// F18 (23 Dec 2026): give the AI Bot leads already saved a real time. Before the fix the webhook stored the bot's
// "YYYY-MM-DD" as India midnight, so every AI Bot lead read 12:00 AM. The rule is the webhook's new one:
// - the lead's day is the day it arrived (createdAt, India) → the moment it arrived;
// - an earlier day (e.g. the bot's catch-up of older qualified leads) → 12:00 noon that day.
// Only AI Bot leads (viaBot) whose leadDate is still exactly India midnight are touched (a date set by hand since is left).
// docs/client-features-2026-12/ai-bot-lead-time-fix-2026-12-23.md
//
//   node scripts/fixAiBotLeadTimes.mjs (--company <id> | --all) [--db dev|prod] [--dry-run] [--yes]
//   node scripts/fixAiBotLeadTimes.mjs --undo <batch> [--db dev|prod] [--yes]
//
// - The dry run lists what it would change, per lead. Nothing is written.
// - A run first writes a backup of each lead's id and leadDate to D:/cs/db-backups/f18-aibottimes-<batch>/leads.ejson,
//   then sets leadDate and leadTimeBatch, and adds a history line naming the batch.
// - --undo puts back the backed-up leadDate on the leads still marked with that batch, and removes the line.
// - Plain bulk writes, no transactions (standalone databases). --db prod writes only with --yes.
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { EJSON } from 'bson';

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const has = (k) => args.includes(k);
const DB = opt('--db') || 'dev';
const COMPANY = opt('--company');
const ALL = has('--all');
const UNDO = opt('--undo');
const DRY = has('--dry-run');
const YES = has('--yes');
const BACKUPS = 'D:/cs/db-backups';
const ACTION = 'Lead Date Corrected';
const IST = 5.5 * 3600 * 1000, DAY = 86400000, NOON = 12 * 3600 * 1000;
const stamp = () => new Date(Date.now() + IST).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
const dirOf = (batch) => `${BACKUPS}/f18-aibottimes-${batch}`;
const indiaDay = (d) => new Date(new Date(d).getTime() + IST).toISOString().slice(0, 10);
const ist = (d) => new Date(new Date(d).getTime() + IST).toISOString().slice(0, 16).replace('T', ' ');
const atIndiaMidnight = (d) => d instanceof Date && (d.getTime() + IST) % DAY === 0;

/** The new leadDate for one lead (null = leave it). */
export function newLeadDate(l) {
  if (!atIndiaMidnight(l.leadDate) || !l.createdAt) return null;
  return indiaDay(l.leadDate) === indiaDay(l.createdAt) ? new Date(l.createdAt) : new Date(l.leadDate.getTime() + NOON);
}

/** → { batch, found, sameDay, earlierDay, written, rows } */
export async function runFix({ db, companyId = null, write, batch = `f18-${stamp()}`, backupDir = dirOf(batch) }) {
  const Leads = db.collection('leads');
  const match = { viaBot: true, leadDate: { $type: 'date' } };
  if (companyId) match.companyId = new mongoose.Types.ObjectId(String(companyId));
  const found = [];
  for await (const l of Leads.find(match, { projection: { _id: 1, leadCode: 1, leadDate: 1, createdAt: 1 } })) {
    const to = newLeadDate(l);
    if (to) found.push({ ...l, to });
  }
  const sameDay = found.filter((l) => indiaDay(l.leadDate) === indiaDay(l.createdAt)).length;
  const s = { batch, found: found.length, sameDay, earlierDay: found.length - sameDay, written: 0, rows: found.map((l) => `${l.leadCode}: ${ist(l.leadDate)} → ${ist(l.to)}`) };
  if (!write || !found.length) return s;

  fs.mkdirSync(backupDir, { recursive: true });
  fs.writeFileSync(`${backupDir}/leads.ejson`, EJSON.stringify(found.map((l) => ({ _id: l._id, leadCode: l.leadCode, leadDate: l.leadDate }))));
  const now = new Date();
  const ops = found.map((l) => ({
    updateOne: {
      filter: { _id: l._id, leadDate: l.leadDate }, // only if nobody changed it meanwhile
      update: {
        $set: { leadDate: l.to, leadTimeBatch: batch },
        $push: { history: { _id: new mongoose.Types.ObjectId(), action: ACTION, notes: `Lead date ${ist(l.leadDate)} → ${ist(l.to)}: the AI Bot sent a day only, stored as midnight (correction ${batch})`, byName: 'System', timestamp: now } },
      },
    },
  }));
  for (let i = 0; i < ops.length; i += 500) s.written += (await Leads.bulkWrite(ops.slice(i, i + 500), { ordered: false })).modifiedCount;
  s.backup = `${backupDir}/leads.ejson`;
  return s;
}

/** Puts back the leadDate one run changed, on the leads still marked with that batch. */
export async function undoFix({ db, batch, backupDir = dirOf(batch) }) {
  const file = `${backupDir}/leads.ejson`;
  if (!fs.existsSync(file)) throw new Error(`No backup at ${file}`);
  const rows = EJSON.parse(fs.readFileSync(file, 'utf8'));
  const ops = rows.map((r) => ({ updateOne: { filter: { _id: r._id, leadTimeBatch: batch }, update: { $set: { leadDate: r.leadDate }, $unset: { leadTimeBatch: '' }, $pull: { history: { action: ACTION, notes: { $regex: `\\(correction ${batch}\\)$` } } } } } }));
  let restored = 0;
  for (let i = 0; i < ops.length; i += 500) restored += (await db.collection('leads').bulkWrite(ops.slice(i, i + 500), { ordered: false })).modifiedCount;
  return { inBackup: rows.length, restored };
}

// ── command line ───────────────────────────────────────────────────────────
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isMain) {
  if (!UNDO && !COMPANY && !ALL) { console.log('Usage: (--company <id> | --all) [--db dev|prod] [--dry-run] [--yes]  |  --undo <batch> [--db dev|prod] [--yes]'); process.exit(1); }
  const uri = DB === 'prod' ? process.env.Production_DB : process.env.MONGODB_URI;
  if (!uri) { console.log(`No connection for --db ${DB}`); process.exit(1); }
  const canWrite = !DRY && (DB !== 'prod' || YES);
  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  console.log(`Database: ${db.databaseName} (${DB})${COMPANY ? ` · company ${COMPANY}` : ''}`);
  try {
    if (UNDO) {
      if (!canWrite) console.log(`Would undo batch ${UNDO}: ${await db.collection('leads').countDocuments({ leadTimeBatch: UNDO })} lead(s). Add --yes on prod.`);
      else console.log('Undone:', JSON.stringify(await undoFix({ db, batch: UNDO })));
    } else {
      console.log(canWrite ? 'Correcting the AI Bot lead times…' : `DRY RUN${DB === 'prod' && !DRY ? ' (prod: add --yes to write)' : ''}: nothing is written`);
      const s = await runFix({ db, companyId: COMPANY, write: canWrite });
      console.log(JSON.stringify(s, null, 1));
      if (canWrite && s.written) console.log(`Done. Backup: ${s.backup}\nTo undo: node scripts/fixAiBotLeadTimes.mjs --undo ${s.batch} --db ${DB}${DB === 'prod' ? ' --yes' : ''}`);
    }
  } finally { await mongoose.disconnect(); }
}
