// Feature 70 (16 Dec 2026): a fabrication item's price is per SIZE (₹/kg on each Item.dimensionVariants[] entry).
// docs/client-features-2026-12/70-fabrication-price-per-size-logic.md (decisions A–D, the user).
//   A. a size with no price of its own is "price pending" — never the item's one ₹/kg (B: unread for fabrication).
//   A received purchase sets the price of the size(s) it bought; Purchase → Inventory edits a size by hand.
import { dimensionSignature } from './fabricationDemandService.js';

const round2 = (n) => Math.round(Number(n) * 100) / 100;
const variantOf = (item, variantId) => (variantId ? (item?.dimensionVariants || []).find((v) => String(v._id) === String(variantId)) : null);

/** The size's ₹/kg, or null when it has none (pending). */
export function sizePricePerKg(item, variantId) {
  const p = Number(variantOf(item, variantId)?.weightUnitPrice);
  return p > 0 ? p : null;
}

/** The sizes whose values match (by the same signature the stock uses). */
export function sizesOfValues(item, valuesList = []) {
  const want = new Set(valuesList.filter(Boolean).map((v) => dimensionSignature(v)));
  return (item?.dimensionVariants || []).filter((v) => want.has(dimensionSignature(v.values)));
}

/** Sets a size's price on the (mongoose) item; the caller saves. */
export function setSizePrice(item, variantId, perKg, { source, ref = '', by = '', at = new Date() } = {}) {
  const v = variantOf(item, variantId);
  if (!v || !(Number(perKg) > 0)) return false;
  v.weightUnitPrice = round2(perKg);
  v.priceSource = source;
  v.priceAt = at;
  v.priceRef = String(ref || '').slice(0, 60);
  v.priceByName = String(by || '').slice(0, 80);
  return true;
}

/** A leftover keeps the price of the size it was cut from (or pending when that had none). */
export function inheritedPrice(fromVariant) {
  if (!(Number(fromVariant?.weightUnitPrice) > 0)) return {};
  return { weightUnitPrice: fromVariant.weightUnitPrice, priceSource: fromVariant.priceSource || 'Manual', priceAt: fromVariant.priceAt || null, priceRef: fromVariant.priceRef || '', priceByName: fromVariant.priceByName || '' };
}
