# Feature 70: a fabrication item's price per size (logic note)
16 Dec 2026.
- **The request (the client, through the user):** "the price changes with the dimension". A fabrication item (Fabrication Master → Inventory) has several sizes; its ₹/kg must be per size, set by each purchase, and shown on Purchase → Inventory.
- **Decisions:** A–D decided the same day (below).

## Today (code read 16 Dec)
- **A fabrication item's sizes** (`Item.dimensionVariants[]`) keep their own stock, weight per piece and reorder settings, but **no price**.
- **The price is one figure for the whole item:** `weightUnitPrice` (₹/kg), plus `purchaseCost`.
- **A received purchase** (`recalculateItemPricing` → `applyPricingToItem`) writes the received PO line's rate into that one figure. The last size bought sets the price of every size.
- **The purchase side is already per size:**
  - a fabrication purchase request is split per size (`splitFabricationLinesPerSize`);
  - its PO line is one size (or several of one item after consolidation);
  - so the rate of each size is known when it is received.
- **Every reader uses the one figure:**
  - BOM material lines (`utils/bomMaterialPrice.js`, `childPartBOMController`, `machineBOMController`);
  - sheet plans (`computeSheetMetalPlanCostBreakdown`);
  - Sub Child Part material cost (`subChildPartMasterController`);
  - Production's material demand price (`productionMfgController`);
  - Purchase → Inventory: one ₹/kg box per item, and the stock value.
  - **Each of them already knows its source size** (`dimensionVariantId` / `sourceDimensionVariantId`).
- **Production (read 16 Dec):**
  - 29 fabrication items, all with 2–8 sizes;
  - 17 have one hand-typed ₹/kg for the whole item, 12 have none;
  - 140 fabrication purchase requests, **no PO and no purchase bill yet.**

## Decisions (the user, 16 Dec)
| | Question | Decided |
|---|---|---|
| **A** | A size with no price of its own | **"Price pending"**, no fallback to the item's ₹/kg. The client would not notice a fallback |
| **B** | The item's one ₹/kg | **No longer used for fabrication items** (each size has its own). The old value stays on the item, unread |
| **C** | The 17 items' hand prices | **Copied once into each of their sizes,** marked "Manual (from the item's old price)". A one-time step, on dev and production, dry run first. Nothing costed today changes; the 12 unpriced items stay pending |
| **D** | Purchase → Inventory | **Each size shown and editable:** its ₹/kg, and where it came from ("Last purchase · date · PO", "Manual") |
| — | A received purchase | **Sets the price of the size(s) it bought** (the PO line's rate per kg), with the date and PO number |

## What follows from them
- **A leftover** (a cut remainder Store keeps as stock) gets the ₹/kg of the size it was cut from.
- **A new size from the catalog sync** starts "Price pending".
- **A BOM / sheet plan / Sub Child Part / Production line whose size is pending:**
  - shows "Price pending";
  - its price isn't set from the size (it keeps what it had, flagged), as the code already never zeroes a line.
- **A size's price change cascades up** to the parts and machines using it, as an item price change does today.
- **Not per size:** non-fabrication items. Their one price stays as it is.
