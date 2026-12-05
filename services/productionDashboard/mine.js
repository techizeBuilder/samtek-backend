// Feature 44, "My work today" (decision C): the steps the person is on the crew of, as Work Planning shows them.
// Open crew entries only (indexed: company + person + leftAt).
import StepCrewEntry from '../../models/StepCrewEntry.js';

const keyOf = (order, unitIndex, stepIndex) => `${order}|${unitIndex}|${stepIndex}`;

export async function mineFor(companyId, userId, { board }) {
  const entries = await StepCrewEntry.find({ company: companyId, person: userId, leftAt: null })
    .select('order orderNo partName unitIndex stepIndex stepName joinedAt').lean();
  if (!entries.length) return [];

  const rows = new Map();
  const put = (list, state) => { for (const r of list) rows.set(keyOf(r.order, r.unit - 1, r.stepIndex), { ...r, state }); };
  put(board.running, 'running');
  put(board.planned, 'planned');
  put(board.ready, 'ready');
  put(board.waiting, 'waiting');

  const order = { running: 0, planned: 1, ready: 2, waiting: 3, other: 4 };
  return entries.map((e) => {
    const r = rows.get(keyOf(e.order, e.unitIndex, e.stepIndex));
    return {
      order: e.order,
      orderNo: r?.orderNo || e.orderNo,
      partName: r?.partName || e.partName,
      unit: e.unitIndex + 1,
      units: r?.units || null,
      stepName: r?.stepName || e.stepName,
      state: r?.state || 'other',
      plannedHours: r?.plannedHours ?? null,
      soFar: r?.state === 'running' ? (r.took ?? null) : null,
      overPlan: r?.state === 'running' ? !!r.overPlan : false,
      reason: r?.state === 'waiting' ? r.reason : null,
      since: r?.since || r?.startedAt || e.joinedAt,
    };
  }).sort((a, b) => order[a.state] - order[b.state]);
}
