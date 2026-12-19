import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import { ownLeadParam } from '../middleware/salesOwnRecords.js'; // security S9
import { getQuotationDraft, saveQuotationDraft } from '../controllers/quotationDraftController.js'; // feature 76
import {
  createLead,
  getLeads,
  getLeadSourcesInUse, // 16 Dec: the Source filter's choices
  getLeadDashboardStats,
  getLeadById,
  getLeadQuotation,
  getLeadQuotationHistory,
  getLeadQuotationHistoryItem,
  updateLead,
  checkExistingLead,
  getRelatedLeads, // feature 51
  getAssignableUsers,
  markLeadAsWon,
  setLeadResultHandler, getLeadDiscipline, saveLeadDiscipline, getTeamFollowups, // feature 47
  getAutoAssign, saveAutoAssign, // feature 49
  getFailedLeads, retryFailedLead, dismissFailedLead, // feature 50 (b)
  setLeadCampaign, // feature 47 slice 3
  getLeadProductWarranty,
  requestPaymentCheck,
  updatePaymentCheckStatus,
  sendLeadToAccount,
  uploadLeadDocuments,
  addLeadDocument,
  // ─── New API Integration Routes ───────────────────────────────
  syncIndiamartLeads,
  syncIvrLeads,
  receiveIvrCallLog,
  receiveWebsiteWebhook,
  receiveAiBotWebhook, // feature 77
  receiveIndiamartWebhook,
  receiveGoogleAdsWebhook,
  verifyFacebookWebhook,
  receiveFacebookWebhook,
  getCallLogs,
  clickToCall
} from '../controllers/leadController.js';
import { scheduleMeeting, getMeeting, getMeetings, completeMeeting } from '../controllers/meetingController.js';
import { leadDocumentUpload } from '../middleware/leadDocumentUpload.js';
import { checkPermission, checkAnyPermission } from '../middleware/permissions.js';
import { leadMaterial, leadMaterialSend, leadMaterialAsk, materialProducts } from '../controllers/materialController.js'; // feature 60 slice 3

const router = express.Router();

// ─── Public Webhook Routes (No Auth — called by external services) ───────────
router.post('/ivr-webhook',        receiveIvrCallLog);
router.post('/website-webhook',    receiveWebsiteWebhook);
router.post('/ai-bot-webhook',     receiveAiBotWebhook); // feature 77: the company's AI Bot (key in X-Api-Key or ?q=)
router.post('/indiamart-webhook',  receiveIndiamartWebhook);
router.post('/google-ads-webhook', receiveGoogleAdsWebhook);
router.get('/facebook-webhook',    verifyFacebookWebhook);
router.post('/facebook-webhook',   receiveFacebookWebhook);

// ─── Authenticated Routes ─────────────────────────────────────────────────────
router.use(authenticateToken);
// Security S9 (30 Nov 2026): a Sales Employee reaches only their own records by id (middleware/salesOwnRecords.js).
router.param('id', ownLeadParam);

const leadsView = checkPermission('sales', 'leads', 'view');
const leadsAdd = checkPermission('sales', 'leads', 'add');
const leadsEdit = checkPermission('sales', 'leads', 'edit');
// Feature 64 (15 Dec 2026, security row 16): DELETE /:id removed — it erased a lead with no record, and no screen used it.
// A lead is only ever marked Lost.

// GET / (getLeads) and the payment-check update are also used by Accounts —
// the Payment Verifications page (module 'accounts', feature 'sales', same
// grant as leadPaymentRoutes.js) lists leads via this same endpoint and
// updates their paymentCheckStatus. Either grant is enough to pass these two
// routes; the controller itself already scopes what Accounts users can
// see/do (see getLeads' isAccounts handling and updatePaymentCheckStatus).
// Other lead routes stay on the plain sales.leads check.
const leadOrAccountsSales = [['sales', 'leads'], ['accounts', 'sales']];
const leadsViewOrAccountsSales = checkAnyPermission(leadOrAccountsSales, 'view');
const paymentCheckEdit = checkAnyPermission(leadOrAccountsSales, 'edit');

