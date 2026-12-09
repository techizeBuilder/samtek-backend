// Feature 44 (5 Dec 2026): the Production Dashboard's open work, loaded once per request and shared by its parts.
// docs/client-features-2026-12/44-production-dashboard-logic.md
//   - board(): Work Planning's own sections (running / planned / ready / waiting / finished), so the dashboard and
//     Work Planning never disagree.
//   - the open orders themselves (projected), for what the board doesn't carry: orders not started, steps QC sent
//     back, material in transit, delivery dates, rounds at a vendor.
// Open work only: it doesn't grow with history (the same bound Work Planning has).
import ProductionOrder from '../../models/ProductionOrder.js';
import { board } from '../planning/boardService.js';

export const OPEN = { $nin: ['Completed', 'Cancelled'] };

const ORDER_FIELDS = [
  'orderId', 'orderKind', 'machineName', 'machineCode', 'orderQuantity', 'status', 'priority', 'createdAt', 'deliveryDate',
  'processes', 'extraUnits', 'materialDemands.status', 'materialDemands.materialName', 'outsourceHandoffs',
].join(' ');

/** A unit's steps, the same view Process & QC and the board use (an untouched unit = a fresh copy, all Pending). */
export async function unitSteps() {
  const { unitProcessesView } = await import('../../controllers/productionMfgController.js');
  return unitProcessesView;
}

/** How many units an order has (a Sub Child Part order is one batch), as the board counts them. */
export const unitCount = (o) => (o.orderKind === 'SubChildPart' ? 1 : Math.max(1, Number(o.orderQuantity) || 1));

/** India date "YYYY-MM-DD" → the start of that day (the reworks' and delivery dates are stored as text). */
export const indiaDayStart = (d) => (d ? new Date(`${String(d).slice(0, 10)}T00:00:00+05:30`) : null);

export async function loadOpenWork(companyId) {
  const [boardData, orders] = await Promise.all([
    board(companyId),
    ProductionOrder.find({ company: companyId, status: OPEN }).select(ORDER_FIELDS).lean(),
  ]);
  return { board: boardData, orders, stepsOf: await unitSteps() };
}
