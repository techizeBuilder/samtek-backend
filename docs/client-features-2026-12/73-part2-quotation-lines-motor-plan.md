# Feature 73 part 2: Customer / Dealer / PI quotation lines from Product Master, "Without Motor", power need, matching motors (plan)

## Context
- **Part 1** (17–18 Dec) moved the **Price List** quotation onto Product Master / Motor Master's own fields, with the Price List Format switches (company → my default → this list, features 73 + 75).
- **The other quotation types (Customer / Dealer / PI)** still build each line's detail text from the old `specifications` list plus only the **first** application. They never say "Without Motor", and they don't show what power a machine needs, so the salesperson can't tell which motor to add.
- **Decided 17 Dec (P1–P7, all as recommended):** `server/docs/client-features-2026-12/73-quotation-price-list-motor-logic.md`, "Part 2".
- **Frontend only.** No server, model or data change, and nothing to run on production.

## Today's code
- **The default line text is worked out in 4 places, each a copy of the same rule:**
  - the builder (`buildSpecUsageText` in `renderBuilder`) and the preview (`renderPreview`), both in `client/src/pages/sales/Quotation.jsx`;
  - `buildSpecLines` in `client/src/utils/generateQuotationPDF.js` (the PDF that's downloaded, printed and emailed);
  - `buildSpecText` in `client/src/components/sales/OrderFormModal.jsx` (the Order Form, filled from the lead's `quotationItems`).
- **The rule:** the line's own `specUsageText` (the salesperson's edit) when there is one, else the specs plus the first application.
- **A line is a full copy of the product** (`/api/sales/items` returns `machineDetails`, `motorDetails`, …). It's added in 3 places: `handleAddItem`, Select All in `renderProductSelection`, and the lead's own picks (`addPicked` in the auto-pick effect).
- **What gets saved:** the full lines go into the server draft (feature 76) and the lead's `quotationItems` (the Order Form).

## The approach
### 1. The new text is stamped on the line when it's added (P1, P2)
- When a line is added, its `specUsageText` is set from Product Master's fields, using **the person's Price List Format**. That's `priceListFormatResponse` (their own default, else the company's), else `DEFAULT_FORMAT`.
- **So "a quotation already saved keeps its text" holds by itself.** A saved line without `specUsageText` (from before this build) still falls back to the old rule in all 4 places, and those fallbacks stay as they are. A line stamped now keeps its text even if the format changes later.
- **Still editable per line,** as today (the pencil edits `specUsageText`).
- **The lead's own picks wait for the format to load** (a new guard in the auto-pick effect), so they get the person's fields and not the defaults.
- **When the new text comes out empty** (no field filled, or every switch off), nothing is stamped and the line keeps today's fallback. Reason: an empty `specUsageText` is handled differently in different places (see "Found while planning").

### 2. A new pure helper: `client/src/lib/quotationLine.js` (no React, tested by bundling)
- **`lineDetailText(product, format)`** gives a string of `' | '`-joined parts, the same shape the 4 places already split into "# …" lines:
  - **Machines:** `Capacity: …` (Production), `Size: …`, `Metallurgy: …`, `Material Grade: …`, `Brand: …`, `Model No: …`, `HSN Code: …` (only when switched on), `Power: Motor 0.5 HP · 0.37 KW · 1440 RPM · 3 phase`.
    - Then each old specification that doesn't repeat those fields (the same `SPEC_REPEATS` rule), then `Usage: Wheat, Maize, Bajra` (**all** the applications).
  - **Motors:** `HP`, `KW`, `RPM`, `Pole`, `Phase`, `Type`, `Version`, `Brand`, `Model No` (+ `HSN Code` when switched on).
  - Only switched-on fields; an empty field is left out.
- **`powerNeeds(product)`:** a machine's power requirements as a list (`{ source, hp, kw, rpm, phase, text }`). It uses the old single `powerSource` / `powerRequired*` entry as a fallback, as `powerText` does.
- **`motorFits(need, motor)`:** the motor's HP equals the need's HP (as numbers; KW when the need has no HP), **and** the RPM matches when both have one.
- **`motorNotes(items)`** gives, for each machine line that needs a motor:
  - **`Motor included (0.5 HP motor, line 2)`** when a motor line in the quotation fits each of its motor needs. That motor line may come from the Matching motors button, a plant, or a manual pick. With several needs, they're joined with "; ".
  - **`Without Motor`** otherwise.
  - **Nothing** for motors, gas / engine machines, or a machine with no power need recorded (P4).
  - The line number is the line's position in the quotation, the same numbering as the document and the PDF.
