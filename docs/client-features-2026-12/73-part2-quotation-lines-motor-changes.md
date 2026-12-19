# Feature 73 part 2: the Customer / Dealer / PI quotation lines from Product Master, "Without Motor", the power need, matching motors (changes)
19 Dec 2026.
- **Logic note:** [73-quotation-price-list-motor-logic.md](73-quotation-price-list-motor-logic.md), "Part 2" (P1–P7, all as recommended). **Plan:** [73-part2-quotation-lines-motor-plan.md](73-part2-quotation-lines-motor-plan.md).
- **Test steps:** [73-part2-quotation-lines-motor-test-roadmap.md](73-part2-quotation-lines-motor-test-roadmap.md).
- **Frontend only.** No server, model or data change; **nothing to run on production.**

## What changed, in plain words
- **A line's detail text now comes from Product Master's own fields** (Customer, Dealer and PI quotations):
  - **machines:** Capacity, Size, Metallurgy, Material Grade, Brand, Model No, Power (e.g. "Motor 2 HP · 1.49 KW · 960 RPM · 3 phase"), any old specification that doesn't repeat those (e.g. MESH), and "Usage:" with **all** the applications (before: only the first);
  - **motors:** HP, KW, RPM, Pole, Phase, Type, Version, Brand, Model No.
  - It uses **the same switches as the Price List Format** (the person's own default, else the company's). HSN Code is off unless switched on.
  - **The text is set when the product is added** to the quotation. It's still editable per line (the pencil), as before.
  - **A quotation saved before today keeps its old text** when it's opened again (Update Quotation), and so does its Order Form.
- **The product picker:**
  - under each machine's name, what power it needs ("Needs: Motor 2 HP · 960 RPM"), or "Power need not set" in grey (for R&D to fill);
  - under the price, "without motor" on a machine that needs a motor.
- **The builder (each line):**
  - "Needs: Motor 15 HP · 1440 RPM" under the code;
  - under the unit price, **"Without Motor"** (amber) or **"Motor included (15 HP motor, line 2)"** (green);
  - **a "Matching motors" button** on a machine whose motor isn't in the quotation yet. It opens the picker showing only the motors that fit (the same HP, and the same RPM when both have one; KW when the machine has no HP). Add one, then Proceed: the machine now says "Motor included".
- **The document (preview and PDF; download, print and email):** under "Per Piece", **"Without Motor"** or **"Motor included (15 HP motor, line 2)"**.
  - A motor that came in with a plant counts too.
- **No label** on motors, gas / engine machines, or a machine with no power need recorded.
- **Orders and invoices: unchanged** (P7).

## Details worth knowing
- **One motor line counts for every machine it fits.** Quantities aren't matched.
- **A machine with two motor needs** where only one fits: "Motor included (2 HP motor, line 1) · Without 0.5 HP motor".
- **The note sits on its own line under "Per Piece"** (the decision wrote "Per Piece · Without Motor"). The price column is narrow, so a separate line reads better, in both the preview and the PDF.
- **An old machine record** with only the single old power entry (source "Motor", no HP): it gets "Without Motor", but no Matching motors button, because there's no HP to match. Dev's PRO001 is one.
- **When the new text would be empty** (nothing filled, or every switch off), the line keeps the old rule (old specifications + first application).

## Files
| Part | Files |
|---|---|
| Client | new `client/src/lib/quotationLine.js` (`lineDetailText`, `powerNeeds`, `needsText`, `motorFits`, `motorNotes`); `client/src/lib/priceListTable.js` (exports only: `MACHINE_VALUE`, `MOTOR_VALUE`, `SPEC_REPEATS`, `txt`); `client/src/pages/sales/Quotation.jsx` (`withDetail` on the 3 ways a line is added, the lead's picks wait for the format, `lineMotorNotes`, `openMatchingMotors`, the picker's `motorMatch` mode + strip, picker / builder / preview labels); `client/src/utils/generateQuotationPDF.js` (the note under "Per piece", room for it in the row) |

- **Backups:** scratchpad `pre138fe/`. Patches `kit/p138a.cjs`, `p138b.cjs`.

## Tests
- **f73b-lines: 26 passed.** The helper bundled with esbuild and run in node: the machine text (order, Power, spec repeats skipped, all applications), the motor text, the switches, an empty result, power needs (incl. the old single entry), which motor fits (HP / RPM / KW), the notes (without, included with the line number, two needs, gas / engine / no need, motor lines).
  - File: `kit/f73b-lines.client-test.mjs`; bundle `client/src/lib/quotationLine.js` beside it as `bundle.mjs`.
- **Regression: f73-pricelist-table 25 passed** (the shared helper's exports changed).
- **Client:** esbuild on each file; the full `vite build` OK.
- **No server suites:** nothing on the server changed.

## Found while building (not fixed; for the user)
- **Clearing a line's text to empty behaves differently in different places.** The builder and the preview then show nothing. The PDF (`buildSpecLines`) and the Order Form (`buildSpecText`) treat "" as "not set" and show the old specifications again. An existing behaviour, left alone. It's a one-line fix in each of the two files.
