# Feature 68 slice 1: a product's variant in R&D, the lead and the quotation (changes)
16 Dec 2026.
- **Logic note:** [68-product-variant-identity-logic.md](68-product-variant-identity-logic.md). Decisions A–H as recommended (the user).
- **Decision A refined with the user:**
  - **two rows** (the name, the variant under it) wherever possible;
  - **else two columns** cut with "…", the full text on hover;
  - **one line only where nothing else fits.**
- **Plan:** [68-product-variant-slice1-plan.md](68-product-variant-slice1-plan.md).

## What it does
- **Two rows: the name, with the variant under it** (a plant: its Production). A long row is cut with "…" and shown whole on hover:
  - the lead's product picker: results and the picked chips;
  - the quotation: product table, selected lines, **the printed quotation** (then "Product Code");
  - Product Master's list;
  - Plant Master: "Add Machine", the plant form's machine rows, the plant's details.
- **One line where only one fits:** the variant when it starts with the name's first two words (any case or spacing), else "Name – Variant"; a plant "Name – Production". Examples:
  - "TRAY DRYER" + "TRAY DRYER 6 TRAY" → "TRAY DRYER 6 TRAY";
  - "TRAY DRYER" + "6 TRAY" → "TRAY DRYER – 6 TRAY".
  - **Used in:**
    - the lead's "Product Required" text;
    - the quotation's plant filter;
    - the minimum-price notice.
- **The lead keeps what was picked, by id:** a new `productPicks` list.
  - **The server rebuilds it from the database:**
    - the id must be this company's product (not a motor) or plant;
    - the label comes from the rule above;
    - at most 30;
    - anything else is refused.
  - **A pick hides only itself,** so all variants of "TRAY DRYER" can be picked on one lead (before, the first one hid the rest).
  - **Leads without picks are unchanged:** IVR, website, import, old leads.
  - **Opening an old lead's "Edit Lead Title"** keeps its text as text chips.
- **The quotation fills from the lead's picks.**
  - **An old lead with only text:** a product or plant is added only when exactly one fits (its label, then its name). When several fit (e.g. 3 TRAY DRYER variants, 2 spice plants), **nothing is guessed:** a notice says "TRAY DRYER: 3 variants have this name. Add the one you mean."
- **Search finds the variant:**
  - the lead picker (and a plant's Production);
  - the quotation's product search;
  - the Sales product list;
  - Product Master.
- **Plants:**
  - **a second active plant** with the same Category + Sub Category + Name + Production is refused, case and spaces ignored: on add, on edit, and when bringing a discontinued one back;
  - **a discontinued one doesn't block.**
- **Classification values:** runs of spaces become one when a value is added or renamed. Values already saved stay until renamed (production's "VIBRO SIFTER␣␣MACHINE SS").

## Files
| What | Where |
|---|---|
| The one-line rule | `server/utils/productLabel.js`, `client/src/lib/productLabel.js` (new; the client also has `resolveLeadProducts`, `picksFromLead`, `picksText`, `picksPayload`) |
| Two rows | `client/src/components/products/ProductName.jsx` (new) |
| `productPicks` | `server/models/Lead.js` |
| Checks and rebuilds picks | `server/services/leads/productPicks.js` (new) |
| `LEAD_EDITABLE` + picks; create / update | `server/controllers/leadController.js` |
| Sales search + variant | `server/services/sellableItemsService.js` |
| Sales plants send the variant | `server/controllers/salesController.js` |
| R&D plants send the variant; machines search; the plant check; spaces in values | `server/controllers/rdController.js` |
| The picker | `client/src/pages/sales/Leads.jsx` |
| The fill, screens, print, search | `client/src/pages/sales/Quotation.jsx` |
| Two rows | `client/src/pages/ResearchDevelopment/ProductMaster.jsx`, `PlantMaster.jsx` |

**Backups before the change:** the scratchpad's `pre89/` (server), `pre90/` (client).

## Tests
- **f68-variants: 39 passed** (made-up companies, removed after).
  - **The label:** the client's real names, short variants, case and spaces, a plant; server = client.
  - **Picks:**
    - create with 3 picks, a repeated one kept once;
    - labels from the database, the text as sent;
    - another company's product / a motor / an unknown kind / more than 30 → 400;
    - a lead without picks as before;
    - update replaces them;
    - an update without picks leaves them;
    - an unknown plant → 400.
  - **The fill:**
    - by id: both variants and the 50 kg/hr plant;
    - an old lead: DRUM ROASTER added, "TRAY DRYER" (3) not guessed;
    - a label's text → its product;
    - "Spice processing plant manual" (2) not guessed, its label → the 100 kg/hr one;
    - an old lead's text kept as text chips.
  - **Plants:**
    - the same plant (case / spaces) refused;
    - another Production allowed;
    - editing into a twin refused;
    - a discontinued twin doesn't block, bringing it back is refused;
    - saving a plant as itself allowed.
  - **Values:** spaces squashed on add and rename.
  - **Data sent:** Sales search finds "12 TRAY"; Sales and R&D plants carry the machines' variant; R&D search finds "24 TRAY".
- **Regression, all passed:**
  - f47-leads 58, sec-sales-fixes 55, sec-mkt-fixes 32;
  - f52-sourcelock 22, f53-audit 20, f51-repeat 35;
  - sec-rd-fixes 13, bulkinv 63, sec-store-fixes 72.
  - **sec-sales-fixes' 2 usual Nexora leftovers** (website health + log) were removed after a look.
- **Frontend:** esbuild on each file; the full production build is OK.

## Not in this slice (slice 2)
- **The other departments' records and screens** (production, dispatch, QC, labels, order forms, Pricing Value, Packed Orders and its messages).
- **The Purchase lookups** (decision E).
- **CSV Variant columns.**

## At the deploy
- **Nothing to run.**
- **Old leads keep their text;** new and edited leads get picks.
