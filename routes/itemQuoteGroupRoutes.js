import express from 'express';
import {
  createItemQuoteGroup,
  updateGroupSelection,
  updateGroupQuantity,
  listOpenGroups,
  getEligibleVendorsForGroup,
  createQuoteForGroup,
  syncBidToGroupQuantity,
  autoSelectGroups,
  getRfqBoard,
  getQuoteHistory,
  getGroupStockDetail,
  getSelectionCheck,
} from '../controllers/itemQuoteGroupController.js';
import { authenticateToken as authenticateUser } from '../middleware/auth.js';
// Purchase separated from Accounts (2026-11-16): docs/purchase-separation/01-logic.md.
import { purchaseGate } from '../middleware/purchaseGates.js';

const router = express.Router();

router.use(authenticateUser);

// Item-wise PR consolidation (2026-10). Security row 7, A6 (3 Dec 2026): Purchase only. These routes used the
// purchase-request rule "Purchase or Store's Purchase Orders", so a Store Employee could create quotes and pick the
// winning vendor through the API, though no Store screen calls them: quotes and vendor choice are the purchaser's
// RFQ/PO page (RfqPoTab, RfqItemList, RfqVendorList, PoReviewDialog, StockContext). The purchase-request routes keep
// the shared rule, which Store really uses to raise and receive.
const purchasesView = purchaseGate('view');
const purchasesAdd = purchaseGate('add');
const purchasesEdit = purchaseGate('edit');

// RFQ/PO page (procurement-v2) — select-everything-by-default + one-call board
router.post('/auto-select', purchasesAdd, autoSelectGroups);
router.get('/board', purchasesView, getRfqBoard);
router.get('/quote-history', purchasesView, getQuoteHistory);
// Gap 12 (2026-10-09): the PO review's vendor selection check (read-only).
router.post('/selection-check', purchasesView, getSelectionCheck);
router.get('/', purchasesView, listOpenGroups);
router.post('/', purchasesAdd, createItemQuoteGroup);
router.put('/:id/selection', purchasesEdit, updateGroupSelection);
router.patch('/:id', purchasesEdit, updateGroupQuantity);
router.get('/:id/eligible-vendors', purchasesView, getEligibleVendorsForGroup);
// Gap 9 (2026-10-09): the card's stock pop-up.
router.get('/:id/stock-detail', purchasesView, getGroupStockDetail);
router.post('/:id/quotes', purchasesAdd, createQuoteForGroup);
router.patch('/quotes/:id/sync', purchasesEdit, syncBidToGroupQuantity);

export default router;