router.post('/',                          leadsAdd, createLead);
router.get('/',                           leadsViewOrAccountsSales, getLeads);
router.get('/dashboard-stats',            leadsView, getLeadDashboardStats);
router.get('/check',                      leadsView, checkExistingLead);
router.get('/sources-in-use',             leadsView, getLeadSourcesInUse); // 16 Dec: before '/:id'
router.get('/users',                      leadsView, getAssignableUsers);
// Feature 47 slice 1: the discipline settings (the Company Admin saves; checked in the handler), the team panel
// (Sales Head / Company Admin, checked in the handler), and Mark as Lost / Nurture / Reopen.
router.get('/discipline',                getLeadDiscipline);
router.put('/discipline',                saveLeadDiscipline);
router.get('/auto-assign',               getAutoAssign);   // feature 49
router.put('/auto-assign',               saveAutoAssign);  // feature 49
// Feature 50 (b): Failed leads (the Company Admin and the Sales Head, checked in the handlers). :fid, not :id (not a lead id).
router.get('/failed',                    getFailedLeads);
router.post('/failed/:fid/retry',        retryFailedLead);
router.post('/failed/:fid/dismiss',      dismissFailedLead);
router.get('/team-followups',            getTeamFollowups);

// Feature 37 (1 Dec 2026): /api-settings removed. Any Sales user could read every integration secret
// and overwrite them for every company. The Company Admin's own: /api/admin-settings/integrations.

// Sync Routes
router.post('/sync-indiamart',           leadsAdd, syncIndiamartLeads);
router.post('/sync-ivr',                 leadsAdd, syncIvrLeads);
router.post('/click-to-call',            leadsEdit, clickToCall);

// Lead-specific routes
// Feature 60 slice 3 (15 Dec 2026): the lead's Material window (ownLeadParam: a salesperson only their own leads).
router.get('/:id/material',               leadsView, leadMaterial);
router.get('/:id/material/products',      leadsView, materialProducts);
router.post('/:id/material/send',         leadsView, leadMaterialSend);
router.post('/:id/material/ask',          leadsView, leadMaterialAsk);
router.get('/:id/product-warranty',       leadsView, getLeadProductWarranty); // feature 43
router.get('/:id/quotation',              leadsView, getLeadQuotation);
router.get('/:id/quotation-history',      leadsView, getLeadQuotationHistory);
// Feature 76 (18 Dec 2026): the quotation saved on the server for "Update Quotation" (ownLeadParam guards :id).
router.get('/:id/quotation-draft',        leadsView, getQuotationDraft);
router.put('/:id/quotation-draft',        leadsEdit, saveQuotationDraft);
router.get('/:id/quotation-history/:historyId', leadsView, getLeadQuotationHistoryItem);
router.get('/:id',                        leadsView, getLeadById);
router.put('/:id',                        leadsEdit, updateLead);
router.put('/:id/payment-check',          paymentCheckEdit, updatePaymentCheckStatus);
router.post('/:id/request-payment-check', leadsEdit, requestPaymentCheck);
router.post('/:id/send-to-account',       leadsEdit, sendLeadToAccount);
router.post('/:id/upload-documents',      leadsEdit, leadDocumentUpload.fields([
  { name: 'po', maxCount: 1 },
  { name: 'paymentProof', maxCount: 1 },
  { name: 'quotation', maxCount: 1 }
]), uploadLeadDocuments);
router.post('/:id/add-document',          leadsEdit, leadDocumentUpload.single('file'), addLeadDocument);
router.post('/:id/won',                   leadsEdit, markLeadAsWon);
router.post('/:id/result',                leadsEdit, setLeadResultHandler); // feature 47
router.put('/:id/campaign',               setLeadCampaign); // feature 47 slice 3: the heads (checked in the handler)
router.get('/:id/call-logs',              leadsView, getCallLogs);
router.get('/:id/related',                leadsView, getRelatedLeads); // feature 51

// Meeting routes
router.post('/:id/meeting',              leadsAdd, scheduleMeeting);
router.put('/:id/meeting',               leadsEdit, scheduleMeeting);
router.get('/:id/meeting',               leadsView, getMeeting);
router.get('/:id/meetings',              leadsView, getMeetings);
router.put('/:id/meeting/:meetingId/complete', leadsEdit, completeMeeting);

export default router;

