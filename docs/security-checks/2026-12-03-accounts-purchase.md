# Security check row 7: Accounts and Purchase (3 December 2026)

*The full way, like rows 4–6. **Findings first; nothing is fixed until the user says.***

## What was checked
- **The menus** (client `config/moduleRoutes.js`):
  - **Accounts:** Dashboard, Payment Verifications, Sales (Sales Order, Customer Master, Sales Invoice, Customer Payment, NOC Requests, Packed Orders, Order Form, Sales Reports), Vendor Payments (Purchase Invoice, Vendor Payment, Payable Ageing), GST & TDS, Expenses, Tender Expenses, Bank & Cash, Ledger, Reports, Payment Reminders, Settings
  - **Purchase:** Dashboard, Vendor Master, Purchase & Outsource, Inventory, Purchase Expenses, Purchase Reports
  - Task Management, Training and self-service were covered on rows 5 and 6.
- **Their server addresses: 246 routes in 24 route files:**
  - `accountsRoutes` (81), `supplierRoutes`, `purchaseRequestRoutes`, `outsourceWorkRoutes`, `itemQuoteGroupRoutes`, `rfqRoutes`, `purchaseSettingsRoutes`, `vendorWarrantyClaimRoutes`, `expenseRequest`, `expenseRoutes`, `orderFormRoutes`, `paymentReminder`, `cashAccessRoutes`, `vendorApprovalRoutes`, `purchaseExchangeRoutes`, `subChildPartJobWorkOrderRoutes`, `outsourceApprovalRoutes`, `purchaseAuditRoutes`, `purchaserScoreRoutes`, `purchaseDashboardRoutes`, `quotationRequestRoutes`, `manualQuotationRoutes`, `financeRoutes`, `statutoryReport`
  - Lead payments were done on row 6.
- **Part A, probe `sec-accounts-probe`:** every route × 9 callers. 13 were skipped: anything that emails or sends an OTP, imports, exports or bulk-acts. The three salesperson commission / settlement routes were read in the code instead.
  - **The callers:**
    - no login
    - the Accounts Head, an accountant (Accounts switches only) and a purchaser (Purchase switches only), all with test-1's real switches
    - a view-only Accounts + Purchase employee
    - a Store Employee, HR, a Sales Employee, the Company Admin
  - **Lesson from row 1:** the department's own full roles sent **reads only**. The rest also sent writes with `{}` and ids that don't exist.
- **Part B, `sec-accounts-partB`:** two made-up companies **whose users share one unit name**, as Nexora and "Test Compnay" share "Test Unit" on dev.
  - Company Y has one of each: account, transaction, expense, vendor, PO, sale, order form, purchase request, quote group and outsource order.
  - X's Accounts Head, X's purchaser and X's Store Employee tried Y's records. **Every write was checked in the database.**
- **Afterwards:** nothing was made outside the made-up companies (Part A 1 record, Part B 12, all removed).

