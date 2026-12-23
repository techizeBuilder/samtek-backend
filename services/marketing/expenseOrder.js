// F10 (22 Dec 2026): Marketing Expenses in day order. Entries are saved at different times of day (Add spend on Campaigns:
// 12:00 India; Add Expense before 22 Dec: 00:00 UTC; the ads pulls: their own), so "date, then added" didn't keep one day
// together. Order by the India day, then newest added first, then id. The match is on companyId (indexed); a company's
// marketing expenses are a few per day, so the page is cut after this sort.
import MarketingExpense from '../../models/MarketingExpense.js';

/** The ids of one page of expenses matching `match`, in day order. */
export async function pageIdsByDay(match, skip, limit) {
  const rows = await MarketingExpense.aggregate([
    { $match: match },
    { $project: { createdAt: 1, _day: { $dateToString: { format: '%Y-%m-%d', date: '$date', timezone: 'Asia/Kolkata' } } } },
    { $sort: { _day: -1, createdAt: -1, _id: -1 } },
    { $skip: skip },
    { $limit: limit },
  ]);
  return rows.map((r) => r._id);
}

/** Put found docs back into the ids' order. */
export const inOrder = (ids, docs) => { const m = new Map(docs.map((d) => [String(d._id), d])); return ids.map((id) => m.get(String(id))).filter(Boolean); };

/** A date from a form: "YYYY-MM-DD" → 12:00 India time that day (as Add spend saves); anything else as given. */
export const formDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '').trim()) ? new Date(`${String(v).trim()}T12:00:00+05:30`) : new Date(v));
