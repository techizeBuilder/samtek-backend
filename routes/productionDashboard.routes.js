// Feature 44 (5 Dec 2026): the Production Dashboard, rebuilt on today's Production.
// docs/client-features-2026-12/44-production-dashboard-{logic,plan}.md
// Production access (the menu's rule for the Dashboard item: the Production module with a View tick), own company.
// One request runs the parts together; Work Planning's board and people strip are read once and shared.
import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import { productionAccess } from '../middleware/permissions.js';
import { peopleToday } from '../services/crew/crewService.js';
import { loadOpenWork } from '../services/productionDashboard/openWork.js';
import { actionFor } from '../services/productionDashboard/action.js';
import { todayFor } from '../services/productionDashboard/today.js';
import { mineFor } from '../services/productionDashboard/mine.js';
import { monthFor } from '../services/productionDashboard/month.js';
import { attentionFor } from '../services/productionDashboard/attention.js';
import { PERIODS } from '../services/companyDashboard/month.js';

const router = express.Router();
router.use(authenticateToken, productionAccess);
router.use((req, res, next) => (req.user?.companyId ? next() : res.status(400).json({ success: false, message: 'This login has no company.' })));
const companyOf = (req) => String(req.user.companyId?._id || req.user.companyId);

// GET /?period=month|lastMonth|3m|year (This month by default)
router.get('/', async (req, res) => {
  try {
    const cid = companyOf(req);
    const period = PERIODS.includes(req.query.period) ? req.query.period : 'month';
    const [work, people, month] = await Promise.all([loadOpenWork(cid), peopleToday(cid), monthFor(cid, period)]);
    const [action, mine] = await Promise.all([actionFor(cid, work), mineFor(cid, req.user._id, work)]);
    res.json({ success: true, action, today: todayFor(work, people), mine, month, attention: attentionFor(work), generatedAt: new Date() });
  } catch (err) {
    console.error('[production dashboard]', err);
    res.status(500).json({ success: false, message: 'The dashboard could not be loaded.' });
  }
});

export default router;