## What held
- **No login is refused everywhere,** except the vendor's quote link (`/api/rfq/bid/:token`), which is public by design with a token.
- **The view-only employee, HR and the Sales Employee couldn't write anything.**
- **By id across companies, these held** (other companies' records answer 404 / 403 and are left unchanged):
  - vendors
  - purchase orders
  - sales invoices
  - order forms
  - purchase requests (except their **status**, A3)
  - quote groups
  - outsource orders
- **These check the company in the code:** purchase expenses, tender expenses, partners and purchase returns.
- **Commission / daily settlement:** a role check plus the Salesman Settlement switch (the page is hidden in the menu).
- **An accountant reading POs, vendors and a vendor's items:** by design. These are the "shared look-ups" of the Purchase separation (`purchase-separation/02-changes.md`).

## Findings (open, waiting for the user)
| # | How serious | What |
|---|---|---|
| A1 | **High** | **The books are kept by unit name, not by company.**<br>• Accounts, transactions, the ledger and Bank & Cash are found by the user's `unit` (text).<br>• The ledger code that posts a customer's advance makes **Cash in Hand** and **Advance from Customers** with **no company** (`utils/leadPaymentLedger.js`). On dev 22 of 32 accounts have no company.<br>• **So two companies with the same unit name share books.** Part B, all 6 checks failed: X's Accounts Head saw Y's cash account, Y's transaction, Y's cash in the Bank & Cash total and Y's ledger, opened Y's account by id, and **renamed it**. Each company's advances also go into the other's Cash in Hand.<br>• **Not only a test case:** on dev "Test Unit" is used by two companies, and a company made without a unit name gets "Main Unit". On production it matters from the client's second company with the same unit name. |
| A2 | **High** | **General Expenses (`/api/expenses`): only the login is checked**, and edit / delete compare the **unit name**, not the company.<br>• **Any employee** (Store, Sales, a trainee) can list, add, edit and delete the company's expenses. The Accounts Expenses page is the only screen, and it's Accounts-only in the browser, but the server doesn't check.<br>• Part B: a **Store Employee read the list and edited company Y's expense**; X's Accounts Head **deleted** Y's expense (same unit name).<br>• Adding: every role reaches the code (an empty form answers 500, not 403). |
| A3 | **Medium–High** | **A purchase request's status changes across companies.** `PATCH /api/purchase-requests/:id/status` finds the request by id alone. Part B: X's purchaser **set company Y's request to Rejected**. Store users may also set "Received", which also runs the stock pickup, on another company's request. |
| A4 | **Medium** | **Expense claims by role name:** `/api/expense-requests/all` (every employee's claims) and `/:id/pay` (mark paid + post to the books) let in anyone whose role is "Account Employee". Since the Purchase split, **the purchaser has that role**. Part B: a purchaser with no Accounts switch **read every employee's claims**. Paying goes through the same check (not tried: it posts to the books). This is the shared-role-name pattern of rows 4 and 6. |
| A5 | **Medium** | **Debug routes left in Accounts** (behind Accounts' sales view switch):<br>• `/api/accounts/debug/returns` counts **every company's** returns and sends 2 full sample records from any company<br>• `/debug/show-all-returns` sends **all** returns of all companies<br>• `/debug/user-and-returns` sends a sample return from any company<br>• `/debug/check-sales-persons` is company-limited, but a debug route all the same |
| A6 | **Medium** | **Store can create vendor quotes and choose the winning vendor: a leftover permission.**<br>• **Why:** all 12 quote-group routes (`/api/item-quote-groups`: board, create, quotes, `auto-select`, `/:id/selection` …) reuse the purchase-request rule "Purchase switches **or** Store's Purchase Orders switch". In Part A a Store Employee ran auto-select (200).<br>• **Not in the current flow** (the user, 3 Dec; checked):<br>  – Store's "Purchase Orders" page (`pages/accounts/PurchaseRequest.jsx`) only receives POs (To Receive, Received, History, Serial Numbers)<br>  – every `/api/item-quote-groups` call comes from the purchaser's RFQ/PO screens (`RfqPoTab`, `RfqItemList`, `RfqVendorList`, `PoReviewDialog`, `StockContext`)<br>  – procurement-v2 puts quotes and auto-select on the RFQ/PO page only |
| A7 | Low | **Answers 500 instead of a reason:**<br>• `GET /api/accounts/partners` (the Accounts Head, so the Partners list may be broken)<br>• `GET /api/suppliers/stats` (Accounts / Purchase)<br>• `POST /api/purchase-requests` with an empty form (Store)<br>• `POST /api/expenses` with an empty form |

**Notes (not findings):**
- `/api/vendor-approvals` (the list) and `/api/purchase-settings` (read) are open to the accountant too: the first by department name, the second by "purchases or vendor payments".
- The Purchase Head is refused `/api/purchaser-scores/:userId`, which is Company Admin only. That's a feature question, not a security one.

## Fixed
| # | Fix | Files |
|---|---|---|
| A2–A7 (3 Dec, the user: "fix A2–A7 first"; A1 gets a logic doc) | **A2 — general expenses:**<br>• all five `/api/expenses` routes need Accounts' **"expenses"** switch: the one the Accounts → Expenses menu item already needed<br>• edit / delete find the expense **within the caller's company** (they compared the unit name)<br>• an edit changes only the form's fields (it saved the whole body, so company / unit / creator could change)<br>• a bad form answers 400 with the reason<br>**The switch was missing from the role editor's Accounts module**, so HR couldn't give it (only one old Nexora user had it). Now added: *"Expenses (company expenses, pay employee claims)"*. **HR has to tick it for whoever runs Accounts → Expenses.**<br><br>**A3:** a purchase request's status change finds the request within the caller's company, like every other request route.<br><br>**A4:** `/api/expense-requests/all` and `/:id/pay` need the same "expenses" switch (view / edit) instead of role names. The Accounts Expenses page is their only screen; HR and the Company Admin had none.<br><br>**A5:** the four debug routes and their handlers are removed. No screen called them.<br><br>**A6:** the 12 quote-group routes are Purchase only (`purchaseGate`). The purchase-request routes keep "Purchase or Store".<br><br>**A7:**<br>• **Wrong route order (a broken page, not security):**<br>  – `GET /api/accounts/partners` sat below `/:id`, so the **Partners list never loaded**<br>  – `/api/suppliers/stats` and **`/api/suppliers/export`** (vendor Excel export) sat below `/suppliers/:id` and **never worked**<br>  – all three were moved above<br>• **A purchase request:**<br>  – an empty form answers 400 "Product name is required."<br>  – the product name is matched as literal text (it went into the search pattern unescaped: `.*` matched the company's first item)<br>  – `itemId` / `materialCode` are accepted only as text (an object acted as a database condition)<br>• **An empty expense form:** 400 (A2) | `routes/expenseRoutes.js`, `controllers/expenseController.js`, `routes/expenseRequest.routes.js`, `controllers/purchaseRequestController.js`, `routes/accountsRoutes.js`, `controllers/accountsController.js`, `routes/itemQuoteGroupRoutes.js`, `routes/supplierRoutes.js`; client `lib/roleModulesConfig.js` |

**Tests:** suite `sec-accounts-fixes` **40/40**, cleanup 0 left. Every refusal is checked in the database too. **The controls:**
- the accountant with the switch adds, lists, edits and deletes their own expenses
- the purchaser changes their own company's request and opens the quote board
- Store still lists purchase requests
- Partners, supplier stats and the vendor export answer

**Regression:**
- `approvals` 38, `sec-manager-fixes` 25, `sec-upload-e7` 18, `dispatch-store-part1` 24, `fabsync` 32, `partprice` 20, `purchase-cost` 13, `purchsep` 76
- **`sec-recheck-fixes` 40:** two M1 checks (27 Nov) said an Account Employee and the Accounts Head reach `/expense-requests/all` **by role**. They now say: with the "expenses" switch → allowed; an Accounts Head without it → refused (A4).
- **`hrperms` 36:** the kit's bundled `_roleModules.mjs` was rebuilt with the new switch.

**A1 FIXED 4 Dec** (the user chose decisions A–E as recommended): **one set of books per company.**
- Every account and transaction carries the company, and every list, total, ledger and lookup filters on it.
- Another company's account / transaction by id → 404.
- The software's own accounts are one per company, by key, with a unique index.
- Dev backfill: 20 accounts + 228 transactions got their company. Production had no books.
- Suite `sec-a1-books` **32/32** (49/49 with A8 + A9); regression 12 suites green, then sec-s9 35, sec-sales-fixes 55, warranty 39, sec-accounts-fixes 40 after A8 + A9.
- Docs: [logic](2026-12-04-a1-books-by-company-logic.md) · [plan](2026-12-04-a1-books-by-company-plan.md) · [changes](2026-12-04-a1-books-by-company-changes.md) · [browser test](2026-12-04-a1-books-by-company-test-roadmap.md)

**Found 4 Dec while testing A1; A8 + A9 FIXED the same day (the user: "fix A8 and A9"):**

| # | How serious | What |
|---|---|---|
| A8 | **Medium** | **A lead payment's status changes across companies.** `PUT /api/lead-payments/:id/status` (`updateLeadPaymentStatus`) finds the payment by id alone, so another company's Accounts user could mark it Verified or Rejected. Since A1 no money moves across (the posting goes to the payment's own company, and another company's bank is refused), but the status still does. **FIXED:** found within the caller's company (404 otherwise); an unknown status → 400; the lead is looked up in the payment's company. |
| A9 | Not security: **a broken page** | **Bank & Cash "receipt / payment" and the salesman daily settlement can never save.** Both open a MongoDB multi-document transaction, and **dev and production are standalone MongoDB** (no replica set). Every call fails with "Transaction numbers are only allowed on a replica set member" before writing. **FIXED:** no transaction. Everything is checked first, then written; a payment's "enough money" check and deduction are one atomic update (two at once can't overdraw); a failed later write takes the earlier ones back. The settlement refuses a bank not in the company's books (it skipped silently) and answers 400 on a bad form. **No MongoDB transactions in this project** (standalone databases). |

## Proposed fixes (when the user says)
- **A1:** every account, transaction, ledger and Bank & Cash query also filters on the **company**.
  - The ledger code makes and finds its accounts **by company**.
  - **Existing accounts / transactions with no company get one.** On dev, from the unit's users, except "Test Unit", which two companies share and needs a decision.
  - This is the biggest change of the row; a short logic doc first (per the usual rule).
- **A2:**
  - `/api/expenses` behind Accounts' `expenses` switch
  - by id within the company
  - an empty form → 400
- **A3:** the status change finds the request within the caller's company, the same as the other request routes.
- **A4:** `/all` and `/pay` by switch, not role name: HR's expenses switch or Accounts' switch (the one that holds Bank & Cash / expenses).
- **A5:** remove the four debug routes.
- **A6:** the quote-group routes become **Purchase only** (the Purchase switches; the Store pairs dropped there). The purchase-request routes keep "Purchase or Store", which Store really uses to raise and receive.
- **A7:** 400 with the reason; look at why Partners and supplier stats fail.

## Kit
`sec-accounts-probe.mjs` (`--list` prints the routes and calls nothing), `sec-accounts-partB.mjs`, `sec-accounts-read.cjs` (sorts Part A). Results: `sec-accounts.json`, `sec-accounts-findings.txt`, `sec-accounts-partB.json`.
