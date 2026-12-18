// Feature 75 (18 Dec 2026): a salesperson's own Price List Format ("Save as my default"). One per person; without one
// the person starts from the company's format (models/PriceListFormat.js, the Sales Head's). The field keys are the
// same catalogs (MACHINE_FIELDS / MOTOR_FIELDS there). docs/client-features-2026-12/75-price-list-format-for-everyone-logic.md
import mongoose from 'mongoose';

const priceListMyFormatSchema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  machineFields: { type: [String], default: undefined },
  motorFields: { type: [String], default: undefined },
}, { timestamps: true });

export default mongoose.model('PriceListMyFormat', priceListMyFormatSchema);
