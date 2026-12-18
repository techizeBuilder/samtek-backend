# Feature 74: the quotation's heading = the product or plant name (logic note)
18 Dec 2026.
- **The request (the client, through the user):** the blue line under "QUOTATION" (today e.g. "CHAKKI") should say the **product's name** when a product is quoted, and the **plant's name** when a plant is quoted.
- **Status:** **decisions DECIDED 18 Dec (the user): all as recommended, except question 2 (the Product Name, not the variant).** **BUILT 18 Dec** ([changes](74-quotation-heading-changes.md)); browser test next.

## Today (code read 18 Dec)
- **Where:** `client/src/pages/sales/Quotation.jsx`, `quotationHeading` (~line 400).
  - **Shown in:** the preview (~line 1936); the PDF, the print and the email PDF (`quotationMeta.heading`, ~lines 708 / 771 / 835) → `utils/generateQuotationPDF.js` (~line 331, upper case).
- **The rule today:**
  1. nothing picked → the lead's Product Required text;
  2. the picker filtered by a Sub Category → that **Sub Category**;
  3. else the picked products' **Sub Categories**, joined by ", "; else their Categories;
  4. else the lead's Product Required text.
  - So "CHAKKI" is a Sub Category, not a product.
- **Plants:** a plant is quoted as its machines and motors, each its own line (the lead's plant pick, or the Plant filter in the picker). **After that, nothing remembers the plant:** the heading becomes the machines' Sub Categories.
- **The PDF draws the heading on one line** (`doc.text`, no wrapping): a long heading would run off the page.
- **Kept for "Update Quotation":** the browser's saved state (`quotation_state_<leadId>`: items, type, terms, notes, charges) and the lead's `quotationItems` / `quotationCharges`. The heading isn't kept; it is worked out again.
- **The Price List quotation** has its own header per Sub Category (`renderPriceListPreview`); it doesn't use this heading.

## Decisions (18 Dec, the user)
| | Question | Decided |
|---|---|---|
| **1** | Several separate products | **Every Product Name, joined by ", "** ("AATA MACHINE, PULVERIZER"); a long heading wraps onto a second line (preview and PDF) |
| **2** | The variant or the plain name | **The Product Name only** (the user: the variant is already shown under the name in the table, and a variant isn't always a full name, e.g. just "6 TRAY"). Two variants of one product → the name **once** ("TRAY DRYER") |
| **3** | The salesperson edits the heading | **A pencil on the heading.** Once typed, picking more products doesn't change it; **"Reset"** puts the automatic heading back. Kept for "Update Quotation" |
| **4** | The Price List quotation | **No change** (its header stays the Sub Category) |
| **5** | A plant | **"Plant Name – Production"** ("SPICE PROCESSING PLANT MANUAL – 100 KG/HR", the one-line plant label of feature 68): the Production shows nowhere in the table, and it tells two same-name plants apart |
| **6** | A plant plus extra machines | **The plant's name only** (the extra machines are in the table). Two plants → both plant names, joined by ", " |
| **7** | Nothing picked | **The lead's Product Required text,** as today |

## The rule (after the build)
1. **The salesperson's own heading,** when they typed one.
2. **Else, plants:** each plant that still has at least one of its lines in the quotation → its label ("Name – Production").
3. **Else, products:** the Product Names of the lines, each once, in the order picked, joined by ", ".
4. **Else** the lead's Product Required text; else "QUOTATION".
- **Remembering the plant:** a line added from a plant (the lead's plant pick, or the picker while the Plant filter is on) carries that plant (id + label). The plant counts while any of its lines remains; removing them all drops it from the heading.
- **The same text everywhere:** the preview, the PDF, the print, the email PDF (upper case, as today).

## Not in this piece
- The Price List quotation's header.
- F73 part 2 (the line's detail text, "Without Motor", matching motors): still decided, not started.
