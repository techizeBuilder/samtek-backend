// Feature 44, section 1: "Needs your action". Five cards { key, count, oldestAt }; the page links each to the page
// where the work is done (if the person has that page's switch). logic doc §1 + decision B.
import StepFlag from '../../models/StepFlag.js';
import { unitCount, indiaDayStart } from './openWork.js';

const minDate = (a, b) => (!a ? b : !b ? a : (new Date(a) < new Date(b) ? a : b));

export async function actionFor(companyId, { board, orders, stepsOf }) {
  const cards = {
    newOrders: { key: 'newOrders', count: 0, oldestAt: null },
    sentBack: { key: 'sentBack', count: 0, oldestAt: null },
    materialArrived: { key: 'materialArrived', count: 0, oldestAt: null },
    ready: { key: 'ready', count: board.ready.length, oldestAt: null },
    flags: { key: 'flags', count: 0, oldestAt: null },
  };

  for (const o of orders) {
    let started = false;
    for (let u = 0; u < unitCount(o); u++) {
      for (const p of stepsOf(o, u)) {
        if (p.status !== 'Pending' || p.startedAt) started = true;
        // Sent back by QC: QC rejected the step and it is open again for Production to fix and resubmit (a unit QC
        // rejection sets it In Progress and adds a rework; a full rejection also marks qcStatus Rejected).
        if (p.status === 'In Progress' && (p.reworks || []).length) {
          cards.sentBack.count += 1;
          cards.sentBack.oldestAt = minDate(cards.sentBack.oldestAt, indiaDayStart(p.reworks[p.reworks.length - 1].date));
        }
      }
    }
    // New orders to start: nothing started on any unit yet.
    if (o.status === 'Pending' && !started) {
      cards.newOrders.count += 1;
      cards.newOrders.oldestAt = minDate(cards.newOrders.oldestAt, o.createdAt);
    }
    // Material Store has sent that Production hasn't marked received (a demand stores no date: count only).
    cards.materialArrived.count += (o.materialDemands || []).filter((d) => d.status === 'In Transit').length;
  }

  for (const r of board.ready) cards.ready.oldestAt = minDate(cards.ready.oldestAt, r.since);

  const [flagCount, oldestFlag] = await Promise.all([
    StepFlag.countDocuments({ company: companyId, status: 'Pending' }),
    StepFlag.findOne({ company: companyId, status: 'Pending' }).sort({ createdAt: 1 }).select('createdAt').lean(),
  ]);
  cards.flags.count = flagCount;
  cards.flags.oldestAt = oldestFlag?.createdAt || null;

  const list = Object.values(cards);
  // The banner counts what needs the person's hands: flags wait on the Company Admin, so they're shown, not counted.
  return { cards: list, total: list.filter((c) => c.key !== 'flags').reduce((s, c) => s + c.count, 0) };
}
