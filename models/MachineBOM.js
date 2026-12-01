import mongoose from 'mongoose';
import { MaterialLineSchema } from './ChildPartBOM.js';
import { ProcessCategorySchema } from './ProcessDefinitionSchema.js';

// One line per Child Part this Machine is assembled from (see
// server/docs/bom-hierarchy-redesign-2026-09.md §5, §9) — a real reference
// (ObjectId + qty), mirroring exactly how ChildPartBOM.subChildParts[]
// references a Sub Child Part. code/name are a display-name snapshot;
// unitCost/unitWeightKg are copied from the referenced Child Part's own
// ChildPartBOM total cost/weight at add/update time AND re-derived on every
// GET (see machineBOMController.js's getMachineBOM, reusing
// childPartBOMController.js's exported refreshAndComputeChildPart).
const ChildPartLineSchema = new mongoose.Schema({
  childPart: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
  code: { type: String, required: true, trim: true },
  name: { type: String, required: true, trim: true },
  quantity: { type: Number, required: true, min: 0 },
  unitCost: { type: Number, default: 0 },
  totalPrice: { type: Number, default: 0 },
  unitWeightKg: { type: Number, default: 0 },
  totalWeightKg: { type: Number, default: 0 },
  isDiscontinued: { type: Boolean, default: false },
  // Make or buy (2026-10-28): see ChildPartBOM.js's Sub Child Part line.
  bought: { type: Boolean, default: false },
  pricePending: { type: Boolean, default: false },
}, { timestamps: true });

// A Machine's own new-flow BOM (see server/docs/bom-hierarchy-redesign-2026-09.md
// §5, §9) — references Child Parts instead of a flat tagged material list,
// plus its own extra Materials/Tools (paint, wiring, generic hardware not
// tied to any one Child Part). Deliberately parallel to, not a replacement
// for, the OLD per-machine RDBOM flow — see machineBOMController.js's own
// top comment for how the two coexist. One document per Machine/Motor Item.
const MachineBOMSchema = new mongoose.Schema({
  machine: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
  variant: { type: String, default: 'Standard' },
  version: { type: String, default: 'v1.0' },
  isLocked: { type: Boolean, default: false },
  lockedAt: { type: String, default: null },
  // Unlock BOM (27 Nov 2026, the user): the R&D Head can unlock a locked BOM directly, with a reason.
  // (An approved Change Request still unlocks it too.) R&D locks it again with Lock BOM.
  unlockHistory: {
    type: [{ at: Date, by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, byName: String, reason: String }],
    default: [],
  },
  childParts: { type: [ChildPartLineSchema], default: [] },
  // Machine's own extra Materials/Tools — same MaterialLineSchema
  // ChildPartBOM's own materials[] uses (imported, not re-copied a third
  // time), split by materialKind exactly like every other BOM level.
  materials: { type: [MaterialLineSchema], default: [] },
  // Category -> Internal Process pipeline for this Machine (see
  // ProcessDefinitionSchema.js) — an OutSource internal process's
  // materialRefs points at entries in materials[] above.
  processDefinition: { type: [ProcessCategorySchema], default: [] },
  // Delivery estimate (2026-11-18, decision M): R&D's usual number of people working on
  // this part at once, used until crew history exists. null = not typed.
  usualPeople: { type: Number, default: null, min: 1 },
  // Assembly labor / one-off build cost — same manual-estimate shape as the
  // OLD RDBOM's own Production Cost card. productionCostSource stays
  // 'Manual' in this pass — no Production-side write path to this new model
  // yet (confirmed out of scope; see docs/bom-hierarchy-redesign-2026-09.md).
  productionCost: { type: Number, default: null, min: 0 },
  productionExpense: { type: Number, default: null, min: 0 },
  productionCostSource: { type: String, enum: ['Manual', 'Actual'], default: 'Manual' },
  productionCostUpdatedAt: { type: Date, default: null },
  // Outsource v2 slice 4 (2026-10-24): the outsourced (job work) cost of one
  // build, read from the Outsource Orders at the true last step (never typed).
  jobWorkCost: { type: Number, default: null, min: 0 },
  jobWorkCostSource: { type: String, enum: ['Manual', 'Actual'], default: 'Manual' },
  jobWorkCostUpdatedAt: { type: Date, default: null },
  // Still waiting for a per minute / per hour time on these Outsource Orders.
  jobWorkWaitingFor: { type: [String], default: [] },
  // Stage 6 (2026-11-12): productionCost above is now LABOUR (crew hours ×
  // rate), worked out from the build in costFrom. People it counted ₹0 for
  // (no salary entered) — the price is provisional until HR enters it.
  labourMissing: { type: [String], default: [] },
  // The build that last set the actual cost ("the latest build wins").
  costFrom: {
    orderId: { type: String, default: null },
    unitIndex: { type: Number, default: null },
    finishedAt: { type: Date, default: null },
    // Its job work still waits for a per minute / per hour time (2026-10-27:
    // a newer build still waiting doesn't replace a complete cost).
    waiting: { type: Boolean, default: false },
  },
  company:{ type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

MachineBOMSchema.index({ company: 1, machine: 1 }, { unique: true });

export default mongoose.model('MachineBOM', MachineBOMSchema);
