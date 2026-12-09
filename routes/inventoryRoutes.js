import express from 'express';
import { authenticateToken as auth, authorizeRoles } from '../middleware/auth.js';
import { checkAnyPermission, checkPermission } from '../middleware/permissions.js';
import { itemUpload } from '../middleware/itemUpload.js';
import {
  // Item routes
  getItems,
  getItemById,
  getItemByCode,
  createItem,
  getFreeItemCode,
  updateItem,
  deleteItem,
  bulkDeleteItems,
  adjustStock,
  auditStock,
  getStockAuditHistory,
  uploadItemImage,
  uploadItemBrochure,
  deleteItemMedia,

  // Category routes
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,

  // Unit Type routes
  getUnitTypes,
  createUnitType,
  updateUnitType,
  deleteUnitType,

  // Customer category routes
  getCustomerCategories,
  createCustomerCategory,
  updateCustomerCategory,
  deleteCustomerCategory,

  // Group routes
  getGroups,
  createGroup,
  updateGroup,
  deleteGroup,

  // Utility routes
  getLowStockItems,
  getInventoryStats,

  // Excel import/export routes
  getMaterialIssueLogs,
  getPendingRequests,
  transferMaterialToProduction,
  transferSheetMetalPlanToProduction,
  transferFabricationMaterialToProduction,
  getReturnedMaterials,
  getPendingReturns,
  confirmReturn,
  getStoreTransferLogs,
  bulkTransferOrderMaterials,
  getDefectiveInventory,
  repairDefectiveInventory,
  scrapDefectiveInventory,
  getVariantsByItemCode,
  getSellableItemsForUser,

  // Inventory master-option routes (ItemType/ItemCategory/SourceType/ItemSourceType)
  getInventoryDropdownOptions,
  addInventoryDropdownOption,
  updateInventoryDropdownOption,
  deleteInventoryDropdownOption,
} from '../controllers/inventoryController.js';
import { listReservations } from '../controllers/reservationController.js';
import { validIds } from '../middleware/validIds.js';

const router = express.Router();

// Items/categories/etc are read by many modules beyond Store (Sales order
// creation, R&D, Production) with no permission entry of their own, so GET
// routes stay auth-only — narrowing them by permission would 403 those
// legitimate cross-module reads. Store and R&D both catalog inventory
// management under an 'inventory' feature (module 'Store' / module 'rnd'
// respectively — see roleModulesConfig.js), so mutating routes are gated
// against either via checkAnyPermission.
const inventoryPairs = [['Store', 'inventory'], ['rnd', 'inventory']];
const inventoryAdd = checkAnyPermission(inventoryPairs, 'add');
const inventoryEdit = checkAnyPermission(inventoryPairs, 'edit');
const inventoryDelete = checkAnyPermission(inventoryPairs, 'delete');

// Item routes
router.get('/items/by-code', auth, getItemByCode);
router.get('/items/free-code', auth, getFreeItemCode);
router.get('/items/variants-prefill', auth, getVariantsByItemCode);
router.get('/items/sellable', auth, getSellableItemsForUser);
router.get('/items', auth, getItems);
router.get('/items/:id', auth, validIds, getItemById);
router.post('/items', auth, inventoryAdd, createItem);
router.post('/items/upload-image', auth, inventoryAdd, itemUpload.single('image'), uploadItemImage);
router.post('/items/upload-brochure', auth, inventoryAdd, itemUpload.single('brochure'), uploadItemBrochure);
router.post('/items/media/delete', auth, inventoryEdit, deleteItemMedia);
router.post('/items/bulk-delete', auth, inventoryDelete, bulkDeleteItems);
router.put('/items/:id', auth, inventoryEdit, validIds, updateItem);
router.delete('/items/:id', auth, inventoryDelete, validIds, deleteItem);
router.post('/items/:id/adjust-stock', auth, inventoryEdit, validIds, adjustStock);
// Store Head's stock audit — role check lives inside the controller (Store
// Head only, not a togglable feature-permission; see auditStock's comment).
router.post('/items/:id/stock-audit', auth, validIds, auditStock);
router.get('/items/:id/stock-audit', auth, validIds, getStockAuditHistory);

// Category routes
router.get('/categories', auth, getCategories);
router.post('/categories', auth, inventoryAdd, createCategory);
router.put('/categories/:id', auth, inventoryEdit, validIds, updateCategory);
router.delete('/categories/:id', auth, inventoryDelete, validIds, deleteCategory);

// Customer category routes
router.get('/customer-categories', auth, getCustomerCategories);
router.post('/customer-categories', auth, inventoryAdd, createCustomerCategory);
router.put('/customer-categories/:id', auth, inventoryEdit, validIds, updateCustomerCategory);
router.delete('/customer-categories/:id', auth, inventoryDelete, validIds, deleteCustomerCategory);

