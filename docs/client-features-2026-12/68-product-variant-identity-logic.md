# Feature 68: a product's variant, everywhere (logic note)
16 Dec 2026.
- **Why:** the user's check of R&D, then of the whole ERP. Marketing (feature 66 slice 3, 67) is on hold until this is done.
- **Status:** **decisions A–H are waiting for the user.** Then the plan (plan mode), then the build.

## How the client works
- **Each product is one entry per variant.**
  - **Product Master:** Industry → Sub Category → **Product Name** → **Variant**.
  - **The Variant is a full name:**
    - "TRAY DRYER" → "TRAY DRYER 6 TRAY" / "12 TRAY" / "24 TRAY";
    - "VIBRO SIFTER MACHINE MS" → "VIBRO SIFTER MACHINE MS 24 INCH" … "60 INCH".
  - **It doesn't always start with the name:** "CENTRIFUGAL SEPARATOR MACHINE" → "CENTRIFUGAL SEPARATOR 2X3".
- **Production data, read 16 Dec:**
  - 2 industries, 10 sub categories, 9 product names, 24 variants;
  - 4 products so far;
  - 1 plant category, no plants.
  - **More products are added from 17 Dec.**
- **Plant Master** has no Variant field. Its last level is **Production** ("100 kg/hr", "50 kg/hr"), which plays the same role: two "Spice processing plant manual" plants differ only by it.

## What R&D already supports
- **A product's identity** is Industry + Sub Category + Name + Variant. A duplicate is refused only when all four match (`rdController.js` `findProductByIdentity`).
- **Each variant has its own code** (the "Generate" code takes the variant's digits), its own design / release status and its own approval.

## What's wrong today
### A. Wrong data (the serious part)
| # | Where | What happens |
|---|---|---|
| A1 | **The lead's product picker** (`Leads.jsx` `ProductPlantPicker`) | It saves only **names** (the lead's `productRequired` text). After one "TRAY DRYER" is picked, **every other product named "TRAY DRYER" disappears** from the list, so a lead can't hold two variants. The saved text can't say which variant or plant was meant |
| A2 | **The quotation fills from the lead by name** (`Quotation.jsx` ~line 529) | The **first** product or plant with that name is taken. A lead for the 50 kg/hr spice plant can get the 100 kg/hr plant's machines and prices **on the customer's quotation** |
| A3 | **"Price provisional" tag on the lead** | It finds the product by name, so it can show another variant's status |
| A4 | **Purchase**, 7 places (`purchaseRequestController.js`: create request single / bulk, fabrication preview, edit fabrication lines, both fabrication receives) | It looks the item up by "id **or** code **or** same name" in one query and takes the first. **Even with the right id, a same-name item can come back.** That decides the "internal manufacturing only" lock and the unit. Any repeated name is affected, materials too |
| A5 | **Plant Master** (`createPlant` / `updatePlant`) | No duplicate check: the same name + Production can be saved twice |

### B. Display: the variant shows nowhere
- **The only place it shows:** the Product Master's own "view" dialog.
- **The cause:** every other record keeps the product's id and a copy of its **name**, sometimes the code: production orders, dispatch, QC jobs, labels, order forms, sales, complaints.
- **Name only, so two variants look the same:**
  - the lead's chips and pickers (Machine and Plant);
  - Dispatch Planning and Dispatch Execution;
  - Installation Schedule;
  - Packed Orders and its "packed" **WhatsApp / email to the customer**.
- **Name + code (they can be told apart, not easily):**
  - Product Master list;
  - Plant Master's "add machine" picker and plant details;
  - **the printed quotation**;
  - Pricing Value;
  - QC Inspection and Inward;
  - Order Management and Process Execution;
  - Packaging Queue and Jobs, Dispatch History;
  - MIS production report;
  - the library's "suggested material".
- **Plants:** the lead's and the quotation's plant lists show the category / sub category, never the Production.

