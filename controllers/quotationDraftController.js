// Feature 76 (18 Dec 2026): the quotation saved on the server, so "Update Quotation" fills it back on any computer.
// GET / PUT /api/leads/:id/quotation-draft. Who may: the lead routes' router.param('id', ownLeadParam) — the lead's
// company, and for a salesperson their own / observed leads (as for the lead itself).
// Kept apart from the Lead (models/QuotationDraft.js), so the Leads page reads nothing more.
// docs/client-features-2026-12/76-quotation-saved-on-server-logic.md
import mongoose from 'mongoose';
import Lead from '../models/Lead.js';
import QuotationDraft from '../models/QuotationDraft.js';

const KEYS = ['selectedItems', 'quotationType', 'selectedTerms', 'selectedNotes', 'additionalCharges', 'customHeading'];
const ARRAYS = ['selectedItems', 'selectedTerms', 'selectedNotes', 'additionalCharges'];
export const MAX_DRAFT_BYTES = 2 * 1024 * 1024;

export const getQuotationDraft = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: 'Lead not found' });
    const doc = await QuotationDraft.findOne({ lead: req.params.id }).populate('savedBy', 'fullName').lean();
    if (!doc) return res.json({ success: true, data: null });
    res.json({ success: true, data: { state: doc.state || {}, savedAt: doc.updatedAt, savedBy: doc.savedBy?.fullName || '' } });
  } catch (err) {
    console.error('[quotation-draft]', err.message);
    res.status(500).json({ success: false, message: 'Could not load the saved quotation.' });
  }
};

export const saveQuotationDraft = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: 'Lead not found' });
    const lead = await Lead.findById(req.params.id).select('companyId').lean();
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });
    const body = req.body || {};
    const state = {};
    for (const k of KEYS) {
      if (body[k] === undefined) continue;
      if (ARRAYS.includes(k) && !Array.isArray(body[k])) return res.status(400).json({ success: false, message: `${k} must be a list.` });
      if ((k === 'quotationType' || k === 'customHeading') && typeof body[k] !== 'string') return res.status(400).json({ success: false, message: `${k} must be text.` });
      state[k] = body[k];
    }
    if (!Array.isArray(state.selectedItems) || state.selectedItems.length === 0) {
      return res.status(400).json({ success: false, message: 'Nothing to save: the quotation has no products.' });
    }
    if (Buffer.byteLength(JSON.stringify(state)) > MAX_DRAFT_BYTES) {
      return res.status(413).json({ success: false, message: 'The quotation is too large to save.' });
    }
    await QuotationDraft.updateOne(
      { lead: lead._id },
      { $set: { company: lead.companyId, state, savedBy: req.user._id } },
      { upsert: true },
    );
    res.json({ success: true, message: 'Quotation saved.' });
  } catch (err) {
    console.error('[quotation-draft]', err.message);
    res.status(500).json({ success: false, message: 'Could not save the quotation.' });
  }
};
