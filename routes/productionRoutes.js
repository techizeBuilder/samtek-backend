import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import { checkPermission } from '../middleware/permissions.js';
import {
  getProductionExpenseCategories,
  createProductionExpense,
  getProductionExpenses,
  getProductionExpenseSummary,
  updateProductionExpense,
  deleteProductionExpense,
} from '../controllers/productionExpenseController.js';

const router = express.Router();

// Apply authentication to all routes
router.use(authenticateToken);

const expensesView = checkPermission('production', 'expenses', 'view');
const expensesAdd = checkPermission('production', 'expenses', 'add');
const expensesEdit = checkPermission('production', 'expenses', 'edit');
const expensesDelete = checkPermission('production', 'expenses', 'delete');

// The old batch-flow routes are all gone:
// - Security P3 (4 Dec 2026) removed /reports, /production-shift, /production-shift/:groupId and
//   PUT /ungrouped-items/production (pages in no menu; dev had no groups or batches).
// - Feature 44 (5 Dec 2026) removed /dashboard and /ungrouped-items: the Production Dashboard is rebuilt on
//   today's Production at /api/production-dashboard (routes/productionDashboard.routes.js).

// Production Expenses (labor, tools, job work, raw material, etc.)
router.get('/expenses/categories', expensesView, getProductionExpenseCategories);
router.get('/expenses/summary', expensesView, getProductionExpenseSummary);
router.get('/expenses', expensesView, getProductionExpenses);
router.post('/expenses', expensesAdd, createProductionExpense);
router.put('/expenses/:id', expensesEdit, updateProductionExpense);
router.delete('/expenses/:id', expensesDelete, deleteProductionExpense);

export default router;
