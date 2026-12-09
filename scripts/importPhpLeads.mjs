// Feature 45 (5 Dec 2026): bring the old PHP system's leads into a company of this server.
// docs/client-features-2026-12/45-php-leads-import-{logic,plan,changes}.md
//
//   node scripts/importPhpLeads.mjs --sql <dump.sql> --company <id> [--db dev|prod] [--dry-run] [--yes]
//   node scripts/importPhpLeads.mjs --undo <batch> --company <id> [--db dev|prod] [--yes]
//
// - Reads the dump as TEXT (scripts/lib/phpDumpParse.mjs); only the lead tables; nothing in it runs.
// - One old lead → one new lead (scripts/lib/phpLeadMap.mjs), unassigned, new LD numbers after the company's highest,
//   in the old date order. Its old number is kept (legacyLeadId); every lead this run makes carries importBatch.
// - An old IndiaMART lead whose query number is already on one of the company's leads (decision B): no second lead;
//   its comments and history are added to that lead (saved first in the backup, for the undo).
// - Old lead numbers already brought are skipped, so a newer dump adds only new leads.
// - Writes: a backup of the company's leads first (EJSON), then plain inserts in batches. No transactions (the
//   databases are standalone); the batch mark + the backup make the undo.
// - --db prod uses Production_DB and writes only with --yes.
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { EJSON } from 'bson';
import Lead from '../models/Lead.js';
import { parseDump } from './lib/phpDumpParse.mjs';
import { mapLead } from './lib/phpLeadMap.mjs';

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const has = (k) => args.includes(k);
const DB = opt('--db') || 'dev';
const COMPANY = opt('--company');
const SQL = opt('--sql');
const UNDO = opt('--undo');
const DRY = has('--dry-run');
const YES = has('--yes');
const BACKUP_ROOT = opt('--backup-root') || 'D:/cs/db-backups';
const BATCH_SIZE = 500;


const stamp = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
const groupBy = (rows, key) => { const m = new Map(); for (const r of rows) { const k = String(r[key]); if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return m; };
const count = (list, f) => list.reduce((m, x) => { const k = f(x); m[k] = (m[k] || 0) + 1; return m; }, {});
const withIds = (list) => list.map((x) => ({ _id: new mongoose.Types.ObjectId(), ...x }));

/** The run itself, exported for the suite. Returns a summary; writes only when `write`. */
export async function runImport({ sqlText, companyId, write, batch = `php-${stamp()}`, backupDir = null, log = console.log }) {
  const cid = new mongoose.Types.ObjectId(String(companyId));
  const data = parseDump(sqlText, ['leads', 'buyers', 'lead_comments', 'lead_history', 'regret_history']);
  const buyerByQuery = new Map();
  for (const b of data.buyers) { const k = String(b.query_id ?? ''); if (k && !buyerByQuery.has(k)) buyerByQuery.set(k, b); }
  const commentsOf = groupBy(data.lead_comments, 'lead_id');
  const historyOf = groupBy(data.lead_history, 'lead_id');
  const regretsOf = groupBy(data.regret_history, 'lead_id');

  const existing = await Lead.find({ companyId: cid }).select('leadCode indiamartQueryId legacyLeadId notes history mobile productRequired createdAt').lean();
  const doneLegacy = new Set(existing.filter((l) => l.legacyLeadId != null).map((l) => Number(l.legacyLeadId)));
  const open = existing.filter((l) => l.legacyLeadId == null); // leads made here, not yet holding an old lead
  const byQuery = new Map(open.filter((l) => l.indiamartQueryId).map((l) => [String(l.indiamartQueryId), l]));
  // The same enquiry under a different IndiaMART number (a repeat enquiry / a call; decided 5 Dec): same mobile +
  // same product (ignoring case) + created within 2 days. One old lead per lead, in date order.
  const tail = (m) => String(m || '').replace(/\D/g, '').slice(-10);
  const prod = (p) => String(p || '').trim().toLowerCase();
  const byMobile = new Map();
  for (const l of [...open].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))) {
    const k = tail(l.mobile); if (k.length !== 10) continue;
    if (!byMobile.has(k)) byMobile.set(k, []); byMobile.get(k).push(l);
  }
  const claimed = new Set();
  const sameEnquiry = (fields, created) => (byMobile.get(tail(fields.mobile)) || []).find((l) => !claimed.has(String(l._id))
    && prod(l.productRequired) === prod(fields.productRequired) && created && Math.abs(new Date(l.createdAt) - created) <= 2 * 86400000);
  let maxNo = 0;
  for (const l of existing) { const m = /^LD-(\d+)$/.exec(l.leadCode || ''); if (m) maxNo = Math.max(maxNo, Number(m[1])); }

  const order = [...data.leads].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)) || a.lead_id - b.lead_id);
  const toInsert = [], merges = [], skipped = [], gaps = {};
  let no = maxNo;
  for (const old of order) {
    if (doneLegacy.has(Number(old.lead_id))) { skipped.push(old.lead_id); continue; }
    const id = String(old.lead_id);
    const m = mapLead(old, { buyer: buyerByQuery.get(String(old.query_id ?? '')) || null, comments: commentsOf.get(id) || [], history: historyOf.get(id) || [], regrets: regretsOf.get(id) || [] });
    for (const g of m.gaps) gaps[g] = (gaps[g] || 0) + 1;
    const byQ = m.fields.indiamartQueryId && byQuery.get(m.fields.indiamartQueryId);
    const same = (byQ && !claimed.has(String(byQ._id)) && byQ) || sameEnquiry(m.fields, m.createdAt);
    if (same) { claimed.add(String(same._id)); merges.push({ lead: same, m, why: same === byQ ? 'query' : 'sameEnquiry' }); continue; }
    no += 1;
    const doc = new Lead({ ...m.fields, leadCode: `LD-${String(no).padStart(4, '0')}`, companyId: cid, notes: m.notes, history: m.history, importBatch: batch });
    const bad = doc.validateSync();
    if (bad) throw new Error(`Old lead #${old.lead_id}: ${bad.message}`);
    const obj = doc.toObject({ depopulate: true });
    obj.createdAt = m.createdAt || new Date();
    obj.updatedAt = obj.createdAt;
    toInsert.push(obj);
  }

  const summary = {
    batch, oldLeads: data.leads.length, toImport: toInsert.length, mergeIntoExisting: merges.length,
    mergedBy: { indiamartQuery: merges.filter((x) => x.why === 'query').length, sameBuyerProductDay: merges.filter((x) => x.why === 'sameEnquiry').length },
    merged: merges.map((x) => `${x.lead.leadCode} ← old #${x.m.fields.legacyLeadId}${x.why === 'query' ? '' : ' (same buyer + product, same day)'}`),
    alreadyImported: skipped.length,
    codes: toInsert.length ? `${toInsert[0].leadCode} → ${toInsert.at(-1).leadCode}` : '—',
    byStatus: count(toInsert, (l) => (['Hot', 'Warm', 'Cold', 'Pending', 'Star Lead', 'Followup', 'New', 'Won'].includes(l.status) ? l.status : 'Disqualified')),
    bySource: count(toInsert, (l) => l.source), byStage: count(toInsert, (l) => l.stage),
    notes: toInsert.reduce((s, l) => s + l.notes.length, 0), historyLines: toInsert.reduce((s, l) => s + l.history.length, 0), gapsFilled: gaps,
  };
  if (!write) return summary;

  if (backupDir) {
    fs.mkdirSync(backupDir, { recursive: true });
    fs.writeFileSync(path.join(backupDir, 'company-leads-before.ejson'), EJSON.stringify(await Lead.collection.find({ companyId: cid }).toArray()));
    fs.writeFileSync(path.join(backupDir, 'merged-before.ejson'), EJSON.stringify(merges.map(({ lead }) => ({ _id: lead._id, notes: lead.notes || [], history: lead.history || [], legacyLeadId: lead.legacyLeadId ?? null }))));
  }
  for (let i = 0; i < toInsert.length; i += BATCH_SIZE) {
    await Lead.collection.insertMany(toInsert.slice(i, i + BATCH_SIZE), { ordered: true });
    log(`  inserted ${Math.min(i + BATCH_SIZE, toInsert.length)} / ${toInsert.length}`);
  }
  for (const { lead, m, why } of merges) {
    const label = why === 'query' ? 'From the old system (the same IndiaMART enquiry)' : 'From the old system (the same buyer and product, same day)';
    await Lead.collection.updateOne({ _id: lead._id }, {
      $push: { notes: { $each: withIds(m.notes) }, history: { $each: withIds(m.history.map((h) => ({ ...h, action: h.action.replace(/^Imported from the old system$/, label) })) ) } },
      $set: { legacyLeadId: m.fields.legacyLeadId },
    });
  }
  return summary;
}

