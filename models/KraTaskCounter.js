import mongoose from 'mongoose';

// Feature 63 (15 Dec 2026): the last task number handed out, per company (T-0001, T-0002 …). Numbers are reserved by
// $inc, so two tasks given at the same moment never get the same one. services/kraTasks/kraEscalation.js
const KraTaskCounterSchema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, unique: true },
  seq: { type: Number, default: 0 },
});

export default mongoose.models.KraTaskCounter || mongoose.model('KraTaskCounter', KraTaskCounterSchema);
