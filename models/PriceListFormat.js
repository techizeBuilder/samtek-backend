// Feature 73 (17 Dec 2026): which product fields the Price List quotation shows — one choice per company, like
// BOM Format (models/RDBOMFieldConfig.js). docs/client-features-2026-12/73-quotation-price-list-motor-logic.md
// The list itself is drawn by client/src/lib/priceListTable.js (a value shared by every product is shown once above the
// table, a differing one as a column). HSN starts off (a tax code, not a buying detail); Accessories aren't offered
// (the user, 17 Dec: not in the client's old CRM).
import mongoose from 'mongoose';

export const MACHINE_FIELDS = [
  { key: 'productionRate', label: 'Production' },
  { key: 'size', label: 'Product Size' },
  { key: 'metrology', label: 'Metallurgy' },
  { key: 'materialGrade', label: 'Material Grade' },
  { key: 'brand', label: 'Brand' },
  { key: 'modelNumber', label: 'Model Number' },
  { key: 'power', label: 'Power' },
  { key: 'specifications', label: 'Specifications' },
  { key: 'applications', label: 'Applications' },
  { key: 'hsn', label: 'HSN Code' },
];
export const MOTOR_FIELDS = [
  { key: 'hp', label: 'HP' },
  { key: 'kwh', label: 'KW' },
  { key: 'rpm', label: 'RPM' },
  { key: 'pole', label: 'Pole' },
  { key: 'phase', label: 'Phase' },
  { key: 'motorType', label: 'Type' },
  { key: 'version', label: 'Version' },
  { key: 'brand', label: 'Brand' },
  { key: 'modelNumber', label: 'Model Number' },
  { key: 'hsn', label: 'HSN Code' },
];
export const DEFAULT_MACHINE_FIELDS = MACHINE_FIELDS.map((f) => f.key).filter((k) => k !== 'hsn');
export const DEFAULT_MOTOR_FIELDS = MOTOR_FIELDS.map((f) => f.key).filter((k) => k !== 'hsn');

const priceListFormatSchema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, unique: true },
  machineFields: { type: [String], default: DEFAULT_MACHINE_FIELDS },
  motorFields: { type: [String], default: DEFAULT_MOTOR_FIELDS },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

export default mongoose.model('PriceListFormat', priceListFormatSchema);
