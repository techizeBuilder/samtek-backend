import express from 'express';
import { validIds } from '../middleware/validIds.js'; // security row 13 R1 (7 Dec 2026): bad ids → 400, after the permission check
import { authenticateToken } from '../middleware/auth.js';
import { checkPermission, checkAnyPermission, userHasPermission } from '../middleware/permissions.js';
import { createMotor, updateMotor } from '../controllers/motorMasterController.js'; // Motor Master's own saves (22 Nov 2026)
import { uploadItemImage } from '../controllers/inventoryController.js';
import { itemUpload } from '../middleware/itemUpload.js';
import { rdDocumentUpload } from '../middleware/rdDocumentUpload.js';
import {
  getMachines, createMachine, updateMachine, getMachineMaterialGrades, getFreeProductCode,
  discontinueMachine, reactivateMachine,
  getBOMCostByMachineCode,
  getPrototypes, createPrototype, updatePrototype,
  getChangeRequests, createChangeRequest, resolveChangeRequest,
  getToolProcesses, addTool, removeTool, discontinueTool, reactivateTool, addProcess, removeProcess,
  getQualityParams, addQualityParam, deleteQualityParam, addQCItem, deleteQCItem,
  getDocuments, createDocument, deleteDocument,
  getDropdownOptions,
  addDropdownOption,
  updateDropdownOption,
  deleteDropdownOption,
  getCustomFieldTemplates,
  saveCustomFieldTemplate,
  deleteCustomFieldTemplate,
  getPlants,
  createPlant,
  updatePlant,
  setPlantStatus,
} from '../controllers/rdController.js';
import {
  getApprovalItems, getApprovalItemDetail,
  updateItemDesignStatus, updateItemBomApproval, updateItemQcApproval, updateItemReleaseStatus,
} from '../controllers/productApprovalController.js';
import {
  getRDExpenseCategories,
  createRDExpense,
  getRDExpenses,
  getRDExpenseSummary,
  updateRDExpense,
  deleteRDExpense,
} from '../controllers/rdExpenseController.js';
import {
  generateSubChildPartMasterCode,
  getSubChildParts,
  getSubChildPart,
  createSubChildPart,
  updateSubChildPart as updateSubChildPartMaster,
} from '../controllers/subChildPartMasterController.js';
import { switchPartMakeBuy } from '../controllers/makeBuyController.js';
import {
  getSubChildPartSheetPlan,
  saveSubChildPartSheetPlan,
} from '../controllers/subChildPartSheetPlanController.js';
import {
  generateChildPartMasterCode,
  getChildPartMasters,
  getChildPartMaster,
  createChildPartMaster,
  updateChildPartMaster,
  addChildPartMasterSubChildPart,
  updateChildPartMasterSubChildPart,
  deleteChildPartMasterSubChildPart,
  discontinueChildPartMasterSubChildPart,
  reactivateChildPartMasterSubChildPart,
  addChildPartMasterMaterial,
  updateChildPartMasterMaterial,
  deleteChildPartMasterMaterial,
  discontinueChildPartMasterMaterial,
  reactivateChildPartMasterMaterial,
  updateChildPartMasterProductionCost,
  updateChildPartMasterProcessDefinition,
  searchSubChildPartInventory,
  uploadChildPartFile,
} from '../controllers/childPartBOMController.js';
import {
  getMachineBOM,
  createMachineBOM,
  addMachineBOMChildPart,
  updateMachineBOMChildPart,
  deleteMachineBOMChildPart,
  discontinueMachineBOMChildPart,
  reactivateMachineBOMChildPart,
  addMachineBOMMaterial,
  updateMachineBOMMaterial,
  deleteMachineBOMMaterial,
  discontinueMachineBOMMaterial,
  reactivateMachineBOMMaterial,
  updateMachineBOMProductionCost,
  updateMachineBOMProcessDefinition,
  downloadMachineBOMPdf,
  lockMachineBOM,
  unlockMachineBOM,
} from '../controllers/machineBOMController.js';
import {
  getProcessCategoryOptions,
  addProcessCategoryOption,
  updateProcessCategoryOption,
  deleteProcessCategoryOption,
  addInternalProcessOption,
  renameInternalProcessOption,
  deleteInternalProcessOption,
} from '../controllers/processCategoryOptionController.js';
import {
  getBOMFieldConfig,
  saveBOMFieldConfig,
} from '../controllers/rdBOMFieldConfigController.js';
import { getBOMMaterialLists, saveBOMMaterialLists } from '../controllers/bomMaterialListController.js'; // feature 78
import {
  getMasterChecklist,
  addMasterChecklistItem,
  updateMasterChecklistItem,
  deleteMasterChecklistItem,
  reorderMasterChecklist,
  getItemChecklist,
  saveItemChecklist,
  getProductQCParts,
  getChildPartQCList,
  getChildPartQCReference,
  getSubChildPartQCReference,
  getItemQcSteps,
  getItemStepChecklist,
  saveItemStepChecklist,
  deleteItemStepChecklist,
} from '../controllers/qcChecklistController.js';

