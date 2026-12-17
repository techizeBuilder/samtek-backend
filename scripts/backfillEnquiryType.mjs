// Feature 52 (12 Dec 2026): give the existing IndiaMART leads their enquiry type, read from their history notes (decision F).
// docs/client-features-2026-12/52-source-lock-enquiry-type-{logic,changes}.md
//
//   node scripts/backfillEnquiryType.mjs --company <id> [--db dev|prod] [--dry-run] [--yes]
//   node scripts/backfillEnquiryType.mjs --undo <batch> --company <id> [--db dev|prod] [--yes]
//
// - The company's IndiaMART leads with no enquiryType: "type: Buy-lead" (this ERP's notes) or the old system's
//   "source IndiaMART Buy-leads (Buy-Lead)" line → one spelling (services/integrations/indiamartLeads.js).
// - Every written lead is marked enquiryTypeBatch = the batch, so --undo removes exactly what this run added.
// - Plain bulk writes, batches of 500, no transactions (standalone databases). --db prod writes only with --yes.
import 'dotenv/config';
import path from 'path';
import mongoose from 'mongoose';
import Lead from '../models/Lead.js';
import { enquiryTypeFromNotes } from '../services/integrations/indiamartLeads.js';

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

/** → { leads, found, notFound, byType, written, batch } */
export async function runEnquiryBackfill({ companyId, write, batch = `enqtype-${stamp()}`, log = () => {} }) {
  const cid = new mongoose.Types.ObjectId(String(companyId));
  const s = { leads: 0, found: 0, notFound: 0, byType: {}, written: 0, batch };
  let ops = [];
  const flush = async () => { if (!ops.length) return; if (write) s.written += (await Lead.collection.bulkWrite(ops, { ordered: false })).modifiedCount; ops = []; };
  const cursor = Lead.collection.find({ companyId: cid, source: { $regex: /^indiamart$/i }, enquiryType: { $in: [null, ''] } }, { projection: { _id: 1, 'history.notes': 1 } });
  for await (const l of cursor) {
    s.leads++;
    const t = enquiryTypeFromNotes(l.history);
    if (!t) { s.notFound++; continue; }
    s.found++; s.byType[t] = (s.byType[t] || 0) + 1;
    ops.push({ updateOne: { filter: { _id: l._id, enquiryType: { $in: [null, ''] } }, update: { $set: { enquiryType: t, enquiryTypeBatch: batch } } } });
    if (ops.length >= BATCH_SIZE) { await flush(); log(`… ${s.leads} leads read`); }
  }
  await flush();
  return s;
}

export async function undoEnquiryBackfill({ companyId, batch }) {
  const r = await Lead.collection.updateMany({ companyId: new mongoose.Types.ObjectId(String(companyId)), enquiryTypeBatch: batch }, { $unset: { enquiryType: '', enquiryTypeBatch: '' } });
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
      if (!canWrite) console.log(`Would undo batch ${UNDO}: ${await Lead.countDocuments({ companyId: COMPANY, enquiryTypeBatch: UNDO })} lead(s). Add --yes on prod.`);
      else console.log('Undone:', JSON.stringify(await undoEnquiryBackfill({ companyId: COMPANY, batch: UNDO })));
    } else {
      console.log(canWrite ? 'Writing the enquiry types…' : `DRY RUN${DB === 'prod' && !DRY ? ' (prod: add --yes to write)' : ''}: nothing is written`);
      const s = await runEnquiryBackfill({ companyId: COMPANY, write: canWrite, log: console.log });
      console.log(JSON.stringify(s, null, 1));
      if (canWrite && s.written) console.log(`Done. To undo: node scripts/backfillEnquiryType.mjs --undo ${s.batch} --company ${COMPANY} --db ${DB}${DB === 'prod' ? ' --yes' : ''}`);
    }
  } finally { await mongoose.disconnect(); }
}
