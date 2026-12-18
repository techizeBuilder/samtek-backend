# Feature 73: the Price List quotation from today's Product Master / Motor Master, with a Format panel (changes)
17 Dec 2026.
- **Logic note:** [73-quotation-price-list-motor-logic.md](73-quotation-price-list-motor-logic.md) (round 2, as recommended; Accessories left out). **Plan:** [73-quotation-price-list-motor-plan.md](73-quotation-price-list-motor-plan.md).
- **Test steps:** [73-quotation-price-list-motor-test-roadmap.md](73-quotation-price-list-motor-test-roadmap.md).
- **Scope:** the **Price List** quotation type only. Customer / Dealer / PI ("Without Motor", the power need, matching motors) come next.

## What changed, in plain words
- **A machine price list reads Product Master's own fields:**
  - Production, Product Size, Metallurgy, Material Grade, Brand, Model Number, Power;
  - plus any old specification that doesn't repeat them (e.g. MESH);
  - the Applications.
- **A motor price list reads Motor Master's own fields:** HP, KW, RPM, Pole, Phase, Type, Version, Brand, Model Number.
- **Every switched-on field that any product has filled is a table column,** like the old CRM's price list ("—" where a product has none); a field nobody filled is left out.
  - **Changed in the browser test (the user, 17 Dec):** the first build showed a value shared by every product once above the table (decision A). For a one-product list that emptied the table, and the old CRM keeps every field in the table, so that rule was dropped.
- **The tick box:** only the applications (every product's, no repeats).
- **The price header:** "PRICE (WITHOUT MOTOR)" only on a machine list where a machine needs a motor. A motor list, or a gas / engine machine, just "PRICE".
- **No picture** when no product in the list has one (the fixed flour-mill picture is gone).
- **A yellow note above the document** (not in the PDF) names a machine whose Accessories list a motor (production has 3: Centrifugal Separator, a Blower Pulverizer, Vibro Sifter).
- **"Price List Format"** (a button on the Price List preview): a switch per field, machines and motors, saved for the whole company.
  - **Defaults:** every field except HSN Code.
  - **Who saves:** the Sales Head (and the Super Admin). Everyone else gets the saved format.

## Files
| Part | Files |
|---|---|
| Server | new `models/PriceListFormat.js` (catalogs + defaults), new `controllers/priceListFormatController.js`, `routes/salesRoutes.js` (`GET` / `PUT /api/sales/price-list-format`) |
| Client | new `client/src/lib/priceListTable.js` (`buildPriceList`, `powerText`, `needsMotor`), new `components/sales/PriceListFormatModal.jsx`, `pages/sales/Quotation.jsx` (`renderPriceListPreview`, the format query, the Format button) |

## Tests
- **f73-pricelist-table: 25 passed** (22 in the first build, then updated to the column rule + a one-product list). The helper bundled with esbuild and run in node: every filled field a column, power, spec repeats skipped, motors, the price header, the accessories note, no image, the switches, HSN off.
  - File: `kit/f73-pricelist-table.client-test.mjs`; bundle `client/src/lib/priceListTable.js` beside it as `bundle.mjs`.
- **f73-format: 11 passed:**
  - defaults;
  - a salesperson reads but can't save (403);
  - the Sales Head / Super Admin save (unknown keys dropped, the other half kept);
  - another company keeps the defaults;
  - the Company Admin is outside `/api/sales`.
- **Regression:** f68-variants 39, f68-slice2 14.
- **Client:** esbuild on each file; the full `vite build` OK.

## Found while building
- **The Company Admin can't open the Price List at all:** every `/api/sales/...` route is limited by role to Sales, Sales Head, Sales Employee, Unit Manager and Superadmin (`routes/salesRoutes.js`, an existing rule). So decision F's "Sales Head / Company Admin" works out as **the Sales Head** (and the Super Admin). Not changed; for the user to decide.
- **The same role list names "Superadmin" but not "Super Admin"** (the other spelling the app uses), so a "Super Admin" login is outside the sales area too.

## CLOSED 18 Dec (the client): the A4 width is handled by the Format switches, now for every salesperson (feature 75); the table layout stays
## (was OPEN 17 Dec) the table doesn't fit an A4 page with many columns
- **Seen in the browser test:** with every filled field a column, a list like "3 in 1 cleaning machine" (8–9 columns) runs off the page. With fewer fields switched on in Price List Format, it fits.
- **The three choices put to the client** (none built yet):
  1. **Shared values once above the table** for lists of 2+ products (only what differs stays a column);
  2. **A one-product list as a two-column table** (Field | Value, then the price);
  3. **The table gets denser by itself** (smaller text and padding, long values wrapping) when it has many columns.
- **Or the client switches fields off** in Price List Format (works today).
- **The build stays as it is** (every filled field a column) until the answer.
- **The client's answer (18 Dec): keep today's picture rule.** No change.
- **Also asked of the client (18 Dec): which picture leads a price list.** Today it's the first product (by product code) that has a picture; none → no picture. The alternatives: a picture set on the sub-category, or a "use on the price list" tick in Product Master.
