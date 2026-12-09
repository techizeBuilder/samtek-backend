// Feature 44 (decision G, 5 Dec 2026): completed production orders recorded no completion date (only their steps did).
// From now on the model's save hook sets it; this fills the orders completed before, with their LAST step's
// completedAt (main + extra units), else the order's updatedAt. Production had 0 production orders (5 Dec), so it's
// for dev. Writes a backup (id + the value before) and leaves an undo:
//   node scripts/backfillProductionOrderCompletedAt.mjs <backupDir>          (fill)
//   node scripts/backfillProductionOrderCompletedAt.mjs <backupDir> --undo   (put the old values back)
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';

const dir = process.argv[2];
const UNDO = process.argv.includes('--undo');
if (!dir) { console.log('Usage: node scripts/backfillProductionOrderCompletedAt.mjs <backupDir> [--undo]'); process.exit(1); }
await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;
const orders = db.collection('productionorders');
console.log('db:', db.databaseName);
const file = path.join(dir, 'before.json');

if (UNDO) {
  const before = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const b of before) await orders.updateOne({ _id: new mongoose.Types.ObjectId(b._id) }, { $set: { completedAt: b.completedAt ? new Date(b.completedAt) : null } });
  console.log(`Undone: ${before.length} order(s) put back.`);
} else {
  const todo = await orders.find({ status: 'Completed', $or: [{ completedAt: null }, { completedAt: { $exists: false } }] })
    .project({ orderId: 1, completedAt: 1, updatedAt: 1, 'processes.completedAt': 1, 'extraUnits.processes.completedAt': 1 }).toArray();
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(todo.map((o) => ({ _id: String(o._id), orderId: o.orderId, completedAt: o.completedAt ?? null })), null, 1));
  let fromSteps = 0, fromUpdated = 0;
  for (const o of todo) {
    const dates = [...(o.processes || []), ...(o.extraUnits || []).flatMap((u) => u.processes || [])]
      .map((p) => p.completedAt).filter(Boolean).map((d) => new Date(d));
    const last = dates.length ? new Date(Math.max(...dates)) : null;
    if (last) fromSteps++; else fromUpdated++;
    await orders.updateOne({ _id: o._id }, { $set: { completedAt: last || o.updatedAt || new Date() } });
  }
  console.log(`Filled ${todo.length} order(s): ${fromSteps} from their last step, ${fromUpdated} from updatedAt. Backup: ${file}`);
}
await mongoose.disconnect();
