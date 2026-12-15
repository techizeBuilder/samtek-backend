// Feature 42 (2 Dec 2026): the Company Admin's dashboard. docs/client-features-2026-12/42-company-admin-dashboard-*.md
// The Company Admin only, their own company (req.user.companyId). Money follows the money rule (decision K): billed
// figures only; the cash comes only from GET /cash, which the page calls at the hidden double-click (decision P).
import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import { waitingFor } from '../services/companyDashboard/waiting.js';
import { todayFor } from '../services/companyDashboard/today.js';
import { monthFor, cashFor, PERIODS } from '../services/companyDashboard/month.js';
import { marketingCard } from '../services/marketing/dashboard.js'; // feature 59

const router = express.Router();
router.use(authenticateToken);
router.use((req, res, next) => {
  if (req.user?.role !== 'Company Admin' || !req.user.companyId) {
    return res.status(403).json({ success: false, message: 'Only the Company Admin has this dashboard.' });
  }
  next();
});
const companyOf = (req) => String(req.user.companyId?._id || req.user.companyId);

router.get('/', async (req, res) => {
  try {
    const cid = companyOf(req);
    const period = PERIODS.includes(req.query.period) ? req.query.period : 'month';
    const [waiting, today, month] = await Promise.all([waitingFor(cid), todayFor(cid), monthFor(cid, period)]);
    res.json({ success: true, waiting, today, month, generatedAt: new Date() });
  } catch (err) {
    console.error('[company dashboard]', err);
    res.status(500).json({ success: false, message: 'The dashboard could not be loaded.' });
  }
});

// Feature 59: the Marketing card, loaded by itself so the dashboard doesn't wait for it.
router.get('/marketing', async (req, res) => {
  try {
    const period = PERIODS.includes(req.query.period) ? req.query.period : 'month';
    res.json({ success: true, ...(await marketingCard(companyOf(req), period)) });
  } catch (err) {
    console.error('[company dashboard marketing]', err);
    res.status(500).json({ success: false, message: 'Could not be loaded.' });
  }
});

// The hidden cash view (decision P): the page calls this only at the double-click. Never part of GET /.
router.get('/cash', async (req, res) => {
  try {
    const period = PERIODS.includes(req.query.period) ? req.query.period : 'month';
    res.json({ success: true, ...(await cashFor(companyOf(req), period)) });
  } catch (err) {
    console.error('[company dashboard cash]', err);
    res.status(500).json({ success: false, message: 'Could not be loaded.' });
  }
});

export default router;
