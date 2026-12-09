import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import { checkPermission } from '../middleware/permissions.js';
import { validIds } from '../middleware/validIds.js';
import {
  getDispatchDashboardData,
  getDispatchDashboardEntryHistory,
  getDeliveryChallanData,
  updateManualStock,
  getDispatchHistory,
  updateDispatchDelivery,
  updateQtyIssued,
  approveProduct,
  generateInvoice,
  getTodaysProducts,
  getDispatchItemsHistory,
  validateDCNumber,
  createDeliveryChallan,
  generateInvoiceForDC,
  createDirectOrder,
  getSalesPersonsForDispatch,
  getCustomersForDispatch,
  getProductsForDispatch,
  generateInvoiceByDC,
  getTodayOrderItems
} from '../controllers/dispatchController.js';

const router = express.Router();

// Apply authentication to all routes
router.use(authenticateToken);

// Fine-grained module/feature permission checks (module: 'dispatches')
const dashboardView = checkPermission('dispatches', 'dashboard', 'view');
const dashboardEdit = checkPermission('dispatches', 'dashboard', 'edit');
const deliveryChallanView = checkPermission('dispatches', 'deliveryChallan', 'view');
const deliveryChallanAdd = checkPermission('dispatches', 'deliveryChallan', 'add');
const deliveryChallanEdit = checkPermission('dispatches', 'deliveryChallan', 'edit');
const dispatchHistoryView = checkPermission('dispatches', 'dispatchHistory', 'view');

// Security row 10 (7 Dec 2026): REMOVED, no screen called them and they crossed companies:
//   GET / and /stats, GET / PUT / DELETE /:id, POST / (D1: checked by unit name only, so a company sharing the unit
//   name could read / edit / delete another's entries); POST /create-dispatch-order (D3: wrote dispatch entries into
//   another company); POST /create-from-packing + /check-existing (D5: no company check; the first never worked).
//   Copies of the code: D:\cs\db-backups\sec-d-dispatch-2026-12-07\.

router.get('/dashboard', dashboardView, getDispatchDashboardData); // GET /api/dispatches/dashboard
router.get('/dashboard-entry-history', dashboardView, getDispatchDashboardEntryHistory); // GET /api/dispatches/dashboard-entry-history
router.get('/delivery-challan', deliveryChallanView, getDeliveryChallanData); // GET /api/dispatches/delivery-challan
router.get('/history', dispatchHistoryView, getDispatchHistory);        // GET /api/dispatches/history
router.put('/manual-stock', dashboardEdit, updateManualStock);    // PUT /api/dispatches/manual-stock
router.put('/update-delivery/:dispatchId', dashboardEdit, validIds, updateDispatchDelivery); // PUT /api/dispatches/update-delivery/:dispatchId

// Delivery Challan specific routes
router.get('/todays-products', deliveryChallanView, getTodaysProducts);              // GET /api/dispatches/todays-products
router.get('/items-history', deliveryChallanView, getDispatchItemsHistory);          // GET /api/dispatches/items-history
router.get('/validate-dc-number', deliveryChallanView, validateDCNumber);            // GET /api/dispatches/validate-dc-number
router.post('/create-delivery-challan', deliveryChallanAdd, createDeliveryChallan); // POST /api/dispatches/create-delivery-challan
router.post('/generate-invoice/:dcId', deliveryChallanEdit, validIds, generateInvoiceForDC);   // POST /api/dispatches/generate-invoice/:dcId

// Direct order creation routes
router.post('/create-direct-order', deliveryChallanAdd, createDirectOrder);         // POST /api/dispatches/create-direct-order
router.get('/sales-persons', deliveryChallanView, getSalesPersonsForDispatch);       // GET /api/dispatches/sales-persons
router.get('/customers', deliveryChallanView, getCustomersForDispatch);              // GET /api/dispatches/customers
router.get('/products', deliveryChallanView, getProductsForDispatch);                // GET /api/dispatches/products
router.get('/today-order-items', deliveryChallanView, getTodayOrderItems);           // GET /api/dispatches/today-order-items

router.put('/update-qty-issued', deliveryChallanEdit, updateQtyIssued);              // PUT /api/dispatches/update-qty-issued
router.post('/approve-product', deliveryChallanEdit, approveProduct);                // POST /api/dispatches/approve-product
router.post('/generate-invoice', deliveryChallanEdit, generateInvoice);              // POST /api/dispatches/generate-invoice
router.post('/generate-invoice-by-dc', deliveryChallanEdit, generateInvoiceByDC);    // POST /api/dispatches/generate-invoice-by-dc

// Vendor Pickups moved to /api/dispatch-trips (outsource-v2 slice 6); its old
// read-only stub endpoint went in slice 8.

export default router;
