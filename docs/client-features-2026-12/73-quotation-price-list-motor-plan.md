# Feature 73: the Price List quotation from today's Product Master / Motor Master, with a Format panel (plan)

## Context
- **The Price List quotation type** (`client/src/pages/sales/Quotation.jsx`, `renderPriceListPreview`) was built for R&D's old product structure:
  - its table columns come only from each product's old `specifications` list (on production mostly hand-typed copies, e.g. "POWER 1.49KW", plus empty rows);
  - it ignores Product Master's own fields;
  - it shows "(WITHOUT MOTOR)" even on motor lists;
  - it falls back to a fixed flour-mill picture.
- **Decided 17 Dec** (logic note `server/docs/client-features-2026-12/73-quotation-price-list-motor-logic.md`, round 2; Price List only, other quotation types later):
  - **Fields:**
    - machines: Production, Product Size, Metallurgy, Material Grade, Brand, Model Number, Power, Specifications, Applications;
    - motors: Motor Specifications, Brand, Model Number;
    - HSN off; Accessories left out.
  - **Rule A:** a value the same for every product in the list is shown once above the table (or in the tick box); a differing one becomes a column.
  - **Tick box:** Applications; plus Power / Specifications when common.
  - **Price header:** "WITHOUT MOTOR" only on machine lists that need a motor; motors just "PRICE".
  - **Flag:** a machine whose accessories list a motor (production has 3).
  - **No picture** when none.
  - **A company-wide "Price List Format" panel** with switches, like BOM Format, changed by the Sales Head / Company Admin.

## Server
- **New `models/PriceListFormat.js`** (copying `models/RDBOMFieldConfig.js`): one document per company `{ company (unique), machineFields: [key], motorFields: [key], updatedBy }`.
  - **Catalogs** (exported):
    - `MACHINE_FIELDS`: `productionRate` Production, `size` Product Size, `metrology` Metallurgy, `materialGrade` Material Grade, `brand` Brand, `modelNumber` Model Number, `power` Power, `specifications` Specifications, `applications` Applications, `hsn` HSN Code;
    - `MOTOR_FIELDS`: `hp` HP, `kwh` KW, `rpm` RPM, `pole` Pole, `phase` Phase, `motorType` Type, `version` Version, `brand` Brand, `modelNumber` Model Number, `hsn` HSN Code.
  - **Defaults:** every field except `hsn`.
- **New `controllers/priceListFormatController.js`** (copying `controllers/rdBOMFieldConfigController.js`): GET → `{ machineCatalog, motorCatalog, machineFields, motorFields }`; PUT saves (unknown keys dropped).
  - Only Sales Head / Company Admin / Super Admin may PUT; others get 403.
- **Routes in `routes/salesRoutes.js`:** `GET /price-list-format` and `PUT /price-list-format`, gated like the Quotation page (`checkPermission('sales','leads','view')`).
- **No product data change:** `/api/sales/items` (`services/sellableItemsService.js`) already returns every Item field (`machineDetails`, `motorDetails`, `metrology`, `materialGrade`, `brand`, `size`, `hsn`, `applications`, `specifications`).

## Client
- **New pure `client/src/lib/priceListTable.js`** (no React; testable by bundling):
  - **`buildPriceList(products, format)`** → `{ kind: 'Machine' | 'Motor', columns: [{key, label}], rows: [{ product, cells }], header: [{label, value}], ticks: [text], priceLabel, warnings: [text], image }`.
  - **Its rules:**
    - **The list's kind:** Motor when every product is a motor, else Machine.
    - **First column, always on:** the product (machines: Variant, else Name; motors: Name).
    - **Each switched-on field:** value per product (machines: `machineDetails.productionRate`, `size`, `metrology`, `materialGrade`, `brand`, `machineDetails.modelNumber`; motors: `motorDetails.*`, `brand`, `motorDetails.modelNumber`; `hsn` both).
      - Empty for all → dropped;
      - **the same for all** → `header` ("Metallurgy: Mild Steel");
      - else → a column, "—" for an empty cell.
    - **Power:** text per product from `machineDetails.powerRequirements` ("Motor 2 HP · 1.49 KW · 960 RPM · 3 phase"; several joined by " + "; the old single `powerSource` / `powerRequired*` as fallback). The same for all → a tick line "Power: …", else a column.
    - **Specifications:** each filled key is its own field (same → tick line "MESH: 38 UPTO", differing → column). Keys repeating a dedicated field (power, capacity, production, size, metallurgy / metrology, grade, brand, model, HP, KW / KWH, RPM, pole, phase, type, version, HSN) and empty rows are skipped.
    - **Applications:** the union across the list (in order, no repeats) → ticks.
    - **`priceLabel`:** "PRICE (WITHOUT MOTOR)" when kind is Machine and any machine needs a motor (a power requirement or the old source = Motor), else "PRICE".
    - **`warnings`:** machines whose `machineDetails.accessories` mention a motor (/mot[oa]r/i): "… accessories include a motor: check the price is without motor".
    - **`image`:** the first product image found, else none.
- **`pages/sales/Quotation.jsx`, `renderPriceListPreview`:**
  - **Reads the format:** `GET /api/sales/price-list-format` (react-query) and draws from `buildPriceList`:
    - the header line(s) under the description;
    - the tick box (ticks);
    - the table (columns / rows; the price with `priceLabel`);
    - the picture only when there is one (the fixed `/flour_mill_machine.png` fallback removed).
  - **Warnings** show above the document (outside `pdfRef`, so not in the PDF).
  - **A "Price List Format" button** in the preview's toolbar, for the Sales Head / Company Admin / Super Admin (role from the stored user).
- **New `client/src/components/sales/PriceListFormatModal.jsx`** (copying `pages/ResearchDevelopment/BOMManagement/BOMFieldConfigModal.jsx`): two switch lists (Machine fields / Motor fields), Save → PUT, invalidate, the preview updates.

## Docs
- `73-…-plan.md` (a copy), `73-…-changes.md`, `73-…-test-roadmap.md`;
- a README row; the daily report; memory.

## Verification
- **`f73-pricelist-table`:** `lib/priceListTable.js` bundled with esbuild and run in node (as with `photoUrl`), on hand-made products shaped like production's:
  - three Blower Pulverizers (common Metallurgy / Brand → header; a differing grade → column; common power → tick);
  - a sieving list with differing power → a Power column;
  - spec dedupe ("POWER" skipped, "MESH" kept, an empty row dropped);
  - a motor list → HP / KW / RPM … columns, "PRICE";
  - a machine list needing a motor → "PRICE (WITHOUT MOTOR)", a gas one → "PRICE";
  - the accessories-motor warning;
  - no image → none;
  - format switches turning fields off; HSN off by default.
- **`f73-format`** (server, dev):
  - GET defaults;
  - PUT by the Sales Head saved and returned;
  - a salesperson's PUT → 403;
  - unknown keys dropped;
  - another company unaffected.
- **Regression:** the quotation / sales suites in the kit that touch `/sales/items` or quotation (by name: `quote*`, `sales*`, `f68-variants`).
- **Client:** esbuild each file + the full `vite build`.
- **Browser (dev test-1):**
  - a machine sub-category's Price List shows the header line, tick box, columns and "(WITHOUT MOTOR)";
  - a motor list shows the motor columns and "PRICE";
  - the Format panel switches a field off and the list changes;
  - a salesperson has no Format button;
  - the PDF has no warning text.
