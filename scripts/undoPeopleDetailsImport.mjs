// Feature 71 slice 3 (17 Dec 2026): undo one "Fill details from the form's responses" import.
// docs/client-features-2026-12/71-employee-details-logic.md
//   node scripts/undoPeopleDetailsImport.mjs --batch <pdetails-…> --company <id> [--db dev|prod]          → dry run
//   node scripts/undoPeopleDetailsImport.mjs --batch <pdetails-…> --company <id> [--db dev|prod] --yes    → puts the values back
// The batch is in the import's answer (and in the peopledetailsbatches collection). Each person gets back what they had
// before that import; a private record the import made is removed.
import 'dotenv/config';
import mongoose from 'mongoose';
import { undoBatch } from '../services/bulkImport/peopleDetailsImport.js';

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const DB = opt('--db') || 'dev', BATCH = opt('--batch'), COMPANY = opt('--company'), YES = args.includes('--yes');
if (!BATCH || !COMPANY || !mongoose.isValidObjectId(COMPANY)) { console.log('Usage: --batch <pdetails-…> --company <id> [--db dev|prod] [--yes]'); process.exit(1); }
const uri = DB === 'prod' ? process.env.Production_DB : process.env.MONGODB_URI;
if (!uri) { console.log(`No connection for --db ${DB}`); process.exit(1); }
await mongoose.connect(uri);
const n = await mongoose.connection.collection('peopledetailsbatches').countDocuments({ batch: BATCH, companyId: new mongoose.Types.ObjectId(COMPANY) });
console.log(`DB: ${mongoose.connection.db.databaseName} (--db ${DB}) · batch ${BATCH}: ${n} people`);
if (YES && n) console.log('Undone:', JSON.stringify(await undoBatch(COMPANY, BATCH)));
else if (!YES) console.log('Dry run: add --yes to put their values back.');
await mongoose.disconnect();
