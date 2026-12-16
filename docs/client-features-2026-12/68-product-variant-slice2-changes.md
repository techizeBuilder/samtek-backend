# Feature 68 slice 2: the variant in every department, the Purchase lookups (changes)
16 Dec 2026.
- **Logic note:** [68-product-variant-identity-logic.md](68-product-variant-identity-logic.md).
- **Plan:** [68-product-variant-slice2-plan.md](68-product-variant-slice2-plan.md). **Slice 1:** [68-product-variant-slice1-changes.md](68-product-variant-slice1-changes.md).
- **The design (decision A):** two rows (the name, the variant under it) wherever possible; one line ("TRAY DRYER 6 TRAY", or "TRAY DRYER – 6 TRAY") only inside a sentence, a line with other text, a title or a message.
- **Old records** keep their name only and show one row (decision D).

## What it does
### Records keep the variant (new records)
- **The variant is looked up by the product code** (`services/productVariant.js`), never taken from a page. A part, material or motor has none.
- **Where it is kept:**

| Record | Field | Set when |
|---|---|---|
| Production order | `machineVariant` | made by the machine stock sweep / stock order, or sold from store |
| QC job | `itemVariant` | from production, a purchase receive, store, or by hand |
| Packing job | `machineVariant` | made (looked up by its machine code; a variant sent by the page is ignored) |
| Dispatch order | `machineVariant` | made from its packing job |
| Label carrier | `itemVariant` | made (both paths) |
| Order Form line | `variant` | from the quotation line, saved with the form |

- **Passed along with the name:** Store's pending / returns / issue / transfer lists, the packed orders and NOC data, the Manpower tracking rows, Label Carriers' groups, Pricing Value, and every sales-order load of its products (27 loads).

### Screens: two rows (name, variant under it)
- **Production:** Order Management (cards and the machine list), Process Execution's heading, the MIS production report, Manpower tracking.
- **Packing:** the Packaging Queue list.
- **Accounts:**
  - Packed Orders (rows and details);
  - the NOC list;
  - Sales Invoices and Sales Order Tracking lines;
  - the sales order list.
- **Complaints:**
  - Installation Schedule and Feedback Ratings lists;
  - Deal Verification's products.
- **QC:** the QC Jobs list, the QC dashboard.
- **Store:**
  - Label Carriers;
  - Inventory → Product Master tab;
  - Store Orders' products.
- **Company Admin:** Pricing Value.
- **Sales:** My Indent's products; the Order Form's lines (the variant under the name box).
- **Super Admin:** the orders' product lines.

### Screens: one line (inside a sentence or a line with other text)
- **Process Execution:** the order picker, the BOM / design dialog titles, the "ready" notices.
- **Packing:** Packaging Queue's "name (code)" line, Packaging Jobs' heading.
- **Dispatch:** Dispatch Planning, Dispatch Execution, Dispatch History ("name · SN …").
- **Delivery Confirmation:** the email subject and the list line.
- **Store:** Material Handshake's four tabs ("code - name").
- **QC:** QC Inspection's heading.
- **Order Form:** the minimum-bill notice.
- **The old dispatch history's product.**
- **Customer-facing:**
  - Packed Orders' "packed" WhatsApp and email;
  - the NOC document;
  - the installation / feedback emails and the customer feedback page (server);
  - **the invoice PDF's lines.**

### Purchase (decision E)
- **Looking up the Master Inventory item now goes in order:** the item's id, then its code, then its name (`services/purchase/masterItem.js`).
- **A name that fits more than one item is refused:** "More than one item is named "X": pick it from the list (by its code)." Before, one query took the first item matching any of them, so with the right id a same-name item could still come back. That item decided the "internal manufacturing only" lock and the unit.
- **Used in:** create request (single, bulk ×2), the fabrication preview, edit fabrication lines, both fabrication receives.
- **The two name-only fallbacks** (the receive's QC category, the line's item) take a name only when exactly one item has it.

