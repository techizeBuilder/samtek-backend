// Feature 70 (16 Dec 2026): what an item's stock is worth, for the report aggregations (MongoDB expressions).
//   A fabrication item: Σ over its sizes of stock (pieces) × kg per piece × that size's own ₹/kg (a size with no price —
//   pending — counts 0). Its qty / stdCost aren't its stock or its price: the stock lives in the sizes, and the price is
//   per size (docs/client-features-2026-12/70-fabrication-price-per-size-logic.md).
//   Anything else: quantity × standard cost, as before.
// Purchase → Inventory computes the same (purchaseController.js).
export const IS_FABRICATION = { $ne: [{ $ifNull: ['$fabricationRef', null] }, null] };

export const FABRICATION_STOCK_VALUE = {
  $reduce: {
    input: { $ifNull: ['$dimensionVariants', []] },
    initialValue: 0,
    in: { $add: ['$$value', { $multiply: [{ $ifNull: ['$$this.subStock', 0] }, { $ifNull: ['$$this.weightPerPieceKg', 0] }, { $ifNull: ['$$this.weightUnitPrice', 0] }] }] },
  },
};

/** The stock value of one item; qtyField = the quantity the report already uses ('$qty' or '$effectiveQty'). */
export const stockValueExpr = (qtyField = '$qty') => ({
  $cond: [IS_FABRICATION, FABRICATION_STOCK_VALUE, { $multiply: [{ $ifNull: [qtyField, 0] }, { $ifNull: ['$stdCost', 0] }] }],
});
