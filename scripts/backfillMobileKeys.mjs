// Feature 51 (12 Dec 2026): give the existing leads their buyer key and repeat link (decision G).
// docs/client-features-2026-12/51-repeat-buyer-link-{logic,changes}.md
//
//   node scripts/backfillMobileKeys.mjs --company <id> [--db dev|prod] [--dry-run] [--yes]
//   node scripts/backfillMobileKeys.mjs --undo <batch> --company <id> [--db dev|prod] [--yes]
//
// - The company's leads, oldest first: mobileKey = the stored mobile's last 10 digits ('' for fewer / 0000000000), and
//   repeatOf = { count, leadId, leadCode } of the earlier leads with the same key (the latest of them).
// - Writes a lead's key when it is missing or not what its mobile gives; repeatOf only when the lead has none (leads
//   saved since feature 51 keep what their save set, and still count as earlier leads). The stored mobile is never changed.
// - What a run writes is marked with its batch (mobileKeyBatch for the key, repeatBatch for the link), so --undo removes
//   exactly what that run added.
// - Plain bulk writes, batches of 500, no transactions (standalone databases). --db prod writes only with --yes.
import 'dotenv/config';
import path from 'path';
import mongoose from 'mongoose';
import Lead from '../models/Lead.js';
import { keyOf } from '../services/leads/buyerKey.js';

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const has = (k) => args.includes(k);
const DB = opt('--db') || 'dev';
const COMPANY = opt('--company');
const UNDO = opt('--undo');
const DRY = has('--dry-run');
const YES = has('--yes');
const BATCH_SIZE = 500;
const stamp = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
const masked = (k) => `••••••${k.slice(-4)}`;

/** → { leads, keyed, noKey, repeats, buyers, written, top: [{ number, leads }] } */
export async function runBackfill({ companyId, write, batch = `mkey-${stamp()}`, log = () => {} }) {
  const cid = new mongoose.Types.ObjectId(String(companyId));
  const seen = new Map(); // key → { count, leadId, leadCode }
  const s = { leads: 0, keyed: 0, noKey: 0, repeats: 0, buyers: 0, written: 0, batch };
  let ops = [];
  const flush = async () => { if (!ops.length) return; if (write) s.written += (await Lead.collection.bulkWrite(ops, { ordered: false })).modifiedCount; ops = []; };
  const cursor = Lead.collection.find({ companyId: cid }, { projection: { _id: 1, leadCode: 1, mobile: 1, mobileKey: 1, repeatOf: 1, createdAt: 1 } }).sort({ createdAt: 1, _id: 1 });
  for await (const l of cursor) {
    s.leads++;
    const key = keyOf(l.mobile);
    const keyOk = l.mobileKey === key;
    if (!key) { s.noKey++; if (!keyOk) ops.push({ updateOne: { filter: { _id: l._id }, update: { $set: { mobileKey: '', mobileKeyBatch: batch } } } }); }
    else {
      s.keyed++;
      const before = seen.get(key);
      if (before) s.repeats++;
      const $set = {};
      if (!keyOk) Object.assign($set, { mobileKey: key, mobileKeyBatch: batch });
      if (before && !l.repeatOf) Object.assign($set, { repeatOf: { count: before.count, leadId: before.leadId, leadCode: before.leadCode }, repeatBatch: batch });
      if (Object.keys($set).length) ops.push({ updateOne: { filter: { _id: l._id }, update: { $set } } });
      seen.set(key, { count: (before?.count || 0) + 1, leadId: l._id, leadCode: l.leadCode });
    }
    if (ops.length >= BATCH_SIZE) { s.toWrite = (s.toWrite || 0) + ops.length; await flush(); log(`… ${s.leads} leads read`); }
  }
  s.toWrite = (s.toWrite || 0) + ops.length;
  await flush();
  s.buyers = seen.size;
  s.top = [...seen.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 5).map(([k, v]) => ({ number: masked(k), leads: v.count }));
  return s;
}

/** Removes what one run added (only its own leads). */
export async function undoBackfill({ companyId, batch }) {
  const cid = new mongoose.Types.ObjectId(String(companyId));
  const k = await Lead.collection.updateMany({ companyId: cid, mobileKeyBatch: batch }, { $unset: { mobileKey: '', mobileKeyBatch: '' } });
  const r = await Lead.collection.updateMany({ companyId: cid, repeatBatch: batch }, { $unset: { repeatOf: '', repeatBatch: '' } });
  return { keysRemoved: k.modifiedCount, linksRemoved: r.modifiedCount };
}

// ── command line ──────────────────────────────────────────────────────────────
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isMain) {
  if (!COMPANY) { console.log('Usage: --company <id> [--db dev|prod] [--dry-run] [--yes]  |  --undo <batch> --company <id> [--db dev|prod] [--yes]'); process.exit(1); }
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
      if (!canWrite) console.log(`Would undo batch ${UNDO}: ${await Lead.countDocuments({ companyId: COMPANY, $or: [{ mobileKeyBatch: UNDO }, { repeatBatch: UNDO }] })} lead(s). Add --yes on prod.`);
      else console.log('Undone:', JSON.stringify(await undoBackfill({ companyId: COMPANY, batch: UNDO })));
    } else {
      console.log(canWrite ? 'Writing the buyer keys…' : `DRY RUN${DB === 'prod' && !DRY ? ' (prod: add --yes to write)' : ''}: nothing is written`);
      const s = await runBackfill({ companyId: COMPANY, write: canWrite, log: console.log });
      console.log(JSON.stringify(s, null, 1));
      if (canWrite && s.written) console.log(`Done. To undo: node scripts/backfillMobileKeys.mjs --undo ${s.batch} --company ${COMPANY} --db ${DB}${DB === 'prod' ? ' --yes' : ''}`);
    }
  } finally { await mongoose.disconnect(); }
}
