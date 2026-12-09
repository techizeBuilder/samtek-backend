import express from 'express';
import { authenticateToken as auth } from '../middleware/auth.js';
import { checkPermission } from '../middleware/permissions.js';
// Purchase separated from Accounts (2026-11-16): docs/purchase-separation/01-logic.md.
import { purchaseGate, buyOrPayView, purchaseOrStorePairs, purchaseSettingsGate, purchaseAuditGate } from '../middleware/purchaseGates.js';
import {
  getSuppliers,
  getSupplierById,
  createSupplier,
  updateSupplier,
  deleteSupplier,
  getSupplierStats,
  exportSuppliersToExcel,
  importSuppliersFromExcel,
  getSupplierCatalog,
  getVendorRatingsOverview,
  getVendorItemBreakdown,
  submitForApproval,
  withdrawApproval,
  uploadVendorDocument,
  deleteVendorDocument,
  requestStatusChange
} from '../controllers/supplierController.js';
import { getBatchableQuotesForVendor } from '../controllers/purchaseQuoteController.js';
import { vendorDocumentUpload } from '../middleware/vendorDocumentUpload.js';

const router = express.Router();

const purchasesView = buyOrPayView;
const purchasesAdd = purchaseGate('add');
const purchasesEdit = purchaseGate('edit');
const purchasesDelete = purchaseGate('delete');
// Vendor ratings are read by the Company Admin too (PO approval cards, their
// own Vendor Ratings tab — 2026-10-29), not only by Purchase.
const COMPANY_ADMIN_ROLES = ['Company Admin', 'Super Admin'];
const companyAdminOrPurchasesView = (req, res, next) =>
  (COMPANY_ADMIN_ROLES.includes(req.user?.role) ? next() : purchasesView(req, res, next));

// Supplier CRUD routes
router.get('/suppliers', auth, purchasesView, getSuppliers);
// Must come before '/suppliers/:id', or Express matches 'catalog'/
// 'vendor-ratings' as an id.
router.get('/suppliers/catalog', auth, purchasesView, getSupplierCatalog);
router.get('/suppliers/vendor-ratings', auth, companyAdminOrPurchasesView, getVendorRatingsOverview);
// Security row 7, A7 (3 Dec 2026): stats and export moved up here. Below '/suppliers/:id' they were never reached
// ('stats' / 'export' were read as a vendor id: "Error fetching supplier", 500).
router.get('/suppliers/stats', auth, purchasesView, getSupplierStats);
router.get('/suppliers/export', auth, purchasesView, exportSuppliersToExcel);
// Purchase redesign — extra path segment after :id, so route order vs.
// '/suppliers/:id' doesn't matter for these two the way it does above.
router.get('/suppliers/:id/batchable-quotes', auth, purchasesView, getBatchableQuotesForVendor);
router.get('/suppliers/:id/item-breakdown', auth, companyAdminOrPurchasesView, getVendorItemBreakdown);
// Vendor Master v2 — approval lifecycle + compliance documents
// (procurement-v2, 2026-10-08). Approving is the Company Admin's job, on
// /api/vendor-approvals (vendorApprovalRoutes.js); these are Purchase's side.
router.post('/suppliers/:id/submit', auth, purchasesEdit, submitForApproval);
router.post('/suppliers/:id/withdraw', auth, purchasesEdit, withdrawApproval);
router.post('/suppliers/:id/documents', auth, purchasesEdit, vendorDocumentUpload.single('file'), uploadVendorDocument);
router.delete('/suppliers/:id/documents/:docId', auth, purchasesEdit, deleteVendorDocument);
router.post('/suppliers/:id/status-requests', auth, purchasesEdit, vendorDocumentUpload.array('evidence', 5), requestStatusChange);
router.get('/suppliers/:id', auth, purchasesView, getSupplierById);
router.post('/suppliers', auth, purchasesAdd, createSupplier);
router.put('/suppliers/:id', auth, purchasesEdit, updateSupplier);
router.delete('/suppliers/:id', auth, purchasesDelete, deleteSupplier);

// Excel import (stats and export are above '/suppliers/:id')
router.post('/suppliers/import', auth, purchasesAdd, importSuppliersFromExcel);

export default router;