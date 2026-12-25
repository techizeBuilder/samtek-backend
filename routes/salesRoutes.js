import express from 'express';
import { authenticateToken, authorizeRoles } from '../middleware/auth.js';
import { itemUpload } from '../middleware/itemUpload.js';
import { checkPermission } from '../middleware/permissions.js';
import {
  getSalespersonCustomers,
  getSalespersonDeliveries,
  getSalespersonInvoices,
  getSalespersonRefundReturns,
  getSalespersonReturns,
  getSalespersonDamages,
  createSalespersonReturn,
  updateSalespersonReturn,
  deleteSalespersonReturn,
  createSalespersonDamage,
  updateSalespersonDamage,
  deleteSalespersonDamage,
  getSalespersonItems,
  getSalesPlants,
  createSalespersonItem,
  getSalesSummary,
  getSalesRecentOrders,
  getSalesOrders,
  getPriorityProducts,
  addPriorityProduct,
  removePriorityProduct,
  updatePriorityProductUsage,
  getSalesCutoffTimeStatus,
  downloadInvoicePDF,
  sendQuotationEmailHandler
} from '../controllers/salesController.js';
// Import with different names to avoid conflicts
import { 
  getSalesSummary as getProductSalesSummaryHandler,
  updateSalesSummary as updateProductSalesSummaryHandler 
} from '../controllers/salesSummaryController.js';

import { companySaleParam } from '../middleware/salesOwnRecords.js'; // security S5
import { salesMaterial, salesMaterialSend, materialProducts } from '../controllers/materialController.js'; // feature 60 slice 3
import { getPriceListFormat, savePriceListFormat, saveMyPriceListFormat, clearMyPriceListFormat } from '../controllers/priceListFormatController.js'; // feature 73 (+ 75: each person's own default)
const salesRouter = express.Router();

// Security S2 (30 Nov 2026): the no-login /debug and /debug-customers routes are removed: debug-customers listed
// every company's customer count and the names and ids of sample customers to anyone.

// Apply authentication to all other sales routes
salesRouter.use(authenticateToken);

// Test endpoint with auth to verify middleware is working
salesRouter.get('/test-summary', (req, res) => {
  res.json({
    success: true,
    message: 'Sales summary routes are authenticated and working',
    timestamp: new Date().toISOString(),
    user: req.user ? { 
      id: req.user.id, 
      username: req.user.username, 
      role: req.user.role,
      companyId: req.user.companyId 
    } : 'No user found',
    endpoints: [
      'GET /api/sales/product-summary',
      'POST /api/sales/update-product-summary'
    ]
  });
});