const router = express.Router();
router.use(authenticateToken);

// ── Permission gates (module: 'rnd') ────────────────────────────────────────
// Feature keys verified against MODULES['rnd'].features in
// Samtek-Frontend/client/src/lib/roleModulesConfig.js: dashboard, inventory,
// approveRequests, productMaster, motorMaster, plantMaster, designApproval,
// bomManagement, toolProcess, prototype, changeManagement, qcInventory,
// qcProductMaster, qcMotorMaster, documentation, expenses, lms.
//
// 'qualityParameters' (below) was the old single Quality Parameters page's
// feature key — removed from MODULES/the sidebar (2026-08-31, see
// server/docs/qc-module-restructure-client-request.md: replaced with
// InventoryQC / ProductMasterQC / MotorMasterQC placeholder pages, built out
// one at a time). Left wired up here deliberately: the /quality-params
// routes/data are untouched and still live, just unreached by any current
// UI page — no new role gets this key granted by default anymore, but any
// existing permission doc that already has it keeps working.
const expensesView = checkPermission('rnd', 'expenses', 'view');
const expensesAdd = checkPermission('rnd', 'expenses', 'add');
const expensesEdit = checkPermission('rnd', 'expenses', 'edit');
const expensesDelete = checkPermission('rnd', 'expenses', 'delete');

const productMasterView = checkPermission('rnd', 'productMaster', 'view');
const productMasterAdd = checkPermission('rnd', 'productMaster', 'add');
const productMasterEdit = checkPermission('rnd', 'productMaster', 'edit');
const productMasterDelete = checkPermission('rnd', 'productMaster', 'delete');

// The /approval/* routes below are the design/BOM/QC/release governance
// workflow, used exclusively by the consolidated Approval page, so they're
// gated under designApproval rather than productMaster.
const designApprovalView = checkPermission('rnd', 'designApproval', 'view');
const designApprovalEdit = checkPermission('rnd', 'designApproval', 'edit');

const bomManagementView = checkPermission('rnd', 'bomManagement', 'view');
// Cross-department read-only lookup — used by Machine BOM's own PDF download
// route below, which Production's Process Execution page calls directly with
// no R&D bomManagement grant of its own. Production only ever needs read
// access, so production.orders.view is accepted too.
const bomByCodeView = checkAnyPermission([['rnd', 'bomManagement'], ['production', 'orders']], 'view');
const bomManagementAdd = checkPermission('rnd', 'bomManagement', 'add');
const bomManagementEdit = checkPermission('rnd', 'bomManagement', 'edit');
const bomManagementDelete = checkPermission('rnd', 'bomManagement', 'delete');

const prototypeAdd = checkPermission('rnd', 'prototype', 'add');
const prototypeEdit = checkPermission('rnd', 'prototype', 'edit');

const changeManagementView = checkPermission('rnd', 'changeManagement', 'view');
const changeManagementAdd = checkPermission('rnd', 'changeManagement', 'add');
const changeManagementEdit = checkPermission('rnd', 'changeManagement', 'edit');

const toolProcessView = checkPermission('rnd', 'toolProcess', 'view');
const toolProcessAdd = checkPermission('rnd', 'toolProcess', 'add');
const toolProcessEdit = checkPermission('rnd', 'toolProcess', 'edit');
const toolProcessDelete = checkPermission('rnd', 'toolProcess', 'delete');

const qualityParametersView = checkPermission('rnd', 'qualityParameters', 'view');
const qualityParametersAdd = checkPermission('rnd', 'qualityParameters', 'add');
const qualityParametersDelete = checkPermission('rnd', 'qualityParameters', 'delete');

