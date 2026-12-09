# Security check row 14: Complaint Head (7 December 2026)

*The full way, like rows 4–13. **Findings first; nothing is fixed until the user says.***

## What was checked
- **The menu** (client `config/moduleRoutes.js`, `complaintHeadMenuItems`): Dashboard, Support Management, Technicians, Customer Records, Deal Verifications, Order Tracking, Delivery Confirmation, Installation Schedule, Feedback & Ratings, Expenses. Task Management, My Task and Training were covered on rows 2–5.
  - The Complaint Agent's menu (row 15) uses the same pages plus Service Requests (the technician's workspace). Its server routes are the same, so **the Complaint Employee / technician was tested here too.**
- **Their server addresses: 32 routes:**
  - `complaintServiceRoutes` (29, `/api/complaints`: tickets, technicians, visits, purchase history, dispatched orders, customer links, expenses)
  - `orderTrackingRoutes` (3, `/api/order-tracking`, shared with Sales)
  - Vendor warranty claims (row 7) and sales orders (row 6) were done before.
- **Part A, probe `sec-cmp-probe`:** every route × 13 callers, none skipped ("send verification" included; with ids that don't exist no mail can go).
  - **The callers:**
    - no login
    - the Complaint Head (test-1's real switches, **reads only**)
    - a Complaint Employee (test-1's real switches)
    - view-only, view + add-only and view + edit-only **Heads** (most routes check the Head role first)
    - an Employee with Order Tracking only
    - Sales (Order Tracking view)
    - Store, QC, HR, Dispatch, the Company Admin
- **Part B, `sec-cmp-partB`:** two made-up companies with the same unit name.
  - **Company Y has:** a service ticket (assigned to Y's technician), a dispatched order, a complaint expense, a customer and a sales order. All emails on Y's records are `…invalid`, so no real mail could go.
  - X's Complaint Head (every tick) and X's technician tried them. **Y was compared after each try.**
- **Afterwards:** Part A made no records; Part B made 6, all removed. No test users were left; nothing outside the test companies was touched.

## What held
- **No login:** refused on every logged-in route. The 3 public customer-link routes (the verification answer, and the feedback form's read / submit) need no login by design. Their tokens are random (16 / 24 bytes), expire (48 h for verification), and feedback can be given only once. Made-up tokens → 400 / 404.
- **The switches hold:**
  - view-only can't write
  - add-only can't edit
  - an Employee can't reach the Head-only routes (tickets list, assign, cancel, technicians, purchase history)
  - Store, QC, HR, Dispatch and the Company Admin are refused everywhere; Sales only reaches Order Tracking (by design)
- **Across companies (Part B 20 of 20):**
  - **Y's ticket:** read, invoice, assign, cancel, send verification, start visit, complete visit → 404 / refused
  - **Y's technician:** profile edit → 404; **X's own ticket can't be assigned to Y's technician** (404)
  - **Y's dispatched order:** customer confirmation, installation schedule, feedback (single and bulk) → 404
  - **Y's expense:** edit, delete → 404; **Y's order:** tracking note → 404
  - **X's 10 lists / lookups** (tickets, technicians, purchase history by Y's customer's mobile, dispatched orders, expenses, order tracking, the technician's own tickets) **show nothing of Y**
- **None of Y's records changed.**
- Also checked in the code:
  - the feedback email's customer lookup uses the order code, and **order codes are unique across companies** (database index; 0 shared on dev)
  - ticket creation doesn't look customers up across companies

## Findings (open, waiting for the user)
| # | How serious | What |
|---|---|---|
| C1 | Low | **11 answers are 500 instead of 400 on a bad id or month:**<br>• ticket invoice, send verification<br>• technician edit<br>• dispatched order confirmation / installation / feedback, and bulk feedback<br>• expense edit / delete, expenses `?month=zz`<br>• start visit |

**Notes (not findings, for the user):**
- **The Company Admin can't open any Complaint page** (refused on all 32 routes), like Production and QC. A feature question.
- **test-1's second Complaint Employee** ("Rahul Pramanik complaint") has only Order Tracking. A permission setting.
- **Row 15 (Complaint Agent)** uses the same 32 routes. The Employee / technician was a caller here (own tickets, start / complete visit, dispatched orders, expenses), so row 15 needs only its menu checked. Your call whether to count it done with this row.

## Proposed fix (when the user says)
- **C1:** the shared id check (`middleware/validIds.js`) on the complaint id routes and the bulk ids, and 400 for a bad month.

## Fixed (7 Dec, the user: "ok go ahead, fix all")
| # | Fix |
|---|---|
| C1 | **400, not 500:**<br>• the shared id check (`middleware/validIds.js`) on the 13 complaint routes with an id, after the role / tick checks (placed by the kit helper `_add_validids.cjs`)<br>• the 3 bulk updates refuse an id list with a bad id<br>• the expenses list / summary refuse a bad month, year or date (the page sends `YYYY-MM`) |

**Files:** `routes/complaintServiceRoutes.js`, `controllers/ServiceDispatchController.js`, `controllers/complaintExpenseController.js`. Copies before: `D:\cs\db-backups\sec-c-complaint-2026-12-07\`. **Deploy: backend only.** No screen changes.

**Tests:** new suite `sec-cmp-fixes` **36/36**, cleanup 0.
- **C1:** 21 bad ids / months → 400; Sales with a bad id → 403.
- **Controls, the pages' own calls:**
  - expense add / month list / month and year summary / edit / delete
  - open an own ticket, assign it to the own technician, the technician starts the visit
  - bulk feedback with a real id
  - tickets / technicians / dispatched orders / order tracking lists

**Re-runs:** Part B 21/21 held (bad ids: none 500), the other company unchanged. **Regression green:** ordertrack 70, gc 40, nosel 46, people 123, s2d 11.

**Browser (yours, optional):** Support Management (open / assign a ticket), Expenses (pick a month), Delivery Confirmation / Installation / Feedback. Nothing on screen should change.

**ROW 14 CLOSED.**

## Kit
Scratchpad `kit/`: `sec-cmp-probe.mjs` (`--list` prints the routes, calls nothing), `sec-cmp-partB.mjs`, `_cmp_roles_look.mjs`, `_ordercode_idx.mjs` (read-only), `sec-cmp-fixes-test.mjs` (the fixes suite). Results: `sec-cmp.json`, `sec-cmp-partB.json`.
