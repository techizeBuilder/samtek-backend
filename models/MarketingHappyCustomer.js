import mongoose from 'mongoose';

// Feature 60 slice 4 (15 Dec 2026): a happy customer Marketing has acted on (services/marketing/happyCustomers.js).
// The customers themselves are read live from their source: an installation the customer rated 4–5 stars
// (DispatchOrder.feedback) or a complaint they closed as satisfied (ServiceTicket.closure). No record = "To ask".
//   status — Asked / Got it (a Testimonial linked, the customer agreed) / Said no
const MarketingHappyCustomerSchema = new mongoose.Schema({
  company:  { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  source:   { type: String, enum: ['installation', 'complaint'], required: true },
  sourceId: { type: mongoose.Schema.Types.ObjectId, required: true },
  status:   { type: String, enum: ['Asked', 'Got it', 'Said no'], required: true },
  note:     { type: String, default: '' },
  by:       { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  byName:   { type: String, default: '' },
  at:       { type: Date },
  asset:    { type: mongoose.Schema.Types.ObjectId, ref: 'MarketingAsset', default: null },
}, { timestamps: true });

MarketingHappyCustomerSchema.index({ company: 1, source: 1, sourceId: 1 }, { unique: true });
MarketingHappyCustomerSchema.index({ company: 1, status: 1 });

export default mongoose.model('MarketingHappyCustomer', MarketingHappyCustomerSchema);
