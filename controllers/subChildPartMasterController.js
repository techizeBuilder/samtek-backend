// Sub Child Part Master — the new, genuinely standalone leaf of the
// corrected BOM hierarchy (see server/docs/bom-hierarchy-redesign-2026-09.md).
// A Sub Child Part is exactly ONE source raw material sent through Job Work
// (confirmed with the client 2026-09-11/12 — never a multi-material BOM), so
// unlike Child Part it needs no separate BOM document of its own — its whole
// definition lives directly on the Item (productKind: 'SubChildPart',
// subChildPartDetails). Not machine-scoped, not Child-Part-scoped — created
// once, referenced by code wherever a Child Part uses it (that reference
// wiring is the next build pass, not this one).
import { DESIGN_FILE_REQUIRED } from '../config/bomRules.js'; // 24 Dec 2026
import { sizePricePerKg, sizesOfValues, setSizePrice, inheritedPrice } from '../services/fabricationPrice.js'; // feature 70
import { Item } from '../models/Inventory.js';
import { renameSubChildPartLines } from '../services/bom/lineNames.js'; // rename fix, 21 Dec 2026
import { findCodeHolder, codeTakenMessage, nextSequentialCode, exactRe, duplicateKeyMessage } from '../services/itemCodeService.js';
import { buildFabricationBomDimensions, resolveFabricationWeight, discontinuedSizeError } from '../services/fabricationDemandService.js';
import { resolveLineWeightKg } from '../utils/bomWeightCalc.js';
import { cleanProcessDefinition, validateProcessDefinition, stepsForChangeCheck, cleanUsualPeople, stampStandardEdits } from '../utils/processDefinitionValidation.js';
import { tellStandardEdits } from '../services/standards/standardService.js'; // feature 19
import { invalidateBomApproval } from '../services/productApprovalService.js';

// What a Sub Child Part is built from. The form sends every field on each save,
// so an edit is told apart by comparing this before and after (2026-11-02).
const buildShape = (item) => {
  const d = item.subChildPartDetails || {};
  // Usual hours (delivery estimate, 2026-11-18) left out: typing them isn't an edit to how it's built.
  return JSON.stringify([String(d.sourceItem || ''), Number(d.sourceQty) || 0, d.sourceUnit || '', String(d.sourceDimensionVariantId || ''), stepsForChangeCheck(cleanProcessDefinition(JSON.parse(JSON.stringify(d.processDefinition || []))))]);
};

const pad3 = (n) => String(n).padStart(3, '0');

// The same Sub Child Part twice (2026-11-16): an active one with the same name,
// ignoring upper / lower case and spaces.
const sameNameSubChildPart = (companyId, name, excludeId = null) => Item.findOne({
  companyId, productKind: 'SubChildPart', isDiscontinued: { $ne: true }, name: exactRe(name),
  ...(excludeId ? { _id: { $ne: excludeId } } : {}),
}).select('name code').lean();
const subChildPartExistsMessage = (hit) => `A Sub Child Part named "${hit.name}" already exists (code ${hit.code}). Edit that one instead.`;

// Same "does this need an Amount field instead of a bare Quantity" rule the
// BOM material picker uses (rdController.js's own itemNeedsAmount) — a
// Sub Child Part's sourceQty/sourceUnit are always the source item's own
// locked Used Unit, so this decides which weight branch applies (see
// computeSourceMetrics below).
const AMOUNT_UNIT_TYPES = ['Length Unit', 'Area Unit', 'Volume Unit'];
const itemNeedsAmount = (sourceItem) => !sourceItem.fabricationRef && AMOUNT_UNIT_TYPES.includes(sourceItem.unitType);

