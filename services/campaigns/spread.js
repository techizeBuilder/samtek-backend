// Feature 47 slice 3 (9 Dec 2026): a yearly (or any multi-month) fee spread into one expense per month (decision A).
// ₹1,20,000 for April 2026 – March 2027 → ₹10,000 each month. Split in paise; the rounding goes into the last month.
// Pure, for tests.
export const MAX_SPREAD_MONTHS = 24;

const monthOk = (m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(m || ''));
const next = (m) => { let [y, mo] = m.split('-').map(Number); mo++; if (mo > 12) { mo = 1; y++; } return `${y}-${String(mo).padStart(2, '0')}`; };

/** → [{ month: 'YYYY-MM', date: the 1st of the month (India time), amount }], or throws a plain Error with a message. */
export function spreadAmount(amount, fromMonth, toMonth) {
  const total = Math.round(Number(amount) * 100);
  if (!(total > 0)) throw new Error('The amount must be more than 0.');
  if (!monthOk(fromMonth) || !monthOk(toMonth)) throw new Error('Give the months like 2026-04.');
  if (fromMonth > toMonth) throw new Error('The first month must not be after the last.');
  const months = [];
  for (let m = fromMonth; m <= toMonth; m = next(m)) {
    months.push(m);
    if (months.length > MAX_SPREAD_MONTHS) throw new Error(`Spread over at most ${MAX_SPREAD_MONTHS} months.`);
  }
  const each = Math.floor(total / months.length);
  return months.map((month, i) => ({
    month,
    date: new Date(`${month}-01T00:00:00+05:30`),
    amount: (i === months.length - 1 ? total - each * (months.length - 1) : each) / 100,
  }));
}
