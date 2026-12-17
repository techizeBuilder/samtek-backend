// Feature 57 (14 Dec 2026): the Money strip on the lead card — quotation → order → billed → collected, for one page of
// leads. docs/client-features-2026-12/57-lead-money-strip-logic.md (decisions A–E).
//
// The money rule (2 Dec): only the billed (Pakka) side is shown. The quotation amount, the order's total, the order
// form's quotation / cash amounts and the deal value all hold the cash part, so none of them is read here.
// Billed and Collected follow the Sales Funnel's rules (services/salesFunnel/funnel.js), so the two agree.
import mongoose from 'mongoose';
import Order from '../../models/Order.js';
import OrderForm from '../../models/OrderForm.js';
import Sale from '../../models/Sale.js';
import LeadPayment from '../../models/LeadPayment.js';
import LeadQuotationHistory from '../../models/LeadQuotationHistory.js';
import { PAKKA_REAL } from '../finance/financeSummary.js';
import { DEAD_ORDER } from '../salesFunnel/funnel.js';

const oid = (v) => new mongoose.Types.ObjectId(String(v));
const r2 = (n) => Math.round((n || 0) * 100) / 100;
const HEADS = ['Sales Head', 'Company Admin', 'Super Admin', 'Superadmin'];
const SELLERS = ['Sales', 'Sales Employee'];

/** Who sees a lead's money (decision C): the heads; a salesperson on their own leads. Nobody else, whatever their ticks. */
export function seesLeadMoney(user, lead) {
  if (HEADS.includes(user?.role)) return true;
  const owner = lead?.assignedTo?._id || lead?.assignedTo;
  return SELLERS.includes(user?.role) && !!owner && String(owner) === String(user._id);
}

/**
 * → Map(lead id → { quotation: { count, last } | null, order: { code, more, value } | null, billed, collected, waiting,
 * toCollect }). A lead with no quotation, order or payment isn't in it (decision D). order.value = Bill + GST of the
 * submitted order forms (null when there is none); billed / toCollect = null until there is a real Pakka bill.
 * quoted: the ids of leads with a saved quotation (one sent before the history was kept has no date).
 */
export async function moneyOf(companyId, leadIds, { quoted = new Set() } = {}) {
  const out = new Map();
  if (!companyId || !leadIds?.length) return out;
  const cid = oid(companyId), ids = leadIds.map(oid);
  const [orders, quotes, payments] = await Promise.all([
    Order.find({ companyId: cid, leadId: { $in: ids }, status: { $nin: DEAD_ORDER } }).select('leadId orderCode createdAt').sort({ createdAt: -1, _id: -1 }).lean(),
    LeadQuotationHistory.aggregate([{ $match: { leadId: { $in: ids }, companyId: cid } }, { $group: { _id: '$leadId', n: { $sum: 1 }, last: { $max: '$sentAt' } } }]),
    LeadPayment.aggregate([{ $match: { leadId: { $in: ids }, companyId: cid, status: { $in: ['Verified', 'Pending'] } } }, { $group: { _id: { l: '$leadId', s: '$status' }, s: { $sum: '$amount' } } }]),
  ]);
  const orderIds = orders.map((o) => o._id);
  const [forms, bills] = orderIds.length ? await Promise.all([
    OrderForm.find({ orderId: { $in: orderIds }, status: 'Submitted' }).select('orderId totals.billAmount totals.gstAmount').lean(),
    Sale.aggregate([{ $match: { companyId: cid, order: { $in: orderIds }, ...PAKKA_REAL } }, { $group: { _id: '$order', s: { $sum: '$totalAmount' } } }]),
  ]) : [[], []];
  const formOf = new Map(forms.map((f) => [String(f.orderId), (f.totals?.billAmount || 0) + (f.totals?.gstAmount || 0)]));
  const billOf = new Map(bills.map((b) => [String(b._id), b.s]));
  const quoteOf = new Map(quotes.map((q) => [String(q._id), { count: q.n, last: q.last }]));
  const paid = new Map(payments.map((p) => [`${p._id.l}|${p._id.s}`, p.s]));

  for (const id of leadIds.map(String)) {
    const mine = orders.filter((o) => String(o.leadId) === id); // the latest first
    const quotation = quoteOf.get(id) || (quoted.has(id) ? { count: 1, last: null } : null);
    const collected = r2(paid.get(`${id}|Verified`)), waiting = r2(paid.get(`${id}|Pending`));
    if (!mine.length && !quotation && !collected && !waiting) continue;
    const sum = (map) => { const has = mine.filter((o) => map.has(String(o._id))); return has.length ? r2(has.reduce((a, o) => a + map.get(String(o._id)), 0)) : null; };
    const billed = sum(billOf);
    out.set(id, {
      quotation,
      order: mine.length ? { code: mine[0].orderCode, more: mine.length - 1, value: sum(formOf) } : null,
      billed, collected, waiting,
      toCollect: billed == null ? null : r2(Math.max(0, billed - collected)),
    });
  }
  return out;
}
