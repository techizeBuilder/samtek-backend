import express from 'express';
import { authenticateToken, authorizeRoles } from '../middleware/auth.js';
import {
  getAdminSettings,
  getCompanySmtp, addCompanySmtp, updateCompanySmtp, deleteCompanySmtp,
  getCompanyIntegrations, saveCompanyIntegration, revealIntegrationKey, getIntegrationHealth,
  leadStagesCrud,
  leadSourcesCrud,
  businessTypesCrud,
  documentTypesCrud,
  dispatchChecklistCrud,
  leadRejectReasonsCrud,
  salesChecklistCrud,
  hrmsDocumentTypesCrud,
  rolesCrud,
} from '../controllers/adminSettingsController.js';

const router = express.Router();
router.use(authenticateToken);

// Every "General" settings section below is platform-wide — one shared list
// configured by Super Admin, read by every company (see GlobalAdminSettings /
// GlobalSalesChecklist / GlobalSmtpSettings). Reads stay open to any
// authenticated role since Sales/Service/etc. all consume these lists; only
// the writes are Super-Admin-gated.
const superAdminOnly = authorizeRoles('Super Admin');

// ─── Full settings (read all) ─────────────────────────────────────────────────
router.get('/', getAdminSettings);

// ─── SMTP: the company's own mailboxes (feature 37, 1 Dec 2026) ──────────────────
// Company Admin only, own company; passwords never sent back (see adminSettingsController).
const companyAdminOwn = authorizeRoles('Company Admin');
router.get('/smtp', companyAdminOwn, getCompanySmtp);
router.post('/smtp', companyAdminOwn, addCompanySmtp);
router.put('/smtp/:id', companyAdminOwn, updateCompanySmtp);
router.delete('/smtp/:id', companyAdminOwn, deleteCompanySmtp);
// ─── Integrations: the company's own lead sources + WhatsApp (feature 37) ─────
router.get('/integrations', companyAdminOwn, getCompanyIntegrations);
router.get('/integrations/reveal', companyAdminOwn, revealIntegrationKey);
router.get('/integrations/health', companyAdminOwn, getIntegrationHealth); // feature 50
router.put('/integrations/:channel', companyAdminOwn, saveCompanyIntegration);

// ─── Lead Stages ──────────────────────────────────────────────────────────────
router.get('/lead-stages', leadStagesCrud.list);
router.post('/lead-stages', superAdminOnly, leadStagesCrud.add);
router.put('/lead-stages/:id', superAdminOnly, leadStagesCrud.update);
router.delete('/lead-stages/:id', superAdminOnly, leadStagesCrud.remove);
router.post('/lead-stages/reorder', superAdminOnly, leadStagesCrud.reorder);

// ─── Lead Sources ─────────────────────────────────────────────────────────────
router.get('/lead-sources', leadSourcesCrud.list);
router.post('/lead-sources', superAdminOnly, leadSourcesCrud.add);
router.put('/lead-sources/:id', superAdminOnly, leadSourcesCrud.update);
router.delete('/lead-sources/:id', superAdminOnly, leadSourcesCrud.remove);

// ─── Business Types ───────────────────────────────────────────────────────────
router.get('/business-types', businessTypesCrud.list);
router.post('/business-types', superAdminOnly, businessTypesCrud.add);
router.put('/business-types/:id', superAdminOnly, businessTypesCrud.update);
router.delete('/business-types/:id', superAdminOnly, businessTypesCrud.remove);

// ─── Document Types ───────────────────────────────────────────────────────────
router.get('/document-types', documentTypesCrud.list);
router.post('/document-types', superAdminOnly, documentTypesCrud.add);
router.put('/document-types/:id', superAdminOnly, documentTypesCrud.update);
router.delete('/document-types/:id', superAdminOnly, documentTypesCrud.remove);

// ─── Lead Reject Reasons ──────────────────────────────────────────────────────
router.get('/lead-reject-reasons', leadRejectReasonsCrud.list);
router.post('/lead-reject-reasons', superAdminOnly, leadRejectReasonsCrud.add);
router.put('/lead-reject-reasons/:id', superAdminOnly, leadRejectReasonsCrud.update);
router.delete('/lead-reject-reasons/:id', superAdminOnly, leadRejectReasonsCrud.remove);

// ─── Sales Checklist (Deal Won commitments, verified by Service team) ────────
router.get('/sales-checklist', salesChecklistCrud.list);
router.post('/sales-checklist', superAdminOnly, salesChecklistCrud.add);
router.put('/sales-checklist/:id', superAdminOnly, salesChecklistCrud.update);
router.delete('/sales-checklist/:id', superAdminOnly, salesChecklistCrud.remove);

// ─── Terms & Conditions / Additional Charges / Quotation Notes / Quotation
//     Number Setting are per-company now — managed by Sales Head via a request
//     that a Company Admin approves (leadSettingRequestRoutes.js), not here. ──

// ─── Dispatch Checklist ───────────────────────────────────────────────────────
router.get('/dispatch-checklist', dispatchChecklistCrud.list);
// Feature 28 (24 Nov 2026): per company, set by that company's Company Admin.
const companyAdminOnly = authorizeRoles('Company Admin');
router.post('/dispatch-checklist', companyAdminOnly, dispatchChecklistCrud.add);
router.put('/dispatch-checklist/:id', companyAdminOnly, dispatchChecklistCrud.update);
router.delete('/dispatch-checklist/:id', companyAdminOnly, dispatchChecklistCrud.remove);

// ─── HRMS: Upload Document Settings ───────────────────────────────────────────
router.get('/hrms-document-types', hrmsDocumentTypesCrud.list);
router.post('/hrms-document-types', companyAdminOnly, hrmsDocumentTypesCrud.add);
router.put('/hrms-document-types/:id', companyAdminOnly, hrmsDocumentTypesCrud.update);
router.delete('/hrms-document-types/:id', companyAdminOnly, hrmsDocumentTypesCrud.remove);

// ─── HRMS: Role Setting ────────────────────────────────────────────────────────
// Left with its original broader write access (Super Admin / HR-Admin /
// Company Admin) — unchanged from before this platform-wide migration.
// Feature 28: per company now (the controller works on the caller's own company), so HR-Admin /
// Company Admin manage only their own company's custom roles.
// Feature 34 (26 Nov 2026, decision L): only the Company Admin makes and changes custom roles;
// HR sees them (GET) to give them on Add User.
const canManageRoles = authorizeRoles('Company Admin');
router.get('/roles', rolesCrud.list);
router.post('/roles', canManageRoles, rolesCrud.add);
router.put('/roles/:id', canManageRoles, rolesCrud.update);
router.delete('/roles/:id', canManageRoles, rolesCrud.remove);

export default router;
