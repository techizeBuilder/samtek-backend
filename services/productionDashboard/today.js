// Feature 44, section 2: "Today on the floor". Work Planning's own numbers: its people strip (peopleToday) and its
// board sections, so the two pages always agree. logic doc §2.
import { WAIT_REASONS } from '../planning/boardService.js';

export function todayFor({ board }, people) {
  const byReason = new Map();
  for (const w of board.waiting) byReason.set(w.reasonKey, (byReason.get(w.reasonKey) || 0) + 1);
  const waitingBy = [...byReason.entries()]
    .map(([key, count]) => ({ key, label: WAIT_REASONS[key] || 'Other', count }))
    .sort((a, b) => b.count - a.count);
  return {
    people: people.counts,
    steps: {
      running: board.running.length,
      planned: board.planned.length,
      ready: board.ready.length,
      waiting: board.waiting.length,
      finished: board.finished.length,
    },
    waitingBy,
  };
}
