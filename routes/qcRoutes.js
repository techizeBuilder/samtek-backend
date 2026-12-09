import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import { checkPermission } from '../middleware/permissions.js';
import { validIds } from '../middleware/validIds.js'; // security row 12 Q3: bad ids → 400
import {
  getDashboard,
  getQCJobs,
  getQCJob,
  createQCJob,
  startInspection,
  updateChecklistItem,
  submitDecision,
  saveJobChecks,
  saveUnitStepChecks,
  saveBatchStepChecks,
  savePartChecks,
  addChecklistItem,
  removeChecklistItem,
  syncRDToQCJob,
  decidePartCheck,
  decideChildPartUnit,
  submitBatchQcDecision,
  getQcDepartmentUsers,
} from '../controllers/qcController.js';
import { qcRejectionPhotoUpload } from '../middleware/qcRejectionPhotoUpload.js';

const router = express.Router();
router.use(authenticateToken);

const dashboardView = checkPermission('quality-control', 'dashboard', 'view');

const qcJobsView = checkPermission('quality-control', 'qcJobs', 'view');
const qcJobsEdit = checkPermission('quality-control', 'qcJobs', 'edit');

// POST /jobs (createQCJob) is deliberately gated under qcInward, not qcJobs:
// confirmed via frontend (QCInward.jsx's createJob() call) that new QC jobs
// are actually created from the QC Inward Entry page as part of goods-inward
// inspection intake, not from the QC Jobs list page. Gating it under qcJobs
// would 403 the Inward Entry page for a user who only has qcInward access.
const qcInwardAdd = checkPermission('quality-control', 'qcInward', 'add');

// GET /jobs/:id and PUT /jobs/:id/sync-rd are both called directly from
// QCInspection.jsx (confirmed in frontend) as part of loading/syncing a job
// before/while inspecting it, so they're gated under qcInspection rather than
// qcJobs.
const qcInspectionView = checkPermission('quality-control', 'qcInspection', 'view');
const qcInspectionAdd = checkPermission('quality-control', 'qcInspection', 'add');
const qcInspectionEdit = checkPermission('quality-control', 'qcInspection', 'edit');
const qcInspectionDelete = checkPermission('quality-control', 'qcInspection', 'delete');

// ── Dashboard ─────────────────────────────────────────────────────────────────
router.get('/dashboard', dashboardView, getDashboard);
router.put('/jobs/:id/sync-rd', qcInspectionEdit, validIds, syncRDToQCJob);
// Inspector picker (2026-09-26) — gated under qcInspectionView, same as
// loading the job itself, not HRMS's employee-management permission (see
// getQcDepartmentUsers's own comment).
router.get('/department-users', qcInspectionView, getQcDepartmentUsers);
// ── QC Jobs ───────────────────────────────────────────────────────────────────
router.get('/jobs', qcJobsView, getQCJobs);
router.get('/jobs/:id', qcInspectionView, validIds, getQCJob);
router.post('/jobs', qcInwardAdd, createQCJob);
// Security row 12 Q1 (7 Dec 2026): PUT /jobs/:id REMOVED. It copied the whole body onto the job (status "Passed" with no
// inspection, the company, the item, the creator), and no screen called it. Copy: D:/cs/db-backups/sec-q-qc-2026-12-07/.

// ── Inspection workflow ───────────────────────────────────────────────────────
router.put('/jobs/:id/start', qcInspectionEdit, validIds, startInspection);
router.put('/jobs/:id/checklist/:itemId', qcInspectionEdit, validIds, updateChecklistItem);
router.post('/jobs/:id/checklist', qcInspectionAdd, validIds, addChecklistItem);
router.delete('/jobs/:id/checklist/:itemId', qcInspectionDelete, validIds, removeChecklistItem);
// Photos of rejected material ride on the decision (multipart, 2026-10-30).
router.put('/jobs/:id/decision', qcInspectionEdit, validIds, qcRejectionPhotoUpload, submitDecision);
// "Save checks" — the rows QC checked, no decision (2026-10-30).
router.put('/jobs/:id/checks', qcInspectionEdit, validIds, saveJobChecks);
router.put('/jobs/:id/units/:unitNumber/checks', qcInspectionEdit, validIds, saveUnitStepChecks);
router.put('/jobs/:id/batch-steps/checks', qcInspectionEdit, validIds, saveBatchStepChecks);
router.put('/jobs/:id/parts/:partCheckId/checks', qcInspectionEdit, validIds, savePartChecks);
// Sub Child Part review, in-house/outsource manufactured products only —
// same qcInspection gate as everything else on the job detail page.
router.put('/jobs/:id/parts/:partCheckId/decision', qcInspectionEdit, validIds, qcRejectionPhotoUpload, decidePartCheck);
// Child Part per-unit review (2026-09-16) — same gate, sibling shape.
router.put('/jobs/:id/units/:unitNumber/decision', qcInspectionEdit, validIds, qcRejectionPhotoUpload, decideChildPartUnit);
// QC multi-checkpoint redesign (slice 2, 2026-09-26) — Sub Child Part's own
// whole-batch decision, a quantity split not a per-unit Pass/Reject.
router.put('/jobs/:id/batch-steps/decision', qcInspectionEdit, validIds, qcRejectionPhotoUpload, submitBatchQcDecision);

export default router;