// Defective inventory routes
const defectiveView = checkPermission('Store', 'defectiveInventory', 'view');
const defectiveEdit = checkPermission('Store', 'defectiveInventory', 'edit');
const defectiveDelete = checkPermission('Store', 'defectiveInventory', 'delete');
router.get('/inventory/defective', auth, authorizeRoles('Store Head', 'Store Employee'), defectiveView, getDefectiveInventory);
router.post('/inventory/defective/repair/:id', auth, authorizeRoles('Store Head', 'Store Employee'), defectiveEdit, validIds, repairDefectiveInventory);
router.post('/inventory/defective/scrap/:id', auth, authorizeRoles('Store Head', 'Store Employee'), defectiveDelete, validIds, scrapDefectiveInventory);

// Group routes
router.get('/inventory/groups', auth, getGroups);
router.post('/inventory/groups', auth, inventoryAdd, createGroup);
router.put('/inventory/groups/:id', auth, inventoryEdit, validIds, updateGroup);
router.delete('/inventory/groups/:id', auth, inventoryDelete, validIds, deleteGroup);

// Unit type routes
router.get('/inventory/unit-types', auth, getUnitTypes);
router.post('/inventory/unit-types', auth, inventoryAdd, createUnitType);
router.put('/inventory/unit-types/:id', auth, inventoryEdit, validIds, updateUnitType);
router.delete('/inventory/unit-types/:id', auth, inventoryDelete, validIds, deleteUnitType);

// Inventory master-option routes (ItemType/ItemCategory/SourceType/ItemSourceType)
router.get('/inventory/master-options', auth, getInventoryDropdownOptions);
router.post('/inventory/master-options', auth, inventoryAdd, addInventoryDropdownOption);
router.put('/inventory/master-options/:id', auth, inventoryEdit, validIds, updateInventoryDropdownOption);
router.delete('/inventory/master-options/:id', auth, inventoryDelete, validIds, deleteInventoryDropdownOption);

// Utility routes
router.get('/inventory/low-stock', auth, getLowStockItems);
router.get('/inventory/stats', auth, getInventoryStats);

// Production - Store Material Transfer Handshake Routes
// Security row 11 T5 (7 Dec 2026): the role name AND Store's Material Transfers tick (view for the lists, add for the
// transfers and returns — test-1's Store Employee has view + add), so a view-only Store login can't move stock.
const transfersView = checkPermission('Store', 'materialTransfers', 'view');
const transfersAdd = checkPermission('Store', 'materialTransfers', 'add');
const STORE = authorizeRoles("Store Head", "Store Employee");
router.get('/inventory/material-issues', auth, STORE, transfersView, getMaterialIssueLogs);
router.get('/inventory/pending-requests', auth, STORE, transfersView, getPendingRequests);
// Store → Reservations page (2026-10-09): what's reserved for which order.
router.get('/inventory/reservations', auth, authorizeRoles("Store Head", "Store Employee", "Company Admin"), listReservations);
router.post('/inventory/transfer-material/:id', auth, STORE, transfersAdd, validIds, transferMaterialToProduction);
router.post('/inventory/transfer-sheet-metal/:id', auth, STORE, transfersAdd, validIds, transferSheetMetalPlanToProduction);
router.post('/inventory/transfer-fabrication-material/:id', auth, STORE, transfersAdd, validIds, transferFabricationMaterialToProduction);
router.post('/inventory/bulk-transfer/:id', auth, STORE, transfersAdd, validIds, bulkTransferOrderMaterials);
router.get('/inventory/returned-materials', auth, STORE, transfersView, getReturnedMaterials);
router.get('/inventory/pending-returns', auth, STORE, transfersView, getPendingReturns);
router.post('/inventory/confirm-return', auth, STORE, transfersAdd, confirmReturn);
router.get('/inventory/store-transfer-logs', auth, STORE, transfersView, getStoreTransferLogs);

// Security row 11 T1 + T6 (7 Dec 2026): REMOVED the old Excel routes. No screen used them (the only UI was the
// unrendered components/inventory/CategoryManagement.jsx), and:
//   POST /inventory/items/import needed only a login and took the company from each row (anyone could add items to
//   any company); GET /items/export, /categories/export, /customer-categories/export never worked
//   (createSimpleExcel is not defined) and two of them read every company's records.
// The R&D bulk import (/api/bulk-import, feature 20) is separate and stays. Unit Head's and Super Admin's own
// /inventory twins (unitHeadRoutes / superAdminRoutes) are untouched.

export default router;