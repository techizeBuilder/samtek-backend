// Feature 47 slice 1 (8 Dec 2026): split the old leads' Status into a result + lost reason, once.
// docs/client-features-2026-12/47-marketing-slice1-lead-discipline-logic.md part 7.
//   node scripts/splitLeadResults.mjs --company <id> [--db dev|prod] [--dry-run] [--yes]
//   node scripts/splitLeadResults.mjs --undo <batch> --company <id> [--db dev|prod] [--yes]
// Only leads with no result yet. A reject reason → Lost + that reason; Won → Won; anything else → Open (its label kept).
// Nothing is deleted; every lead it touches carries resultBatch, and the undo removes exactly those fields again.
// Production (--db prod) writes only with --yes, and ONLY after the client has said yes.
import 'dotenv/config';
import mongoose from 'mongoose';
import { rejectReasons } from '../services/leads/leadDiscipline.js';

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i > -1 ? args[i + 1] : null; };
const has = (k) => args.includes(k);
const DB = opt('--db') || 'dev';
const COMPANY = opt('--company');
const UNDO = opt('--undo');
const DRY = has('--dry-run');
const YES = has('--yes');

if (!COMPANY || !mongoose.isValidObjectId(COMPANY)) { console.error('Give --company <id>.'); process.exit(1); }
if (DB === 'prod' && !DRY && !YES) { console.error('Production: add --yes (and only with the client\'s yes).'); process.exit(1); }

await mongoose.connect(DB === 'prod' ? process.env.Production_DB : process.env.MONGODB_URI);
const leads = mongoose.connection.db.collection('leads');
const cid = new mongoose.Types.ObjectId(COMPANY);

if (UNDO) {
  const n = await leads.countDocuments({ companyId: cid, resultBatch: UNDO });
  console.log(`Undo ${UNDO}: ${n} lead(s)${DRY ? ' (dry run, nothing changed)' : ''}`);
  if (!DRY) {
    const r = await leads.updateMany({ companyId: cid, resultBatch: UNDO }, { $unset: { result: '', lostReason: '', resultAt: '', resultBatch: '' } });
    console.log(`Put back: ${r.modifiedCount}`);
  }
} else {
  const reasons = await rejectReasons(cid);
  const none = { companyId: cid, result: { $exists: false } };
  const [lost, won, open] = await Promise.all([
    leads.countDocuments({ ...none, status: { $in: reasons } }),
    leads.countDocuments({ ...none, status: 'Won' }),
    leads.countDocuments({ ...none, status: { $nin: [...reasons, 'Won'] } }),
  ]);
  const byReason = await leads.aggregate([{ $match: { ...none, status: { $in: reasons } } }, { $group: { _id: '$status', n: { $sum: 1 } } }, { $sort: { n: -1 } }]).toArray();
  console.log(`Leads with no result yet: Lost ${lost}, Won ${won}, Open ${open}`);
  for (const r of byReason) console.log(`  Lost: ${r._id} ${r.n}`);
  if (!DRY) {
    const batch = `split-${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}`;
    const now = new Date();
    // Lost: the reason is the old status (status itself stays, so older screens still read it).
    const a = await leads.updateMany({ ...none, status: { $in: reasons } }, [{ $set: { result: 'Lost', lostReason: '$status', resultAt: now, resultBatch: batch } }]);
    const b = await leads.updateMany({ ...none, status: 'Won' }, { $set: { result: 'Won', resultAt: now, resultBatch: batch } });
    const c = await leads.updateMany({ ...none, status: { $nin: [...reasons, 'Won'] } }, { $set: { result: 'Open', resultAt: now, resultBatch: batch } });
    console.log(`Done, batch ${batch}: Lost ${a.modifiedCount}, Won ${b.modifiedCount}, Open ${c.modifiedCount}. Undo: --undo ${batch}`);
  } else console.log('Dry run: nothing changed.');
}
await mongoose.disconnect();
