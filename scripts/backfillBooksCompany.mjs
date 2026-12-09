/**
 * Security A1 (2026-12-04): one set of books per company. A one-time backfill.
 *
 * The books (accounts, transactions) were found by the user's unit name.
 * Transactions had no company field at all, and many accounts were made with
 * no company. Now every lookup filters on the company, so a record with no
 * company is shown to nobody. This script gives each record its company
 * where the data shows it, and never guesses:
 *
 *   Accounts with no company:
 *     1. the company of the users with exactly that unit text, if one
 *     2. else the company of whoever posted on the account, if one
 *     3. else left empty (reported)
 *   Transactions with no company:
 *     1. the company of their accounts (after step 1), if one
 *     2. else the creator's company
 *     3. else left empty: e.g. old test lines whose accounts were deleted
 *
 * Then it checks there is no duplicate (company, systemKey) and builds the
 * new indexes, including the unique one.
 *
 * Dry run by default. --apply writes, after an EJSON backup of both
 * collections, and writes an undo script next to the backup.
 * Refuses the production database unless --prod is given.
 *
 * Run from server/:
 *   node scripts/backfillBooksCompany.mjs                 dry run on MONGODB_URI
 *   node scripts/backfillBooksCompany.mjs --apply
 *   node scripts/backfillBooksCompany.mjs --env Production_DB --prod   (dry run on production)
 *
 * See docs/security-checks/2026-12-04-a1-books-by-company-logic.md (decision D).
 */
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

dotenv.config();
const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const envName = args.includes('--env') ? args[args.indexOf('--env') + 1] : 'MONGODB_URI';
const uri = (process.env[envName] || '').trim();
if (!uri) { console.error(`No ${envName} in .env`); process.exit(1); }
const BACKUP_DIR = 'D:/cs/db-backups/dev-a1-books-backfill-2026-12-04';

const str = (v) => (v == null ? null : String(v));
const one = (set) => (set.size === 1 ? [...set][0] : null);

await mongoose.connect(uri);
const db = mongoose.connection.db;
console.log(`Connected to ${db.databaseName} (${APPLY ? 'APPLY' : 'dry run'})`);
if (db.databaseName === 'db_samtek_live' && !args.includes('--prod')) {
  console.error('This is the production database. Pass --prod to run on it.');
  process.exit(1);
}

const accounts = db.collection('accounts');
const transactions = db.collection('transactions');
const users = await db.collection('users').find({}, { projection: { unit: 1, companyId: 1 } }).toArray();
const userCompany = new Map(users.map((u) => [str(u._id), str(u.companyId)]));
const unitCompanies = new Map();
for (const u of users) {
  if (!u.companyId || u.unit == null) continue;
  if (!unitCompanies.has(u.unit)) unitCompanies.set(u.unit, new Set());
  unitCompanies.get(u.unit).add(str(u.companyId));
}
const noCompany = { $or: [{ companyId: null }, { companyId: { $exists: false } }] };

// ── 1. Accounts ─────────────────────────────────────────────────────────────
const allAccounts = await accounts.find({}, { projection: { accountName: 1, unit: 1, companyId: 1 } }).toArray();
const accountCompany = new Map(allAccounts.map((a) => [str(a._id), str(a.companyId)]));
const accountFixes = [];
const accountLeft = [];
for (const a of allAccounts.filter((x) => !x.companyId)) {
  let co = one(unitCompanies.get(a.unit) || new Set());
  let how = 'unit';
  if (!co) {
    const posters = new Set();
    for await (const t of transactions.find({ 'entries.account': a._id }, { projection: { createdBy: 1 } })) {
      const c = userCompany.get(str(t.createdBy));
      if (c) posters.add(c);
    }
    co = one(posters);
    how = 'poster';
  }
  if (co) { accountFixes.push({ _id: a._id, companyId: co, how, name: a.accountName, unit: a.unit }); accountCompany.set(str(a._id), co); }
  else accountLeft.push(`${a.accountName} (unit ${JSON.stringify(a.unit)})`);
}

// ── 2. Transactions ─────────────────────────────────────────────────────────
const txnFixes = [];
const txnTally = { viaAccounts: 0, viaCreator: 0, conflict: 0, left: 0 };
for await (const t of transactions.find(noCompany, { projection: { entries: 1, createdBy: 1 } })) {
  const cos = new Set((t.entries || []).map((e) => accountCompany.get(str(e.account))).filter(Boolean));
  if (cos.size > 1) { txnTally.conflict++; continue; }
  let co = one(cos);
  if (co) txnTally.viaAccounts++;
  else { co = userCompany.get(str(t.createdBy)) || null; if (co) txnTally.viaCreator++; }
  if (co) txnFixes.push({ _id: t._id, companyId: co });
  else txnTally.left++;
}

