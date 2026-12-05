# A1: the books are kept by unit name, not by company (logic and decisions)

*4 December 2026. Security row 7 (Accounts + Purchase), finding A1, from `2026-12-03-accounts-purchase.md`. A2–A7 were fixed on 3 Dec; A1 needed this doc first.*

## The problem, in one line
The accounting books (accounts, transactions, the Ledger page, Bank & Cash) are found by the user's **unit name** (plain text), so **two companies whose users have the same unit name share one set of books.** Part B on 3 Dec proved it: X's Accounts Head saw Y's cash account, Y's transactions, Y's money in the Bank & Cash total and Y's ledger, opened Y's account by id and **renamed it**.

## Today (checked in the code and the data)
**Two collections hold the books:**

| | `accounts` (model `Account`) | `transactions` (model `Transaction`, same file `models/Account.js`) |
|---|---|---|
| Unit name | `unit`, required | `unit`, required |
| Company | `companyId`, **optional** (added 12 Oct for the purchase ledger only) | **no company field at all** |

**How they're found:** about **60 places in 12 files** (full list at the end). Three patterns:
1. **Lists and totals by unit:** the Accounts list, Transactions list, Ledger page, Bank & Cash summary, the bank-account picker in Sales' lead payment. *(The Accounts list and Ledger page also check the company, but only for accounts that have one, so the 22 without one still leak.)*
2. **One record by id, checked by unit name** (open / edit / delete / adjust an account, approve a transaction). **Reconcile a transaction is not checked at all**, and neither is any account id sent with a form (pay a vendor, take a customer receipt, a refund, a salesman settlement, a manual journal's lines).
3. **The posting code finds its accounts by name + unit** ("Accounts Receivable", "Sales Account", "Output GST", "Cash in Hand", "Advance from Customers", "Indirect Expenses" …) and creates them if missing. **Several create them with no company** (`utils/leadPaymentLedger.js`: Cash in Hand and Advance from Customers; the equity accounts behind opening balances). So **one company's customer advance lands in the other's Cash in Hand.**

**What a "unit" is:**
- The **company** has one `unitName`. A **user** has their own free-text `unit`; if it's blank, the login uses the company's unit name, or **"Main Unit"** if that's blank too.
- HR can type any unit on a user (feature 39 shows them as "Operating Unit"). So inside **one** company, users can carry different unit texts, and today **they see different books**, while users of **different** companies with the same text **share** books.

**The data (read-only check, 4 Dec):**

| | Dev (`samtek-erp`, 8 companies) | Production (`db_samtek_live`, 1 company) |
|---|---|---|
| Accounts | 32, **22 with no company** | **0** |
| Transactions | 922, **none with a company** (the field doesn't exist) | **0** |
| A unit name used by 2 companies | **"Test Unit"** (Test Compnay 5 users, Nexora 5) and blank (3 companies) | "GHAZIABAD" (SAMTEK MACHINERY 2 users + 1 user of a deleted company) |
| A company with several unit names | test-1 ("test unit" + blank), Nexora ("Alpha Unit", "Test Unit", blank, none) | none that matters |

**Production has no books yet**, so the fix there only changes how new books are kept and nothing needs moving. **This is the cheapest moment to fix it.**

## What changes (proposed)
1. **One set of books per company.** Every account and transaction carries the company. Every list, total, ledger and lookup filters on **the caller's company**.
2. **Transactions get a `companyId`** (new field, indexed), filled by every place that posts one.
3. **The posting code finds and creates its accounts by company**, never without one (`leadPaymentLedger.js`, customer receipts, sales invoices from Sales and from Dispatch, expense payment, purchase returns, bill payments, the opening-balance / adjustment equity accounts, Bank & Cash receipts / payments).
4. **Any account or transaction opened by id** (from the address or a form) must belong to the caller's company. Otherwise the answer is **"not found"** (404), as on the other fixed routes. This covers:
   - opening, editing, adjusting, deleting and reconciling
   - the bank / cash account picked on a payment form
   - every line of a manual journal
   - an account's parent account
5. **Indexes** so the lists stay fast as the books grow: transactions by (company, account, date) and (company, date); accounts by (company, bank/cash) and (company, name).
6. **The dev backfill** (decision D).

**Not changing:**
- the `unit` field stays on both records, as a label
- the pages, the menu and the switches stay as they are
- balances and amounts are not touched
- `LedgerEntry` (the Lead / settlement ledger) already has a required company and is not part of this

## Decisions for you (my recommendation first)
| # | Question | Recommendation | The other way |
|---|---|---|---|
| **A** | **What separates one set of books from another?** | **The company only.** A company is the business that files GST and has one balance sheet. Users of one company with different unit texts (Nexora's "Alpha Unit" / "Test Unit" / blank) all see the same books. The unit stays a label. | **Company + unit:** separate books per plant inside a company. Then users of one company whose unit text differs (a typo, a blank) see **empty or different books**, which is today's problem inside a company. Only worth it if the client really keeps separate books per plant (they don't today: one company, one unit). |
| **B** | **How does a transaction know its company?** | **Its own `companyId` field**, written when posted. Fast to filter and index. | Work it out from its accounts each time: slow on every list, and impossible for old lines whose accounts were deleted. |
| **C** | **An account / transaction of another company asked for by id** | **404 "not found"**, the same as the other fixed routes (it doesn't confirm the record exists). | 403 "access denied": tells the caller the id is real. |
| **D** | **The dev backfill** (production has nothing to backfill) | **Fill the company where the data shows it, leave the rest:**<br>• **accounts:** "Alpha Unit" (12) → Nexora, "test unit" (8) → test-1 company: each unit's only company. The 2 "Default" accounts → the company of whoever posted on them, else left empty<br>• **transactions:** from their accounts' company (61), else from the creator's company (167)<br>• **left empty, so nobody sees them:** 694 old transactions from deleted test units ("Main", the kit units "AL-…"). Their accounts are already gone (1,973 lines point to missing accounts)<br>• a full dev backup first, and an undo script, as usual | Delete the 694 dead transactions instead of leaving them hidden. |
| **E** | **Duplicate auto-made accounts** (dev has several copies of "Advance from Customers" in one unit, made when two postings ran at once) | **Stop new duplicates:** each account the software makes for itself gets a fixed key (as the purchase ledger already does), with a unique (company, key) index, so two postings at once can't make two. **The dev duplicates stay** (test data, harmless once each belongs to its company). | Also merge the dev duplicates (move their lines and balances onto one): more work for test data only. |

## Seen while checking, not part of A1 (for later, your call)
- **Expense pay posts to nothing.** Paying an employee's claim looks for accounts named **"Cash Account"** / **"Bank Account"** and **"Indirect Expenses"**. Nothing creates those names (the lead payment creates "Cash in Hand"), so the claim is marked paid but **no ledger line is written**. Sales invoices from Sales / Dispatch do the same if "Sales Account" or "Output GST" are missing. That's a books bug, not a security one.
- **The Ledger page reads every transaction of the account before the chosen dates** to work out the opening balance. It's fine today but will slow down as the books grow (memory rule: bounded queries). Worth fixing with the same indexes later.

## How it will be tested (kit suite `sec-a1-books`)
**Made-up companies X and Y, both with users on unit "A1 Test Unit"** (the exact case that failed):
1. **The 6 Part B checks from 3 Dec, now refused / empty:**
   - X's Accounts Head lists accounts and transactions: sees **none of Y's**
   - the Bank & Cash total: **X's only**
   - Y's account by id: **404** on open, rename, adjust, delete
   - Y's ledger: **404**
   - reconcile Y's transaction: **404**
2. **Advances stay apart:**
   - X verifies a ₹10,000 lead advance in cash: **X's** Cash in Hand +₹10,000 and Advance from Customers +₹10,000
   - Y's balances: **unchanged (₹0)**
   - Y then verifies ₹2,500: Y gets its **own** two accounts at ₹2,500; X's stay at ₹10,000
3. **Forms:**
   - X pays a vendor / takes a receipt naming **Y's bank account id**: refused, nothing written (checked in the database)
   - a manual journal with one of Y's accounts in it: refused
4. **Controls (still work):** X's accountant adds a bank account with an opening balance of ₹5,000, posts a ₹1,200 receipt and a ₹700 payment in Bank & Cash. **Balance ₹5,500**, and its ledger shows 3 lines that add up to it.
5. **Two users of X with different unit texts** see the same books (decision A).
6. **Regression:** the suites that post to the books: `purchase-cost`, `purchsep`, `approvals`, `sec-accounts-fixes`, `dispatch-store-part1`, `warranty-test` (the lead advance), plus the bank-ledger / opening-balance suites.

## The places that change (from the code, 4 Dec)
| File | What |
|---|---|
| `models/Account.js` | `companyId` on Transaction; indexes |
| `controllers/accountsController.js` | accounts list / one / create / edit / adjust / delete; manual journal; approve; Bank & Cash receipt / payment; transactions list; Bank & Cash summary; reconcile; ledger; the equity counter accounts |
| `utils/leadPaymentLedger.js` | Cash in Hand + Advance from Customers by company; the transaction gets the company |
| `controllers/leadPaymentController.js`, `controllers/leadController.js` | the bank-account picker list and the chosen account by company |
| `controllers/customerPaymentController.js` | receivable + bank account by company |
| `controllers/salesAccountController.js`, `controllers/dispatchController.js` (2 places) | the invoice postings |
| `controllers/expenseRequestController.js` | the expense-pay posting |
| `controllers/purchaseInvoiceController.js` (3 places), `services/purchaseBillService.js`, `services/purchaseRejectionService.js`, `services/poCancellationService.js`, `services/purchaseLedgerService.js` | payments, returns, refunds, reversals: the bank account picked must be the company's; transactions get the company |
| `controllers/salesmanModuleController.js` | the settlement's bank account: today it also accepts accounts with no company. After the backfill it requires the caller's company. |
| **new** `scripts/backfillBooksCompany.mjs` | the dev backfill (decision D), with a dry run, a backup and an undo |
