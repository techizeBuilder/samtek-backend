# Feature 70: a fabrication item's price per size (plan)

## Context
- **Logic note:** `docs/client-features-2026-12/70-fabrication-price-per-size-logic.md`. **Decisions A–D (the user, 16 Dec):**
  - **A.** a size with no price → "Price pending", no fallback;
  - **B.** the item's one ₹/kg is no longer used for fabrication items;
  - **C.** the 17 production items' hand prices are copied once into their sizes, marked "Manual (from the item's old price)";
  - **D.** Purchase → Inventory shows each size, with its price editable;
  - **and** a received purchase sets the price of the size(s) it bought.
- **Why:** the client says the price changes with the size. Today one ₹/kg (`Item.weightUnitPrice`) prices every size, and the last purchase overwrites it whichever size it was.
- **Timing:** production has 29 fabrication items (all multi-size), 140 purchase requests, **no PO or bill yet.** Good timing: no purchase price has been set yet.

## How it works
1. **Data:** each `Item.dimensionVariants[]` gets:
   - `weightUnitPrice` (₹/kg, null = pending);
   - `priceSource` ('Purchase' | 'Manual' | 'ItemCopy');
   - `priceAt`, `priceRef` (PO number), `priceByName`.
2. **One helper** (`services/fabricationPrice.js`, new):
   - `sizePricePerKg(item, variantId)` → the size's ₹/kg, or null (pending);
   - `setSizePrice(item, variantId, perKg, { source, ref, by })`;
   - `sizesOfValues(item, values[])` → the matching sizes, via `dimensionSignature` (`services/fabricationDemandService.js`).
