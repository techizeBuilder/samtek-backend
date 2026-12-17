# Feature 68 slice 1: a product's variant in R&D, the lead and the quotation (plan)

## Context
- **Logic note:** `docs/client-features-2026-12/68-product-variant-identity-logic.md`. **Decisions A–H as recommended (the user, 16 Dec).**
- **Decision A, refined with the user:**
  1. **Two rows wherever possible:** the Product Name, with the Variant under it.
  2. **Where two rows can't fit:** two columns (Name | Variant), long words cut with "…" and the full text on hover.
  3. **One line only** (plain dropdowns, sentences in notices, the lead's "Product Required" text):
     - the joined text;
     - the Variant alone when it starts with the name's first two words (the whole name if it has one word), ignoring case and spaces;
     - else "Name – Variant".
  - **A plant:** Name with Production under it; joined "Name – Production".
  - **CSV:** a Variant column (slice 2).
- **Why now:** the client adds its products to production from 17 Dec. It makes one product per variant, and the variants are full names ("TRAY DRYER" → "TRAY DRYER 6 TRAY").
- **Today these go wrong:**
  - the lead picker saves names and hides same-name variants;
  - the quotation fills from the lead by name, taking the first match (a wrong variant or plant on the customer's quotation);
  - plants can be saved twice;
  - the variant shows nowhere outside Product Master's view dialog.
- **Slice 1 (decision H):** the label helper, R&D screens, the lead's picks + the quotation's fill (A1–A3), the plant duplicate check (F), double spaces in classification values (G).
- **Slice 2:** the other departments' records and screens, the Purchase lookups (E), CSV columns, messages.

## How it works
1. **The label rule, one helper each side** (`server/utils/productLabel.js`, `client/src/lib/productLabel.js`, the same code):
   - `variantOf(x)` = `x.variant ?? x.machineDetails?.variant` (the R&D list and the stored item both).
   - `productLabel(x)`: the one-line text.
   - `plantLabel(p)`: "Name – Production".
2. **Two-row display** (`client/src/components/products/ProductName.jsx`, new):
   - `<ProductName item>`: the name, with the variant under it (smaller, grey);
   - `<ProductName plant>`: the name, with the Production under it;
   - each row `truncate` with a `title` (hover shows it whole); no variant → one row.
3. **The lead keeps its picks by id** (decision B):
   - **The new field:** `productPicks: [{ kind: 'Product' | 'Plant', id, label }]` on Lead, in `LEAD_EDITABLE` (so on create too).
   - **The server rebuilds each pick** from the database (`services/leads/productPicks.js`):
     - the id must be this company's sellable product or plant;
     - the label comes from the helper;
     - at most 30;
     - anything else → 400.
   - **`productRequired`** stays the text the page sends: the chips' labels joined by ", ". Search, auto-assign, the funnel and the library keep reading words.
   - **Leads with no picks** (IVR, website, import, old leads) are untouched.
4. **The lead's picker** (`ProductPlantPicker` in `Leads.jsx`; Add Lead and "Edit Lead Title"):
   - **picks are objects;** a pick hides only itself (by id), so 3 TRAY DRYER variants can all be picked;
   - **result rows and chips** use two rows;
   - **plant rows** show the Production under the name;
   - **"Price provisional"** finds the product by id.
   - **An old lead opened for edit:** its text chips stay as text-only chips (no id) until removed. The text keeps them.
5. **The quotation's fill from the lead** (decision C; a pure `resolveLeadProducts(lead, products, plants)` in the client helper):
   - **with picks:** by id;
   - **without picks:** each comma part is matched to a plant / product by its label, then by its name. Exactly one match → added. **More than one → nothing guessed:** a notice "TRAY DRYER: 3 variants. Pick the one you mean." None → skipped (as today).
6. **Quotation screens:**
   - the product table, the selected lines and **the printed quotation** use two rows (name, variant), then "Product Code";
   - the product search also finds the variant;
   - the plant list uses two rows;
   - the plant filter dropdown and the minimum-price notice use the one-line label.
   - `item.name` stays the product name: the order form copies it (slice 2 adds the variant there).
7. **R&D:**
   - **Product Master list:** the Product Name cell has two rows; the search also finds the variant (server `$or` + `machineDetails.variant`).
   - **Plant Master:**
     - the Add Machine picker, the plant form's machine rows and the plant's details use two rows;
     - the R&D plant populate and the Sales plant select also send `machineDetails.variant`.
8. **Plant duplicate check** (decision F): create / update refuse an active plant with the same Category + Sub Category + Name + Production (case and spaces ignored), as Product Master does for products.
9. **Classification values** (decision G): when a value is saved or renamed (`RDMasterOption`, both Product and Plant chains), runs of spaces become one. Values already saved are unchanged until renamed.

## Files
| File | Change |
|---|---|
| `server/utils/productLabel.js` (new), `client/src/lib/productLabel.js` (new) | the rule; the client one also has `resolveLeadProducts` |
| `client/src/components/products/ProductName.jsx` (new) | the two-row display |
| `server/models/Lead.js` | `productPicks` |
| `server/services/leads/productPicks.js` (new) | check + rebuild picks |
| `server/controllers/leadController.js` | `LEAD_EDITABLE` + `productPicks`; create / update call it |
| `server/services/sellableItemsService.js` | search + variant |
| `server/controllers/salesController.js` | Sales plant item select + `machineDetails.variant` |
| `server/controllers/rdController.js` | `PLANT_POPULATE` + variant; machines search + variant; the plant duplicate check; spaces in option values |
| `client/src/pages/sales/Leads.jsx` | the picker (objects, two rows, by id), sends `productPicks` |
| `client/src/pages/sales/Quotation.jsx` | the fill, the screens and the print, search |
| `client/src/pages/ResearchDevelopment/ProductMaster.jsx`, `PlantMaster.jsx` | two rows |

**Reused:**
- `pickEditable` / `pickCreate` (`leadController.js`);
- `getSellableItems` (`services/sellableItemsService.js`);
- `findProductByIdentity`'s pattern (`rdController.js`) for plants;
- `PriceProvisionalTag`, `provisionalNote` (`Leads.jsx`).

## Verification
- **New suite `f68-variants`** (scratchpad kit; made-up company; removed after):
  - **The label rule** (server = client), on the client's real names:
    - "TRAY DRYER 6 TRAY";
    - "CENTRIFUGAL SEPARATOR 2X3";
    - "TRAY DRYER – 6 TRAY", "TRAY DRYER – TRAY 6";
    - "VIBRO SIFTER␣␣MACHINE SS" with a single-space variant;
    - "Aata machine 6x10 – 6x10";
    - no variant;
    - a plant.
  - **Lead picks:**
    - create / update keep picks with the database's labels;
    - another company's id, an unknown kind or more than 30 → 400;
    - a lead without picks is unchanged;
    - the field history still records the Product text.
  - **The quotation fill (`resolveLeadProducts`):**
    - by id;
    - an old lead: one match added, three variants → none plus the notice, a plant by name or label, the 50 vs 100 kg/hr plants told apart by label.
  - **Plants:**
    - a duplicate refused (case / spaces);
    - a discontinued one doesn't block;
    - the update path refuses too.
  - **Options:** "VIBRO SIFTER␣␣MACHINE" saved as one space; a rename too.
  - **Data sent:**
    - Sales items search finds a variant;
    - Sales plants and R&D plants carry the machines' variants;
    - the R&D machines search finds a variant.
- **Regression:**
  - f47-leads, sec-sales-fixes, sec-mkt-fixes (create allow-list);
  - f52-sourcelock, f53-audit (lead update, history);
  - f51-repeat;
  - sec-rd-fixes;
  - the plant / option suites found in the kit at build time.
  - Say what's skipped.
- **Checks:** syntax checks; esbuild per client file; the full frontend build.
- **Browser steps** (`68-product-variant-slice1-test-roadmap.md`), on dev test-1:
  - 3 variants of one product picked on a lead;
  - the quotation filled with all 3;
  - the print shows two rows;
  - an old lead with an ambiguous name;
  - the Product Master list and search;
  - Plant Master's picker and details;
  - a duplicate plant refused;
  - a double-space value saved with one.

## Docs and deploy
- **Docs:**
  - the plan copied to `68-product-variant-slice1-plan.md`;
  - then `68-…-slice1-changes.md`, the roadmap, the README row, the daily report and memory.
- **At the deploy:** nothing to run. Old leads keep their text; new and edited leads get picks.
