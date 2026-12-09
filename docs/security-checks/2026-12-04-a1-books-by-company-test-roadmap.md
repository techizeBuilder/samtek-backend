# A1: one set of books per company (browser test)

*On dev, test-1. What changed: [2026-12-04-a1-books-by-company-changes.md](2026-12-04-a1-books-by-company-changes.md).*

**Short test, about 10 minutes.** The cross-company cases are covered by the suite `sec-a1-books` (32/32). This test checks that test-1's own books still look right after the change and the dev backfill.

**Also covers A9:** Bank & Cash's own "Record receipt / payment" never saved before 4 Dec (step 2.3).

## 1. Bank & Cash: the account list (as test-1's Accounts Head, testaccounthead@gmail.com)
*There is no live Chart of Accounts screen: `/accounts/chart-of-accounts` shows hard-coded sample data and isn't in the menu. Bank & Cash lists the bank / cash accounts only; the other accounts (Accounts Payable, Purchase …) appear on no page and are covered by the suite.*
1. **Exactly test-1's four:** SBI, Cash in Hand, HDFC, IDFC. **Nothing from another company** (e.g. Nexora's "Semtek Account").
2. **Edit one (e.g. IDFC), rename it and rename it back:** it saves.

**Balances before the test (4 Dec, unchanged by the backfill):** SBI ₹9,34,338.58 · Cash in Hand ₹8,81,933.43 · HDFC ₹4,80,148 · IDFC ₹76,990 · **total ₹23,73,410.01**.

## 2. Bank & Cash (same login)
1. **The total and each bank's balance are the same as before the change.** Write down the numbers first if you remember them; the backfill didn't touch any amount.
2. **Pick a bank → Adjust balance:** +₹1 with reason "A1 test". The balance goes up ₹1. Adjust it back −₹1.
3. **Record a receipt of ₹10 into that bank (A9):**
   - it saves, the balance goes up ₹10
   - then record a payment of ₹10: back to the start
   - **a payment bigger than the balance:** refused, "Insufficient funds"

## 3. Ledger (same login)
1. **Accounts → Ledger, pick that bank:** the two "A1 test" adjustment lines and the ₹10 receipt / payment show, plus the older lines.
2. **Pick Cash in Hand:** its earlier lead-advance lines show.

## 4. A lead advance (Sales + Accounts, test-1)
1. **As a Sales user:** on a test lead, add an advance of ₹1,000 in **Cash** and send it for payment check.
   - The **bank-account picker** lists test-1's banks only.
2. **As Accounts:** verify it.
3. **Bank & Cash:** Cash in Hand +₹1,000. **Ledger → Cash in Hand:** a new line "Advanced payment received from …".
4. **Clean up:** tell me the lead code and I'll take the ₹1,000 back off Cash in Hand and Advance from Customers (as after feature 43).

## Result log
| Step | Result | Notes |
|---|---|---|
| 1 | **PASSED** (4 Dec) | Exactly SBI, Cash in Hand, HDFC, IDFC; rename works; Transactions & BRS shows test-1's own lines. Balances and the ₹23.73 L total match. **Seen, not A1:** the "Bank Balance" tile shows ₹9.34 L (SBI only); it counts an account as a bank only if its name has "bank" or a bank name is filled in, and HDFC / IDFC have only an account number. Should be ₹14.91 L. Old display bug in `getBankCashSummary`, for the user to decide. |
| 2 | **PASSED** (4 Dec) | HDFC adjust +₹1 → ₹4,80,149 and back; **₹10 receipt saved (A9)** → ₹4,80,158; **₹10 payment saved (A9)**, Dr General Expenses → back to ₹4,80,148. DB: the lines on HDFC all carry test-1's company. ₹1,00,000 payment from IDFC refused "Insufficient funds in IDFC. Available: ₹76990", nothing written, IDFC ₹76,990. Cosmetic: the amount in that message isn't formatted (₹76990). |
| 3 | **PASSED** (4 Dec) | HDFC ledger: today's +₹1 / −₹1 / +₹10 receipt on top, then the June–Aug advances and receipts (shown only because the backfill gave them test-1's company); in ₹4,80,159, out ₹1, closing ₹4,80,158 = the list. Cash in Hand: LD-0083 ₹10,000 etc., closing ₹8,81,933.43 = the list. |
| 4 | **PASSED** (4 Dec) | LD-0175 "dec 4 test company", ₹1,000 Cash (as the Sales Head, the lead's assignee). Picker: SBI, Cash in Hand, HDFC, IDFC only; with Cash it locks to Cash in Hand (by design). Verified as the Accounts Head → Cash in Hand ₹8,82,933.43, ledger line LD-0175. DB: posted to test-1's **existing** Cash in Hand and Advance from Customers (Advance adopted, now key `advance_from_customers`), still one of each, transaction + accounts carry test-1's company. **Clean-up (the user: reverse, keep the lead):** the transaction and ledger entry LE-000040 removed, Cash in Hand and Advance from Customers −₹1,000 (Cash in Hand back to ₹8,81,933.43). LD-0175 and its payment record kept (it still shows the ₹1,000 as verified). Backup `D:\cs\db-backups\dev-a1-browser-test-cleanup-2026-12-04\before.json`. |
