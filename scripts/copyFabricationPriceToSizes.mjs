// Feature 70 decision C (16 Dec 2026): copy a fabrication item's old one ₹/kg into each of its sizes that has no price
// of its own, marked priceSource 'ItemCopy' ("Manual (from the item's old price)"). Once, at the deploy.
// docs/client-features-2026-12/70-fabrication-price-per-size-logic.md
//   node scripts/copyFabricationPriceToSizes.mjs --db dev|prod            → dry run: says what it would do
//   node scripts/copyFabricationPriceToSizes.mjs --db dev|prod --yes      → copies
//   node scripts/copyFabricationPriceToSizes.mjs --db dev|prod --undo --yes → removes ONLY the ItemCopy prices
// --db prod uses Production_DB. A size with a price of its own (a purchase or a hand edit) is never touched.
// --company <id> limits it to one company (optional; the tests use it).
import 'dotenv/config';
import mongoose from 'mongoose';

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const DB = opt('--db') || 'dev', YES = args.includes('--yes'), UNDO = args.includes('--undo'), COMPANY = opt('--company');
const uri = DB === 'prod' ? process.env.Production_DB : process.env.MONGODB_URI;
if (!uri) { console.log(`No connection for --db ${DB}`); process.exit(1); }
await mongoose.connect(uri);
const items = mongoose.connection.db.collection('items');
console.log(`DB: ${mongoose.connection.db.databaseName} (--db ${DB}) · ${UNDO ? 'UNDO' : 'COPY'} · ${YES ? 'WRITING' : 'dry run'}`);

const only = COMPANY ? (mongoose.isValidObjectId(COMPANY) ? { companyId: new mongoose.Types.ObjectId(COMPANY) } : (console.log('Bad --company'), process.exit(1))) : {};
const list = await items.find({ fabricationRef: { $ne: null }, 'dimensionVariants.0': { $exists: true }, ...only })
  .project({ code: 1, name: 1, companyId: 1, weightUnitPrice: 1, dimensionVariants: 1 }).toArray();
let itemsTouched = 0, sizesTouched = 0;
for (const it of list) {
  const sizes = it.dimensionVariants || [];
  let n = 0;
  const next = sizes.map((v) => {
    if (UNDO) {
      if (v.priceSource !== 'ItemCopy') return v;
      n++; return { ...v, weightUnitPrice: null, priceSource: '', priceAt: null, priceRef: '', priceByName: '' };
    }
    if (!(it.weightUnitPrice > 0) || Number(v.weightUnitPrice) > 0) return v;
    n++; return { ...v, weightUnitPrice: it.weightUnitPrice, priceSource: 'ItemCopy', priceAt: new Date(), priceRef: '', priceByName: 'From the item\'s old price' };
  });
  if (!n) continue;
  itemsTouched++; sizesTouched += n;
  console.log(`  ${it.code} "${it.name}" · ${UNDO ? 'clear' : `₹${it.weightUnitPrice}/kg →`} ${n} of ${sizes.length} sizes`);
  if (YES) await items.updateOne({ _id: it._id }, { $set: { dimensionVariants: next } });
}
console.log(`${itemsTouched} items, ${sizesTouched} sizes ${YES ? (UNDO ? 'cleared' : 'copied') : `would be ${UNDO ? 'cleared' : 'copied'} (add --yes)`}.`);
await mongoose.disconnect();
