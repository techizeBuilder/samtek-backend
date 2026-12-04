import express from 'express';
import {
    getExpenses,
    createExpense,
    updateExpense,
    deleteExpense,
    getExpenseStats
} from '../controllers/expenseController.js';
import { authenticateToken } from '../middleware/auth.js';
import { checkPermission } from '../middleware/permissions.js';

const router = express.Router();

router.use(authenticateToken);

// Security row 7, A2 (3 Dec 2026): Accounts' "expenses" switch, the one the Accounts → Expenses menu item needs.
// Only the login was checked, so any employee (Store, Sales, a trainee) could list, add, edit and delete expenses.
const expenses = (action) => checkPermission('accounts', 'expenses', action);
router.get('/', expenses('view'), getExpenses);
router.post('/', expenses('add'), createExpense);
router.get('/stats', expenses('view'), getExpenseStats);
router.put('/:id', expenses('edit'), updateExpense);
router.delete('/:id', expenses('delete'), deleteExpense);

export default router;
