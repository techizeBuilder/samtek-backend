// Feature 47 slice 2 (9 Dec 2026): the Sales Funnel page (report + dashboard).
// docs/client-features-2026-12/47-marketing-slice2-funnel-logic.md, -plan.md
// Who: the Company Admin, and whoever has the "Sales Funnel" View tick in Sales or Marketing (decision H). Own company only.
import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import { salesFunnelAccess } from '../middleware/permissions.js';
import { isObjectIdString } from '../middleware/validIds.js';
import { funnelReport, funnelOptions, funnelCities } from '../services/salesFunnel/funnel.js';
import { duplicateReport } from '../services/salesFunnel/duplicates.js';
import { funnelDashboard } from '../services/salesFunnel/dashboard.js';
import { FUNNEL_PERIODS, RangeError400 } from '../services/salesFunnel/ranges.js';

const router = express.Router();
router.use(authenticateToken, salesFunnelAccess);
router.use((req, res, next) => (req.user?.companyId ? next() : res.status(400).json({ success: false, message: 'This login has no company.' })));
const companyOf = (req) => String(req.user.companyId?._id || req.user.companyId);

class BadQuery extends Error {}
const text = (v) => {
  if (v === undefined || v === null || v === '') return undefined;
  if (typeof v !== 'string' || v.length > 80) throw new BadQuery('A filter is too long.');
  return v.trim() || undefined;
};
/** The query as the services take it: { period, from, to, filters, hideOld }. */
function readQuery(q) {
  const period = q.period === undefined ? 'month' : String(q.period);
  if (!FUNNEL_PERIODS.includes(period)) throw new BadQuery('Unknown period.');
  const owner = text(q.owner);
  if (owner && owner !== 'none' && !isObjectIdString(owner)) throw new BadQuery('Unknown salesperson.');
  return {
    period, from: text(q.from), to: text(q.to),
    filters: { source: text(q.source), product: text(q.product), state: text(q.state), industry: text(q.industry), owner },
    hideOld: q.hideOld === '1' || q.hideOld === 'true',
  };
}
const handle = (fn) => async (req, res) => {
  try {
    res.json({ success: true, ...(await fn(companyOf(req), req)), generatedAt: new Date() });
  } catch (err) {
    if (err instanceof BadQuery || err instanceof RangeError400) return res.status(400).json({ success: false, message: err.message });
    console.error('[sales funnel]', err);
    res.status(500).json({ success: false, message: 'The report could not be loaded.' });
  }
};

// GET /report?period=month|lastMonth|3m|fy|custom&from&to&source&product&state&industry&owner&hideOld
router.get('/report', handle((cid, req) => funnelReport(cid, readQuery(req.query))));
// GET /options?period&from&to: the filter choices for the period
router.get('/options', handle((cid, req) => { const q = readQuery(req.query); return funnelOptions(cid, q); }));
// GET /duplicates?(same as /report)
router.get('/duplicates', handle((cid, req) => duplicateReport(cid, readQuery(req.query))));
// GET /cities?state=…&(same as /report)
router.get('/cities', handle((cid, req) => {
  const state = text(req.query.state);
  if (!state) throw new BadQuery('Which state?');
  return funnelCities(cid, { ...readQuery(req.query), state });
}));

// GET /dashboard: today, this month (vs the same days last month), the team, the last 6 months (part B)
router.get('/dashboard', handle((cid) => funnelDashboard(cid)));

export default router;
