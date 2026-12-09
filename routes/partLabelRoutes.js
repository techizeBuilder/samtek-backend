import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import { checkPermission } from '../middleware/permissions.js';
import { validIds } from '../middleware/validIds.js';
import { listPartLabels, listPartLabelGroups, getWaitingForItem, postPartLabelsBulk, getLabelCandidates, putPartLabel } from '../controllers/partLabelController.js';

// Store → Label carriers (serial number work step 2, 2026-10-31). Store labels;
// the Company Admin can look.
const router = express.Router();
router.use(authenticateToken);

const ADMIN_ROLES = ['Company Admin', 'Super Admin', 'Superadmin'];
const isStore = (req) => /store/i.test(String(req.user?.role || ''));
const canView = (req, res, next) => (isStore(req) || ADMIN_ROLES.includes(req.user?.role) ? next() : res.status(403).json({ success: false, message: 'Store only.' }));
// Security row 11 T5 (7 Dec 2026): Store's role AND its Inventory add tick (test-1's Store Employee has view + add), so a
// view-only Store login can't label.
const inventoryAdd = checkPermission('Store', 'inventory', 'add');
const canLabel = (req, res, next) => (isStore(req) ? inventoryAdd(req, res, next) : res.status(403).json({ success: false, message: 'Only Store labels parts.' }));

router.get('/', canView, listPartLabels);
router.get('/groups', canView, listPartLabelGroups);
router.get('/waiting/:itemId', canView, validIds, getWaitingForItem);
router.post('/bulk', canLabel, postPartLabelsBulk);
router.get('/:id/candidates', canView, validIds, getLabelCandidates);
router.put('/:id', canLabel, validIds, putPartLabel);

export default router;