const documentationView = checkPermission('rnd', 'documentation', 'view');
const documentationAdd = checkPermission('rnd', 'documentation', 'add');
const documentationDelete = checkPermission('rnd', 'documentation', 'delete');

const plantMasterView = checkPermission('rnd', 'plantMaster', 'view');
const plantMasterAdd = checkPermission('rnd', 'plantMaster', 'add');
const plantMasterEdit = checkPermission('rnd', 'plantMaster', 'edit');

// ── R&D Expenses (raw material, designing, testing, labor) ─────────────────
router.get('/expenses/categories', expensesView, getRDExpenseCategories);
router.get('/expenses/summary', expensesView, getRDExpenseSummary);
router.get('/expenses', expensesView, getRDExpenses);
router.post('/expenses', expensesAdd, createRDExpense);
router.put('/expenses/:id', expensesEdit, validIds, updateRDExpense);
router.delete('/expenses/:id', expensesDelete, validIds, deleteRDExpense);

// ── Machines (Product Master) ────────────────────────────────────────────────
router.get('/machines', productMasterView, getMachines);
// Material Grades used by the products of a classification (filter list, 2026-10-19).
router.get('/machines/material-grades', productMasterView, getMachineMaterialGrades);
router.get('/machines/free-code', productMasterView, getFreeProductCode);
router.post('/machines', productMasterAdd, createMachine);
router.put('/machines/:id', productMasterEdit, validIds, updateMachine);
router.put('/machines/:id/discontinue', productMasterEdit, validIds, discontinueMachine);
router.put('/machines/:id/reactivate', productMasterEdit, validIds, reactivateMachine);

// ── Product Approval (Design + BOM + QC List + Prototype + Release) ─────────
// One consolidated page (/r&d/design-approval) across Sub Child Part / Child
// Part / Machine — see docs/product-approval-gate-redesign-discussion-2026-09.md.
router.get('/approval/items', designApprovalView, getApprovalItems);
router.get('/approval/items/:id', designApprovalView, validIds, getApprovalItemDetail);
router.put('/approval/items/:id/design', designApprovalEdit, validIds, updateItemDesignStatus);
router.put('/approval/items/:id/bom', designApprovalEdit, validIds, updateItemBomApproval);
router.put('/approval/items/:id/qc', designApprovalEdit, validIds, updateItemQcApproval);
router.put('/approval/items/:id/release', designApprovalEdit, validIds, updateItemReleaseStatus);

// ── BOMs ─────────────────────────────────────────────────────────────────────
// Cross-department read-only lookup only — Sales Order Form's minimum-billing
// check. The old per-machine BOM CRUD (create/lock/materials/PDF/sheet-metal
// plans) was removed along with the Legacy BOM Management tab; this one
// survives because it reads Item.stdCost, not an RDBOM document directly.
router.get('/boms/by-code/:code/cost', bomManagementView, getBOMCostByMachineCode);

// ── Prototypes ────────────────────────────────────────────────────────────────
// The Approval page's Machine flow reads prototypes too, so a role with only
// designApproval (no separate prototype grant) can still see them.
router.get('/prototypes', checkAnyPermission([['rnd', 'prototype'], ['rnd', 'designApproval']], 'view'), getPrototypes);
router.post('/prototypes', prototypeAdd, createPrototype);
router.put('/prototypes/:id', prototypeEdit, validIds, updatePrototype);

// ── Change Requests ───────────────────────────────────────────────────────────
router.get('/change-requests', changeManagementView, getChangeRequests);
router.post('/change-requests', changeManagementAdd, createChangeRequest);
router.put('/change-requests/:id/resolve', changeManagementEdit, validIds, resolveChangeRequest);

// ── Tool Processes ────────────────────────────────────────────────────────────
router.get('/tool-processes', toolProcessView, getToolProcesses);
router.post('/tool-processes/:machineId/tools', toolProcessAdd, validIds, addTool);
router.delete('/tool-processes/:machineId/tools/:toolId', toolProcessDelete, validIds, removeTool);
router.put('/tool-processes/:machineId/tools/:toolId/discontinue', toolProcessEdit, validIds, discontinueTool);
router.put('/tool-processes/:machineId/tools/:toolId/reactivate', toolProcessEdit, validIds, reactivateTool);
router.post('/tool-processes/:machineId/processes', toolProcessAdd, validIds, addProcess);
router.delete('/tool-processes/:machineId/processes/:processId', toolProcessDelete, validIds, removeProcess);

