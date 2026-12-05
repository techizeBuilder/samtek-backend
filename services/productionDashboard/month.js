// Feature 44, section 3: "This month" (or another period) and the 6-month chart. logic doc §3, decisions D–F.
// Each figure has the period before (the same length of time just before, as on the Company Admin's dashboard).
// Bounded by the period: orders by completedAt (indexed company + completedAt), step runs by completedAt (indexed),
// expenses by date, reworks on orders changed since the period began (indexed company + updatedAt).
import mongoose from 'mongoose';
import ProductionOrder from '../../models/ProductionOrder.js';
import StepRun from '../../models/StepRun.js';
import ProductionExpense from '../../models/ProductionExpense.js';
import { periodRanges } from '../companyDashboard/month.js';
import { indiaDate } from '../deviceSync/deviceProcess.js';
import { timingBand } from '../score/scoreCalc.js';
import { teamScores } from '../score/scoreService.js';
import { productionUserQuery } from '../../controllers/scorecardController.js';

const TZ = 'Asia/Kolkata';
const KINDS = ['Machine', 'ChildPart', 'SubChildPart'];
const pair = (cur, prev) => ({ cur, prev, change: prev ? Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10 : null });
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);

/** Orders completed in [a, b]: by kind, units, and how many on or before their delivery date (India days). */
async function completedIn(cid, a, b) {
  const rows = await ProductionOrder.aggregate([
    { $match: { company: cid, status: 'Completed', completedAt: { $gte: a, $lte: b } } },
    { $project: {
      kind: { $ifNull: ['$orderKind', 'Machine'] },
      units: { $max: [1, { $ifNull: ['$orderQuantity', 1] }] },
      onTime: { $cond: [{ $and: [{ $gt: ['$deliveryDate', ''] }, { $lte: [{ $dateToString: { format: '%Y-%m-%d', date: '$completedAt', timezone: TZ } }, '$deliveryDate'] }] }, 1, 0] },
    } },
    { $group: { _id: '$kind', n: { $sum: 1 }, units: { $sum: '$units' }, onTime: { $sum: '$onTime' } } },
  ]);
  const byKind = Object.fromEntries(KINDS.map((k) => [k, 0]));
  let n = 0, units = 0, onTime = 0;
  for (const r of rows) { byKind[KINDS.includes(r._id) ? r._id : 'Machine'] += r.n; n += r.n; units += r.units; onTime += r.onTime; }
  return { n, units, onTime, byKind };
}

/** Steps finished in [a, b] with planned hours: Early / On time / Late (the performance score's own rule). */
async function timingIn(cid, a, b) {
  const runs = await StepRun.find({ company: cid, completedAt: { $gte: a, $lte: b }, rework: { $ne: true }, plannedHours: { $gt: 0 } })
    .select('plannedHours workingHours').lean();
  const out = { Early: 0, 'On time': 0, Late: 0 };
  for (const r of runs) { const band = timingBand(r.plannedHours, r.workingHours); if (band) out[band] += 1; }
  return out;
}

/** QC sent-backs dated in [a, b]: each rework entry on a step counts once. */
async function reworksIn(cid, a, b) {
  const from = indiaDate(a), to = indiaDate(b);
  const orders = await ProductionOrder.find({ company: cid, updatedAt: { $gte: a } })
    .select('processes.reworks.date extraUnits.processes.reworks.date').lean();
  let n = 0;
  for (const o of orders) {
    for (const p of [...(o.processes || []), ...(o.extraUnits || []).flatMap((u) => u.processes || [])]) {
      for (const r of p.reworks || []) if (r.date && r.date >= from && r.date <= to) n += 1;
    }
  }
  return n;
}

async function expensesIn(cid, a, b) {
  const [r] = await ProductionExpense.aggregate([{ $match: { companyId: cid, date: { $gte: a, $lte: b } } }, { $group: { _id: null, s: { $sum: '$amount' } } }]);
  return Math.round((r?.s || 0) * 100) / 100;
}

/** The last 6 India months (this one included), completed orders by kind. */
async function chartFor(cid, now) {
  const k = indiaDate(now);
  let y = +k.slice(0, 4), m = +k.slice(5, 7);
  const months = [];
  for (let i = 0; i < 6; i++) { months.unshift(`${y}-${String(m).padStart(2, '0')}`); m -= 1; if (!m) { m = 12; y -= 1; } }
  const rows = await ProductionOrder.aggregate([
    { $match: { company: cid, status: 'Completed', completedAt: { $gte: new Date(`${months[0]}-01T00:00:00+05:30`), $lte: now } } },
    { $group: { _id: { month: { $dateToString: { format: '%Y-%m', date: '$completedAt', timezone: TZ } }, kind: { $ifNull: ['$orderKind', 'Machine'] } }, n: { $sum: 1 } } },
  ]);
  return months.map((month) => {
    const row = { month, Machine: 0, ChildPart: 0, SubChildPart: 0 };
    for (const r of rows) if (r._id.month === month) row[KINDS.includes(r._id.kind) ? r._id.kind : 'Machine'] += r.n;
    return row;
  });
}

async function topTeams(companyId, a, b) {
  try {
    const { teams } = await teamScores(companyId, { from: indiaDate(a), to: indiaDate(b) }, { userQuery: await productionUserQuery(companyId) });
    return teams.filter((t) => t.active && t.score != null).sort((x, y) => y.score - x.score).slice(0, 3)
      .map((t) => ({ team: t.team, name: t.name, score: t.score, grade: t.grade || null }));
  } catch (err) {
    console.error('[production dashboard] team scores', err.message);
    return [];
  }
}

export async function monthFor(companyId, period = 'month', now = new Date()) {
  const cid = new mongoose.Types.ObjectId(String(companyId));
  const r = periodRanges(period, now);
  const [c, cp, t, tp, q, qp, e, ep, teams, chart] = await Promise.all([
    completedIn(cid, r.start, r.end), completedIn(cid, r.prevStart, r.prevEnd),
    timingIn(cid, r.start, r.end), timingIn(cid, r.prevStart, r.prevEnd),
    reworksIn(cid, r.start, r.end), reworksIn(cid, r.prevStart, r.prevEnd),
    expensesIn(cid, r.start, r.end), expensesIn(cid, r.prevStart, r.prevEnd),
    topTeams(companyId, r.start, r.end), chartFor(cid, now),
  ]);
  const onTime = pct(c.onTime, c.n), onTimePrev = pct(cp.onTime, cp.n);
  const timed = t.Early + t['On time'] + t.Late, timedPrev = tp.Early + tp['On time'] + tp.Late;
  const lateShare = pct(t.Late, timed), lateSharePrev = pct(tp.Late, timedPrev);
  return {
    period: r.key, from: r.start, to: r.end,
    completed: { ...pair(c.n, cp.n), units: c.units, byKind: c.byKind },
    onTime: { cur: onTime, prev: onTimePrev, change: onTime != null && onTimePrev != null ? Math.round((onTime - onTimePrev) * 10) / 10 : null, onTime: c.onTime, of: c.n },
    stepTiming: { ...t, total: timed, lateShare, lateSharePrev },
    qcRejections: pair(q, qp),
    expenses: pair(e, ep),
    topTeams: teams,
    chart,
  };
}
