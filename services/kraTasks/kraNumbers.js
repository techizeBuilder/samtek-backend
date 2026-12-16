// Feature 63 (15 Dec 2026): task numbers (T-0001 … per company), handed out by a counter so two tasks given at the
// same moment never share one. Kept apart from kraTaskService / kraEscalation so neither imports the other.
import mongoose from 'mongoose';
import KraTaskCounter from '../../models/KraTaskCounter.js';

const oid = (v) => new mongoose.Types.ObjectId(String(v));
export const numberText = (n) => (n ? `T-${String(n).padStart(4, '0')}` : '');

/** n new numbers for a company, in order (one counter update). */
export async function reserveNumbers(companyId, n) {
  if (!n) return [];
  const c = await KraTaskCounter.findOneAndUpdate({ company: oid(companyId) }, { $inc: { seq: n } }, { upsert: true, new: true }).lean();
  return Array.from({ length: n }, (_, i) => c.seq - n + 1 + i);
}
