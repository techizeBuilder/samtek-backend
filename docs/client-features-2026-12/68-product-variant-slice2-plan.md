# Feature 68 slice 2: the variant in every department, the Purchase lookups, CSV (plan)

## Context
- **Logic note:** `docs/client-features-2026-12/68-product-variant-identity-logic.md`. **Decisions A–H as recommended.**
- **Decision A as refined with the user:**
  1. **two rows** (the name, the variant under it) wherever possible;
  2. **else two columns** cut with "…", the full text on hover;
  3. **one line** (the variant if it starts with the name's first two words, else "Name – Variant") only in dropdowns, sentences and messages;
  4. **CSV:** a Variant column.
- **Slice 1 (built 16 Dec, f68-variants 39):** the label rule (`utils/productLabel.js` + `lib/productLabel.js`), the two-row `ProductName` component, the lead's picks, the quotation, R&D screens, the plant check.
- **Slice 2 fixes the rest.** Production, packing, dispatch, QC, store, accounts, complaints and the order form show a product by its copied **name** only, so two variants look the same. Purchase also looks items up by "id or code or same name" and takes the first match (decision E).
- **Decision D (agreed):** records made before keep their name only and show one row. New records keep the variant. On production the client's products were added this week, so few records exist.

## How it works
### Part A: records keep the variant (server)
- **One helper** (`server/utils/productLabel.js`, added): `variantByCode(companyId, code)` and `variantsByCodes(companyId, codes)`. One query; a machine's `machineDetails.variant`, '' otherwise.
- **New fields** (a copy, like the name already is):
  - `ProductionOrder.machineVariant`, `PackagingJob.machineVariant`, `DispatchOrder.machineVariant`;
  - `QCJob.itemVariant`, `PartLabel.itemVariant`;
  - `OrderForm.items[].variant`.
- **Set where each record is made:**
  - **production order:** `services/machineReorderService.js` (machine sweep), `services/storeFlowService.js` (sold from store). The child / sub child part orders have no variant;
  - **packing job** (`createPackagingJob`): looked up by the machine code, never taken from the page;
  - **dispatch order:** copied from its packing job (`packagingDispatchController.js` ~959);
  - **QC job:** `productionMfgController.js`, `purchaseRequestController.js`, `qcController.js`, `storeFlowService.js` (from the item / production order); the sub child part job work gives none;
  - **labels:** `services/serialTrailService.js`;
  - **order form:** `orderFormController.js` keeps `variant` per item. The page fills it from the quotation line (`OrderFormModal.jsx`).
- **Passed along where responses or copies carry the name today:**
  - `orderController`, `salesAccountController`, `inventoryController` (material logs), `ServiceDispatchController` (installation / service; one machine only, a joined list stays text);
  - the store hand-over responses;
  - `outsourceWorkController` data.
- **Sales orders** (`Order.products[].product` is loaded from the product): the load also selects `machineDetails.variant`.

### Part B: screens (client)
- **Two rows** via `components/products/ProductName.jsx` (a `variant` prop added for records that carry `machineVariant` / `itemVariant` / `variant` instead of the product):
  - **Production:** Order Management, Process Execution, MIS production report, Manpower tracking;
  - **Packing & Dispatch:** Packaging Queue, Packaging Jobs, Dispatch Planning, Dispatch Execution, Dispatch History;
  - **Accounts:** Packed Orders, NOC requests, Sales Orders;
  - **Complaints:** Installation Schedule, Delivery Confirmation, Feedback Ratings, the customer feedback form;
  - **QC:** Inspection, Inward;
  - **Store:** the Material Handshake tabs, Label Carriers, Inventory → Product Master tab;
  - **Company Admin:** Pricing Value;
  - **Sales:** the Order Form's items, the order pages that list products.
- **Two columns with "…" and hover:** only where a screen's row is fixed to one line. Decided screen by screen while building; each one is listed in the changes doc.
- **One line** (`productLabel`):
  - Packed Orders' "packed" WhatsApp and email to the customer;
  - other sentences and toasts naming a machine;
  - dropdowns that list machines.
- **Old records** (no variant): one row, as today.

### Part C: Purchase lookups (decision E)
- **One helper** `findMasterItem(companyId, { itemId, code, name })` (`services/purchase/masterItem.js`, new):
  - **by id** when given;
  - **else by code** (`itemId` used as a code, `materialCode`);
  - **else by name, and a name that fits more than one item is refused:** "More than one item is named "X": pick it from the list (by its code)".
- **Used in all 7 places** (`purchaseRequestController.js`):
  - createPurchaseRequest, createBulkPurchaseRequests (×2);
  - previewFabricationTotal, editFabricationLines;
  - receiveFabricationPurchase, receiveLineFabrication.
  - The two fallbacks that already try the id first (~150, ~275) also use it. The search (~1310) stays a search.

### Part D: CSV
- **Where an export has a product-name column,** a Variant column goes next to it (from the record's variant, or the product's).
- **Candidates, each confirmed at build:**
  - accounts Sales, Sales Invoices, Sales Orders;
  - dispatch Dispatch History, Delivery Challan;
  - sales My Invoices;
  - the BOM export.

## Files (main)
| Area | Files |
|---|---|
| Helper | `server/utils/productLabel.js` (+ variantByCode / variantsByCodes) |
| Models | `ProductionOrder.js`, `PackagingJob.js`, `DispatchOrder.js`, `QCJob.js`, `PartLabel.js`, `OrderForm.js` |
| Write sites | `services/machineReorderService.js`, `storeFlowService.js`, `serialTrailService.js`; `controllers/packagingDispatchController.js`, `productionMfgController.js`, `qcController.js`, `orderFormController.js`, `ServiceDispatchController.js`, plus the response mappers above |
| Purchase | `services/purchase/masterItem.js` (new), `controllers/purchaseRequestController.js` |
| Client | `components/products/ProductName.jsx` (variant prop), the screens in Part B, `components/sales/OrderFormModal.jsx`, `pages/accounts/PackedOrders.jsx` (messages), the CSV pages |

**Reused:**
- `productLabel`, `variantOf` (slice 1);
- `ProductName.jsx`;
- the existing name copies: the variant travels next to `machineName` / `itemName` everywhere they're copied.

## Verification
- **New suite `f68-slice2`** (scratchpad kit, made-up company, removed after):
  - **Production order:** made by the machine sweep (`createMachineReorder` path) → `machineVariant`.
  - **Packing job by API:** the variant looked up by code (a variant sent by the page is ignored) → the dispatch order copies it.
  - **QC jobs** from production and from a purchase receive carry `itemVariant`.
  - **Labels** carry it.
  - **The order form** saves `items[].variant`.
  - **Sales order loads** include the product's variant.
  - **Purchase:**
    - two items named alike + the right id → that item (before: possibly the other);
    - by code;
    - by a name that fits two → 400 with the message;
    - a unique name → found.
  - **Old records:** without a variant → no error, one row.
- **Regression:** the suites that cover these flows (found by grep of the touched files at build). Likely:
  - qcgate, stockorder, labelbulk, dispatch / packing suites;
  - purchsep and the purchase receive suites;
  - serial suites;
  - f47-leads; f68-variants.
  - Say what's skipped.
- **Checks:** syntax; esbuild per file; the full frontend build.
- **Browser steps** (`68-product-variant-slice2-test-roadmap.md`, dev test-1): a TRAY DRYER variant made by a stock order → production → QC → packing → dispatch → installation, its variant under the name at each step; Packed Orders' message; Pricing Value; a purchase request for a same-name item.

## Docs and deploy
- **Docs:**
  - the plan copied to `68-product-variant-slice2-plan.md`;
  - then the changes doc, the roadmap, the README row, the daily report and memory.
- **At the deploy:** nothing to run. New records carry the variant from then on.
