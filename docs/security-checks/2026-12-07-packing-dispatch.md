# Security check row 10: Packing and Dispatch (7 December 2026)

*The full way, like rows 4–9. **Findings first; nothing is fixed until the user says.***

## What was checked
- **The menu** (client `config/moduleRoutes.js`, `packagingDispatchMenuItems`): Dashboard, Packaging Queue, Packaging Jobs, Dispatch Planning, Active Dispatches, Dispatch History, Delivery Challan, Vendor Pickups, Vehicles, Expenses.
  - Expenses was done on row 9. Task Management, My Task and Training were covered on rows 2–5.
  - Two older pages open by URL only: the old Dispatch Dashboard (`/dispatch-dashboard`) and the old Dispatch History (`/dispatch/history`, linked from the new Dashboard). They were checked too.
- **Their server addresses: 75 routes in 3 route files:**
  - `packagingDispatchRoutes` (17, without the Expenses): the new flow (packaging jobs, dispatch orders)
  - `dispatchRoutes` (29, `/api/dispatches`): the old dispatch console (Delivery Challan, the old dashboard / history)
  - `dispatchTripRoutes` (29, `/api/dispatch-trips`): Vendor Pickups and Vehicles, shared with Store and Production
  - `/api/customers` (Delivery Challan's customer list) was row 6.
- **Part A, probe `sec-disp-probe`:** every route × 13 callers, none skipped.
  - **The callers:**
    - no login
    - the Dispatch Head (test-1's real switches, **reads only**)
    - a Dispatch Employee (test-1's real switches: Delivery Challan, Dispatch History)
    - view-only, view + add-only and view + edit-only Dispatch employees
    - a Packing Employee, a Store Employee, a Production Employee, a QC Employee, HR, a Sales Employee, the Company Admin
  - The others sent writes with `{}` and ids that don't exist.
- **Part B, `sec-disp-partB` + `sec-disp-b13`:** two made-up companies with **the same unit name "Main Unit"**.
  - **Company Y has:** a customer, an item with stock, an old dispatch entry with DC number DCZ9001, an approved packing sheet, an order today, a packaging job, a dispatch order, a vendor trip, a vehicle and a QC job.
  - X's Dispatch Head (every Dispatch switch) tried them all. **Every Y record was compared before and after each try.**
- **Afterwards:** Part A made no records. Part B made 9 + 6, all removed. No test users were left; nothing outside the test companies was touched.
- **Data (read-only counts):** production has **no** dispatch entries, packaging jobs, dispatch orders, trips or vehicles, and no Packing / Dispatch users. Dev: 10 old dispatch entries (one company), 74 packaging jobs, 46 dispatch orders, 3 trips, 3 vehicles.

## What held
- **No login is refused on all 75 routes.**
- **The switches hold:**
  - View-only can't write; add-only can only add; edit-only can only edit.
  - Packing, Store, Production, QC, HR, Sales and the Company Admin are refused on every Dispatch route.
  - Store's and Production's parts of Vendor Pickups refuse Dispatch.
- **The new flow holds across companies (Part B 20 of 20):**
  - Y's packaging job: packing type, start, checklist, complete → 404.
  - Y's dispatch order: edit, execute, in transit, deliver, close → 404. A dispatch order from Y's job → refused.
  - Y's QC job → no packaging job made.
  - Y's trip: read, cancel, edit, mark delivered → 404. Y's vehicle: edit → 404.
- **X's 22 lists** (old dashboard, challan lists, history, sales people, products, packaging, dispatch orders, trips, vehicles) **show nothing of Y.**
- Updating delivery on Y's entry (`update-delivery`) → 404.

## Findings (open, waiting for the user)
| # | How serious | What |
|---|---|---|
| D1 | **High** | **Old dispatch entries by id: read, edit and delete across companies.** `GET /api/dispatches`, `GET / PUT / DELETE /api/dispatches/:id` check only the **unit name** (`dispatch.unit === user.unit`), the same pattern as A1. Part B: X **read** Y's entry, **changed** it, and **deleted** it (both units are "Main Unit"). X's list (`GET /api/dispatches`) showed Y's entry. **No screen calls these four** (nor `/stats`). |
| D2 | **High** | **The DC-number routes act on another company's delivery challan.** `update-qty-issued` (by id or DC number), `approve-product`, `generate-invoice`, `generate-invoice-by-dc` (DC number) and `generate-invoice/:dcId` (id) find the challan with no company check. Part B, X on Y's DC:<br>• changed **qty issued** (both ways)<br>• **approved** it (then a 500)<br>• got Y's **invoice PDF** (Y's customer and items)<br>• marked Y's DC **invoiced**<br>• **booked a ₹944 sale in X for Y's customer**<br>• **raised Y's customer's outstanding by ₹944**<br>**Why it's easy:** new DC numbers run in one sequence across **all** companies (`generateNextDCno` ignores the company: DC001, DC002 …), so they're easy to guess. A typed DC number is unique only within a company, so two companies can share one, and the wrong company can be hit **by accident** too.<br>**Used by screens:** Delivery Challan (qty issued, invoice by id, invoice by DC); the old Dispatch History (invoice by DC). `approve-product` and `generate-invoice` are unused. |
| D3 | **High** | **The old "create dispatch order" writes into another company.** `POST /api/dispatches/create-dispatch-order` reads the customer's orders today **in any company** and makes dispatch entries in **that order's company**. Part B: with Y's customer, X wrote a dispatch entry **into company Y** (DC011). **No screen calls it.** |
| D4 | Medium | **Delivery challan and direct order accept another company's customer / item / salesman** (looked up by id alone). Part B: X's challan for **Y's customer and Y's item** was created (201). By the code:<br>• when the line matches a dispatch entry, the challan **lowers that item's stock**, whichever company owns it<br>• when X has books, it **raises that customer's outstanding**<br>Neither happened in the test (no matching entry, no books). The direct order checks the customer by id alone; in the test it stopped on an unrelated missing field, so this part is from the code. |
| D5 | Low | **`create-from-packing` and `check-existing`:** the packing sheet is found by id alone, so by the code it writes into the sheet's company; `check-existing` searches every company's notes. **`create-from-packing` fails for everyone** (it saves the status "PENDING", which isn't allowed, and no product group), so it can't work today. Neither is called by any screen. |
| D6 | Low | **16 answers are 500 instead of 400** on bad ids or input: `/api/dispatches/:id` edit / delete, invoice by id, qty issued, from packing, delivery challan, old dispatch order, history `?startDate=zz`; packaging jobs start / complete; dispatch orders edit / close; trips read / cancel / delivered; vehicles edit. |

**Notes (not findings, for the user):**
- **How much it matters today:** production has no dispatch data and no Packing / Dispatch users; dev has 10 old dispatch entries (one company). Nothing has crossed companies yet.
- **Not confirmed:** creating a packaging job looks up the production order / QC job by id alone. In the test it stopped on a required field, so whether it can read another company's job is open (low; it would read a quantity).
- **For row 11 (Store):** the Store parts of Vendor Pickups (`/api/dispatch-trips/store/*`, store hand-over / receive / short) let in anyone whose role is Store Head / Store Employee, **whatever their ticks** (by role name only).
- **Unused routes:** `GET / POST /api/dispatches`, `GET / PUT / DELETE /api/dispatches/:id`, `/stats`, `/delivery-challan`, `check-existing`, `create-from-packing`, `create-dispatch-order`, `approve-product`, `generate-invoice` (by body).
- **test-1:** the Dispatch Employee has only Delivery Challan + Dispatch History (Head has everything).

## Proposed fixes (when the user says)
- **D1:** remove the unused `/api/dispatches` list / by-id routes and `/stats`, or scope them to the company.
- **D2:** every DC route finds the challan **within the caller's company** (DC number + company, id + company); otherwise 404. Optionally: DC numbers counted per company.
- **D3:** remove `create-dispatch-order` (unused), or scope it to the company.
- **D4:** the customer, the salesman and each item must belong to the caller's company (400 otherwise), in the challan and the direct order; stock is lowered only on the company's own item.
- **D5:** remove `create-from-packing` and `check-existing` (unused, and the first can't work).
- **D6:** 400 with the reason for bad ids / dates.

## Fixed (7 Dec, the user: "ok go ahead, fix all")
| # | Fix |
|---|---|
| D1 | **Removed** (no screen called them): `GET / POST /api/dispatches`, `GET / PUT / DELETE /api/dispatches/:id`, `/stats`. |
| D2 | Every DC route works **within the caller's company**: `update-qty-issued` (id + company, DC number + company), `approve-product`, `generate-invoice`, `generate-invoice-by-dc` (DC number + company), `generate-invoice/:dcId` (id + company). The sale's customer outstanding is raised only on the company's own customer. **DC numbers are now counted per company**, compared as numbers (it used to sort as text, so after DC999 it would keep giving DC1000). Also fixed: `approve-product` saved, then answered 500 (it loaded a field that doesn't exist). |
| D3 | **Removed** `create-dispatch-order` (unused). |
| D4 | **Delivery challan:** the salesman and the customer must be the company's (404 otherwise); an item that belongs to **another** company → 400; the quantity is lowered and the outstanding raised only on the company's own item / customer. (An id that matches no item still passes, as before: the page sometimes sends the dispatch entry's id there.) **Direct order:** customer, sales person and products must be the company's (400 with the reason). **Today's order items:** only the company's orders. **New packaging job:** the production order / QC job must be the company's (404). |
| D5 | **Removed** `create-from-packing` and `check-existing` (unused; the first never worked). |
| D6 | **400 with the reason, not 500:** a shared check (`middleware/validIds.js`) on every route with an id in the address (packaging jobs, dispatch orders, trips, vehicles, update-delivery, invoice by id; after the permission check, so other roles still get 403); bad ids in qty issued / challan / today's order items / packaging job; bad dates / ids on Dispatch History. |

**Files:** `controllers/dispatchController.js` (9 functions removed), `controllers/packagingDispatchController.js`, `models/Dispatch.js`, `routes/dispatchRoutes.js`, `routes/packagingDispatchRoutes.js`, `routes/dispatchTripRoutes.js`, new `middleware/validIds.js`. Copies before: `D:\cs\db-backups\sec-d-dispatch-2026-12-07\`. **Deploy: backend only.** No screen changes: every removed address was unused; the screens send ids and dates the checks accept.

**Tests:** new suite `sec-disp-fixes` **59/59**, cleanup 0 left. **Both test companies have a challan numbered DC001**, so it also tests the accidental mix-up.
- **The 9 removed addresses** → 404; Y's entry is still there, unchanged.
- **D2:**
  - qty issued / approve / invoice / invoice-by-DC on "DC001" act on **X's own** challan only; Y's id → 404.
  - The invoice books the sale for X's **own** customer, and X's customer's outstanding goes up; Y's customer is unchanged.
  - Next DC number: X has DC001, Y has DC050 → **DC002**; after DC1000 → **DC1001**.
- **D4:**
  - Challan with Y's customer / Y's salesman → 404; with Y's item → 400.
  - Direct order with Y's customer / sales person / product → 400.
  - Today's order items for Y's customer → nothing of Y.
  - Packaging job from Y's QC job → 404.
- **D6:** 19 bad inputs → 400; Sales with a bad id → 403.
- **Controls:**
  - qty issued by id
  - approve (no 500 now)
  - the invoice PDF by id
  - **the page's own challan** (entry dispatched, own item's quantity lowered)
  - an own direct order
  - today's order items for the own customer
  - an own QC job gets past the check
  - 12 page lists answer, nothing of Y

**Re-runs:** Part A, 66 routes × 13 callers (9 fewer): no 500s, no record made, the switches as before.

**Regression:** prehooks 14/14 (Dispatch save hook), sec-pack-fixes 44/44, slice6 44/44, trip-change 17/17 (vendor trips). slice7 30/31: its one fail ("Purchase is notified") is **not from this**. That notice goes to Accounts / Purchase holders, the suite's test company has none, and `dispatchTripService.js` wasn't touched (last changed 20 Nov).

**Seen while testing (not changed):** a challan lowers the item's `qty`. The code also sets `stock`, but Item has no such field, so that part does nothing. As before.

**Browser (yours, optional):** Delivery Challan → make a challan, update qty issued, generate the invoice; Dispatch History → invoice; Packaging Jobs / Dispatch Planning / Vendor Pickups as usual. Nothing on screen should change.

**ROW 10 CLOSED.**

## Kit
Scratchpad `kit/`: `sec-disp-probe.mjs` (`--list` prints the routes, calls nothing), `sec-disp-partB.mjs`, `sec-disp-b13.mjs` (challan / direct order / old dispatch order / from packing, with full replies), `_disp_counts.mjs` (dev + production counts, read-only), `sec-disp-fixes-test.mjs` (the fixes suite). Results: `sec-disp.json`, `sec-disp-partB.json`.
