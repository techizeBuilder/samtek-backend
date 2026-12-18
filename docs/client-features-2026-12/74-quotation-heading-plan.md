# Feature 74 plan: the quotation heading = the product or plant name

## Context
- **What the client wants:** the blue line under "QUOTATION" should name what is being quoted. Today it shows the Sub Category (e.g. "CHAKKI").
  - **A product:** the Product Name.
  - **A plant:** the plant's name.
- **Decided 18 Dec (the user):** all as recommended, except the heading uses the Product Name, not the variant.
  - Full details: `server/docs/client-features-2026-12/74-quotation-heading-logic.md`.
- **Why the plant name is lost today:** a plant is quoted as its separate machine and motor lines. Once those lines are added, nothing remembers which plant they came from.
- **Frontend only.** No backend or database change.
  - The lead's `quotationItems` field is `Mixed`, so a plant tag on a line is saved as it is.

## The rule (the new helper)
**New file:** `client/src/lib/quotationHeading.js`. Both functions use `plantLabel` from `client/src/lib/productLabel.js` (feature 68).

**`autoHeading(items, leadText)`** works the heading out in this order:
1. **Plants first:** every plant that still has at least one of its lines in the quotation. Its label is "Name – Production", each plant once, in the order it was added, joined by ", ".
2. **Otherwise products:** the lines' `name` (the Product Name, never the variant). Each name appears once, ignoring case and extra spaces, in the order picked, joined by ", ".
3. **Otherwise** the lead's Product Required text. If that is empty too, the result is "" and the callers keep their existing `|| 'QUOTATION'` fallback.

**`tagPlant(line, plant)`** adds `{ id, label }` to the line's `fromPlants` list, without repeats.
- It's a list because one machine can belong to two plants. The heading then names both plants.

## Changes in `client/src/pages/sales/Quotation.jsx`
1. **`quotationHeading` (~line 400):** use `customHeading || autoHeading(selectedItems, leadData?.productRequired)`. This drops the old Sub Category / Category rule.
2. **Tag the lines that come from a plant:**
   - **Filling from the lead's plant picks (~line 545):** `addPicked` takes the plant and tags the line with it.
   - **Fixing a skipped tag:** if the line was already added (`pickedIds`), the new plant tag must still be added. Today the duplicate return skips it.
   - **`handleAddItem` (~line 483) and `handleSelectAll` (~line 1060):** when the Plant filter is applied (`appliedFilters.plantId !== 'All'`), tag the line with that plant, found in `allPlants`.
3. **Editing the heading** (preview, ~line 1936):
   - **New state:** `customHeading` (empty means automatic).
   - **A pencil next to the heading.** It opens an input with Save / Cancel, following the line-name edit pattern (`editingItemField`, ~line 1404).
   - **"Reset to automatic"** shows while a custom heading is set.
   - **The quotation's own text stays upper case**, as it already is in the preview (CSS) and the PDF (`toUpperCase`).
4. **Keep it for "Update Quotation":**
   - Add `customHeading` to the two saves of `quotation_state_<leadId>` (~lines 721 and 879), and restore it in the mount effect (~line 337).
   - The `fromPlants` tags travel inside `selectedItems` already.
5. **The PDF, print and email calls (~lines 708, 771, 835):** no change. They already read `quotationHeading`.

## Change in `client/src/utils/generateQuotationPDF.js` (~line 331)
- **Wrap a long heading:** use `doc.splitTextToSize(hd, CW - 20)`. Each line is centred and underlined, and `y` moves down per line (~5.5 mm).
- One line looks exactly as it does today.

## Not changed
- **The Price List quotation:** its header stays the Sub Category (`renderPriceListPreview`, which doesn't use this heading).
- **The builder's "Requirement For …" title.**
- **F73 part 2.**

## Verification
1. **Helper test:** `kit/f74-heading.client-test.mjs`, bundled with esbuild the same way as the F73 client test. It checks:
   - one product; two products;
   - two variants of one product (the name once);
   - different case or extra spaces (once);
   - one plant; a plant plus an extra machine (the plant only); two plants; a machine shared by two plants;
   - all of a plant's lines removed (the products' names come back);
   - nothing picked (the lead's text); empty (""); a plant without a Production (the name only).
2. **Syntax and build checks:**
   - `esbuild --loader:.jsx=jsx` on `Quotation.jsx`;
   - a full `vite build` into the scratchpad.
3. **Browser test roadmap** (`74-quotation-heading-test-roadmap.md`), on dev test-1 as the Sales Head:
   - a lead with one machine pick → the Product Name;
   - two machines → both names;
   - two variants of one product → the name once;
   - a lead with a plant pick → "Plant – Production";
   - the Plant filter in the picker → the plant;
   - remove all of the plant's lines → the products' names;
   - edit the heading, add a product → the custom heading stays; Reset → automatic;
   - Download PDF / Print / Send Email → the same heading; a long heading wraps;
   - Update Quotation → the custom heading comes back;
   - the Price List quotation → unchanged.
4. **Docs after the build:**
   - a copy of this plan as `74-quotation-heading-plan.md`, plus `74-…-changes.md` and the test roadmap;
   - the README row, the daily report and the memory line.