## Proposal
1. **One label rule, in one helper** (`server/utils/productLabel.js` + `client/src/lib/productLabel.js`):
   - **A product:** its **Variant** when it has one (it is a full name), else its Name. "TRAY DRYER 6 TRAY", "CENTRIFUGAL SEPARATOR 2X3".
   - **A plant:** "Name – Production", e.g. "Spice processing plant manual – 100 kg/hr".
   - **Where there's room** (lists, pickers): the Product Name in small grey under it.
2. **The lead keeps what was picked, by id:**
   - **The new field:** `productPicks: [{ kind: Machine | Plant, id, label }]`.
   - **`productRequired` stays** as the labels joined by ", ". Search, the Sales Funnel's product groups, auto-assign by product and the library's suggestions keep reading words.
   - **The picker** hides only what is already picked (by id) and shows the label.
3. **The quotation fills from `productPicks`:**
   - **Old leads (no picks) still fill by name,** but when a name fits more than one product / plant, **nothing is guessed.** The salesperson sees "TRAY DRYER: 3 variants, pick one" and picks it.
4. **New records copy the label, not the bare name:**
   - production order and dispatch `machineName`;
   - QC job and label `itemName`;
   - the quotation line's name (Order Form items come from it);
   - the "packed" message.
   - **Screens that list products** (Product Master, Plant Master's picker and details, Pricing Value) use the helper.
5. **Purchase lookups:**
   - **by id first, then code;** the name only when neither is given;
   - **a name that fits more than one item is refused,** in plain words, instead of taking the first.
6. **Plant duplicate check:** the same Category + Sub Category + Name + Production is refused, ignoring case and spaces, as for products.
7. **Product Master's own list:**
   - **The Product Name column** shows the variant in bold, the name under it;
   - **the search** also finds the variant.

## Decisions
| | Question | Recommendation |
|---|---|---|
| **A** | The label | **The Variant when set, else the Name** (their variants are full names); a plant = "Name – Production" |
| **B** | The lead | **Keep the picks by id** (`productPicks`) next to the `productRequired` text, which becomes the labels |
| **C** | Old leads | **No backfill.** Their text stays. The quotation fills by name only when exactly one product / plant has it; otherwise the salesperson picks. (Production: the 4 products came in this week, so few leads name them) |
| **D** | Old records (orders, production, dispatch, QC) | **Left as they are;** only new ones get the label. **The user to say** if any screen must show old records with the variant (it could read the variant from the product live instead) |
| **E** | Purchase | **Id → code → name, and an ambiguous name is refused** |
| **F** | Plants | **Duplicate check** (case / spaces ignored); the plant lists show the Production |
| **G** | Spaces in names | **When a classification value is saved, double spaces become one** ("VIBRO SIFTER␣␣MACHINE SS" today) |
| **H** | Order of work | **Slice 1, before many products exist:** the helper, R&D screens, the lead picks + the quotation fill (A1–A3), the plant check. **Slice 2:** the other departments' records and screens, the Purchase lookups |

## For the client (data, not code)
- **Spelling:** "CONVEING MACHINE", "CONTINOUS ROASTER MACHINE", "RACTANGULAR SEPARATOR MACHINE".
- **Double spaces:** "VIBRO SIFTER␣␣MACHINE SS" and one of its variants.
- **The same source type typed twice:** "Purchase Machine" and "PURCHASE MACHINE".
- **A product code with a ")":** "VSD)M24".

## Done already (16 Dec): a built machine no longer depends on the Source Type text
- **What it fixed:** "INHOUSE MANUFACTURING" on production didn't match the code's exact "In House Manufacturing". The machine was treated as bought, so no BOM could be made.
- **The rule now:** the make choice, or "Forward to Design", or the old texts in any case / spacing.
- **Details:** [rnd-built-machine-source-type-fix-2026-12-16.md](rnd-built-machine-source-type-fix-2026-12-16.md).
