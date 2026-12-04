# Feature 43: Product warranty (browser test)

*On dev, test-1. What changed: [43-product-warranty-changes.md](43-product-warranty-changes.md).*

**This test creates a won deal and confirms a delivery on test-1.** Use a test lead, and note the order code to clean up after (I can remove it by script).

## 1. Pricing Value (as test-1's Company Admin)
1. **Company Admin → Pricing Value:** a **Warranty** column; products show "12 mo · Comprehensive (default)" in grey.
2. **Click a product's warranty** (e.g. the Aata machine): the Warranty window.
   - Set **18 months, Parts only, terms "Wear parts not covered"**, Save.
   - The row shows "18 mo · Parts only" in black.
3. **Try 150 months:** refused with a message.
4. **Set another product to 0:** it shows "No warranty".
5. *Optional:* **as test-1's HR** (if they can open Pricing Value), the warranty is greyed and can't be opened.

## 2. R&D (as R&D)
1. **Product Master:** a **Warranty** column: the Aata machine "18 mo · Parts only", others "(default)".
2. **Motor Master:** a **Warranty** column too.

## 3. Sales: Deal Won (as a test-1 Sales user, on a test lead for the Aata machine, payment verified)
1. **Deal Won:** tick **Warranty Committed?**
   - "This product's warranty: **18 months · Parts only**" with 18 already in the box.
2. **Change it to 24:** "Different from the company's warranty (18 months)" and a reason box.
   - **Submit without a reason:** "Reason needed".
   - **Write a reason,** fill the other points, **Mark as Won**.
3. *Optional:* a lead for a plant: the point says "each machine keeps its own product warranty".

## 4. Complaints: Deal Verifications
1. **Open that order:** the Warranty point shows "Company warranty (Aata machine): **18 months · Parts only** (Wear parts not covered)" and a red **Different** "Sales promised 24 months: '…'".
2. **Verify the Warranty point** (this accepts the 24 months).

## 5. Delivery and Support
1. **Take the order through to dispatch,** then **Delivery Confirmation → "Reached Safely".**
   - *Or ask me to set the machine as delivered by script.*
2. **Support → Customer Records:** search the customer's mobile.
   - The machine shows **Active until** (delivery + 24 months) and "24 months · Parts only: labour charged".
3. **If the order has tracked vendor parts:** above them, "Customer warranty: covered until …".
   - On an older customer with an expired machine: *"service is chargeable to the customer … claimed from the vendor"*.
4. **New support ticket for that customer:** the asset card shows the months and what's covered.

## 6. A change afterwards doesn't touch the deal
1. **Pricing Value: set the Aata machine to 6 months.**
2. **Deal Verifications:** that order still shows 18 (and the promise 24).

## Clean-up
Tell me the test lead / order code and I'll remove it with its customer and dispatch record.

## Result
**3 Dec 2026, in progress (the user, on test-1):**
- **Part 1, Pricing Value: PASSED.**
  - Aata machine (PRO001) set to 18 months, Parts only; the row shows "18 mo · Parts only" in black.
  - 150 months refused: "Warranty must be a whole number of months from 0 to 120 (0 = no warranty)."
  - 3 in 1 cleaning machine (PRO-0014) set to 0: "No warranty".
  - 1.5 (HR) skipped: HR has no page to open it. The server's 403 for non-Company Admins is covered by the suite.
  - Also fixed from the screenshot: the table didn't fit the page (the Action column was cut off). Cell padding and the three % boxes were made narrower (`PricingValue.tsx`).