### Not covered
- **The Delivery Challan page (old dispatch module):** its lines carry a product name as text only, with no product link, so there's no variant to show.
- **CSV:** no export with a product column was found. The accounts Sales CSV has none; the other "download" buttons give PDFs, and the invoice PDF is covered above. So no CSV column was added.

## Files
| What | Where |
|---|---|
| The variant by code | `server/services/productVariant.js` (new) |
| Purchase lookup | `server/services/purchase/masterItem.js` (new); `controllers/purchaseRequestController.js` |
| Models | `ProductionOrder`, `PackagingJob`, `DispatchOrder`, `QCJob`, `PartLabel`, `OrderForm` |
| Write sites | `services/machineReorderService.js`, `storeFlowService.js`, `serialTrailService.js`; `controllers/productionMfgController.js`, `qcController.js`, `packagingDispatchController.js`, `orderFormController.js` |
| Passed along | `controllers/orderController.js`, `salesAccountController.js`, `inventoryController.js`, `partLabelController.js`, `pricingValueController.js`, `ServiceDispatchController.js`, `utils/invoicePdf.js`; the order loads in `accounts`, `customer`, `order`, `salesAccount`, `sales`, `superAdmin`, `superAdminPages`, `unitHead`, `unitManager`, `dispatch` controllers |
| Two rows | `client/src/components/products/ProductName.jsx` (new `name` / `variant` props) |
| Screens | 32 pages / components (listed above) |

**Backups before the change:** the scratchpad's `pre94/`, `pre97/`, `pre98/`.

## Tests
- **f68-slice2: 14 passed.** The handlers are called directly; made-up companies, removed after; no purchase is created, so no email is sent.
  - **The variant by code:** a machine's; a material / none / no code → ""; another company's code not read; many codes in one query.
  - **Purchase:**
    - two TRAY DRYERs + the 12 TRAY id → the 12 TRAY;
    - two same-name materials + a code → that code's;
    - a name fitting two → refused with the message;
    - a unique name → found;
    - another company's id not taken.
  - **Records:**
    - a stock production order → `machineVariant`;
    - its QC job → `itemVariant`;
    - a packing job → the code's variant (the page's "HACKED" ignored);
    - a label carrier → `itemVariant`;
    - the order form → the line's `variant` (saved, 200).
  - **One line:** a record with a variant → "TRAY DRYER 6 TRAY"; an old one → its name.
- **Not by a test:**
  - the dispatch order (it uses the same lookup as the packing job, and its creation needs an invoice);
  - the 27 sales-order loads (an extra field in each select);
  - the screens. They are in the browser steps.
- **Regression: 22 of 27 passed.** None of the failures is from this change.
  - **Passed:**
    - qcgate 34, qc-order 5, labour 34;
    - sec-pack-fixes 44, sec-disp-fixes 59, dispatch-store-part1 24;
    - labelbulk 64, heldcarrier 15;
    - fabsync 32, partial-3b 18, partial-3c 16, purchase-cost 13, itemlink 5, makebuy-gate 18;
    - sec-accounts-fixes 40, warranty 39, sec-qc-fixes 26, jobwork-qc 23;
    - sec-store-fixes 72, excesshold 22, scrap-replacement 7, partprice 20.
  - **machinestock, stockorder, auto-request: out of date.** They test **New Stock Order**, which was removed on 23 Nov at the client's request (backend `4bff4ca`, frontend `dd75468`, "add bulk import").
  - **dispatch-store-part2 (18/19), partial-3a (19/20): out of date, one check each.**
    - They expect a Purchase bell ("Outsource work short" / "back in part").
    - Since the 16 Nov Purchase split, those bells go only to named Accounts / Purchase people, and the test company has none.
    - `dispatchTripService.js` and `notificationService.js` are unchanged.
- **Frontend:** esbuild on every changed file; the full production build is OK.

## At the deploy
- **Nothing to run.**
- **New records carry the variant from then on.**