/** Undo one batch: remove the leads it made; put the merged leads' notes / history back from its backup. */
export async function undoImport({ companyId, batch, backupDir }) {
  const cid = new mongoose.Types.ObjectId(String(companyId));
  const del = await Lead.collection.deleteMany({ companyId: cid, importBatch: batch });
  let restored = 0;
  const f = backupDir && path.join(backupDir, 'merged-before.ejson');
  if (f && fs.existsSync(f)) {
    for (const b of EJSON.parse(fs.readFileSync(f, 'utf8'))) {
      await Lead.collection.updateOne({ _id: b._id, companyId: cid }, { $set: { notes: b.notes, history: b.history, legacyLeadId: b.legacyLeadId } });
      restored += 1;
    }
  }
  return { removed: del.deletedCount, restored };
}

// ── command line ──────────────────────────────────────────────────────────────
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isMain) {
  if (!COMPANY || (!SQL && !UNDO)) {
    console.log('Usage: --sql <dump.sql> --company <id> [--db dev|prod] [--dry-run] [--yes]  |  --undo <batch> --company <id> [--db dev|prod] [--yes]');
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
      const dir = path.join(BACKUP_ROOT, `${DB}-f45-${UNDO}`);
      if (!canWrite) { console.log(`Would undo batch ${UNDO}: ${await Lead.countDocuments({ companyId: COMPANY, importBatch: UNDO })} lead(s). Add --yes on prod.`); }
      else console.log('Undone:', JSON.stringify(await undoImport({ companyId: COMPANY, batch: UNDO, backupDir: dir })));
    } else {
      const sqlText = fs.readFileSync(SQL, 'utf8');
      const batch = `php-${stamp()}`;
      const dir = path.join(BACKUP_ROOT, `${DB}-f45-${batch}`);
      console.log(canWrite ? `Importing, batch ${batch}; backup → ${dir}` : `DRY RUN${DB === 'prod' && !DRY ? ' (prod: add --yes to write)' : ''}: nothing is written`);
      const summary = await runImport({ sqlText, companyId: COMPANY, write: canWrite, batch, backupDir: canWrite ? dir : null });
      console.log(JSON.stringify(summary, null, 1));
      if (canWrite) console.log(`Done. To undo: node scripts/importPhpLeads.mjs --undo ${batch} --company ${COMPANY} --db ${DB}${DB === 'prod' ? ' --yes' : ''}`);
    }
  } finally {
    await mongoose.disconnect();
  }
}
