// Feature 44, section 4: "Needs attention" — five short lists (5 rows + the total each), from the open work loaded
// once per request (Work Planning's board + the open orders). logic doc §4.
import { indiaDate } from '../deviceSync/deviceProcess.js';
import { unitCount } from './openWork.js';

const ROWS = 5;
const DAY = 86400000;
const dayStart = (d) => new Date(`${d}T00:00:00+05:30`).getTime();
const top = (list) => ({ count: list.length, rows: list.slice(0, ROWS) });

export function attentionFor({ board, orders, stepsOf }, now = new Date()) {
  const today = indiaDate(now);
  const in7 = indiaDate(new Date(now.getTime() + 7 * DAY));
  const progress = (o) => {
    let done = 0, total = 0;
    for (let u = 0; u < unitCount(o); u++) for (const p of stepsOf(o, u)) { total += 1; if (p.status === 'Completed') done += 1; }
    return { done, total };
  };
  const orderRow = (o) => ({ order: o._id, orderNo: o.orderId, partName: o.machineName, kind: o.orderKind || 'Machine', units: unitCount(o), deliveryDate: o.deliveryDate, ...progress(o) });

  const dated = orders.filter((o) => /^\d{4}-\d{2}-\d{2}/.test(String(o.deliveryDate || '')));
  const late = dated.filter((o) => o.deliveryDate < today).sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate))
    .map((o) => ({ ...orderRow(o), daysLate: Math.round((dayStart(today) - dayStart(o.deliveryDate.slice(0, 10))) / DAY) }));
  const dueSoon = dated.filter((o) => o.deliveryDate >= today && o.deliveryDate <= in7).sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate))
    .map((o) => ({ ...orderRow(o), daysLeft: Math.round((dayStart(o.deliveryDate.slice(0, 10)) - dayStart(today)) / DAY) }));

  const stepRow = (r) => ({ order: r.order, orderNo: r.orderNo, partName: r.partName, unit: r.unit, units: r.units, stepName: r.stepName });
  const waitingLongest = [...board.waiting].sort((a, b) => new Date(a.since || now) - new Date(b.since || now))
    .map((r) => ({ ...stepRow(r), reason: r.reason, since: r.since }));
  const overTime = board.running.filter((r) => r.overPlan && r.plannedHours > 0)
    .map((r) => ({ ...stepRow(r), took: r.took, plannedHours: r.plannedHours, over: Math.round((r.took - r.plannedHours) * 10) / 10 }))
    .sort((a, b) => b.over - a.over);

  const atVendor = [];
  for (const o of orders) {
    for (const h of o.outsourceHandoffs || []) {
      for (const round of h.rounds || []) {
        if (round.status !== 'Sent') continue;
        atVendor.push({ order: o._id, orderNo: o.orderId, partName: o.machineName, steps: (round.coveredSteps || h.stepNames || []).join(', '),
          units: (round.unitIndices || h.unitIndices || []).length || null, sentAt: round.sentAt });
      }
    }
  }
  atVendor.sort((a, b) => new Date(a.sentAt) - new Date(b.sentAt));

  return { late: top(late), dueSoon: top(dueSoon), waitingLongest: top(waitingLongest), overTime: top(overTime), atVendor: top(atVendor) };
}
