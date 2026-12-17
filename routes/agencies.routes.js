// Feature 62 (15 Dec 2026): /api/marketing/agencies — services/marketing/agencies.js does the work.
// Access as Campaigns: the Company Admin by role, others by the Marketing → Agencies tick (View / Add / Edit).
// The pickers (/options: the Library's "Made by agency", the campaign form) for the Marketing roles and the Company Admin.
import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import { userHasPermission } from '../middleware/permissions.js';
import { listBills, addBill, editBill, sendAgain, decideBill, deleteBill } from '../services/marketing/agencyBills.js'; // slice 2
import { AgencyError, listAgencies, createAgency, editAgency, agencyPage, getMonth, saveMonth, copyMonth, addGiven, takeBack, exitAgency, reopenAgency, agencyOptions } from '../services/marketing/agencies.js';

const router = express.Router();
router.use(authenticateToken);
router.use((req, res, next) => (req.user?.companyId ? next() : res.status(400).json({ success: false, message: 'This login has no company.' })));

export const hasAgencyAccess = (u, action = 'view') => !!u && (u.role === 'Company Admin' || userHasPermission(u, 'marketing', 'agencies', action));
const can = (action) => (req, res, next) => (hasAgencyAccess(req.user, action) ? next() : res.status(403).json({ success: false, message: 'Access denied' }));
const PICKERS = ['Company Admin', 'Marketing Head', 'Marketing Employee'];
const handle = (fn) => async (req, res) => {
  try { res.json({ success: true, ...(await fn(req)) }); } catch (err) {
    if (err instanceof AgencyError) return res.status(err.status).json({ success: false, message: err.message });
    console.error('[agencies]', err);
    res.status(500).json({ success: false, message: 'Something went wrong.' });
  }
};

router.get('/options', (req, res, next) => (PICKERS.includes(req.user.role) || hasAgencyAccess(req.user) ? next() : res.status(403).json({ success: false, message: 'Access denied' })), handle((req) => agencyOptions(req.user)));
router.get('/', can('view'), handle((req) => listAgencies(req.user, req.query)));
router.post('/', can('add'), handle((req) => createAgency(req.user, req.body || {})));
router.get('/:id', can('view'), handle((req) => agencyPage(req.user, req.params.id)));
router.put('/:id', can('edit'), handle((req) => editAgency(req.user, req.params.id, req.body || {})));
router.get('/:id/months/:month', can('view'), handle((req) => getMonth(req.user, req.params.id, req.params.month)));
router.put('/:id/months/:month', can('edit'), handle((req) => saveMonth(req.user, req.params.id, req.params.month, req.body || {})));
router.post('/:id/months/:month/copy', can('edit'), handle((req) => copyMonth(req.user, req.params.id, req.params.month)));
router.post('/:id/given', can('edit'), handle((req) => addGiven(req.user, req.params.id, req.body || {})));
router.post('/:id/given/:itemId/back', can('edit'), handle((req) => takeBack(req.user, req.params.id, req.params.itemId, { undo: req.body?.undo === true })));
router.post('/:id/exit', can('edit'), handle((req) => exitAgency(req.user, req.params.id, req.body || {})));
router.post('/:id/reopen', can('edit'), handle((req) => reopenAgency(req.user, req.params.id)));
// Slice 2: the agency's bills. Added / changed by the Agencies Edit tick; decided only by the Company Admin (the service checks).
router.get('/:id/bills', can('view'), handle((req) => listBills(req.user, req.params.id)));
router.post('/:id/bills', can('edit'), handle((req) => addBill(req.user, req.params.id, req.body || {})));
router.put('/:id/bills/:billId', can('edit'), handle((req) => editBill(req.user, req.params.id, req.params.billId, req.body || {})));
router.post('/:id/bills/:billId/send', can('edit'), handle((req) => sendAgain(req.user, req.params.id, req.params.billId)));
router.post('/:id/bills/:billId/decide', can('edit'), handle((req) => decideBill(req.user, req.params.id, req.params.billId, req.body || {})));
router.delete('/:id/bills/:billId', can('edit'), handle((req) => deleteBill(req.user, req.params.id, req.params.billId)));

export default router;
