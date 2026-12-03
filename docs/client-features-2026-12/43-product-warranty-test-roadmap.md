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
*(to fill in after the test)*
