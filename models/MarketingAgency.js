import mongoose from 'mongoose';

// Feature 62 (15 Dec 2026): an agency Marketing works with (services/marketing/agencies.js). The agency has no login
// (the client, 9 Dec): its jobs stay KRA tasks of the Samtek person handling it.
//   given — what was handed to it (page roles, ad-account access, logins …) and when it was taken back; the agency is
//           marked Exited only when all is back, or with a written reason.
export const AGENCY_SERVICES = ['Ads', 'SEO', 'Social media', 'Website', 'Content', 'Other'];

const personAt = { at: Date, by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, byName: String };

const MarketingAgencySchema = new mongoose.Schema({
  company:     { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  name:        { type: String, required: true, trim: true },
  contact:     { type: String, default: '', trim: true },
  phone:       { type: String, default: '', trim: true },
  email:       { type: String, default: '', trim: true },
  services:    [{ type: String, enum: AGENCY_SERVICES }],
  startDate:   { type: Date, default: null },
  monthlyFee:  { type: Number, default: 0 },
  handledBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  status:      { type: String, enum: ['Active', 'Exited'], default: 'Active' },
  exited:      { type: new mongoose.Schema({ ...personAt, reason: String }, { _id: false }), default: null },
  given:       [{ item: { type: String, required: true }, given: personAt, back: { type: new mongoose.Schema(personAt, { _id: false }), default: null } }],
  createdBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

MarketingAgencySchema.index({ company: 1, status: 1, name: 1 });
MarketingAgencySchema.index({ company: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

export default mongoose.model('MarketingAgency', MarketingAgencySchema);
