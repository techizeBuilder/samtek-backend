import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import { ownLeadParam } from '../middleware/salesOwnRecords.js'; // security S9
import { checkPermission, checkAnyPermission } from '../middleware/permissions.js';
import {
  getLeadsForPayment,
  addLeadPayment,
  getLeadPayments,
  updateLeadPaymentStatus,
  getLeadPaymentSummary,
  getBankAccounts
} from '../controllers/leadPaymentController.js';

const router = express.Router();

router.use(authenticateToken);
// Security S9 (30 Nov 2026): a Sales Employee reaches only their own records by id (middleware/salesOwnRecords.js).
router.param('leadId', ownLeadParam);

// Lead payments live under Accounts' "Sales" area (same feature key as
// NOC Requests, Packed Orders, Order Forms, etc. in roleModulesConfig.js).
const salesView = checkPermission('accounts', 'sales', 'view');
const salesAdd = checkPermission('accounts', 'sales', 'add');
const salesEdit = checkPermission('accounts', 'sales', 'edit');

// Get leads sent to account for payment processing
router.get('/leads', salesView, getLeadsForPayment);

// Get bank accounts for payment selection — Sales now picks one too when
// submitting a payment-check request (see leadController.uploadLeadDocuments);
// getBankAccounts itself strips the balance for non-Accounts roles.
router.get('/bank-accounts', checkAnyPermission([['sales', 'leads'], ['accounts', 'sales']], 'view'), getBankAccounts);

// Add advanced payment for a lead
router.post('/', salesAdd, addLeadPayment);

// Get all lead payments
// Security S11 (30 Nov 2026): the Sales Payment Requests page reads this list (it needed Accounts' switch, so Sales
// got 403). Sales' Payment Requests switch may read it; a Sales Employee sees only their own leads' payments.
router.get('/', checkAnyPermission([['accounts', 'sales'], ['sales', 'paymentRequests']], 'view'), getLeadPayments);

// Get payment summary for a specific lead — also readable by Sales (Accounts'
// own accounts.sales.view stays valid too) since the Sales Order Form auto-
// fills its Payment Details from here (see OrderFormModal.jsx prefillFromLead).
router.get('/lead/:leadId', checkAnyPermission([['accounts', 'sales'], ['sales', 'leads']], 'view'), getLeadPaymentSummary);

// Update payment status (verify/reject)
router.put('/:id/status', salesEdit, updateLeadPaymentStatus);

export default router;