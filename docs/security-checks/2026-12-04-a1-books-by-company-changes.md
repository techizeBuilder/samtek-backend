# A1: one set of books per company (what changed)

*Built 4 December 2026. Logic and decisions: [2026-12-04-a1-books-by-company-logic.md](2026-12-04-a1-books-by-company-logic.md) (A–E as recommended). Plan: [2026-12-04-a1-books-by-company-plan.md](2026-12-04-a1-books-by-company-plan.md). Browser test: [2026-12-04-a1-books-by-company-test-roadmap.md](2026-12-04-a1-books-by-company-test-roadmap.md).*

## In one line
The accounting books (accounts, transactions, the Ledger page and Bank & Cash) were found by the user's **unit name**. They are now found by the **company**. Two companies whose users share a unit name no longer see or change each other's books. Users of one company with different unit text now see the same books.

## What changed
**The records:**
- Every **transaction** now carries its company (a new field). Every **account** the software makes carries one too.
- Some purchase code already passed a company to transactions, but it was silently dropped (the field didn't exist); now it is kept.
- **The software's own accounts are one per company, found by a fixed key**, with a unique index:
  - Cash in Hand, Advance from Customers, Accounts Receivable, Sales Account, Output GST, TDS Receivable
  - Accounts Payable, Purchase Return
  - the equity accounts behind opening balances / adjustments
  - Miscellaneous Income, General Expenses, Indirect Expenses, Cash Account, Bank Account
  - and the purchase ones (unchanged)

  Two postings at the same moment can't make two copies. **An older account of the same name in the company is taken over** (it gets the key and keeps its balance).
- **New indexes** keep the lists fast as the books grow.

**The pages and routes (Accounts):**
- The account list, transactions list, Bank & Cash total, the Ledger page and Sales' bank-account picker show **the caller's company only**.
  - The account list also used to show every account with no company at all; that's gone.
- **Opening, renaming, adjusting, deleting an account, reconciling a transaction, and the ledger of an account of another company → "not found" (404).** Reconcile had no check at all before.
- **An account picked on a form must be the company's own,** or the form is refused before anything is saved. This covers:
  - Bank & Cash receipt / payment
  - a customer receipt
  - a vendor payment (with and without a bill)
  - a vendor refund
  - a purchase return's refund
  - a salesman settlement
  - verifying a lead payment
  - a parent account
- A manual journal's lines must all be the company's accounts. That handler has no route today, so this only matters if one is added later.

**The posting code** (finds its accounts by company, writes the company on the transaction):
- a lead's advance (`utils/leadPaymentLedger.js`): it made Cash in Hand and Advance from Customers **with no company**, found by the verifier's unit name. Now they're the payment's company's.
- customer receipts, sales invoices (Sales and Dispatch), expense pay, purchase returns, bill payments, refunds, PO cancellation reversals, opening balances / adjustments
- the lead advance and the customer receipt now add to balances with `$inc`, so two at once both count

**Not changed:**
- amounts and balances
- the pages, menu and switches
- `LedgerEntry` (it already had a company)
- the unit is still saved on each record, as a label
- **Postings that skipped when an account was missing still skip:** sales invoices without "Sales Account" / "Output GST", and expense pay without "Cash Account" / "Indirect Expenses". That books gap is listed in the logic doc for later.

## Files
| File | What |
|---|---|
| `models/Account.js` | Transaction `companyId`; indexes, incl. unique (company, systemKey) |
| **new** `utils/booksScope.js` | `booksMatch`, `findMyAccount`, `findMyTransaction`, `getBookAccount`, the list of the software's own accounts (moved here from the purchase ledger) |
| `services/purchaseLedgerService.js` | its accounts per company (they were per company + unit name); an account id must be the company's; the company on the transaction |
| `controllers/accountsController.js` | every books route (above) |
| `utils/leadPaymentLedger.js`, `controllers/leadPaymentController.js`, `controllers/leadController.js` | lead advances and the bank picker |
| `controllers/customerPaymentController.js` | receipts (the bank account is now checked before anything is saved) |
| `controllers/salesAccountController.js`, `controllers/dispatchController.js` | invoice postings |
| `controllers/expenseRequestController.js` | expense pay posting |
| `controllers/purchaseInvoiceController.js`, `services/purchaseBillService.js`, `services/purchaseRejectionService.js`, `services/poCancellationService.js` | vendor payments, returns, refunds, reversals |
| `controllers/salesmanModuleController.js` | the settlement's bank account: the company's only (it also took accounts with no company) |
| **new** `scripts/backfillBooksCompany.mjs` | the one-time backfill (dry run by default) |

## The dev backfill (ran 4 Dec)
- **Backup + undo:** `D:\cs\db-backups\dev-a1-books-backfill-2026-12-04\` (both collections as EJSON, `touched.json`, `undo-a1-backfill.mjs`)
- **Accounts:** 20 of the 22 with no company got one: "Alpha Unit" 12 → Nexora, "test unit" 8 → test-1 company. **2 "Default" accounts stay empty** (nobody of a company used them), so nobody sees them.
- **Transactions:** 228 of 922 got their company from their accounts. **694 stay empty:** old lines of deleted test units ("Main", the kit units "AL-…") whose accounts no longer exist.
- **Same-name accounts kept (decision E):** test-1 has 2 "Accounts Payable" (the purchase one and an older one) and Nexora has 5 "Advance from Customers" and 2 "Semtek Account". New postings use one per company.
- **Production:** dry run: 0 accounts, 0 transactions. Nothing to fill.

## Tests
- **New suite `sec-a1-books` 32/32,** cleanup 0 left. Made-up companies X and Y on one shared unit name, plus W:
  1. **All 3 Dec Part B checks now closed:** list, transactions, Bank & Cash total, open / rename / adjust / delete Y's account → 404 unchanged, Y's ledger → 404, reconcile → 404, bad id → 404 (not 500)
  2. **Advances:** X ₹10,000 → X's Cash in Hand and Advance ₹10,000, Y has none. Y ₹2,500 → Y's own accounts. X still ₹10,000.
  3. **Y's bank on X's forms:** customer receipt → 400, no payment saved; vendor payment → 400, the bill unchanged, no payment
  4. **Control:** X's bank, opening ₹5,000 +₹1,200 −₹700 = **₹5,500**. Its ledger has 3 lines (in ₹6,200, out ₹700, closing ₹5,500). X's total = ₹5,500 + ₹10,000 cash = **₹15,500**; Y's = ₹3,400 + ₹2,500 = **₹5,900**. The bank picker shows X's banks only. X's own Opening Balance Equity holds ₹5,000.
  5. **X's second Accounts Head** with a different unit text sees the same books and the same ₹15,500
  6. **Two advances verified at once (₹300 + ₹450):** one Cash in Hand, one Advance, both ₹750
- **Regression, all green, cleanup 0:**
  - `purchase-cost` 13, `purchsep` 76, `approvals` 38, `sec-accounts-fixes` 40, `dispatch-store-part1` 24
  - `warranty` 39 (the lead advance), `seedroutes` 19, `alllost` 50, `slice3` 28 (purchase acceptance postings)
  - `slice4-cost` 30 (outsource cost postings), `moneyrule` 16, `jobwork-qc` 23

## Found while testing, fixed the same day (A8, A9; the user: "fix A8 and A9")
**A8 (security): verifying a lead payment found the payment by id alone** (`PUT /api/lead-payments/:id/status`). Another company's Accounts user could mark it Verified / Rejected.
- **Now:** the payment is found **within the caller's company** (404 otherwise), an unknown status → 400, and the lead is looked up in the payment's company.
- Verifying through the lead (`PUT /api/leads/:id/payment-check`) was already company-checked by the S9 guard.

**A9 (a broken page): Bank & Cash "receipt / payment" and the salesman daily settlement never saved.** Both opened a MongoDB multi-document transaction, and **dev and production are standalone MongoDB** (no replica set), so every call failed with "Transaction numbers are only allowed on a replica set member". This was so before A1.
- **Now neither uses a transaction.** Everything is checked first, then written.
- **Bank & Cash:** a payment's "enough money" check and its deduction are **one atomic update**, so two payments at once can't overdraw. If the ledger line can't be saved, the balance is put back. A bad amount / type / mode → 400.
- **Settlement:** both records are validated before either is saved; a bad form → 400 (was 500). **A bank not in the company's books → 400** (it was skipped silently). A failed later write takes the earlier ones back.
- **Rule from now on: no MongoDB transactions in this project.**

Files: `controllers/leadPaymentController.js` (A8), `controllers/accountsController.js` `createGeneralTransaction` and `controllers/salesmanModuleController.js` `createDailySettlement` (A9).

**Tests:** `sec-a1-books` **49/49** (17 checks added), cleanup 0:
- **Section 7, Bank & Cash** (X's bank starts at ₹5,500):
  - receipt ₹300 → ₹5,800
  - ₹10,000 payment → "Insufficient funds", nothing written
  - two ₹3,000 payments at once → one saved, one refused → ₹2,800
  - ₹800 → ₹2,000
  - Misc Income ₹300, General Expenses ₹3,800
  - the ledger: 6 lines, in ₹6,500, out ₹4,500, closing ₹2,000
  - a receipt into Y's bank → 400
- **Section 8, settlement:**
  - Credit ₹1,000 → ₹3,000 (the settlement, the salesman ledger and the bank line all saved)
  - Debit ₹500 → ₹2,500
  - Y's bank → 400, nothing saved
  - no entry type → 400, nothing saved
- **Section 9, A8:**
  - X verifies or rejects Y's payment → 404, unchanged, Y's cash unchanged
  - unknown status → 400
  - control: Y rejects its own

**Regression after A8 + A9:** `sec-s9` 35, `sec-sales-fixes` 55, `warranty` 39, `sec-accounts-fixes` 40, all green.

## Deploy
Deploy the code. The indexes build when the server starts. Production has no books yet, so nothing to backfill (`node scripts/backfillBooksCompany.mjs --env Production_DB --prod` is a dry run and should show 0).
