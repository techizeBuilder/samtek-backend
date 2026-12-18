# Feature 70: a fabrication item's price per size (changes)
16 Dec 2026.
- **Logic note:** [70-fabrication-price-per-size-logic.md](70-fabrication-price-per-size-logic.md). **Plan:** [70-fabrication-price-per-size-plan.md](70-fabrication-price-per-size-plan.md).
- **Decisions A–D (the user, 16 Dec):**
  - **A.** a size with no price → "Price pending", no fallback;
  - **B.** the item's one ₹/kg is no longer used for fabrication items;
  - **C.** old hand prices copied once into the sizes;
  - **D.** each size editable on Purchase → Inventory.

## What it does
- **Each size of a fabrication item has its own ₹/kg,** with where it came from:
  - "Last purchase · date · PO";
  - "Manual · date · who";
  - "Manual (from the item's old price)";
  - or **"Price pending"**.
- **A received purchase prices only the size(s) it bought,** from the PO line's rate:
  - a Kilogram / Gram / Tonne purchase unit is converted to ₹/kg;
  - a per-piece rate is divided by that size's kg per piece.
  - Other sizes are untouched. The parts and machines made from it are re-priced, as before.
- **Everything that prices a size reads that size's ₹/kg:**
  - BOM material lines (add, edit, the refresh);
  - sheet plans;
  - Sub Child Part material cost;
  - Production's material demand price;
  - the stock value.
- **A BOM line whose size is pending** keeps its last price and shows **"Price pending"** (Machine and Child Part BOM screens).
- **A leftover** (a cut remainder kept as stock) keeps the price of the size it was cut from.
- **A new size from the catalog sync** starts pending.
- **Purchase → Inventory:**
  - **a fabrication item's price cell** shows its range ("₹230–295/kg") or "Price pending", with "N sizes · M pending";
  - **clicking it opens the sizes:** each size, its stock (pieces and kg), its ₹/kg box, where the price came from, and Save;
  - **the stock value** = Σ size stock × kg per piece × that size's ₹/kg (pending counts 0).
- **The one-time copy (decision C):** `scripts/copyFabricationPriceToSizes.mjs`:
  - copies an item's old ₹/kg into each size that has no price, marked "ItemCopy";
  - dry run by default; `--yes`; `--undo` removes only the copied prices; `--company <id>` optional.
  - **On dev: run** (6 items, 17 sizes).
  - **On production: a deploy step** (dry run: 17 items, 82 sizes).

## The follow-up sweep (16 Dec, the user: "check the other places, the price foundation changed")
- **Every server and client reader of a fabrication price was listed.** Four still used the item's one price; all four are now fixed:
  1. **The BOM line form** (Machine BOM, Child Part, Sub Child Part; one shared component `FabricationVariantAmountFields.jsx`):
     - the preview uses the chosen size's own ₹/kg;
     - "Price pending for this size" when it has none;
     - each size in the picker shows its ₹/kg or "Price pending";
     - the form now matches what the server saves.
  2. **The two receive dialogs** (`FabricationReceiveDialog.jsx`, `LineFabricationReceiveDialog.jsx`): a size added during a receive is previewed with no price (pending), not the item's old ₹/kg.
  3. **Store → Inventory summary** (`inventoryController.js`: the item list's and the type breakdown's totals, the summary card): fabrication stock = Σ size stock × kg per piece × that size's ₹/kg (`utils/stockValue.js`, new). Before, it was pieces × the item's one standard cost, or 0.
  4. **MIS report** (`misAdminController.js`): the stock value by source, the total, and **High-value items** (fabrication items now listed, valued per size).
- **Tested:**
  - f70-size-price now **19** (a plain item 5 × ₹40 = ₹200; a fabrication item 3 pcs × 2 kg × ₹100 + a pending size = ₹600, not pieces × its ₹999 standard cost);
  - itemcat-leftovers 8, moneyrule 16, sec-store-fixes 72, bulkinv 63;
  - the full frontend build OK.
- **Not needed:** a one-time re-price of existing BOM lines. Production has no BOM data yet (the user); dev's lines pick up "Price pending" on their next re-price.

## Not covered
- **A leftover created by QC** (a rejected piece put back) has no link to the size it came from, so it starts "Price pending".
- **The Sub Child Part screen** shows only a total material cost, so a pending size there shows ₹0 for its material, with no badge.
- **The item's old ₹/kg box** for fabrication items is gone from Purchase → Inventory. Its server route stays, unused by the page.

