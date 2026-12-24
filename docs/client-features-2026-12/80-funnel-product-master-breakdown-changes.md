# Feature 80: the Sales Funnel by the product picked on the lead (changes)
23 Dec 2026.
- **Logic note:** [80-funnel-product-master-breakdown-logic.md](80-funnel-product-master-breakdown-logic.md) (decisions A1, B1, C1, D2, E, F2, G1). **Plan:** [80-funnel-product-master-breakdown-plan.md](80-funnel-product-master-breakdown-plan.md).
- **No production step:** nothing is stored and there's no backfill. The tab reads the picks that salespeople already make (feature 68).
- **Not pushed yet:** the user will push at the end of the day.

## What changed, in plain words
- **Sales Funnel → Breakdown has a new tab, "Product picked"**, right after "Product".
  - One row per **Product Master product with its variant** ("TRAY DRYER 6 TRAY" and "TRAY DRYER 12 TRAY" are separate rows), as picked on Add Lead / Edit Lead with the product picker.
  - It has the same columns as every tab (leads, contacted, qualified, lead quality, quotation, won, lead → order, billed, collected, lost) and the same "Leads by label" / "Lost by group" tables. It uses the same period and filters.
  - **A lead with several products counts under each of them.** So the rows can add up to more than the **Total**, which counts each lead once. A note under the table says so. A product picked twice on one lead counts once.
  - **Plants are not counted.** A lead with only a plant (or nothing) picked is in **"No product picked"**, which is always the last row.
  - **Money:** a won lead's Pakka bills and collections show on each product it picked. The Total counts them once. As everywhere, cash is never included.
  - **Names are current:** a product renamed in the Product Master shows its new name. A deleted product shows "Removed product".
  - The CSV download works for this tab like the others.
- **The "Product" tab (keyword groups) and the Product filter at the top are unchanged.**
- **Reminder at Product Qualified:** when a salesperson moves a lead to the Qualified stage (the Company Admin setting, "Product Qualified" by default) or later, from a stage before it, and the lead has **no product picked**:
  - the "Stage updated" message becomes "**Stage updated · no product picked**: Pick the product from the Product Master, so the Sales Funnel shows it.";
  - it has a **Pick product** button that opens the lead's Edit requirement window with the product picker.
  - It's only a reminder: the stage is saved anyway.
- Today almost every lead will be in "No product picked" (production: 1 of 164 leads since 17 Dec has a pick). The row fills as salespeople pick products.

## Files
| Part | Files |
|---|---|
| Server | `services/salesFunnel/funnel.js`: `productPicked` added to `DIMENSIONS`, `NO_PICK`; `PICK_STAGES` (distinct Product pick ids, unwound; no pick = one "none" row) before this tab's group and lost facets; `productPicks` kept in `flagStages`' projection and the won list; won money per picked row; labels from the company's Items via `productLabel`; "No product picked" sorted last |
| Client | `pages/sales/SalesFunnel.jsx`: the tab, its EN / Hinglish tip, the note under the table. `pages/sales/Leads.jsx`: `stageNeedsPickReminder`, and the reminder toast with the Pick product action (`handleEditReqClick`) |

- **Backups:** scratchpad `funnel.js.bak80`, `SalesFunnel.jsx.bak80`, `Leads.jsx.bak80`.

## Tests
- **f80-product-picked: 21 passed:**
  - the worked example: TRAY DRYER 6 TRAY 2 / 1 qualified · GRADER – 2 HP 1 / 1 · No product picked 2 / 2 · Total 4 / 3; the rows add up to 5;
  - a duplicate pick counts once; plants have no row; "No product picked" is last;
  - the lost reason and the valid leads (feature 56) per row;
  - a won lead's money (Pakka ₹1,18,000, Kachha left out; collected ₹40,000) on both its products, and once in the Total;
  - a renamed product shows its new name; a deleted one, or another company's, shows "Removed product" (no other company's name);
  - the keyword Product and Source tabs are unchanged; an empty filter gives an empty tab; the Dashboard tab answers.
- **Regression, all passed:** f47-funnel 72, f47-funneldash 24, f55-first-label 36, f56-valid-leads 13, f54-nurture-groups 17.
- **Not run:** the other users of the report (campaigns, quality bell, ads report, agencies, marketing dashboard). Each reads only its own named tab, which is unchanged.
- **Full frontend build:** OK (4,714 modules).
- **The reminder** is on the page only, so it needs the browser test.

## Browser test (for the user)
1. Company Admin → Sales Funnel → Breakdown → **Product picked**. Check that:
   - the rows show products with their variants;
   - "No product picked" is last;
   - the note is under the table;
   - the ⓘ tip (EN / Hinglish).
2. Pick a product on a lead (Edit requirement → picker), then reload the funnel. The lead moves from "No product picked" to that product's row.
3. Download the CSV on this tab: the first column is "Product picked", and the Total counts each lead once.
4. Leads → a lead with **no product picked**, at a stage before Product Qualified → change the stage to Product Qualified. The message "Stage updated · no product picked" shows; **Pick product** opens the picker.
5. The same with a lead that **has** a product picked: only "Stage updated successfully" shows.

## Browser test log
| Date | Steps | Result | Notes |
|---|---|---|---|
| 24 Dec | 1, 3 | Passed | Dev test-1, 1–24 Dec: "3 in 2" 1 (LD-13448) · No product picked 174 · Total 175; the note and ⓘ under the table. CSV: first column "Product picked", Total 175 once, label and valid-lead columns, the footer |
| 24 Dec | 4 (reminder) | Passed | LD-13451 (stage N/A, no pick): Product Qualified first refused by feature 47's qualification rule (expected); after Qualification (50 kg/hr, 31–90 days) → Product Qualified + Warm → "Stage updated · no product picked" with Pick product |
| 24 Dec | 2, 4 (pick) | Passed | LD-13451 picked Aata machine – 200kg/h + 3 in 2 → 3 in 2: 2 leads, Aata machine – 200kg/h: 1, No product picked 173, Total 175 (rows 176); database matches |
| 24 Dec | 5 | Passed | LD-13448 (3 in 2 picked) → Product Qualified: only "Stage updated successfully" |
| | | **Feature 80 browser-PASSED** | |