// ── Quality Params ────────────────────────────────────────────────────────────
router.get('/quality-params', qualityParametersView, getQualityParams);
router.post('/quality-params/parameters', qualityParametersAdd, addQualityParam);
router.delete('/quality-params/:machineId/parameters/:paramId', qualityParametersDelete, validIds, deleteQualityParam);
router.post('/quality-params/qc-items', qualityParametersAdd, addQCItem);
router.delete('/quality-params/:machineId/qc-items/:itemId', qualityParametersDelete, validIds, deleteQCItem);

// ── QC Checklist (Inventory QC / Product Master QC / Motor Master QC /
// Child Part QC / Sub Child Part QC) ────────────────────────────────────────
// Replaces the old Quality Params page for these sidebar entries (see
// server/docs/qc-module-restructure-client-request.md's 2026-08-31 and
// 2026-09-14 follow-ons). One controller/route set shared by every module —
// the URL's :module segment picks both which QCMasterChecklist document is
// read/written and, via this map, which feature key gates it. childPart/
// subChildPart (2026-09-14) are genuinely independent from productMaster —
// each configures its own checklist directly against its own Item, not
// shared/borrowed the way the old "Sub Child Part Inventory QC" tab used to.
const QC_MODULE_FEATURE = {
  inventory: 'qcInventory', productMaster: 'qcProductMaster', motorMaster: 'qcMotorMaster',
  childPart: 'qcChildPart', subChildPart: 'qcSubChildPart',
};
const checkQCModulePermission = (action) => (req, res, next) => {
  const feature = QC_MODULE_FEATURE[req.params.module];
  if (!feature) return res.status(400).json({ success: false, message: 'Invalid QC module' });
  return checkPermission('rnd', feature, action)(req, res, next);
};
// :stage is 'default' for the flat modules (Inventory QC / Motor Master QC)
// and 'initial'|'process'|'final' for Product Master QC (see
// QCMasterChecklist.js's QC_MODULE_STAGES — the controller itself validates
// the module+stage pair, this layer only resolves which feature key gates it).
router.get('/qc-checklist/:module/:stage/master', checkQCModulePermission('view'), getMasterChecklist);
router.post('/qc-checklist/:module/:stage/master', checkQCModulePermission('add'), addMasterChecklistItem);
router.put('/qc-checklist/:module/:stage/master/reorder', checkQCModulePermission('edit'), reorderMasterChecklist);
router.put('/qc-checklist/:module/:stage/master/:rowId', checkQCModulePermission('edit'), validIds, updateMasterChecklistItem);
router.delete('/qc-checklist/:module/:stage/master/:rowId', checkQCModulePermission('delete'), validIds, deleteMasterChecklistItem);
// Part-scoped route MUST be registered before the plain :itemId route so
// Express doesn't need any special ordering trick — both are distinct full
// paths (Express matches the longer, more specific one only when the URL
// actually has the extra /part/:childPartId/:subChildPartId segments).
router.get('/qc-checklist/:module/:stage/item/:itemId/part/:childPartId/:subChildPartId', checkQCModulePermission('view'), validIds, getItemChecklist);
router.post('/qc-checklist/:module/:stage/item/:itemId/part/:childPartId/:subChildPartId', checkQCModulePermission('edit'), validIds, saveItemChecklist);
router.get('/qc-checklist/:module/:stage/item/:itemId', checkQCModulePermission('view'), validIds, getItemChecklist);
router.post('/qc-checklist/:module/:stage/item/:itemId', checkQCModulePermission('edit'), validIds, saveItemChecklist);
// Per-step checklists (QC multi-checkpoint redesign, 2026-09-25) — the step
// itself travels as ?category=&step= (names can contain spaces/slashes).
router.get('/qc-checklist/:module/qc-steps/:itemId', checkQCModulePermission('view'), validIds, getItemQcSteps);
router.get('/qc-checklist/:module/:stage/item/:itemId/step', checkQCModulePermission('view'), validIds, getItemStepChecklist);
router.post('/qc-checklist/:module/:stage/item/:itemId/step', checkQCModulePermission('edit'), validIds, saveItemStepChecklist);
router.delete('/qc-checklist/:module/:stage/item/:itemId/step', checkQCModulePermission('edit'), validIds, deleteItemStepChecklist);
// Product Master QC only — read-only Child Part/Sub Child Part + BOM tree
// (material/grade/brand/qty), always a live read off BOM Management's own
// data, never stored by this feature. Gated the same as every other
// Product Master QC route (qcProductMaster), not bomManagement, since this
// IS the QC page reading it, not BOM Management itself.
router.get('/qc-checklist/productMaster/parts/:productId', checkPermission('rnd', 'qcProductMaster', 'view'), validIds, getProductQCParts);

