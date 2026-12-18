// Feature 76 (18 Dec 2026): the quotation as last downloaded / sent for a lead, so "Update Quotation" fills it back on
// any computer, for anyone who may open the lead. One per lead, replaced on each save.
// A separate collection on purpose: the Lead document and the Leads list don't carry it (the Leads page stays as fast).
// The sent PDFs themselves are in LeadQuotationHistory (unchanged).
// docs/client-features-2026-12/76-quotation-saved-on-server-logic.md
import mongoose from 'mongoose';

const quotationDraftSchema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: true, unique: true },
  // { selectedItems, quotationType, selectedTerms, selectedNotes, additionalCharges, customHeading } — as the page keeps them.
  state: { type: mongoose.Schema.Types.Mixed, default: {} },
  savedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true, minimize: false });

export default mongoose.model('QuotationDraft', quotationDraftSchema);
