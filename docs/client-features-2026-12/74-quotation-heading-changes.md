# Feature 74: the quotation's heading = the product or plant name (changes)
18 Dec 2026.
- **Logic note:** [74-quotation-heading-logic.md](74-quotation-heading-logic.md) (all as recommended, except the Product Name, not the variant). **Plan:** [74-quotation-heading-plan.md](74-quotation-heading-plan.md).
- **Test steps:** [74-quotation-heading-test-roadmap.md](74-quotation-heading-test-roadmap.md).
- **Frontend only.** No server, database or production step.

## What changed, in plain words
- **The blue line under "QUOTATION"** (the Customer / Dealer / PI quotation) used to show the **Sub Category** ("CHAKKI"). Now it names what is quoted:
  - **products:** each **Product Name**, once, joined by commas ("AATA MACHINE, PULVERIZER"). The variant isn't in the heading; it stays under the name in the table. Two variants of one product → the name once;
  - **a plant:** "**Plant Name – Production**" ("SPICE PROCESSING PLANT MANUAL – 100 KG/HR"). With extra machines added, still the plant only; two plants → both;
  - **nothing picked:** the lead's Product Required text, as before.
- **The quotation now remembers a plant.** A line added from a plant (the lead's plant pick, or the picker's Plant filter) keeps the plant's name. The plant stays in the heading while any of its lines is left.
- **A pencil next to the heading** (preview): the salesperson writes their own; Save / Cancel (Enter / Esc). **"Reset to automatic"** goes back. Saving the same text as the automatic one keeps it automatic.
- **The salesperson's own heading is kept for "Update Quotation"** (with the items, terms and charges, in the browser).
- **The PDF / print / email** show the same heading. **A long heading now wraps** onto more lines (it used to run off the page).
- **Not changed:** the Price List quotation (its header stays the Sub Category); the builder's "Requirement For …" title.

## Files (client)
| File | What |
|---|---|
| new `client/src/lib/quotationHeading.js` | `autoHeading(items, leadText)` (plants → Product Names → the lead's text), `tagPlant(line, plant)` (`fromPlants [{ id, label }]`, uses `plantLabel` from feature 68) |
| `client/src/pages/sales/Quotation.jsx` | `quotationHeading` = the own heading or `autoHeading` (the Sub Category rule removed); `customHeading` / `headingDraft` state; the lead fill tags each plant's lines (a line already added still gets the plant); `handleAddItem` / select-all tag lines under the Plant filter (`appliedPlantDoc`); the pencil / Reset on the preview heading; `customHeading` saved / restored in `quotation_state_<leadId>` |
| `client/src/utils/generateQuotationPDF.js` | the heading wraps (`splitTextToSize`), each line centred and underlined |

- **Backups:** scratchpad `pre133fe/` (Quotation.jsx, generateQuotationPDF.js).

## Tests
- **f74-heading: 19 passed** (`kit/f74-heading.client-test.mjs`, the helper bundled with esbuild): one / two products, variants once, case / spaces, a plant, a plant + a machine, two same-name plants, no Production, a machine in two plants, lines removed, a JSON round trip, nothing picked.
- **jsPDF check:** the "–" in a plant heading is printed (WinAnsi byte 0x96); a 5-product heading wraps onto 2 lines.
- **Syntax:** esbuild on the 3 files; **the full `vite build` OK.**
- **Not re-run:** f73 / f68 suites (their helpers weren't touched; only the heading rule in Quotation.jsx changed).

## To undo
- Restore the two files from `pre133fe/` and delete `client/src/lib/quotationHeading.js`. Nothing in the database to undo (a `fromPlants` tag left on a lead's saved `quotationItems` is ignored by the old code).