// Inventory QC page's "Child Part" tab — every Child Part Item with its own,
// independent module:'childPart' Initial/Process checklist counts (see
// getChildPartQCList's own comment for the 2026-09-14 rename/rescope).
router.get('/qc-checklist/child-part-list',
  checkPermission('rnd', 'qcChildPart', 'view'),
  getChildPartQCList);

// Read-only reference panels — "what is this part actually made of", a live
// read off the NEW hierarchy (ChildPartBOM / Item.subChildPartDetails), never
// stored by this QC feature. Same gating pattern as productMaster/parts above.
router.get('/qc-checklist/child-part/:itemId/reference',
  checkPermission('rnd', 'qcChildPart', 'view'), validIds,
  getChildPartQCReference);
router.get('/qc-checklist/sub-child-part/:itemId/reference',
  checkPermission('rnd', 'qcSubChildPart', 'view'), validIds,
  getSubChildPartQCReference);

// ── Documents ─────────────────────────────────────────────────────────────────
router.get('/documents', documentationView, getDocuments);
router.post('/documents', documentationAdd, rdDocumentUpload.single('file'), createDocument);
router.delete('/documents/:id', documentationDelete, validIds, deleteDocument);

// Master-options (RDMasterOption CRUD) is shared across three different
// features (productMaster, motorMaster, plantMaster — confirmed via frontend:
// ProductMaster.jsx, MotorMaster.jsx and PlantMaster.jsx all call this same
// endpoint for their own dropdown catalogues), with no per-caller distinction
// available server-side. Gated against ANY of the three (same pattern used
// for Store/R&D's shared inventory endpoints) so a legitimately-permissioned
// user of any of the three isn't 403'd, while someone with none of them
// still can't reach it.
const masterOptionsPairs = [['rnd', 'productMaster'], ['rnd', 'motorMaster'], ['rnd', 'plantMaster']];
const masterOptionsAdd = checkAnyPermission(masterOptionsPairs, 'add');
const masterOptionsEdit = checkAnyPermission(masterOptionsPairs, 'edit');
const masterOptionsDelete = checkAnyPermission(masterOptionsPairs, 'delete');
router.get('/master-options', getDropdownOptions);
router.post('/master-options', masterOptionsAdd, addDropdownOption);
router.put('/master-options/:id', masterOptionsEdit, validIds, updateDropdownOption);
router.delete('/master-options/:id', masterOptionsDelete, validIds, deleteDropdownOption);

// ── Custom Field Templates ───────────────────────────────────────────────────
// Confirmed Product-Master-only (docs/inventory-product-motor-plant-master.md:
// "ProductMaster.jsx | ... classification hierarchy manager, custom field
// template manager"; RDContext's getCustomFieldTemplate keys off
// pType/category/pSourceType, Product Master's own classification cascade).
router.get('/custom-field-templates', productMasterView, getCustomFieldTemplates);
router.post('/custom-field-templates', productMasterAdd, saveCustomFieldTemplate);
router.delete('/custom-field-templates/:id', productMasterDelete, validIds, deleteCustomFieldTemplate);

// ── Plant Master ──────────────────────────────────────────────────────────────
router.get('/plants', plantMasterView, getPlants);
// Motor Master saves behind its own permissions (22 Nov 2026). The page used /api/items,
// which checks the Inventory permission instead, so Motor Master "add" alone couldn't save.
const motorMasterAdd = checkPermission('rnd', 'motorMaster', 'add');
const motorMasterEdit = checkPermission('rnd', 'motorMaster', 'edit');
const motorMasterAddOrEdit = (req, res, next) => (userHasPermission(req.user, 'rnd', 'motorMaster', 'add') || userHasPermission(req.user, 'rnd', 'motorMaster', 'edit')
  ? next()
  : res.status(403).json({ success: false, message: 'Access denied. You need Motor Master add or edit permission.' }));
