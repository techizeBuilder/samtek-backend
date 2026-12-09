// Feature 47 slice 4 (9 Dec 2026): monthly targets (decision D). The company's five figures are set by the Company
// Admin; per salesperson (orders won, billed) by the Sales Head. Null = not set. One document per company per month.
// Shown against the month on the Sales Funnel dashboard (services/salesFunnel/dashboard.js).
import mongoose from 'mongoose';

const num = { type: Number, default: null, min: 0 };
const salesTargetSchema = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  month: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
  company: { leads: num, qualified: num, ordersWon: num, billed: num, collected: num },
  people: [{ _id: false, person: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, name: String, ordersWon: num, billed: num }],
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedByName: String,
}, { timestamps: true });

salesTargetSchema.index({ companyId: 1, month: 1 }, { unique: true });

export default mongoose.model('SalesTarget', salesTargetSchema);
