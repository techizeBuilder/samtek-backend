// F2 (21 Dec 2026): empty the made-up mobiles of existing leads (decision E). A lead whose mobile is "no number"
// (services/leads/buyerKey.js isNoNumber: no digits, or the last 10 digits one digit repeated: 0000000000 … 9999999999)
// loses it, with its buyer key and its stored "Repeat" link, so Sales never takes it for a real number.
// docs/client-features-2026-12/lead-no-number-{logic-2026-12-21,plan,changes}.md
//
//   node scripts/clearFakeMobiles.mjs (--company <id> | --all) [--db dev|prod] [--dry-run] [--yes]
//   node scripts/clearFakeMobiles.mjs --undo <batch> [--db dev|prod] [--yes]
//
// - The dry run lists every number it would empty, per company / number / source. Nothing is written.
// - A run first writes a backup of each lead's id, mobile, mobileKey, repeatOf, repeatBatch to
//   D:/cs/db-backups/f2-fakemobiles-<batch>/leads.ejson, then $unsets mobile and repeatOf, sets mobileKey '' and
//   fakeMobileBatch, and adds a history line naming the batch.
// - --undo puts back exactly what the backup holds for the leads still marked with that batch, and removes the line.
// - Customers are not touched (a Customer must have a mobile).
// - Plain bulk writes, batches of 500, no transactions (standalone databases). --db prod writes only with --yes.
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { EJSON } from 'bson';
import { isNoNumber } from '../services/leads/buyerKey.js';

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const has = (k) => args.includes(k);
const DB = opt('--db') || 'dev';
const COMPANY = opt('--company');
const ALL = has('--all');
const UNDO = opt('--undo');
const DRY = has('--dry-run');
const YES = has('--yes');
const BATCH_SIZE = 500;
const BACKUPS = 'D:/cs/db-backups';
const ACTION = 'Mobile Removed';
const stamp = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
const dirOf = (batch) => `${BACKUPS}/f2-fakemobiles-${batch}`;

/** A stored mobile that is "no number" but not already empty. */
const isFake = (m) => typeof m === 'string' && m.trim() !== '' && isNoNumber(m);

/** → { batch, found, written, byNumber: [{ company, number, source, leads }], codes } */
export async function runClear({ db, companyId = null, write, batch = `f2-${stamp()}`, backupDir = dirOf(batch) }) {
  const Leads = db.collection('leads');
  const match = { mobile: { $type: 'string', $ne: '' } };
  if (companyId) match.companyId = new mongoose.Types.ObjectId(String(companyId));
  const found = [];
  // Only the fields needed; a company's leads are read once (a one-time job, not a request).
  for await (const l of Leads.find(match, { projection: { _id: 1, companyId: 1, leadCode: 1, source: 1, mobile: 1, mobileKey: 1, repeatOf: 1, repeatBatch: 1 } })) {
    if (isFake(l.mobile)) found.push(l);
  }
  const groups = new Map();
  for (const l of found) {
    const k = `${l.companyId}|${l.mobile}|${l.source || ''}`;
    groups.set(k, (groups.get(k) || 0) + 1);
  }
  const s = {
    batch, found: found.length, written: 0,
    byNumber: [...groups.entries()].map(([k, n]) => { const [company, number, source] = k.split('|'); return { company, number, source, leads: n }; }).sort((a, b) => b.leads - a.leads),
    codes: found.slice(0, 50).map((l) => l.leadCode),
  };
  if (!write || !found.length) return s;

  fs.mkdirSync(backupDir, { recursive: true });
  // Only the fields the lead really has (a missing one stays missing after an undo, not null).
  const KEPT = ['_id', 'companyId', 'leadCode', 'mobile', 'mobileKey', 'repeatOf', 'repeatBatch'];
  const backup = found.map((l) => Object.fromEntries(KEPT.filter((k) => k in l).map((k) => [k, l[k]])));
  fs.writeFileSync(`${backupDir}/leads.ejson`, EJSON.stringify(backup));
  const now = new Date();
  for (let i = 0; i < found.length; i += BATCH_SIZE) {
    const ops = found.slice(i, i + BATCH_SIZE).map((l) => ({
      updateOne: {
        filter: { _id: l._id, mobile: l.mobile }, // only if nobody changed it meanwhile
        update: {
          $unset: { mobile: '', repeatOf: '', repeatBatch: '' },
          $set: { mobileKey: '', fakeMobileBatch: batch },
          $push: { history: { _id: new mongoose.Types.ObjectId(), action: ACTION, notes: `Made-up number ${l.mobile} removed: the buyer gave no number (clean-up ${batch})`, byName: 'System', timestamp: now } },
        },
      },
    }));
    s.written += (await Leads.bulkWrite(ops, { ordered: false })).modifiedCount;
  }
  s.backup = `${backupDir}/leads.ejson`;
  return s;
}

/** Puts back what one run changed, from its backup, on the leads still marked with that batch. */
export async function undoClear({ db, batch, backupDir = dirOf(batch) }) {
  const file = `${backupDir}/leads.ejson`;
  if (!fs.existsSync(file)) throw new Error(`No backup at ${file}`);
  const rows = EJSON.parse(fs.readFileSync(file, 'utf8'));
  const Leads = db.collection('leads');
  let restored = 0;
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const ops = rows.slice(i, i + BATCH_SIZE).map((r) => {
      const $set = { mobile: r.mobile };
      const $unset = { fakeMobileBatch: '' };
      for (const k of ['mobileKey', 'repeatOf', 'repeatBatch']) { if (r[k] === undefined) $unset[k] = ''; else $set[k] = r[k]; }
      return { updateOne: { filter: { _id: r._id, fakeMobileBatch: batch }, update: { $set, $unset, $pull: { history: { action: ACTION, notes: { $regex: `\\(clean-up ${batch}\\)$` } } } } } };
    });
    restored += (await Leads.bulkWrite(ops, { ordered: false })).modifiedCount;
  }
  return { inBackup: rows.length, restored };
}

// ── command line ──────────────────────────────────────────────────────────────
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
      if (!canWrite) console.log(`Would undo batch ${UNDO}: ${await db.collection('leads').countDocuments({ fakeMobileBatch: UNDO })} lead(s). Add --yes on prod.`);
      else console.log('Undone:', JSON.stringify(await undoClear({ db, batch: UNDO })));
    } else {
      if (COMPANY && !(await db.collection('companies').findOne({ _id: new mongoose.Types.ObjectId(COMPANY) }, { projection: { _id: 1 } }))) { console.log('Company NOT FOUND'); process.exit(1); }
      console.log(canWrite ? 'Emptying the made-up numbers…' : `DRY RUN${DB === 'prod' && !DRY ? ' (prod: add --yes to write)' : ''}: nothing is written`);
      const s = await runClear({ db, companyId: COMPANY, write: canWrite });
      console.log(JSON.stringify(s, null, 1));
      if (canWrite && s.written) console.log(`Done. Backup: ${s.backup}\nTo undo: node scripts/clearFakeMobiles.mjs --undo ${s.batch} --db ${DB}${DB === 'prod' ? ' --yes' : ''}`);
    }
  } finally { await mongoose.disconnect(); }
}
