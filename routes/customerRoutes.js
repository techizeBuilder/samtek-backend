import express from 'express';
import { authenticateToken as auth } from '../middleware/auth.js';
import { ownCustomer, selfSalesperson } from '../middleware/salesOwnRecords.js'; // security S4, S9
import { checkAnyPermission } from '../middleware/permissions.js';
// Security S4 (30 Nov 2026): the customer routes checked only the login, so any role (Store, HR …) reached them.
// Now the switches of the pages that use customers: Sales (My Customers / Orders / Leads), Accounts (Customer
// Master, Sales), Store (orders, view only) and the Customers page.
const CUSTOMER_PAGES = [['sales', 'myCustomers'], ['sales', 'orders'], ['sales', 'leads'], ['accounts', 'sales'], ['customers', 'addEditView']];
const custView = checkAnyPermission([...CUSTOMER_PAGES, ['Store', 'orders'], ['store', 'orders']], 'view');
const custAdd = checkAnyPermission(CUSTOMER_PAGES, 'add');
const custEdit = checkAnyPermission(CUSTOMER_PAGES, 'edit');
const custDelete = checkAnyPermission(CUSTOMER_PAGES, 'delete');
import {
  getCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  getCustomerStats,
  exportCustomersToExcel,
  validateCustomer,
  validateCustomerQuery,
  getSalespeople,
  getCustomerDropdownList,
  getCustomersBySalesperson,
  getCustomerOrderFinancials
} from '../controllers/customerController.js';
import { inspectDatabaseRoute } from '../utils/inspectDatabase.js';

const router = express.Router();

// Utility routes (must be before /:id route)
// Security (27 Nov 2026): /customers/reset-collection (dropped every company's customers) and /customers/seed removed.
router.get('/customers/stats', auth, custView, getCustomerStats);
router.get('/customers/export', auth, custView, exportCustomersToExcel);
// (30 Nov 2026) POST /customers/import removed: unused, and it overwrote other companies' customers.
// Security F2 (27 Nov 2026): GET /customers/recalc-balances removed (any login rewrote every company's customer balances; nothing used it).

// New dropdown and salesperson-customer APIs
router.get('/customers/dropdown/list', auth, custView, getCustomerDropdownList);
router.get('/customers/salespeople', auth, custView, getSalespeople);
// Security S9 (30 Nov 2026): a Sales Employee reaches only their own records by id (middleware/salesOwnRecords.js).
router.get('/customers/salesperson/:salespersonId', auth, custView, selfSalesperson, getCustomersBySalesperson);

// Order-wise financial breakdown (must be before /:id route)
router.get('/customers/:id/order-financials', auth, custView, ownCustomer, getCustomerOrderFinancials);

// Customer CRUD routes
router.get('/customers', auth, custView, getCustomers);
router.post('/customers', auth, custAdd, createCustomer);
router.get('/customers/:id', auth, custView, ownCustomer, getCustomerById);
router.put('/customers/:id', auth, custEdit, ownCustomer, updateCustomer);
router.delete('/customers/:id', auth, custDelete, ownCustomer, deleteCustomer);

export default router;