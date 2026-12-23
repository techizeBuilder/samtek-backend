# Feature 80: Sales Funnel "Product picked" tab + reminder at Product Qualified

## Context
During walkthrough step 4.4 the user asked for two product breakdowns in the Sales Funnel.
- The current **Product** tab (keyword groups from the free-text "product required") stays as it is.
- A new **"Product picked"** tab groups leads by the real Product Master product a salesperson picked on the lead. This is `productPicks`, from feature 68.

Today almost no lead has a pick: 1 of 164 on production since 17 Dec. So a light reminder nudges salespeople when a lead reaches Product Qualified with no product picked.

The decisions are recorded in `docs/client-features-2026-12/80-funnel-product-master-breakdown-logic.md`:
- **A1:** a lead counts under each product it picked; the Total counts it once; a note says so.
- **B1:** one row per exact product and variant.
- **C1:** a "No product picked" row.
- **D2:** plants are left out, so a plant-only lead counts as "No product picked".
- **E:** the tab is named "Product picked".
- **F2:** a non-compulsory reminder.
- **G1:** the top filter stays the keyword groups.

## Server: `server/services/salesFunnel/funnel.js`
1. Add `'productPicked'` to `DIMENSIONS`. It is additive: the other callers of `funnelReport` (dashboard, campaigns, quality bell, ads report, agencies, marketing dashboard) simply get one more breakdown.
2. In `RAW_KEY`, set `productPicked: '$_pp'`.
3. Add a pre-stage for this dimension only, put in front of its `groupFacet` / `lostFacet`:
   ```js
   { $addFields: { _pp: { $setUnion: [{ $map: { input: { $filter: { input: { $ifNull: ['$productPicks', []] }, cond: { $eq: ['$$this.kind', 'Product'] } } }, in: '$$this.id' } }] } } },
   { $unwind: { path: '$_pp', preserveNullAndEmptyArrays: true } }
   ```
   `$setUnion` drops duplicate ids. A lead with no Product pick keeps one document with `_pp` missing, so its `_id` is `null` and it lands in the `'none'` row. Plants are filtered out (D2).
4. Add `productPicks: 1` to the `won` projection. In the won-money loop, for `productPicked`, add each won lead's billed / collected / ordersBilled to **every** distinct Product pick row, or to `'none'` when it has none. This needs a small branch, since the loop now calls `rowOf` once per lead.
5. Labels:
   - After the aggregate, take the distinct pick ids (bounded by the products actually picked in the period) and run one `Item.find({_id:{$in}}).select('name machineDetails.variant')`.
   - The label is `productLabel(item)` from `utils/productLabel.js`, so a renamed product shows its current name.
   - A deleted item shows "Removed product".
   - `'none'` shows "No product picked".
6. The cleaner case `productPicked` returns `(k) => (k ? String(k) : 'none')`.
7. Sorting: "No product picked" goes last, then leads (most first), then label. Same as the campaign tab's "No campaign" rule.
8. The money rule is unchanged: Pakka only, and spend columns are not shown, since this tab is not in `MONEY_DIMS`.

## Client
**`client/src/pages/sales/SalesFunnel.jsx`**
- `DIMS` gains `["productPicked", "Product picked"]`, placed right after `["product", "Product"]`.
- `TEXT.productPicked` is an [EN, Hinglish] tip:
  - EN: the product picked from the Product Master on Add Lead / Edit Lead; one row per product and variant; plants are not counted; a lead with several products counts under each.
  - The Breakdown section's `tip` uses it for this tab.
- Under the table, for this tab only, a note in grey text: "A lead with several products counts under each product; the Total counts each lead once. Plants are not counted here." (with a Hinglish version via the existing tip pattern).
- The CSV needs no change. Its header uses the DIMS label, and the Total uses the server totals, so each lead is counted once.

**`client/src/pages/sales/Leads.jsx`: `handleStageSubmit`**
- After the stage update succeeds, check three things:
  - the new stage's index in `discipline.stages` is ≥ the index of `discipline.settings.qualifiedStage` (default "Product Qualified");
  - the old stage was before it;
  - the lead has no `productPicks` of kind Product.
- If all three hold, show a second toast with a "Pick product" action. The action calls the existing `handleEditReqClick(stageLead)`, which opens the Edit Lead requirement dialog with the product picker.
- The toast text: "No product picked: pick it from the Product Master so the Sales Funnel shows it." It doesn't block anything, and the server doesn't change.

## Not changed
- the keyword groups;
- the top Product filter;
- door leads are not matched automatically;
- no stored field and no backfill.

## Verification
- Run the syntax checks:
  - server: `node --input-type=module --check < funnel.js`;
  - client: esbuild on both pages, then the full vite build.
- New suite **f80-product-picked**, run from the scratchpad kit through the resolve hook, on test-1 with sample leads it creates and then undoes:
  - the worked example: TRAY DRYER 6 TRAY 2 · GRADER 2 HP 1 · No product picked 2 (L3 plant-only, L4) · Total 4, with qualified 1 / 1 / 2 / 3;
  - a duplicate pick of the same id counts once;
  - lost reasons land per row;
  - won money goes to each picked row;
  - a renamed item shows its new label, and a deleted item shows "Removed product";
  - "No product picked" sorts last;
  - the other tabs are unchanged.
- Regression: f47-funnel, f47-funneldash, f55-first-label, f56-valid-leads, f54-nurture-groups. The shared report gained a dimension, so these are the suites it touches.
- Browser test for the user:
  - the Sales Funnel → Product picked tab;
  - the CSV;
  - move a lead with no pick to Product Qualified: the reminder appears, and "Pick product" opens the picker.

## Docs
- Copy this plan as `docs/client-features-2026-12/80-funnel-product-master-breakdown-plan.md`.
- A plain-language `80-…-changes.md`.
- A daily report entry.
- No push until the end of the day (the user's call).
