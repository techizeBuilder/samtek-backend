# Plan: A1, one set of books per company

## Context
Security row 7, finding A1 (`docs/security-checks/2026-12-03-accounts-purchase.md`): the accounting books (`accounts`, `transactions`, the Ledger page and Bank & Cash) are found by the user's free-text **unit name**. So two companies whose users share a unit name share books: one company's advance lands in the other's Cash in Hand, and an Accounts Head can open and rename another company's account. The logic doc `docs/security-checks/2026-12-04-a1-books-by-company-logic.md` was approved on 4 Dec with **A–E as recommended**:
- **A:** books per **company only**; the unit stays a label
- **B:** Transaction gets its own `companyId`
- **C:** another company's record asked for by id → **404**
- **D:** dev backfill where the data shows the company; leave the rest hidden; backup + undo
- **E:** stop new duplicate auto-made accounts with a fixed key + unique (company, key) index; dev duplicates stay

Production has 0 accounts and 0 transactions (read-only check, 4 Dec), so production needs only the code; dev needs the backfill.

## Approach

### 1. Model (`models/Account.js`)
- Transaction: add `companyId` (ObjectId ref Company, default null, index). Several writers already pass `companyId` and it is silently dropped today (`purchaseInvoiceController` returns / refunds, `poCancellationService`), so those start working with no change.
- Indexes:
  - Transaction: `{companyId:1, 'entries.account':1, date:-1}` and `{companyId:1, createdAt:-1}`
  - Account: `{companyId:1, isBankOrCash:1}`, `{companyId:1, accountName:1}`
  - **unique** `{companyId:1, systemKey:1}` with `partialFilterExpression: { systemKey: { $type: 'string' } }` (decision E; old accounts have `systemKey: null` and don't clash)

### 2. One helper for the books' company scope (new `utils/booksScope.js`)
- `booksMatch(user)` → `{ companyId: user?.companyId ?? null }`. There's **no platform-admin exception**: books belong to one company, and summing several companies would give a wrong total. This matches yesterday's A2 fix: the dead `USER_ROLES.SUPER_USER` branch already always took the company path.
- `findMyAccount(user, id, extra = {})` → `Account.findOne({ _id: id, ...booksMatch(user), ...extra })`. It returns null for a bad id: `isValidObjectId` is checked first, so a bad id gives 404, not 500.
- `findMyTransaction(user, id)`, the same for transactions.
- `getBookAccount(key, { companyId, unit, create = true })` finds or creates one of the software's own accounts by **company + key** (decision E):
  1. `findOne({ companyId, systemKey: key })`
  2. else **adopt** the oldest legacy account with that name in the company and no key (`findOneAndUpdate({ companyId, accountName, systemKey: null }, { $set: { systemKey: key } }, { sort: { createdAt: 1 } })`), so existing books keep their balances
  3. else, if `create`, create it with the key; on a duplicate-key error (11000), find it again
  4. `create: false` keeps today's "skip the posting if the account is missing" behaviour for the writers that never created (see §4); that books bug is out of scope
- **The key list:** reuse `SYSTEM_ACCOUNTS` in `services/purchaseLedgerService.js` and add these keys:
  - `cash_in_hand` (Asset, isBankOrCash), `advance_from_customers` (Liability), `accounts_receivable` (Asset)
  - `sales_account` (Revenue), `output_gst` (Liability), `tds_receivable` (Asset)
  - `purchase_return` (Revenue), `opening_balance_equity` / `balance_adjustments` (Equity)
  - `misc_income` (Revenue), `general_expenses` (Expense), `indirect_expenses` (Expense)
  - `cash_account` / `bank_account` (Asset, isBankOrCash)
  - **The names stay exactly as today**, so adoption finds the existing accounts.
- `purchaseLedgerService.getSystemAccount` becomes a thin call to `getBookAccount` (company only: decision A). `postEntry` writes `companyId` on the Transaction, and a line given an account id resolves it **within the company** (`findOne({ _id, companyId })`).

### 3. Accounts controller (`controllers/accountsController.js`)
Every `unit` filter and `account.unit !== req.user.unit` check is replaced with `booksMatch` / `findMyAccount` / `findMyTransaction`, and a miss answers 404:
- **Lists:** `getAccounts` (drops the `{$in:[null, companyId]}` leak), `getTransactions`, `getBankCashSummary`, `getLedgerRecords` (account by company, transaction queries `companyId` instead of `unit`)
- **By id:** `getAccountById`, `updateAccount` (`parentAccount` must be the company's too), `adjustAccountBalance`, `deleteAccount` (its "has transactions" check within the company), `approveTransaction`, `reconcileTransaction` (no check at all today)
- **Writes:**
  - `createAccount`: company from the caller; the dead `req.body.unit` path goes
  - `createTransaction`: **every line's account must be the company's**, else 400 "An account in this entry isn't in your books" and nothing written; the Transaction gets `companyId`
  - `createGeneralTransaction`: bank account by company; misc account via `getBookAccount('misc_income' | 'general_expenses')`
  - `postBalanceLine` / `counterAccount`: via `getBookAccount('opening_balance_equity' | 'balance_adjustments')`; the Transaction gets `companyId`

### 4. The other writers and readers (one pattern each, repeated)
**A bank / cash account picked on a form** → `findMyAccount(user, id, { isBankOrCash: true })`. **The default bank** (`findOne({ isBankOrCash: true, unit })`) → `{ isBankOrCash: true, ...booksMatch(user) }`. **Named accounts** → `getBookAccount`. **Every `new Transaction` / `Transaction.create`** gets `companyId`.

| File | Change |
|---|---|
| `utils/leadPaymentLedger.js` | Cash in Hand: first the company's existing `isBankOrCash` + `/cash/i` account, else `getBookAccount('cash_in_hand')`. Advance from Customers via `getBookAccount`. A transaction with `companyId`. The skip moves from "user has no unit" to "user has no company". |
| `controllers/leadPaymentController.js` (~186, `getBankAccounts` ~255), `controllers/leadController.js` (~1000) | the payment's bank account and the picker list by company |
| `controllers/customerPaymentController.js` | receivable via `getBookAccount`; bank account by company |
| `controllers/salesAccountController.js`, `controllers/dispatchController.js` (~77 and ~2855) | receivable / sales / GST / TDS via `getBookAccount(..., { create: false })`, so it still skips if they're missing |
| `controllers/expenseRequestController.js` (~317) | `indirect_expenses` + `cash_account` / `bank_account` with `create: false` (still skips: out of scope, as noted in the doc) |
| `controllers/purchaseInvoiceController.js` (~258, ~549, ~1079) | the bank account by company; payable / purchase return via `getBookAccount` (today they're created with no company) |
| `services/purchaseBillService.js` (~174), `services/purchaseRejectionService.js` (~381) | the bank account by company |
| `services/poCancellationService.js` | `Transaction.find` adds `companyId: invoice.companyId` |
| `controllers/salesmanModuleController.js` (~157) | drops the "no company" fallback: `findMyAccount`. Its Transaction gets `companyId`. |

`seed/seedData.js` and `scratch/fix_payment.js` are not runtime paths, so they're left alone.

### 5. Dev backfill (new `scripts/backfillBooksCompany.mjs`)
- **Dry run by default; `--apply` writes.** It prints the URI's database name and refuses `db_samtek_live` unless `--prod` is passed. Production has nothing to fill, so only a dry run is needed there.
- **Accounts with no company:** the company of the users with **exactly** that `unit` text, when it's a single company ("Alpha Unit" → Nexora, "test unit" → test-1). Otherwise, the single company of the creators of transactions that touch the account. Otherwise left empty.
- **Transactions:** the single company of their accounts, else the creator's company, else left empty. The 694 dead test lines stay empty, so nobody sees them.
- **Before the unique index:** it reports any duplicate `(companyId, systemKey)` and stops if one exists, then runs `createIndexes()` for both models.
- **Backup first:** both collections as EJSON to `D:\cs\db-backups\dev-a1-books-backfill-2026-12-04\`. It writes the ids it touched to `touched.json`, and `undo-a1-backfill.mjs` (written next to them) sets `companyId` back to null on those ids.
- Mongoose's own index build on startup also creates the indexes; the script does it explicitly so a duplicate is reported, not just logged.

## Verification
- **ESM check** on every changed file: `node --input-type=module --check < file`. Then the dev server restarts.
- **New kit suite `sec-a1-books-test`:** run from the scratchpad through `run-hook.mjs`, never copied into `server/`. It uses made-up companies X and Y, both with users on unit "A1 Test Unit", fake email domains, and a cleanup that leaves 0 behind. It covers the logic doc's test list:
  1. Part B's 6 checks are now refused / empty (list, Bank & Cash total, account by id open / rename / adjust / delete → 404, ledger → 404, reconcile → 404)
  2. X's ₹10,000 cash advance → X's Cash in Hand and Advance +₹10,000; Y stays at ₹0; then Y's ₹2,500 makes Y's own two accounts; X stays at ₹10,000
  3. A vendor payment, receipt or journal naming Y's bank account → refused, and nothing is written (checked in the database)
  4. Control: X adds a bank account with an opening balance of ₹5,000, posts a +₹1,200 receipt and a −₹700 payment → **₹5,500**, and the ledger has 3 lines adding up to it
  5. Two X users with different unit text see the same books
  6. Two postings at once that need a new Cash in Hand make **one** account (the unique index)
- **Regression** (they post to the books): `purchase-cost`, `purchsep`, `approvals`, `sec-accounts-fixes`, `dispatch-store-part1`, `warranty`, plus any bank-ledger / opening-balance suite in the kit (found by grepping the kit for `adjust-balance` / `bank-cash`).
- **Backfill on dev:** dry run → check the numbers against the logic doc (12 + 8 accounts, 61 + 167 transactions) → `--apply` → run the survey again (`a1-survey.cjs`). Production: dry run only, expect 0.
- **Docs afterwards:**
  - `docs/security-checks/2026-12-04-a1-books-by-company-plan.md` (a copy of this plan)
  - `…-changes.md`, `…-test-roadmap.md` (the user's browser test: Bank & Cash, Ledger, a lead advance)
  - the row 7 log updated (A1 fixed), the security README row, the daily report, memory (`project_security_checks`), the test kit rebuilt

## Deploy note (for the changes doc)
Production: deploy the code; the indexes build on start; nothing to backfill. If the client already shares a unit name across companies, that doesn't matter any more.