## Files
| What | Where |
|---|---|
| A size's price fields | `server/models/Inventory.js` (`dimensionVariants[]`: weightUnitPrice, priceSource, priceAt, priceRef, priceByName) |
| `pricePending` on a material line | `server/models/RDBOM.js`, `ChildPartBOM.js` |
| The helper | `server/services/fabricationPrice.js` (new) |
| A receive prices the sizes; sheet plans per size | `server/services/itemPricingService.js`; the receive calls in `controllers/purchaseRequestController.js` |
| Readers | `utils/bomMaterialPrice.js`, `controllers/childPartBOMController.js`, `machineBOMController.js`, `subChildPartMasterController.js`, `productionMfgController.js` |
| Leftovers | `controllers/inventoryController.js` (×2), `services/subChildPartMaterialSendService.js` |
| Purchase → Inventory | `controllers/purchaseController.js` (`updateSizeWeightUnitPrice`, stock value), `routes/accountsRoutes.js`; `client/src/pages/accounts/PurchaseInventory.jsx` |
| "Price pending" on lines | `client/.../BOMManagement/MachineBOMTab.jsx`, `ChildPartMasterTab.jsx` |
| The copy | `server/scripts/copyFabricationPriceToSizes.mjs` (new) |

**Backups before the change:** the scratchpad's `pre102/`.

## Tests
- **f70-size-price: 18 passed** (made-up companies, removed after; no PO created).
  - **The helper:**
    - no size price → pending (the item's ₹295 not used);
    - a size found by its values;
    - set / refuse 0;
    - a leftover inherits.
  - **A receive of the 50×5 size:**
    - ₹250/kg, Purchase, PO number, dated;
    - the 25×5 size still pending;
    - a Tonne rate ₹2,45,000 → ₹245/kg; a per-piece ₹1,000 ÷ 4 kg → ₹250/kg.
  - **BOM:**
    - a line on the priced size: 2 kg × ₹250 = ₹500; on the pending size: no price;
    - the refresh keeps ₹99 on the pending line and flags it.
  - **Sheet plans:** each size's own ₹/kg (2.5× for ₹250 vs ₹100); pending → 0.
  - **Purchase Inventory:**
    - the list sends sizes and sources;
    - a hand edit ₹280 (Manual, who);
    - bad price 400, unknown size 404, view-only 403, another company 404;
    - the stock value Σ per size = ₹18,015.75.
  - **The copy on one company:**
    - the dry run says 1 size and changes nothing;
    - `--yes` fills only the unpriced size (ItemCopy);
    - `--undo` removes only that.
- **Regression, 28 suites:**
  - **24 passed first time:**
    - bomunlock 23, bulkfab 30, fab-flow-per-size 11;
    - itemcat-leftovers 8, leftovers-gone 4, material-ready 13, matused 40;
    - partprice 20, purchase-cost 13, scp-batch-send 3, stdcostcopy 10;
    - bringback 30, bulkinv 63, heldwarn 11, partial-3b 18, partial-3c 16;
    - rework-lost 10, scrap-replacement 7, slice5 29, slice6 44;
    - sec-accounts-fixes 40, ba 23, labour 34, f68-slice2 14.
  - **3 suites put a ₹/kg on the item only, which decision A no longer reads.** Their price was moved onto the sizes, as the copy script does; they now pass:
    - fabsync 32;
    - slice4-cost 30 (its plate also got a size, and its line names it);
    - purchdays 36.
  - **slice7 "Purchase is notified":** out of date since the 16 Nov Purchase split (bells go to named people).
- **Frontend:** esbuild on each file; the full production build is OK.

## At the deploy
- **Run on production:**
  1. `node scripts/copyFabricationPriceToSizes.mjs --db prod` (dry run: 17 items, 82 sizes);
  2. then the same with `--yes`.
- **Without it,** every size of those 17 items shows "Price pending".

## Run on production (17 Dec 2026)
- **After the 16 Dec deploy went live** (the user).
- **Dry run: 20 items, 90 sizes** (not the 17 / 82 of 16 Dec). The client went on typing ₹/kg prices later on 16 Dec: the four EN items (ENS-001, ENR-001/002/003) were saved at about 16:38 IST, after the count of 17.
- **Backup first:** all 29 fabrication items, `D:/cs/db-backups/prod-before-f70-size-copy-2026-12-17/items.json`.
- **Run:** 20 items, 90 sizes copied (`priceSource` ItemCopy). **A second dry run:** 0.
- **Undo:** `node scripts/copyFabricationPriceToSizes.mjs --db prod --undo --yes` (clears only the ItemCopy prices).
