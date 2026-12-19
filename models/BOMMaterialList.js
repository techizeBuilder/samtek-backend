// Feature 78 (18 Dec 2026): a company's BOM material lists (the sections under Sub Child Parts / Child Parts in the
// Child Part BOM and the Machine BOM), set up by R&D: a name, the Inventory Item Types it offers, the order, which
// BOMs use it, on / off. One list per Item Type. The two starting lists keep a seedKey through renames (old lines with
// materialKind raw / tool belong to them). docs/client-features-2026-12/78-bom-material-lists-logic.md
import mongoose from 'mongoose';

const bomMaterialListSchema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  name: { type: String, required: true, trim: true, maxlength: 40 },
  itemTypes: [{ type: String, trim: true }],
  order: { type: Number, default: 0 },
  forChildPart: { type: Boolean, default: true },
  forMachine: { type: Boolean, default: true },
  active: { type: Boolean, default: true },
  seedKey: { type: String, enum: ['assembly', 'consumables', null], default: null },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

bomMaterialListSchema.index({ company: 1, order: 1 });
bomMaterialListSchema.index({ company: 1, seedKey: 1 }, { unique: true, partialFilterExpression: { seedKey: { $type: 'string' } } });

export default mongoose.model('BOMMaterialList', bomMaterialListSchema);
