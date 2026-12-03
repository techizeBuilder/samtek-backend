// Feature 43 (2 Dec 2026): the customer warranty of our products. docs/client-features-2026-12/43-product-warranty-logic.md
//   - the Company Admin sets each product's warranty on Pricing Value (Item.warranty: months, type, terms; setAt = confirmed)
//   - a won deal keeps the warranty agreed then (Order.warranty): the product's, or Sales' different promise (with a reason)
//   - at "Reached Safely" each delivered machine gets its months from agreedFor():
//       promise → a Sales promise the service team verified
//       order   → the deal's snapshot, when this machine is the deal's product
//       product → the machine's own product warranty (a plant's machines; orders won before this change)
//   - not set by the Company Admin → 12 months, Comprehensive (the old default)
// Separate from the vendor's warranty on bought parts (decision J): that is between us and the vendor.
import { Item } from '../../models/Inventory.js';

export const DEFAULT_MONTHS = 12;
export const MAX_MONTHS = 120;
export const TYPES = ['Comprehensive', 'Parts Only', 'Labor Only'];
export const TYPE_LABEL = { Comprehensive: 'Comprehensive', 'Parts Only': 'Parts only', 'Labor Only': 'Labour only' };

/** { months, type, terms, confirmed } of a product (lean Item or doc). */
export function warrantyOf(item) {
  const w = item?.warranty || {};
  const months = Number.isInteger(w.period) && w.period >= 0 ? w.period : DEFAULT_MONTHS;
  return { months, type: TYPES.includes(w.type) ? w.type : 'Comprehensive', terms: w.terms || '', confirmed: !!w.setAt };
}

export const validMonths = (v) => Number.isInteger(v) && v >= 0 && v <= MAX_MONTHS;

/**
 * The product a lead names (moved unchanged from leadController.markLeadAsWon): an item of the company whose name
 * (any case) or code equals the lead's "Product / Service Required". null for a plant or free text.
 */
export async function resolveLeadProduct(lead, companyId) {
  if (!lead?.productRequired) return null;
  const searchStr = lead.productRequired.trim();
  const escapedProduct = searchStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return Item.findOne({
    $and: [
      { $or: [{ companyId: companyId }, { store: companyId.toString() }] },
      { $or: [{ name: { $regex: new RegExp(`^${escapedProduct}$`, 'i') } }, { code: searchStr }] },
    ],
  });
}

/** What a won deal keeps (Order.warranty). `promise` = Sales' checklist answer for the warranty point, or null. */
export function snapshotFor(item, promise = null) {
  const w = item ? warrantyOf(item) : null;
  return {
    productCode: item?.code || null,
    productName: item?.name || null,
    months: w ? w.months : null,
    type: w ? w.type : null,
    terms: w ? w.terms : '',
    confirmed: w ? w.confirmed : false,
    // Kept only when Sales promised something other than the product's warranty (or the deal names no single product).
    promised: promise && (!w || promise.months !== w.months) ? { months: promise.months, reason: promise.reason || '' } : null,
    at: new Date(),
  };
}

/**
 * Sales' warranty answer at Deal Won → { months, reason } or an error message.
 * Only for a checked warranty point; `productMonths` null when the deal names no single product (a plant).
 */
export function readPromise(point, productMonths) {
  if (!point?.checked) return { promise: null };
  const months = point.months === '' || point.months == null ? productMonths : Number(point.months);
  if (months == null) return { promise: null }; // a plant: nothing to compare, nothing typed
  if (!validMonths(months)) return { error: `Warranty must be a whole number of months from 0 to ${MAX_MONTHS}.` };
  const reason = String(point.reason || '').trim().slice(0, 500);
  if (productMonths != null && months !== productMonths && !reason) {
    return { error: `The warranty you promised (${months} months) differs from the product's (${productMonths} months). Give a reason.` };
  }
  return { promise: { months, reason } };
}

const sameMachine = (snap, code, name) => !!snap && (
  (snap.productCode && code && String(snap.productCode) === String(code))
  || (snap.productName && name && String(snap.productName).toLowerCase() === String(name).toLowerCase())
);

/**
 * The warranty one delivered machine gets.
 * @param order  lean Order with `warranty` and `salesChecklist`, or null (no order found)
 * @param item   the machine's own product (lean Item) or null
 * → { months, type, terms, source: 'promise' | 'order' | 'product' }
 */
export function agreedFor(order, item, machineCode, machineName) {
  const snap = order?.warranty || null;
  const own = warrantyOf(item);
  const verified = !!order?.salesChecklist?.warranty?.verified;
  if (snap?.promised && verified && validMonths(snap.promised.months)) {
    const base = sameMachine(snap, machineCode, machineName) && snap.months != null ? snap : own;
    return { months: snap.promised.months, type: base.type || own.type, terms: base.terms || '', source: 'promise' };
  }
  if (sameMachine(snap, machineCode, machineName) && validMonths(snap.months)) {
    return { months: snap.months, type: snap.type || 'Comprehensive', terms: snap.terms || '', source: 'order' };
  }
  return { months: own.months, type: own.type, terms: own.terms, source: 'product' };
}

/** A machine's cover today: covered (until) / expired / none (0 months) / unknown (not delivered yet). */
export function coverOf(d, now = new Date()) {
  if (d.warrantyMonths === 0) return { cover: 'none' };
  if (!d.warrantyExpiryDate) return { cover: 'unknown' };
  return new Date(d.warrantyExpiryDate) > now ? { cover: 'covered', until: d.warrantyExpiryDate } : { cover: 'expired', until: d.warrantyExpiryDate };
}

/** An order's machines together: covered / expired / none / mixed / unknown. */
export function coverOfOrder(covers) {
  const kinds = [...new Set(covers.map((c) => c.cover))];
  if (!kinds.length) return { cover: 'unknown' };
  if (kinds.length > 1) return { cover: 'mixed' };
  const until = covers.map((c) => c.until).filter(Boolean).sort().pop() || null;
  return { cover: kinds[0], ...(until ? { until } : {}) };
}