// Same math a BOM material line's own price/weight uses (rdController.js /
// server/utils/bomWeightCalc.js) — reused here, not reinvented, so a Sub
// Child Part's Materials Cost and Unit Weight can never drift from how the
// rest of the app prices/weighs the identical source material. Returns both
// together (not two separate calls) since the fabrication branch's own
// weight resolution already gives both for free.
export async function computeSourceMetrics(sourceItem, sourceQty, sourceUnit, sourceDimensionVariantId) {
  if (sourceItem.fabricationRef) {
    const bomDimensions = buildFabricationBomDimensions(sourceItem, sourceDimensionVariantId, sourceQty, sourceUnit);
    if (!bomDimensions) return { materialsCost: 0, unitWeightKg: 0 };
    const resolved = await resolveFabricationWeight(sourceItem, bomDimensions);
    const weightPerPieceKg = resolved?.weightPerPieceKg ?? null;
    return {
      materialsCost: weightPerPieceKg != null ? weightPerPieceKg * (sizePricePerKg(sourceItem, sourceDimensionVariantId) || 0) : 0, // feature 70: the size's ₹/kg
      unitWeightKg: weightPerPieceKg || 0,
    };
  }
  const materialsCost = (sourceItem.purchaseCost || 0) * (Number(sourceQty) || 0);
  const needsAmount = itemNeedsAmount(sourceItem);
  const weightKg = resolveLineWeightKg({
    quantity: Number(sourceQty) || 0,
    unitWeightValue: sourceItem.unitWeightValue,
    unitWeightUnit: sourceItem.unitWeightUnit,
    amountValue: needsAmount ? Number(sourceQty) || 0 : null,
    amountUnit: needsAmount ? sourceUnit : null,
  });
  return { materialsCost, unitWeightKg: weightKg || 0 };
}

// Shared by both places a Sub Child Part's build actually completes and a
// real cost becomes known — Purchase's job-work final receive
// (subChildPartJobWorkOrderController.js) and Production's in-house Submit
// to QC (subChildPartOrderMfgController.js). Whoever finishes the build
// enters ONE total for the whole order (matching what they'd actually have —
// a vendor invoice, or their own logged build cost); this divides it into
// the per-unit jobWorkCost the rest of the app already treats as a
// per-Sub-Child-Part-unit figure (childPartBOMController.js's
// subChildPartLineCostFrom), flips jobWorkCostSource to 'Actual', and — in
// the SAME step — refreshes materialsCost from the raw material's CURRENT
// price (not whatever it was when this Sub Child Part was last touched), so
// the BOM's Total Cost reflects reality regardless of which route completed
// it. No return value — mutates and saves `item` directly.
export async function captureSubChildPartActualCost(item, sourceItem, totalCost, orderQuantity) {
  const { sourceQty, sourceUnit, sourceDimensionVariantId } = item.subChildPartDetails;
  const { materialsCost } = await computeSourceMetrics(sourceItem, sourceQty, sourceUnit, sourceDimensionVariantId);
  item.subChildPartDetails.materialsCost = materialsCost;
  item.subChildPartDetails.jobWorkCost = totalCost / orderQuantity;
  item.subChildPartDetails.jobWorkCostSource = 'Actual';
  item.subChildPartDetails.jobWorkCostUpdatedAt = new Date();
  await item.save();
}

// GET /api/rd/sub-child-parts/generate-code
export const generateSubChildPartMasterCode = async (req, res) => {
  try {
    // The highest SCP number any item has + 1 (it was "count + 1", which clashed after
    // a delete, a hand-typed code or in a second company: codes are unique database-wide).
    res.json({ success: true, code: await nextSequentialCode('SCP') });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/rd/sub-child-parts — list, with the source material's name/code
// resolved for display (never duplicated onto the Sub Child Part itself).
// Pagination is opt-in (only kicks in when page/limit are actually sent) —
// mirrors qcController.js's getQCJobs exactly — so
// SubChildPartMasterInventoryTab.jsx (Store/R&D Inventory tabs, which never
// sends page/limit) keeps getting today's flat, unpaginated response
// unchanged; only BOM Management's own paginated list opts in.
export const getSubChildParts = async (req, res) => {
  try {
    const { search, includeDiscontinued, page, limit } = req.query;
    const query = { companyId: req.user.companyId, productKind: 'SubChildPart' };
    if (includeDiscontinued !== 'true') query.isDiscontinued = { $ne: true };
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } },
      ];
    }
    // unitType/fabricationRef/dimensionVariants/weightUnitPrice/purchaseCost
    // are what the create/edit form needs to rebuild its unit-aware /
    // fabrication-aware fields (see SubChildPartMasterTab.jsx's openEdit) —
    // not just for display. Every BOM_FIELD_CATALOG key too (itemType/
    // modelNumber/brand/itemCategories/sourceType/itemSourceType/metrology/
    // materialGrade/description) — the "Additional Details" panels (create/
    // edit form + each row's own expanded view) need these for ANY row.
    const populateSelect = 'name code unit unitType purchaseCost fabricationRef dimensionVariants weightUnitPrice itemType modelNumber brand itemCategories sourceType itemSourceType metrology materialGrade description';

    const isPaginated = !!(page || limit);
    if (isPaginated) {
      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.max(1, parseInt(limit, 10) || 20);
      const [items, total] = await Promise.all([
        Item.find(query)
          .select('name code image specification qty unit materialFlow minStock reorderQty isDiscontinued subChildPartDetails createdAt purchase internalManufacturing pricePending purchaseCost purchaseCostKind makeBuyHistory partSourcing approvalRedo')
          .populate('subChildPartDetails.sourceItem', populateSelect)
          .sort({ name: 1 }).skip((pageNum - 1) * limitNum).limit(limitNum).lean(),
        Item.countDocuments(query),
      ]);
      return res.json({
        success: true, data: items,
        pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
      });
    }

    const items = await Item.find(query)
      .select('name code image specification qty unit materialFlow minStock reorderQty isDiscontinued subChildPartDetails createdAt purchase internalManufacturing pricePending purchaseCost purchaseCostKind makeBuyHistory partSourcing approvalRedo')
      .populate('subChildPartDetails.sourceItem', populateSelect)
      .sort({ name: 1 }).limit(500).lean();
    res.json({ success: true, data: items });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/rd/sub-child-parts/:id