- **Part 2, R&D: BUG FOUND, FIXED.**
  - **Seen:** Product Master showed "12 mo · Comprehensive (default)" for both products, after the Company Admin had set them. The database had the right values (checked read-only).
  - **Cause:** R&D's list builds each product through `toMachineResponse` (`rdController.js`), and `warranty` wasn't in it, so the page always got nothing and showed the default.
  - **Fix:** `warranty` added to that response (display only; R&D's save never reads it).
  - **Suite `warranty`: 2 checks added, 39/39.** R&D's list now carries 18 mo Parts Only / 0 / not-set, and an R&D save that sends a warranty doesn't change it.
  - Motor Master was already right (it sends the raw item): Motor B "6 mo · Comprehensive (default)" is its old stored value, not yet confirmed by the Company Admin.
  - **To re-check:** refresh Product Master; PRO001 should show "18 mo · Parts only" in dark text, PRO-0014 "No warranty".
  - **Re-checked after the fix: PASSED.** PRO001 "18 mo · Parts only", PRO-0014 "No warranty" (dark text); PRo-009 still grey "(default)" (never set).
- **Part 3, Deal Won: PASSED.**
  - The form showed "This product's warranty: 18 months · Parts only" with 18 pre-filled.
  - Changed to 24 with no reason: "Reason needed … differs from the product's (18 months)".
  - With a reason, the deal was won: "Lead converted to Customer and Order created".
  - **Stored on ORD-0072** (checked read-only): `warranty` = PRO001 Aata machine, 18 months, Parts Only, confirmed; promised 24 months, reason "paid more long warranty".
  - **Clean-up later:** ORD-0072, its lead and its customer **"dec 3 test company" (mobile 1121210000)**, plus the dispatch record below.
- **Part 4, Deal Verifications: PASSED.** The Warranty point showed "Company warranty (Aata machine): 18 months · Parts only", a red **Different** "Sales promised 24 months: 'paid more long warranty'", and "Verifying this point accepts the promise…". Verified: `salesChecklist.warranty.verified = true` (checked read-only).
- **Part 5, set-up by script (dev only):**
  - **What was inserted:** one DispatchOrder for ORD-0072 (`dispatchId` TEST-F43-ORD-0072, PRO001 Aata machine, serial TEST-F43-001, status Delivered, delivery date 3 Dec 2026, customer confirmation Pending).
  - **Why:** this skips production, accounts and dispatch. "Reached Safely" is still pressed in the browser, so the real code stamps the warranty.
  - **Expected:** 24 months from 3 Dec 2026, until 3 Dec 2028, source "promise".
- **Part 5: PASSED.**
  - "Reached Safely" was pressed in the browser (11:21). The record was stamped by the real code (checked read-only): 24 months, Parts Only, source **promise**, until **3 Dec 2028**, no AMC.
  - The new complaint form for 1121210000 shows the asset card "Aata machine, S/N TEST-F43-001, Warranty: Active until 03/12/2028, 24 months · Parts only: labour charged, AMC: Not Subscribed", and the Warranty Status field "Active until 03/12/2028".
  - 5.3 (vendor parts) does not apply: this order has none.
- **Part 6: PASSED.**
  - The Aata machine was set to 6 months on Pricing Value (11:26), and Product Master shows "6 mo · Parts only".
  - The deal kept what was agreed (checked read-only): ORD-0072 is still 18 months Parts Only, with the verified promise of 24.
  - The delivered machine is still until 3 Dec 2028 (24 months, source promise), and the complaint form still shows "Active until 03/12/2028".

**Feature 43 browser test: DONE 3 Dec 2026.** One bug found (R&D's Product Master didn't show the warranty) and fixed the same day. Pricing Value's table was also made to fit the page.
**Cleaned up 3 Dec (the user's OK):** 16 documents deleted from dev.
- **What:** ORD-0072, lead LD-0111, the customer "dec 3 test company", the test dispatch record, the quotation history, the advance payment, its transaction and ledger entry, and 8 notifications.
- **Books put back:** verifying the advance had added ₹3,832.43 to both "Cash in Hand" and "Advance from Customers" (`utils/leadPaymentLedger.js`), so that amount was taken back off each: 8,85,765.86 → 8,81,933.43 and 12,70,947.86 → 12,67,115.43.
- **Backup:** `D:\cs\db-backups\dev-f43-test-cleanup-2026-12-03\` (`documents.ejson` + `account-balance-reversals.json`).
- **Kept on purpose:** the Aata machine (PRO001) is left at 6 months.