// ── Report ──────────────────────────────────────────────────────────────────
const byHow = accountFixes.reduce((m, f) => { const k = `${f.unit} → ${f.companyId} (by ${f.how})`; m[k] = (m[k] || 0) + 1; return m; }, {});
console.log(`\nAccounts with no company: ${accountFixes.length + accountLeft.length}`);
for (const [k, n] of Object.entries(byHow)) console.log(`  ${n} × ${k}`);
if (accountLeft.length) console.log(`  left empty: ${accountLeft.join(', ')}`);
console.log(`Transactions with no company: ${txnFixes.length + txnTally.conflict + txnTally.left}`);
console.log(`  ${JSON.stringify(txnTally)}`);

// Duplicate (company, systemKey) would stop the unique index. Checked with
// the fixes applied in memory.
const keyed = await accounts.find({ systemKey: { $type: 'string' } }, { projection: { systemKey: 1, companyId: 1 } }).toArray();
const seen = new Map();
const dupKeys = [];
for (const a of keyed) {
  const k = `${accountCompany.get(str(a._id))}|${a.systemKey}`;
  if (seen.has(k)) dupKeys.push(k); else seen.set(k, a._id);
}
if (dupKeys.length) { console.error(`\nDuplicate (company, systemKey): ${dupKeys.join(', ')}. Fix these first.`); process.exit(1); }
console.log('No duplicate (company, systemKey).');

// Same-name accounts inside one company (decision E: kept, reported only).
const names = new Map();
for (const a of allAccounts) {
  const k = `${accountCompany.get(str(a._id))}|${a.accountName}`;
  names.set(k, (names.get(k) || 0) + 1);
}
const dupNames = [...names].filter(([k, n]) => n > 1 && !k.startsWith('null|'));
if (dupNames.length) console.log(`Same-name accounts in one company (kept): ${dupNames.map(([k, n]) => `${k.split('|')[1]} ×${n}`).join(', ')}`);

if (!APPLY) { console.log('\nDry run: nothing written. Add --apply to write.'); await mongoose.disconnect(); process.exit(0); }

// ── Apply ───────────────────────────────────────────────────────────────────
fs.mkdirSync(BACKUP_DIR, { recursive: true });
const { EJSON } = mongoose.mongo.BSON;
for (const name of ['accounts', 'transactions']) {
  const docs = await db.collection(name).find({}).toArray();
  fs.writeFileSync(path.join(BACKUP_DIR, `${name}.json`), EJSON.stringify(docs, { relaxed: false }));
  console.log(`Backed up ${docs.length} ${name}`);
}
fs.writeFileSync(path.join(BACKUP_DIR, 'touched.json'), JSON.stringify({
  database: db.databaseName,
  accounts: accountFixes.map((f) => str(f._id)),
  transactions: txnFixes.map((f) => str(f._id)),
}, null, 2));
const SERVER_DIR = path.resolve('.').replace(/\\/g, '/');
fs.writeFileSync(path.join(BACKUP_DIR, 'undo-a1-backfill.mjs'), `// Undo the A1 books backfill: the touched records lose their company again.
// Run: node "${BACKUP_DIR}/undo-a1-backfill.mjs"
import fs from 'fs';
import { createRequire } from 'module';
const req = createRequire('${SERVER_DIR}/package.json');
const dotenv = req('dotenv');
const mongoose = req('mongoose');
dotenv.config({ path: '${SERVER_DIR}/.env' });
const t = JSON.parse(fs.readFileSync('${BACKUP_DIR}/touched.json', 'utf8'));
await mongoose.connect(process.env.MONGODB_URI.trim());
const db = mongoose.connection.db;
if (db.databaseName !== t.database) { console.error('Wrong database: ' + db.databaseName); process.exit(1); }
const ids = (a) => a.map((x) => new mongoose.Types.ObjectId(x));
const a = await db.collection('accounts').updateMany({ _id: { $in: ids(t.accounts) } }, { $set: { companyId: null } });
const x = await db.collection('transactions').updateMany({ _id: { $in: ids(t.transactions) } }, { $unset: { companyId: '' } });
console.log('accounts reset', a.modifiedCount, '| transactions reset', x.modifiedCount);
await mongoose.disconnect();
`);

const oid = (s) => new mongoose.Types.ObjectId(s);
if (accountFixes.length) {
  const r = await accounts.bulkWrite(accountFixes.map((f) => ({ updateOne: { filter: { _id: f._id, ...noCompany }, update: { $set: { companyId: oid(f.companyId) } } } })));
  console.log(`Accounts given their company: ${r.modifiedCount}`);
}
for (let i = 0; i < txnFixes.length; i += 500) {
  const r = await transactions.bulkWrite(txnFixes.slice(i, i + 500).map((f) => ({ updateOne: { filter: { _id: f._id, ...noCompany }, update: { $set: { companyId: oid(f.companyId) } } } })));
  console.log(`Transactions given their company: ${r.modifiedCount}`);
}

const { Account, Transaction } = await import('../models/Account.js');
await Account.createIndexes();
await Transaction.createIndexes();
console.log('Indexes built.');
await mongoose.disconnect();