router.post('/motors/upload-image', motorMasterAddOrEdit, itemUpload.single('image'), uploadItemImage);
router.post('/motors', motorMasterAdd, createMotor);
router.put('/motors/:id', motorMasterEdit, validIds, updateMotor);

router.post('/plants', plantMasterAdd, createPlant);
router.put('/plants/:id', plantMasterEdit, validIds, updatePlant);
router.put('/plants/:id/status', plantMasterEdit, validIds, setPlantStatus);

// Backs ChildPartInventoryTab.jsx (R&D + Store Inventory) — a plain Item
// query, not tied to any BOM flow. Relocated into childPartBOMController.js
// when the old per-machine Child Part flow (rdChildPartController.js) was
// removed.
router.get('/sub-child-part-inventory', bomManagementView, searchSubChildPartInventory);
// Generic design-file upload, same relocation reason as above — still the
// live upload endpoint for Child Part Master / Sub Child Part Master / its
// Sheet Metal Plan's laser file.
router.post('/child-parts/upload-file', bomManagementAdd, rdDocumentUpload.single('file'), uploadChildPartFile);

// Process Definition master catalog (Category -> Internal Process) — shared
// picker source for all three BOM levels below (see
// server/docs/process-inhouse-outsource-redesign-discussion-2026-09.md).
// Registered before the level-specific blocks since it's a prerequisite for
// all three.
router.get('/process-category-options', bomManagementView, getProcessCategoryOptions);
router.post('/process-category-options', bomManagementAdd, addProcessCategoryOption);
router.put('/process-category-options/:id', bomManagementEdit, validIds, updateProcessCategoryOption);
router.delete('/process-category-options/:id', bomManagementDelete, validIds, deleteProcessCategoryOption);
router.post('/process-category-options/:id/internal-processes', bomManagementAdd, validIds, addInternalProcessOption);
router.put('/process-category-options/:id/internal-processes/rename', bomManagementEdit, validIds, renameInternalProcessOption);
// (The usual days away moved to Purchase → Inventory → Job Work Time, 19 Nov 2026: PUT /api/accounts/purchases/job-work-time.)
router.delete('/process-category-options/:id/internal-processes/:name', bomManagementDelete, validIds, deleteInternalProcessOption);

// Sub Child Part Master — the new, standalone leaf node (see
// bom-hierarchy-redesign-2026-09.md). Not machine- or Child-Part-scoped;
// referencing one from a Child Part's own material list is the next build
// pass, not this one.
router.get('/sub-child-parts/generate-code', bomManagementView, generateSubChildPartMasterCode);
router.get('/sub-child-parts', bomManagementView, getSubChildParts);
router.get('/sub-child-parts/:id', bomManagementView, validIds, getSubChildPart);
router.post('/sub-child-parts', bomManagementAdd, createSubChildPart);
router.put('/sub-child-parts/:id', bomManagementEdit, validIds, updateSubChildPartMaster);
// Make or buy a Child Part / Sub Child Part (2026-10-28).
router.put('/parts/:id/make-buy', bomManagementEdit, validIds, switchPartMakeBuy);
router.get('/sub-child-parts/:id/sheet-metal-plan', bomManagementView, validIds, getSubChildPartSheetPlan);
router.post('/sub-child-parts/:id/sheet-metal-plan', bomManagementAdd, validIds, saveSubChildPartSheetPlan);

