// Feature 71 (17 Dec 2026): a person's bank, PAN and Aadhaar details (decision C).
// docs/client-features-2026-12/71-employee-details-logic.md
// Kept apart from User on purpose: many screens read and return people, and none of them may carry these.
// Read only through services/people/employeePrivate.js: the person, HR, the Company Admin (and the Super Admin);
// never their Manager. `changes` says who changed which fields and when, never the values.
import mongoose from 'mongoose';

const employeePrivateSchema = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  bankName: { type: String, trim: true, default: '' },
  accountNumber: { type: String, trim: true, default: '' },
  ifsc: { type: String, trim: true, default: '' },
  pan: { type: String, trim: true, default: '' },
  aadhaar: { type: String, trim: true, default: '' },
  // Feature 79 (19 Dec 2026): things HR records about the person, e.g. a company bank account or mobile given to them.
  // Same readers as the bank details (the person, HR, the Company Admin). docs/client-features-2026-12/79-…-logic.md
  otherDetails: {
    type: [{ _id: false, what: { type: String, trim: true }, details: { type: String, trim: true, default: '' }, givenOn: { type: String, default: '' } }],
    default: [],
  },
  changes: {
    // batch: set by the response-sheet import (feature 71 slice 3), so its undo removes its own lines.
    type: [{ _id: false, at: Date, by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, byName: String, fields: [String], batch: String }],
    default: [],
  },
}, { timestamps: true });

// The duplicate warning (decision H): someone else in the company with the same PAN / Aadhaar.
employeePrivateSchema.index({ companyId: 1, pan: 1 }, { partialFilterExpression: { pan: { $gt: '' } } });
employeePrivateSchema.index({ companyId: 1, aadhaar: 1 }, { partialFilterExpression: { aadhaar: { $gt: '' } } });

export default mongoose.model('EmployeePrivate', employeePrivateSchema);