- **Reuse from `client/src/lib/priceListTable.js`:** export its value getters (`MACHINE_VALUE`, `MOTOR_VALUE`), `SPEC_REPEATS`, `isMotor`, `powerText` and `needsMotor`. Nothing in the price list changes.

### 3. The product picker (`renderProductSelection`)
- **Under the product name, machines only:** "Needs: Motor 0.5 HP · 1440 RPM" (P5), or "Power need not set" in grey when nothing is recorded (P4, for R&D).
- **The price cell:** "₹80,000" plus a small "without motor" under it, on a machine that needs a motor (P3).
- **A new filter mode `motorMatch`**, opened by the builder's button: only motors that fit, with a blue strip above the table ("Motors for Centrifugal Separator 2X3: 2 HP · 960 RPM"). The existing Reset clears it.

### 4. The builder (`renderBuilder`)
- **Under the code:** "Needs: Motor 0.5 HP · 1440 RPM" (P5).
- **Under the unit price:** "Without Motor" (amber) or "Motor included (… line 2)" (green), from `motorNotes` (P3, P6).
- **The "Matching motors" button** (P6), on a machine line with a motor need that no motor line fits yet:
  - It opens the picker in `motorMatch` mode for that need.
  - Adding a motor there is the normal `handleAddItem`, so the motor line is stamped with its own text too.
  - "Proceed" returns to the builder, where the machine now says "Motor included".

### 5. The document
- **Preview (`renderPreview`):** under the unit price, "Per Piece · Without Motor" or "Per Piece · Motor included (0.5 HP motor, line 2)".
- **PDF (`generateQuotationPDF.js`):**
  - `generateQuotationPDF` works out `motorNotes(items)` once;
  - `drawProductRow` writes the note under "Per piece", wrapped to the 28 mm price column;
  - `measureProductRow` makes room for it.
- **The Order Form: unchanged** (P7: orders / invoices not now). It shows the stamped text through its existing `specUsageText` path.

## Choices made while planning (recommended; say if you want otherwise)
- **A motor line counts for every machine it fits.** Quantities aren't matched: one 0.5 HP motor line covers two 0.5 HP machines. Pairing by quantity would make the note hard to read, and the salesperson sets the quantity anyway.
- **No button to rebuild a line's text** from the format after editing it. Removing and re-adding the product does it. Not asked for, so not added.

## Found while planning (not fixed; for you to decide)
- **Clearing a line's text to empty behaves differently in different places.** The builder and the preview show nothing, but the PDF and the Order Form fall back to the old specs (`if (item.specUsageText)` treats "" as "not set"). That's an existing behaviour, so this build leaves it alone (it never stamps an empty text). It's a one-line fix in each of the two files if you want it.

## Files
| Part | Files |
|---|---|
| New | `client/src/lib/quotationLine.js` |
| Changed | `client/src/lib/priceListTable.js` (exports only), `client/src/pages/sales/Quotation.jsx` (stamping in the 3 add paths + the auto-pick guard, picker, builder, preview, `motorMatch` mode), `client/src/utils/generateQuotationPDF.js` (the note under the unit price) |
| Docs | `73-part2-quotation-lines-motor-plan.md` (a copy of this), `-changes.md`, `-test-roadmap.md`; the logic note's Part 2 marked built; a README row; the daily report; memory |

- **Backups:** scratchpad `pre138fe/` (patches `p138*` with `kit/edit-lib.cjs` where the edits are long).

## Verification
- **`f73b-lines` (a client helper test):** `lib/quotationLine.js` bundled with esbuild and run in node, on products shaped like production's:
  - a machine's text (field order, Power, a repeated spec skipped, MESH kept, all applications in Usage);
  - a motor's text;
  - format switches off / HSN on;
  - an empty result;
  - `powerNeeds` with the old single entry;
  - `motorFits`: HP + RPM, RPM missing on one side, KW when there's no HP, a different HP;
  - `motorNotes`: without, included with the line number, two needs with one fitting, a gas machine and a no-need machine (no note), a motor line (no note).
- **Regression:** `f73-pricelist-table` (the shared helper's exports changed). Nothing on the server changes, so no server suites.
- **Client:** esbuild on each changed file, then the full `vite build`.
- **Browser (dev test-1), in the test roadmap:**
  - A Customer quotation for a machine that needs a motor: the picker shows "Needs …" and "without motor"; the builder's text comes from Product Master with all the applications; the preview and the PDF say "Per Piece · Without Motor".
  - Matching motors → add the motor → "Motor included (…, line 2)" in the builder, the preview and the PDF.
  - A motor line shows no note.
  - A quotation saved before this build reopens through Update Quotation with its old text.
  - A salesperson's own Price List Format default changes a new line's fields.
  - Dealer and PI look the same.
