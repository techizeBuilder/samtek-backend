// Feature 47 slice 3 (9 Dec 2026): spend = the marketing expenses dated in a period, per campaign (decision A).
// One grouped query (index company + campaign + date / company + date). Expenses with no campaign are "general"
// marketing cost: reported on their own, never in a campaign's figures.
import mongoose from 'mongoose';
import MarketingExpense, { COUNTED } from '../../models/MarketingExpense.js'; // feature 62 slice 2: waiting agency bills don't count

const oid = (v) => new mongoose.Types.ObjectId(String(v));
const r2 = (n) => Math.round((n || 0) * 100) / 100;

// An expense has a day, not a time (a campaign's spend is saved at 12:00 of its day), while a running period ends at this
// moment. So the last day counts whole: else today's spend was missing until noon (fixed 14 Dec 2026).
const IST = 5.5 * 3600000, DAY = 86400000;
const endOfDayIndia = (d) => new Date(Math.floor((new Date(d).getTime() + IST) / DAY) * DAY + DAY - 1 - IST);

/** → { byCampaign: Map(campaignId → ₹), general: ₹, total: ₹ (campaign spend only) } */
export async function spendByCampaign(companyId, start, end) {
  const rows = await MarketingExpense.aggregate([
    { $match: { companyId: oid(companyId), date: { $gte: start, $lte: endOfDayIndia(end) }, ...COUNTED } },
    { $group: { _id: '$campaignId', s: { $sum: '$amount' } } },
  ]);
  const byCampaign = new Map();
  let general = 0, total = 0;
  for (const r of rows) {
    if (r._id) { byCampaign.set(String(r._id), r2(r.s)); total += r.s; } else general += r.s;
  }
  return { byCampaign, general: r2(general), total: r2(total) };
}

/** How many calendar months (India time) a period touches: Nov 1–30 → 1; 1 Apr – 9 Dec → 9. */
export function monthsTouched(start, end) {
  const k = (d) => { const x = new Date(new Date(d).getTime() + 5.5 * 3600000); return x.getUTCFullYear() * 12 + x.getUTCMonth(); };
  return Math.max(1, k(end) - k(start) + 1);
}
