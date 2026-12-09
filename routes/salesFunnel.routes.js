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
import mongoose from 'mongoose';
import SalesTarget from '../models/SalesTarget.js';
import User from '../models/User.js';
import { indiaDate } from '../services/deviceSync/deviceProcess.js';
import { addMonth } from '../services/campaigns/alerts.js';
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
  const campaign = text(q.campaign);
  if (campaign && campaign !== 'none' && !isObjectIdString(campaign)) throw new BadQuery('Unknown campaign.');
  return {
    period, from: text(q.from), to: text(q.to),
    filters: { source: text(q.source), product: text(q.product), state: text(q.state), industry: text(q.industry), owner, campaign },
    hideOld: q.hideOld === '1' || q.hideOld === 'true',
  };
}
const handle = (fn) => async (req, res) => {
  try {
    res.json({ success: true, ...(await fn(companyOf(req), req)), generatedAt: new Date() });
  } catch (err) {
    if (err instanceof BadQuery || err instanceof RangeError400) return res.status(err.status || 400).json({ success: false, message: err.message });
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

// ── Feature 47 slice 4 (decision D): monthly targets. The company's five figures: the Company Admin. Per salesperson
// (orders won, billed): the Sales Head (and the Company Admin). ──
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const setsCompany = (u) => ['Company Admin', 'Super Admin', 'Superadmin'].includes(u?.role);
const setsPeople = (u) => setsCompany(u) || u?.role === 'Sales Head';
const monthOf = (v) => { const m = v === undefined || v === '' ? indiaDate(new Date()).slice(0, 7) : String(v); if (!MONTH_RE.test(m)) throw new BadQuery('Give the month like 2026-12.'); return m; };
const figure = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  if (!(Number.isFinite(n) && n >= 0 && n <= 1e12)) throw new BadQuery('Targets are numbers of 0 or more.');
  return Math.round(n * 100) / 100;
};
const forbid = () => { const e = new BadQuery('Access denied'); e.status = 403; return e; };
const targetView = (doc, month, u) => ({
  month, company: doc?.company || { leads: null, qualified: null, ordersWon: null, billed: null, collected: null },
  people: doc?.people || [], canSetCompany: setsCompany(u), canSetPeople: setsPeople(u),
});
router.get('/targets', handle(async (cid, req) => {
  const month = monthOf(req.query.month);
  return targetView(await SalesTarget.findOne({ companyId: cid, month }).lean(), month, req.user);
}));
router.put('/targets/company', handle(async (cid, req) => {
  if (!setsCompany(req.user)) throw forbid();
  const month = monthOf(req.body?.month), f = req.body?.figures || {};
  const company = Object.fromEntries(['leads', 'qualified', 'ordersWon', 'billed', 'collected'].map((k) => [k, figure(f[k])]));
  const doc = await SalesTarget.findOneAndUpdate({ companyId: cid, month }, { $set: { company, updatedBy: req.user._id, updatedByName: req.user.fullName || req.user.username } }, { upsert: true, new: true }).lean();
  return targetView(doc, month, req.user);
}));
router.put('/targets/people', handle(async (cid, req) => {
  if (!setsPeople(req.user)) throw forbid();
  const month = monthOf(req.body?.month);
  const list = Array.isArray(req.body?.people) ? req.body.people : [];
  if (list.length > 300 || list.some((p) => !isObjectIdString(p?.person))) throw new BadQuery('Unknown salesperson.');
  const users = await User.find({ _id: { $in: list.map((p) => p.person) }, companyId: { $in: [cid, new mongoose.Types.ObjectId(cid)] } }).select('fullName username').lean();
  const names = new Map(users.map((u) => [String(u._id), u.fullName || u.username]));
  if (users.length !== new Set(list.map((p) => String(p.person))).size) throw new BadQuery('Unknown salesperson.');
  const people = list.map((p) => ({ person: p.person, name: names.get(String(p.person)), ordersWon: figure(p.ordersWon), billed: figure(p.billed) }))
    .filter((p) => p.ordersWon != null || p.billed != null);
  const doc = await SalesTarget.findOneAndUpdate({ companyId: cid, month }, { $set: { people, updatedBy: req.user._id, updatedByName: req.user.fullName || req.user.username } }, { upsert: true, new: true }).lean();
  return targetView(doc, month, req.user);
}));
router.post('/targets/copy', handle(async (cid, req) => {
  if (!setsPeople(req.user)) throw forbid();
  const month = monthOf(req.body?.month);
  const prev = await SalesTarget.findOne({ companyId: cid, month: addMonth(month, -1) }).lean();
  if (!prev) throw new BadQuery('Last month has no targets to copy.');
  const $set = { people: prev.people || [], updatedBy: req.user._id, updatedByName: req.user.fullName || req.user.username };
  if (setsCompany(req.user)) $set.company = prev.company;
  const doc = await SalesTarget.findOneAndUpdate({ companyId: cid, month }, { $set }, { upsert: true, new: true }).lean();
  return targetView(doc, month, req.user);
}));

export default router;
