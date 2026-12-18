// Feature 71 (17 Dec 2026, decision G): HR's employee form asks for a Highest Qualification and an Experience Letter
// document. New companies get them from DEFAULT_HRMS_DOCUMENT_TYPES; this adds them to companies made before, where
// missing (by key; a type HR already made with the same name is left alone). Once, at the deploy.
// docs/client-features-2026-12/71-employee-details-logic.md
//   node scripts/addHrmsDocTypes.mjs --db dev|prod            → dry run
//   node scripts/addHrmsDocTypes.mjs --db dev|prod --yes      → adds
//   node scripts/addHrmsDocTypes.mjs --db dev|prod --undo --yes → removes ONLY these two keys, where no document uses them
import 'dotenv/config';
import mongoose from 'mongoose';

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const DB = opt('--db') || 'dev', YES = args.includes('--yes'), UNDO = args.includes('--undo');
const uri = DB === 'prod' ? process.env.Production_DB : process.env.MONGODB_URI;
if (!uri) { console.log(`No connection for --db ${DB}`); process.exit(1); }
const NEW = [
  { key: 'QUALIFICATION', label: 'Highest Qualification', description: 'Certificate / marksheet of the highest qualification' },
  { key: 'EXPERIENCE_LETTER', label: 'Experience Letter', description: 'Previous company experience / relieving letter (if any)' },
];
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
await mongoose.connect(uri);
const db = mongoose.connection.db;
console.log(`DB: ${db.databaseName} (--db ${DB}) · ${UNDO ? 'UNDO' : 'ADD'} · ${YES ? 'WRITING' : 'dry run'}`);
const settings = await db.collection('adminsettings').find({ hrmsDocumentTypes: { $exists: true } }).project({ companyId: 1, hrmsDocumentTypes: 1 }).toArray();
let touched = 0;
for (const s of settings) {
  const types = s.hrmsDocumentTypes || [];
  let next;
  if (UNDO) {
    const used = new Set(await db.collection('userdocuments').distinct('type', { companyId: s.companyId, type: { $in: NEW.map((n) => n.key) } }));
    next = types.filter((t) => !(NEW.some((n) => n.key === t.key) && !used.has(t.key)));
  } else {
    const add = NEW.filter((n) => !types.some((t) => t.key === n.key || norm(t.label) === norm(n.label)));
    let order = types.reduce((m, t) => Math.max(m, Number(t.order) || 0), -1);
    next = [...types, ...add.map((n) => ({ ...n, order: ++order }))];
  }
  if (next.length === types.length) continue;
  touched++;
  console.log(`  company ${s.companyId}: ${types.length} → ${next.length} types`);
  if (YES) await db.collection('adminsettings').updateOne({ _id: s._id }, { $set: { hrmsDocumentTypes: next } });
}
console.log(`${touched} compan${touched === 1 ? 'y' : 'ies'} ${YES ? 'changed' : 'would change (add --yes)'}.`);
await mongoose.disconnect();
