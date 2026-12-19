// Feature 66 slice 1 (15 Dec 2026): /api/ads-reporting — Google Ads reporting (read only).
//   The Super Admin: the ERP's Google key (/platform/google). The Company Admin: the company's account number, Test
//   connection, Pull now (/google). services/ads/googleAdsReporting.js; docs/client-features-2026-12/66-google-ads-slice1-plan.md
import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import {
  ReportingError, platformKeyView, savePlatformKey, removePlatformKey, settingsView, saveSettings, testConnection, pullNow,
} from '../services/ads/googleAdsReporting.js';
import * as meta from '../services/ads/metaAdsReporting.js'; // feature 67: Meta ads reporting (/meta)

const router = express.Router();
router.use(authenticateToken);
const only = (roles, message) => (req, res, next) => (roles.includes(req.user?.role) && (roles.includes('Company Admin') ? !!req.user.companyId : true)
  ? next() : res.status(403).json({ success: false, message }));
const superAdmin = only(['Super Admin', 'Superadmin'], 'Only the Super Admin sets the ERP\'s Google key.');
const companyAdmin = only(['Company Admin'], 'Only the Company Admin sets up Google Ads reporting.');
const handle = (fn) => async (req, res) => {
  try { res.json({ success: true, ...(await fn(req)) }); } catch (err) {
    if (err instanceof ReportingError || err instanceof meta.MetaReportingError) return res.status(err.status).json({ success: false, message: err.message });
    console.error('[ads reporting]', err);
    res.status(500).json({ success: false, message: 'Something went wrong.' });
  }
};

router.get('/platform/google', superAdmin, handle(() => platformKeyView()));
router.put('/platform/google', superAdmin, handle((req) => savePlatformKey(req.user, req.body?.key)));
router.delete('/platform/google', superAdmin, handle(() => removePlatformKey()));

router.get('/google', companyAdmin, handle((req) => settingsView(req.user.companyId)));
router.put('/google', companyAdmin, handle((req) => saveSettings(req.user.companyId, req.body)));
router.post('/google/test', companyAdmin, handle(async (req) => ({ result: await testConnection(req.user.companyId) })));
router.post('/google/pull', companyAdmin, handle(async (req) => ({ result: await pullNow(req.user.companyId) })));

// Feature 67 (19 Dec 2026): Meta ads reporting — the company's own token + ad account id (decision N).
const metaAdmin = only(['Company Admin'], 'Only the Company Admin sets up Meta ads reporting.');
router.get('/meta', metaAdmin, handle((req) => meta.settingsView(req.user.companyId)));
router.put('/meta', metaAdmin, handle((req) => meta.saveSettings(req.user.companyId, req.body)));
router.post('/meta/test', metaAdmin, handle(async (req) => ({ result: await meta.testConnection(req.user.companyId) })));
router.post('/meta/pull', metaAdmin, handle(async (req) => ({ result: await meta.pullNow(req.user.companyId) })));

export default router;