export const getSubChildPart = async (req, res) => {
  try {
    const item = await Item.findOne({ _id: req.params.id, companyId: req.user.companyId, productKind: 'SubChildPart' })
      // Every BOM_FIELD_CATALOG key too (itemType/modelNumber/brand/
      // itemCategories/sourceType/itemSourceType/metrology/materialGrade/
      // description) — the View modal's "Additional Details" panel needs
      // these for ANY row, not just whichever one the create/edit form
      // happens to have open (which separately has the full raw-items list).
      .populate('subChildPartDetails.sourceItem', 'name code unit unitType purchaseCost fabricationRef dimensionVariants weightUnitPrice itemType modelNumber brand itemCategories sourceType itemSourceType metrology materialGrade description')
      .lean();
    if (!item) return res.status(404).json({ success: false, message: 'Sub Child Part not found.' });
    res.json({ success: true, data: item });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

function validateBody(body, { requireImage }) {
  const { name, code, image, sourceItemId, sourceQty, processDefinition } = body;
  if (!name?.trim() || !code?.trim()) return 'name and code are required';
  if (requireImage && !image) return 'A Design File (image or PDF) is required.';
  // Bought from a vendor from day one (2026-10-28): no source material or
  // processes needed — they're asked for when it's switched to Made.
  if (body.makeOrBuy === 'buy') {
    if (sourceItemId && !(Number(sourceQty) > 0)) return 'sourceQty must be a positive number — how much of the source material one Sub Child Part unit consumes.';
    return null;
  }
  if (!sourceItemId) return 'A source raw material is required — a Sub Child Part is always exactly one material.';
  if (!(Number(sourceQty) > 0)) return 'sourceQty must be a positive number — how much of the source material one Sub Child Part unit consumes.';
  // Sub Child Part now picks its own QC steps too (QC multi-checkpoint
  // redesign, 2026-09-25) — no longer implicitly "always the last step".
  return validateProcessDefinition(cleanProcessDefinition(processDefinition), { requireAtLeastOne: true, requireAtLeastOneQcStep: true });
}

// Fabrication Master source material with more than one catalog dimension
// size needs a real pick — mirrors the BOM material picker's own
// FabricationVariantAmountFields, which auto-selects the sole variant when
// there's only one, but requires a choice otherwise.
function validateDimensionVariant(sourceItem, sourceDimensionVariantId, keepId = null) {
  if (!sourceItem.fabricationRef) return null;
  const discErr = discontinuedSizeError(sourceItem, sourceDimensionVariantId, keepId);
  if (discErr) return discErr;
  const variants = (sourceItem.dimensionVariants || []).filter(v => !v.isLeftover);
  if (variants.length > 1 && !sourceDimensionVariantId) {
    return 'This material has more than one catalog dimension size — pick which one this Sub Child Part is cut from.';
  }
  if (sourceDimensionVariantId && !variants.some(v => String(v._id) === String(sourceDimensionVariantId))) {
    return 'That dimension size is not on the source material\'s own catalog.';
  }
  return null;
}

// POST /api/rd/sub-child-parts
export const createSubChildPart = async (req, res) => {
  try {
    const { name, code, image, specification, sourceItemId, sourceQty, sourceUnit, sourceDimensionVariantId, processDefinition } = req.body;
    const err = validateBody(req.body, { requireImage: DESIGN_FILE_REQUIRED }); // 24 Dec 2026: config/bomRules.js
    if (err) return res.status(400).json({ success: false, message: err });

    const codeTrim = code.trim();
    // Codes are unique across the whole database, in any letter case (2026-11-16).
    const holder = await findCodeHolder(req.user.companyId, codeTrim);
    if (holder) return res.status(400).json({ success: false, message: codeTakenMessage(codeTrim, holder, 'Code') });
    const twin = await sameNameSubChildPart(req.user.companyId, name);
    if (twin) return res.status(400).json({ success: false, message: subChildPartExistsMessage(twin) });

    const bought = req.body.makeOrBuy === 'buy';
    const sourceItem = sourceItemId ? await Item.findOne({ _id: sourceItemId, companyId: req.user.companyId }).lean() : null;
    if (sourceItemId && !sourceItem) return res.status(404).json({ success: false, message: 'Source raw material not found.' });
    if (sourceItem) {
      const dimErr = validateDimensionVariant(sourceItem, sourceDimensionVariantId);
      if (dimErr) return res.status(400).json({ success: false, message: dimErr });
    }
    const { materialsCost, unitWeightKg } = sourceItem
      ? await computeSourceMetrics(sourceItem, sourceQty, sourceUnit?.trim() || sourceItem.unit || '', sourceDimensionVariantId)
      : { materialsCost: 0, unitWeightKg: 0 };

    const stampAt = new Date(); // feature 19
    const newItem = await Item.create({
      name: name.trim(), code: codeTrim, image: image || '',
      specification: specification?.trim() || '',
      productKind: 'SubChildPart', type: 'Assemblies',
      unitType: 'Count Unit', unit: 'Pieces', qty: 0,
      // Reorder is driven by this record's own jobWork flag, not the generic
      // vendor-purchase sweep — see subChildPartDetails below and
      // bom-hierarchy-redesign-2026-09.md §3. Left at the schema default
      // (false) here deliberately; the reorder routing itself is the next
      // build pass, not this one.
      // Bought from day one (2026-10-28): price pending until Accounts enters
      // an estimate.
      purchase: bought,
      partSourcing: bought ? 'buy' : 'make',
      ...(bought ? { pricePending: true, makeBuyHistory: [{ from: null, to: 'buy', at: new Date(), by: req.user._id, byName: req.user.fullName || req.user.username || '' }] } : {}),
      subChildPartDetails: {
        sourceItem: sourceItem?._id || null,
        sourceQty: sourceItem ? Number(sourceQty) : null,
        sourceUnit: sourceItem ? (sourceUnit?.trim() || sourceItem.unit || '') : '',
        materialsCost,
        unitWeightKg,
        sourceDimensionVariantId: sourceDimensionVariantId || null,
        processDefinition: stampStandardEdits(cleanProcessDefinition(processDefinition), [], stampAt), // feature 19: a new part's standards are new
        usualPeople: cleanUsualPeople(req.body.usualPeople).value ?? null, // delivery estimate (2026-11-18)
      },
      companyId: req.user.companyId, createdBy: req.user._id,
    });

    if (bought) {
      const { notifyBoughtNow } = await import('../services/makeBuyService.js');
      await notifyBoughtNow(newItem);
    }
    tellStandardEdits(req.user.companyId, newItem.name, newItem.subChildPartDetails?.processDefinition, stampAt); // feature 19
    res.status(201).json({ success: true, data: newItem });
  } catch (err) {
    const dup = duplicateKeyMessage(err);
    if (dup) return res.status(400).json({ success: false, message: dup });
    res.status(500).json({ success: false, message: err.message });
  }
};

// PUT /api/rd/sub-child-parts/:id — definition fields only (name/spec/source
// material/job work). Stock-management fields (materialFlow/minStock/
// reorderQty/isDiscontinued) go through the generic PUT /api/items/:id, same
// as Child Part's own Flow Management modal already does — no need for a
// second path to the same fields.
export const updateSubChildPart = async (req, res) => {
  try {
    const item = await Item.findOne({ _id: req.params.id, companyId: req.user.companyId, productKind: 'SubChildPart' });
    if (!item) return res.status(404).json({ success: false, message: 'Sub Child Part not found.' });
    const shapeBefore = buildShape(item);
    const nameBefore = item.name;

    const { name, image, specification, sourceItemId, sourceQty, sourceUnit, sourceDimensionVariantId, processDefinition } = req.body;
    if (name !== undefined) {
      if (!name.trim()) return res.status(400).json({ success: false, message: 'Name is required.' });
      if (name.trim().toLowerCase() !== String(item.name || '').trim().toLowerCase()) {
        const twin = await sameNameSubChildPart(req.user.companyId, name, item._id);
        if (twin) return res.status(400).json({ success: false, message: subChildPartExistsMessage(twin) });
      }
      item.name = name.trim();
    }
    if (image !== undefined) {
      if (!image && DESIGN_FILE_REQUIRED) return res.status(400).json({ success: false, message: 'A Design File (image or PDF) is required.' });
      item.image = image || ''; // 24 Dec 2026: may be cleared while the Design File is optional (config/bomRules.js)
    }
    if (specification !== undefined) item.specification = specification.trim();

    let sourceItem = null;
    if (sourceItemId !== undefined) {
      sourceItem = await Item.findOne({ _id: sourceItemId, companyId: req.user.companyId }).lean();
      if (!sourceItem) return res.status(404).json({ success: false, message: 'Source raw material not found.' });
      item.subChildPartDetails.sourceItem = sourceItem._id;
      if (sourceUnit === undefined) item.subChildPartDetails.sourceUnit = sourceItem.unit || '';
    }
    if (sourceDimensionVariantId !== undefined) {
      // Re-validate against whichever source item is now in effect — the one
      // just picked above, or the one already saved.
      const checkAgainst = sourceItem || await Item.findOne({ _id: item.subChildPartDetails.sourceItem }).lean();
      if (checkAgainst) {
        const dimErr = validateDimensionVariant(checkAgainst, sourceDimensionVariantId, item.subChildPartDetails.sourceDimensionVariantId);
        if (dimErr) return res.status(400).json({ success: false, message: dimErr });
      }
      item.subChildPartDetails.sourceDimensionVariantId = sourceDimensionVariantId || null;
    }
    if (sourceQty !== undefined) {
      if (!(Number(sourceQty) > 0)) return res.status(400).json({ success: false, message: 'sourceQty must be a positive number.' });
      item.subChildPartDetails.sourceQty = Number(sourceQty);
    }
    if (sourceUnit !== undefined) item.subChildPartDetails.sourceUnit = sourceUnit.trim();
    const stampAt = new Date(); // feature 19
    if (processDefinition !== undefined) {
      const cleaned = cleanProcessDefinition(processDefinition);
      // A bought part may have none yet — they're asked for when it's switched to Made.
      const bought = item.partSourcing === 'buy';
      const err = validateProcessDefinition(cleaned, { requireAtLeastOne: !bought, requireAtLeastOneQcStep: true });
      if (err) return res.status(400).json({ success: false, message: err });
      stampStandardEdits(cleaned, item.toObject().subChildPartDetails?.processDefinition || [], stampAt); // feature 19
      item.subChildPartDetails.processDefinition = cleaned;
    }
    // Delivery estimate (2026-11-18): usual people at once; not an edit to how it's built.
    const people = cleanUsualPeople(req.body.usualPeople);
    if (people.error) return res.status(400).json({ success: false, message: people.error });
    if (!people.skip) item.subChildPartDetails.usualPeople = people.value;

    // Recomputed on every save regardless of which fields actually changed —
    // cheap (one extra lookup at most, only when sourceItemId itself wasn't
    // already fetched above) and always correct, rather than tracking every
    // combination of touched fields that could affect it.
    const effectiveSourceItem = sourceItem || await Item.findOne({ _id: item.subChildPartDetails.sourceItem }).lean();
    if (effectiveSourceItem) {
      const { materialsCost, unitWeightKg } = await computeSourceMetrics(
        effectiveSourceItem,
        item.subChildPartDetails.sourceQty,
        item.subChildPartDetails.sourceUnit,
        item.subChildPartDetails.sourceDimensionVariantId
      );
      item.subChildPartDetails.materialsCost = materialsCost;
      item.subChildPartDetails.unitWeightKg = unitWeightKg;
    }

    await item.save();
    // Rename fix (21 Dec 2026): the Child Part BOM lines' copy of the name follows.
    if (item.name !== nameBefore) await renameSubChildPartLines(req.user.companyId, item._id, item.name);
    if (processDefinition !== undefined) tellStandardEdits(req.user.companyId, item.name, item.subChildPartDetails?.processDefinition, stampAt); // feature 19
    if (buildShape(item) !== shapeBefore) await invalidateBomApproval(item._id, req.user.companyId, { byName: req.user.fullName || req.user.username || '', what: 'source material or steps changed' });
    // Slice 4 (2026-10-24): its cost may have changed — climb it to every
    // Child Part / Machine using it (never fails the save).
    const { onSubChildPartChanged } = await import('../services/priceCascadeService.js');
    await onSubChildPartChanged(item._id, req.user.companyId);
    res.json({ success: true, data: item });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
