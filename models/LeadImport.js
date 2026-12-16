// Feature 65 (15 Dec 2026): one lead import from Excel / CSV — who, when, the file, the source, how it went.
// docs/client-features-2026-12/65-lead-import-plan.md. Its leads carry its id (Lead.leadImport). No undo (decision N).
import mongoose from 'mongoose';

export const IMPORT_STATUSES = ['Running', 'Done', 'Stopped'];

const leadImportSchema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  byName: { type: String, default: '' },
  byRole: { type: String, default: '' },
  fileName: { type: String, default: '' },
  source: { type: String, required: true },
  note: { type: String, default: '' },
  status: { type: String, enum: IMPORT_STATUSES, default: 'Running' },
  rows: { type: Number, default: 0 }, // data rows in the file
  toMake: { type: Number, default: 0 }, // the good rows the check found
  made: { type: Number, default: 0 },
  done: { type: Number, default: 0 }, // good rows handled so far (made or failed at saving)
  repeat: { type: Number, default: 0 }, // made leads linked to an earlier lead of the same buyer
  unassigned: { type: Number, default: 0 },
  lastRow: { type: Number, default: 0 }, // the Excel row of the last good row handled (a stopped import goes on after it)
  skipped: { type: [new mongoose.Schema({ row: Number, reason: String }, { _id: false })], default: [] },
  finishedAt: { type: Date, default: null },
}, { timestamps: true });

leadImportSchema.index({ company: 1, createdAt: -1 });
// One running import per company, held by the database (two clicks at once can't both start one).
leadImportSchema.index({ company: 1 }, { unique: true, partialFilterExpression: { status: 'Running' }, name: 'one_running_per_company' });

export default mongoose.models.LeadImport || mongoose.model('LeadImport', leadImportSchema);