// Sales approval dashboard routes (product summary with calculations)
salesRouter.get('/product-summary', (req, res) => {
  console.log('🔍 GET /product-summary called');
  console.log('User:', req.user ? { id: req.user.id, role: req.user.role, companyId: req.user.companyId } : 'No user');
  console.log('Query params:', req.query);
  
  try {
    getProductSalesSummaryHandler(req, res);
  } catch (error) {
    console.error('Error in product-summary route:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});

// Alias: /products-summary (plural) — used by Unit Head Indent Summary page
salesRouter.get('/products-summary', authorizeRoles('Sales', 'Sales Head', 'Sales Employee', 'Unit Manager', 'Superadmin', 'Unit Head'), (req, res) => {
  console.log('🔍 GET /products-summary (Unit Head alias) called');
  console.log('User:', req.user ? { id: req.user.id, role: req.user.role } : 'No user');
  console.log('Query params:', req.query);
  try {
    getProductSalesSummaryHandler(req, res);
  } catch (error) {
    console.error('Error in products-summary route:', error);
    res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
  }
});

// Apply role-based authorization for other sales routes only
salesRouter.use(authorizeRoles('Sales', 'Sales Head', 'Sales Employee', 'Unit Manager', 'Superadmin'));

const salesMyCustomersView = checkPermission('sales', 'myCustomers', 'view');
const salesMyDeliveriesView = checkPermission('sales', 'myDeliveries', 'view');
const salesMyInvoicesView = checkPermission('sales', 'myInvoices', 'view');
const salesReturnsView = checkPermission('sales', 'returns', 'view');
const salesReturnsAdd = checkPermission('sales', 'returns', 'add');
const salesReturnsEdit = checkPermission('sales', 'returns', 'edit');
const salesReturnsDelete = checkPermission('sales', 'returns', 'delete');
const salesDamagesView = checkPermission('sales', 'damages', 'view');
const salesDamagesAdd = checkPermission('sales', 'damages', 'add');
const salesDamagesEdit = checkPermission('sales', 'damages', 'edit');
const salesDamagesDelete = checkPermission('sales', 'damages', 'delete');
const salesOrdersView = checkPermission('sales', 'orders', 'view');
const salesMarketingContentView = checkPermission('sales', 'marketingContent', 'view'); // F27 (24 Dec 2026): its own tick
const salesOrdersAdd = checkPermission('sales', 'orders', 'add');
const salesOrdersEdit = checkPermission('sales', 'orders', 'edit');
const salesOrdersDelete = checkPermission('sales', 'orders', 'delete');

// MOVED: Only Unit Managers and Super Admins can update product summary
salesRouter.post('/update-product-summary', authorizeRoles('Unit Manager', 'Superadmin'), (req, res) => {
  console.log('🔍 POST /update-product-summary called');
  console.log('User:', req.user ? { id: req.user.id, role: req.user.role, companyId: req.user.companyId } : 'No user');
  console.log('Body:', req.body);
  
  try {
    updateProductSalesSummaryHandler(req, res);
  } catch (error) {
    console.error('Error in update-product-summary route:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});


// Sales-specific dashboard routes
salesRouter.get('/summary', salesOrdersView, getSalesSummary);
salesRouter.get('/recent-orders', salesOrdersView, getSalesRecentOrders);

// Sales-specific order routes (filtered by individual salesperson)
salesRouter.get('/orders', salesOrdersView, getSalesOrders);

// Priority Products routes
salesRouter.get('/priority-products', salesOrdersView, getPriorityProducts);
salesRouter.post('/priority-products', salesOrdersAdd, addPriorityProduct);
salesRouter.delete('/priority-products/:id', salesOrdersDelete, removePriorityProduct);
salesRouter.post('/priority-products/usage', salesOrdersEdit, updatePriorityProductUsage);

// Cutoff time status for sales persons
salesRouter.get('/cutoff-time-status', salesOrdersView, getSalesCutoffTimeStatus);

// Sales-specific customer routes (filtered by salesperson assignment)
salesRouter.get('/customers', salesMyCustomersView, getSalespersonCustomers);

// Other salesperson-specific routes
salesRouter.get('/my-customers', salesMyCustomersView, getSalespersonCustomers);
salesRouter.get('/my-deliveries', salesMyDeliveriesView, getSalespersonDeliveries);
salesRouter.get('/my-invoices', salesMyInvoicesView, getSalespersonInvoices);
salesRouter.get('/refund-return', salesReturnsView, getSalespersonRefundReturns);
salesRouter.get('/returns', salesReturnsView, getSalespersonReturns);
salesRouter.get('/damages', salesDamagesView, getSalespersonDamages);
salesRouter.post('/create-return', salesReturnsAdd, createSalespersonReturn);
salesRouter.put('/update-return/:id', salesReturnsEdit, updateSalespersonReturn);
salesRouter.delete('/delete-return/:id', salesReturnsDelete, deleteSalespersonReturn);
salesRouter.post('/create-damage', salesDamagesAdd, createSalespersonDamage);
salesRouter.put('/update-damage/:id', salesDamagesEdit, updateSalespersonDamage);
salesRouter.delete('/delete-damage/:id', salesDamagesDelete, deleteSalespersonDamage);
salesRouter.get('/items', salesOrdersView, getSalespersonItems);
// Feature 73 (17 Dec 2026): the Price List quotation's Format panel — read with the same gate as its products; the
// controller lets only the Sales Head / Company Admin / Super Admin save.
salesRouter.get('/price-list-format', salesOrdersView, getPriceListFormat);
salesRouter.put('/price-list-format', salesOrdersView, savePriceListFormat);
// Feature 75 (18 Dec 2026): "Save as my default" / "Back to company format" — anyone who can make a price list, own record only.
salesRouter.put('/price-list-format/mine', salesOrdersView, saveMyPriceListFormat);
salesRouter.delete('/price-list-format/mine', salesOrdersView, clearMyPriceListFormat);
// Feature 60 slice 3 (15 Dec 2026): the Marketing Content page's Material window (no lead), the permission of its product search.
salesRouter.get('/material', salesMarketingContentView, salesMaterial);
salesRouter.get('/material/products', salesMarketingContentView, materialProducts);
salesRouter.post('/material/send', salesMarketingContentView, salesMaterialSend);
salesRouter.get('/plants', salesOrdersView, getSalesPlants);
salesRouter.post('/create-item', salesOrdersAdd, itemUpload.fields([{ name: 'image', maxCount: 1 }, { name: 'brochure', maxCount: 1 }]), createSalespersonItem);
// Security S5 (30 Nov 2026): a sale's invoice only within the caller's company.
salesRouter.get('/invoice/:id/pdf', salesOrdersView, (req, res, next) => companySaleParam(req, res, next, req.params.id), downloadInvoicePDF);
salesRouter.post('/send-quotation-email', salesOrdersEdit, sendQuotationEmailHandler);

export default salesRouter;