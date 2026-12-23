# Purchase Inventory: same-named machines told apart (22 December 2026)

*Client request. Follows feature 68's display rule ([logic](68-product-variant-identity-logic.md), decision A: the name, the variant under it).*

## What was wrong
- Purchase → Inventory → **Product Master** listed machines by name only (with the sub category under it).
- On production, 4 of the 7 purchasable machines are named **VERTICAL AATA CHAKKI MACHINE** (codes VACMSTANDARD GRADE14, VACMSTANDARD GRADE16, VACM18, VACM20): the buyer couldn't tell which size they were pricing without reading the code.
- Each one already has its variant in Product Master ("… 14 INCH" / 16 / 18 / 20) and a production rate (30 / 50 / 80 / 100 KG/HR); this page didn't show them. Feature 68 slice 2 had covered Purchase's look-ups, not this list.

## The fix
- **The name cell:** the name, **the variant under it** (the shared `ProductName` component), then a small grey line: **sub category · production rate** (a Child Part / Sub Child Part: its **specification**).
  - e.g. "VERTICAL AATA CHAKKI MACHINE" / "VERTICAL AATA CHAKKI MACHINE 18 INCH" / "GRINDING & PULVERIZER MACHINE · 80 KG/HR".
- **Search finds the variant** too: "18 INCH" finds VACM18.
- Files: `server/controllers/purchaseController.js` (`getPurchaseInventoryItems`: sends `machineDetails.variant`, `machineDetails.productionRate`, `specification`; searches the variant), `client/src/pages/accounts/PurchaseInventory.jsx` (the name cell).
- Nothing else changes (prices, days, MRP, the other tabs' rows without a variant look as before plus the rate / spec when set).

## Checked
- `pinv-variant` 4/4 (made-up company): the tab lists the machines with variant and rate; "18 INCH" finds only the 18-inch one; search by code still works.
- Both files compile. **Browser-PASSED on dev 22 Dec** (test-1 Purchase → Inventory → Product Master: "1000w generator" / "10hp" / "1000w · 1000w"; "3 in 1 cleaning machine" / "3 in 2" / "… · 200kg/h"; a machine with no variant keeps one name row). Production after the deploy.
- **Backups** before the change: scratchpad `pre-pinv/`.
