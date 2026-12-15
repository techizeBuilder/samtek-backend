// Feature 55 (14 Dec 2026): give the existing leads their first and latest Hot / Warm / Cold label (decision F).
// docs/client-features-2026-12/55-first-label-lead-quality-{logic,changes}.md
//
//   node scripts/backfillFirstLabels.mjs --company <id> [--db dev|prod] [--dry-run] [--yes]
//   node scripts/backfillFirstLabels.mjs --undo <batch> --company <id> [--db dev|prod] [--yes]
//
// - The company's leads with no firstLabel: from their status-change history lines (services/leads/warmth.js, the same
//   rule as a save), else from their status when it is a label now (dated the lead's creation). The rest are left alone.
// - Every written lead is marked labelBatch = the batch, so --undo removes exactly what this run added.
// - Plain bulk writes, batches of 500, no transactions (standalone databases). --db prod writes only with --yes.
import 'dotenv/config';
import path from 'path';
import mongoose from 'mongoose';
import Lead from '../models/Lead.js';
import { labelsFromHistory, labelOf } from '../services/leads/warmth.js';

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

/** → { leads, found, notFound, fromStatus, byFirst, changedLater, written, batch } */
export async function runLabelBackfill({ companyId, write, batch = `flabel-${stamp()}`, log = () => {} }) {
  const cid = new mongoose.Types.ObjectId(String(companyId));
  const s = { leads: 0, found: 0, notFound: 0, fromStatus: 0, byFirst: {}, changedLater: 0, written: 0, batch };
  let ops = [];
  const flush = async () => { if (!ops.length) return; if (write) s.written += (await Lead.collection.bulkWrite(ops, { ordered: false })).modifiedCount; ops = []; };
  const cursor = Lead.collection.find({ companyId: cid, firstLabel: { $in: [null, ''] } }, { projection: { _id: 1, status: 1, createdAt: 1, 'history.action': 1, 'history.notes': 1, 'history.timestamp': 1 } });
  for await (const l of cursor) {
    s.leads++;
    let got = labelsFromHistory(l.history);
    if (!got.first && labelOf(l.status)) { const v = labelOf(l.status); got = { first: v, firstAt: l.createdAt || new Date(), last: v }; s.fromStatus++; }
    if (!got.first) { s.notFound++; continue; }
    s.found++; s.byFirst[got.first] = (s.byFirst[got.first] || 0) + 1;
    if (got.last !== got.first) s.changedLater++;
    ops.push({ updateOne: { filter: { _id: l._id, firstLabel: { $in: [null, ''] } }, update: { $set: { firstLabel: got.first, firstLabelAt: new Date(got.firstAt), lastLabel: got.last, labelBatch: batch } } } });
    if (ops.length >= BATCH_SIZE) { await flush(); log(`… ${s.leads} leads read`); }
  }
  await flush();
  return s;
}

export async function undoLabelBackfill({ companyId, batch }) {
  const r = await Lead.collection.updateMany({ companyId: new mongoose.Types.ObjectId(String(companyId)), labelBatch: batch }, { $unset: { firstLabel: '', firstLabelAt: '', lastLabel: '', labelBatch: '' } });
  return { undone: r.modifiedCount };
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
      if (!canWrite) console.log(`Would undo batch ${UNDO}: ${await Lead.countDocuments({ companyId: COMPANY, labelBatch: UNDO })} lead(s). Add --yes on prod.`);
      else console.log('Undone:', JSON.stringify(await undoLabelBackfill({ companyId: COMPANY, batch: UNDO })));
    } else {
      console.log(canWrite ? 'Writing the labels…' : `DRY RUN${DB === 'prod' && !DRY ? ' (prod: add --yes to write)' : ''}: nothing is written`);
      const s = await runLabelBackfill({ companyId: COMPANY, write: canWrite, log: console.log });
      console.log(JSON.stringify(s, null, 1));
      if (canWrite && s.written) console.log(`Done. To undo: node scripts/backfillFirstLabels.mjs --undo ${s.batch} --company ${COMPANY} --db ${DB}${DB === 'prod' ? ' --yes' : ''}`);
    }
  } finally { await mongoose.disconnect(); }
}
