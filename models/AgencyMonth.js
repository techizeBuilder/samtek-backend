import mongoose from 'mongoose';

// Feature 62 (15 Dec 2026): an agency's scope for one month (services/marketing/agencies.js).
//   lines — what, how many, due by. fromLibrary: delivered = the approved library files marked with this line
//           (MarketingAsset.agencyLine); otherwise delivered is ticked by hand, with a note.
const AgencyMonthSchema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  agency:  { type: mongoose.Schema.Types.ObjectId, ref: 'MarketingAgency', required: true },
  month:   { type: String, required: true }, // YYYY-MM (India)
  lines:   [{
    what:        { type: String, required: true, trim: true },
    qty:         { type: Number, required: true, min: 1 },
    due:         { type: Date, default: null },
    fromLibrary: { type: Boolean, default: false },
    delivered:   { type: Number, default: 0 }, // hand lines only
    note:        { type: String, default: '' },
  }],
  updatedByName: { type: String, default: '' },
}, { timestamps: true });

AgencyMonthSchema.index({ agency: 1, month: 1 }, { unique: true });
AgencyMonthSchema.index({ company: 1, month: 1 });
AgencyMonthSchema.index({ company: 1, 'lines._id': 1 });

export default mongoose.model('AgencyMonth', AgencyMonthSchema);