3. **A received purchase** (`recalculateItemPricing` in `services/itemPricingService.js`, the Store-receive branch with `fromPoLine`):
   - for a fabrication item, the PO line's rate per kg is set on the **size(s) received**: each fabrication receive path passes the received sizes' values;
   - **the paths:**
     - `purchaseRequestController.js` ~423 / ~486 (the request's `fabricationDimensionLines`);
     - ~1979 / ~2126 (the line receive's received sizes);
   - the item-level fields stay as today (B: unread for fabrication);
   - the cascade to parts and machines runs as today.
4. **Every reader uses the size's price** (all already know the size):
   - BOM material lines: `utils/bomMaterialPrice.js` (`materialLineUnitPrice`, `refreshBomMaterialLines`), `childPartBOMController.js` (add / edit), `machineBOMController.js` (add / edit);
   - sheet plans (`computeSheetMetalPlanCostBreakdown`);
   - Sub Child Part material cost (`subChildPartMasterController.js`);
   - Production's demand price (`productionMfgController.js` ~1833).
   - **A pending size:** the line is not re-priced (it keeps what it had, as the code already never zeroes a line) and is flagged `pricePending: true` (a new line field), so the BOM screens show **"Price pending"**.
5. **Leftovers** (4 creation sites: `inventoryController.js` ×2, `qcController.js`, `subChildPartMaterialSendService.js`) copy the price of the size they were cut from. **A new size from the catalog sync** (`services/fabricationSyncService.js`) starts pending.
6. **Purchase → Inventory** (`pages/accounts/PurchaseInventory.jsx`; server `purchaseController.js`):
   - **a fabrication item's row opens into its sizes:** size (values / designation), stock kg, **₹/kg (editable)**, and its source: "Last purchase · date · PO", "Manual · date · who", "Manual (from the item's old price)", or **"Price pending"**;
   - **the item row** shows a range ("₹230–295/kg", or "3 of 7 pending") instead of the one ₹/kg box;
   - **a new endpoint** `PUT /api/accounts/purchases/inventory/:id/sizes/:variantId/weight-unit-price` (the same permission as today's ₹/kg edit; Manual; cascade);
   - **the stock value** = Σ size stock × kg per piece × that size's ₹/kg (pending sizes count 0; the page says how many are pending).
7. **Decision C, a one-time copy:** `scripts/copyFabricationPriceToSizes.mjs --db dev|prod [--yes]`:
   - for each fabrication item with an item ₹/kg > 0, every size without its own price gets it (`priceSource 'ItemCopy'`);
   - dry run by default; `--undo` removes only the ItemCopy prices.

## Files
| File | Change |
|---|---|
| `server/models/Inventory.js` | the size price fields |
| `server/services/fabricationPrice.js` (new) | helper |
| `server/services/itemPricingService.js` | receive sets size prices; sheet plan cost per size |
| `server/controllers/purchaseRequestController.js` | pass the received sizes (4 calls) |
| `server/utils/bomMaterialPrice.js`, `controllers/childPartBOMController.js`, `machineBOMController.js`, `subChildPartMasterController.js`, `productionMfgController.js` | size price + `pricePending` |
| `server/models/RDBOM.js`, `ChildPartBOM.js` (material line) | `pricePending` |
| leftover sites, `services/fabricationSyncService.js` | copy / pending |
| `server/controllers/purchaseController.js` (+ route) | list sends the sizes' prices; the per-size price endpoint; stock value |
| `server/scripts/copyFabricationPriceToSizes.mjs` (new) | decision C |
| `client/src/pages/accounts/PurchaseInventory.jsx` | the sizes, editable |
| `client/.../BOMManagement/MachineBOMTab.jsx`, `ChildPartMasterTab.jsx`, `SubChildPartMasterTab.jsx` | "Price pending" on a line |

**Reused:**
- `dimensionSignature`, `resolveFabricationWeight` (`services/fabricationDemandService.js`);
- `poLineUnitCost`, `cascadeRecalculateToConsumers` (`itemPricingService.js`);
- `MASS_UNIT_TO_KG_MULTIPLIER` (₹/purchase unit → ₹/kg);
- today's ₹/kg endpoint's permission check (`purchaseController.js` ~1348).

## Verification
- **New suite `f70-size-price`** (scratchpad kit, made-up company, no PO email: the receive is driven through `recalculateItemPricing` with a sample PO line):
  - **The helper:** a priced size, a pending one, an unknown id.
  - **A receive of size 50×5:**
    - only that size gets the line's ₹/kg (+ PO number, date);
    - another size stays pending;
    - a Gram / Tonne purchase unit converts to ₹/kg.
  - **BOM line on a priced size:** unit price = kg per piece × that size's ₹/kg. **On a pending size:** not re-priced, `pricePending`.
  - **Sheet plan:** uses its size's price.
  - **Leftover:** copies its source's price.
  - **Purchase Inventory:**
    - the list sends sizes with prices / sources;
    - the per-size edit sets Manual, cascades, and refuses another company / a bad value / no permission;
    - the stock value sums per size, pending = 0.
  - **The copy script:** a dry run changes nothing; `--yes` fills only unpriced sizes of priced items; `--undo` removes only those.
- **Regression:**
  - fabsync, fabsize suites, labour;
  - slice4-cost / purchase-cost (pricing);
  - partial-3*, the BOM suites (bomunlock, ba, the material-line suites found by grep);
  - sec-store-fixes, sec-accounts-fixes.
  - Say what's skipped.
- **Checks:** syntax; esbuild; the full frontend build.
- **Browser steps** (`70-…-test-roadmap.md`, dev test-1):
  - Purchase → Inventory opens a fabrication item into sizes; edit one size's ₹/kg;
  - a BOM using that size re-prices, another size shows "Price pending";
  - a fabrication PO received for one size → that size shows "Last purchase · date · PO".

## Docs and deploy
- **Docs:**
  - the plan copied to `70-fabrication-price-per-size-plan.md`;
  - then the changes doc, the roadmap, the README row, the daily report and memory.
- **At the deploy:** run the copy script on production, a dry run first, then `--yes`: 17 items' prices into their sizes.