// Child Part Master — the new, standalone Child Part catalog (see
// bom-hierarchy-redesign-2026-09.md §4, §9). See childPartBOMController.js
// for how a ChildPartBOM document's existence is what marks a record as
// belonging here. generate-code is registered before the plain :id route,
// same ordering reason as /sub-child-parts above.
router.get('/child-part-master/generate-code', bomManagementView, generateChildPartMasterCode);
router.get('/child-part-master', bomManagementView, getChildPartMasters);
router.get('/child-part-master/:id', bomManagementView, validIds, getChildPartMaster);
router.post('/child-part-master', bomManagementAdd, createChildPartMaster);
router.put('/child-part-master/:id', bomManagementEdit, validIds, updateChildPartMaster);
router.post('/child-part-master/:id/sub-child-parts', bomManagementAdd, validIds, addChildPartMasterSubChildPart);
router.put('/child-part-master/:id/sub-child-parts/:lineId', bomManagementEdit, validIds, updateChildPartMasterSubChildPart);
router.delete('/child-part-master/:id/sub-child-parts/:lineId', bomManagementDelete, validIds, deleteChildPartMasterSubChildPart);
router.put('/child-part-master/:id/sub-child-parts/:lineId/discontinue', bomManagementEdit, validIds, discontinueChildPartMasterSubChildPart);
router.put('/child-part-master/:id/sub-child-parts/:lineId/reactivate', bomManagementEdit, validIds, reactivateChildPartMasterSubChildPart);
router.post('/child-part-master/:id/materials', bomManagementAdd, validIds, addChildPartMasterMaterial);
router.put('/child-part-master/:id/materials/:lineId', bomManagementEdit, validIds, updateChildPartMasterMaterial);
router.delete('/child-part-master/:id/materials/:lineId', bomManagementDelete, validIds, deleteChildPartMasterMaterial);
router.put('/child-part-master/:id/materials/:lineId/discontinue', bomManagementEdit, validIds, discontinueChildPartMasterMaterial);
router.put('/child-part-master/:id/materials/:lineId/reactivate', bomManagementEdit, validIds, reactivateChildPartMasterMaterial);
router.put('/child-part-master/:id/production-cost', bomManagementEdit, validIds, updateChildPartMasterProductionCost);
router.put('/child-part-master/:id/process-definition', bomManagementEdit, validIds, updateChildPartMasterProcessDefinition);

// Machine BOM — the final node (see bom-hierarchy-redesign-2026-09.md §5,
// §9). See machineBOMController.js's own top comment for its shape.
router.get('/machine-bom/:machineId', bomManagementView, validIds, getMachineBOM);
router.post('/machine-bom', bomManagementAdd, createMachineBOM);
router.post('/machine-bom/:machineId/child-parts', bomManagementAdd, validIds, addMachineBOMChildPart);
router.put('/machine-bom/:machineId/child-parts/:lineId', bomManagementEdit, validIds, updateMachineBOMChildPart);
router.delete('/machine-bom/:machineId/child-parts/:lineId', bomManagementDelete, validIds, deleteMachineBOMChildPart);
router.put('/machine-bom/:machineId/child-parts/:lineId/discontinue', bomManagementEdit, validIds, discontinueMachineBOMChildPart);
router.put('/machine-bom/:machineId/child-parts/:lineId/reactivate', bomManagementEdit, validIds, reactivateMachineBOMChildPart);
router.post('/machine-bom/:machineId/materials', bomManagementAdd, validIds, addMachineBOMMaterial);
router.put('/machine-bom/:machineId/materials/:lineId', bomManagementEdit, validIds, updateMachineBOMMaterial);
router.delete('/machine-bom/:machineId/materials/:lineId', bomManagementDelete, validIds, deleteMachineBOMMaterial);
router.put('/machine-bom/:machineId/materials/:lineId/discontinue', bomManagementEdit, validIds, discontinueMachineBOMMaterial);
router.put('/machine-bom/:machineId/materials/:lineId/reactivate', bomManagementEdit, validIds, reactivateMachineBOMMaterial);
router.put('/machine-bom/:machineId/production-cost', bomManagementEdit, validIds, updateMachineBOMProductionCost);
router.put('/machine-bom/:machineId/process-definition', bomManagementEdit, validIds, updateMachineBOMProcessDefinition);
router.put('/machine-bom/:machineId/lock', bomManagementEdit, validIds, lockMachineBOM);
router.put('/machine-bom/:machineId/unlock', bomManagementEdit, validIds, unlockMachineBOM); // R&D Head only (checked inside)
// Same dual-permission gate as the old RDBOM download route (bomByCodeView)
// — Production's own Process Execution page now calls this route directly
// (2026-09-16 cutover) to view/download a Machine's BOM, so a Production
// user with only 'production.orders.view' (no R&D BOM Management access)
// must still be able to reach it, same as before the cutover.
router.get('/machine-bom/:machineId/download', bomByCodeView, validIds, downloadMachineBOMPdf);

// ── BOM Format & Modification ────────────────────────────────────────────────
router.get('/bom-field-config', bomManagementView, getBOMFieldConfig);
router.put('/bom-field-config', bomManagementEdit, saveBOMFieldConfig);

// ── Feature 78 (18 Dec 2026): the BOM material lists R&D sets up (same gate as BOM Format) ──
router.get('/bom-material-lists', bomManagementView, getBOMMaterialLists);
router.put('/bom-material-lists', bomManagementEdit, saveBOMMaterialLists);

export default router;
