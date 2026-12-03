# Feature 43: The Company Admin sets each product's warranty (what was built)

*Built 2 December 2026. Logic and your decisions (A–J): [43-product-warranty-logic.md](43-product-warranty-logic.md). Plan: [43-product-warranty-plan.md](43-product-warranty-plan.md). Browser test: [43-product-warranty-test-roadmap.md](43-product-warranty-test-roadmap.md).*

## What changed, along the warranty's path
| Where | Now |
|---|---|
| **Company Admin → Pricing Value** | A **Warranty** column per product: "18 mo · Parts only", "No warranty", or **"12 mo · Comprehensive (default)"** in grey when never set. Clicking it opens **Warranty**: months (0–120, 0 = none), what it covers (Comprehensive / Parts only, labour charged / Labour only, parts charged), terms (optional). **Only the Company Admin** can save it; others see it greyed |
| **R&D → Product Master, Motor Master** | A read-only **Warranty** column (tooltip "Set by the Company Admin on Pricing Value") |
| **Sales → Leads → Deal Won** | The **Warranty** point shows *"This product's warranty: 18 months · Parts only"* and **pre-fills the months**. Changing the months shows *"Different from the company's warranty"* and **needs a reason** (the form and the server both check). For a plant (no single product): "each machine keeps its own product warranty" |
| **The won order** | **Keeps the warranty agreed then:** product, months, type, terms, and Sales' different promise with its reason. A later change on Pricing Value doesn't change a won deal |
| **Complaints → Deal Verifications** | The warranty point shows the **company warranty the deal kept** and, if Sales promised something else, a red **"Different"** with the promise and reason, plus *"Verifying this point accepts the promise"*. Orders won before this change show the item master as before |
| **"Reached Safely"** (Delivery Confirmation, one or many) | Warranty end = delivery + **the agreed months:** a **verified** promise, else the deal's warranty, else (a plant's machines, older orders) the machine's own product warranty. The months, type, terms and where they came from are stamped with the end date |
| **Complaints → Support → Customer Records** (and the ticket form) | Each machine: "Active until …" / "Expired" / **"No warranty"**, plus *"18 months · Parts only: labour charged"* and terms |
| **Customer Records → Vendor parts in these orders** (decision J) | Above each order's vendor parts: **the customer's cover.** e.g. *"Customer warranty: expired 1 Jan 2021: service is chargeable to the customer. A part below still under its vendor's warranty is claimed from the vendor; the customer is not covered for it."* |

**Not changed:**
- the vendor (purchase) warranty, receive cards, serials, Vendor Warranty Claims and the vendor score
- AMC (still 12 months after the warranty)
- machines already delivered (not needed: dev data only)

## Rules
- **Never set by the Company Admin:** 12 months, Comprehensive (the old default), shown "(default)".
- **0 months:** "No warranty"; it ends on the delivery day.
- **Sales' promise counts only once the service team verifies the warranty point.** Until then the deal's own warranty applies.
- **Each machine of a plant gets its own product warranty (H).** Sales' verified promise on a plant deal applies to all its machines.
- **The customer's cover is only the company's product warranty (J).** A bought part's vendor warranty is ours to claim from the vendor.

## Code
- **Server, new:** `services/warranty/productWarranty.js` (`warrantyOf`, `resolveLeadProduct`, `readPromise`, `snapshotFor`, `agreedFor`, `coverOf`, `coverOfOrder`).
- **Server, changed:**
  - `models/Inventory.js` (`warranty.setAt`, `setBy`)
  - `models/Order.js` (`warranty`)
  - `models/DispatchOrder.js` (`warrantyMonths`, `warrantyType`, `warrantyTerms`, `warrantySource`)
  - `controllers/pricingValueController.js` + `routes/pricingValueRoutes.js` (`PUT /api/pricing-value/items/:id/warranty`, Company Admin only)
  - `controllers/leadController.js` + `routes/leadRoutes.js`: `GET /api/leads/:id/product-warranty`; `markLeadAsWon` (the product lookup moved unchanged into the service; promise check; the deal's warranty)
  - `controllers/ServiceDispatchController.js` (`computeWarrantyAndAmc` uses `agreedFor`)
  - `controllers/ComplaintServiceController.js` (`getCustomerHistory`: cover per machine and per vendor-parts order)
- **Client:**
  - `pages/hrms/CompanyAdmin/PricingValue.tsx`
  - `pages/ResearchDevelopment/ProductMaster.jsx`, `MotorMaster.jsx`, new `components/warranty/WarrantyCell.jsx`
  - `pages/sales/Leads.jsx`
  - `pages/complaintsAndServices/DealVerifications.jsx`, `CustomerHistoryDashboard.tsx`
  - `components/support/TicketCreationForm.tsx`

## Tests
- **New suite `warranty` (37),** on a made-up company with hand-worked dates:
  - **Pricing Value:** set / refused for HR, Unit Head, Sales / bad months and types refused.
  - **The lead's product warranty** (a product / a plant).
  - **Deal Won:**
    - a different promise without a reason refused
    - with a reason kept
    - the same warranty, no promise kept
    - a plant
    - the product changed afterwards doesn't touch the deal
  - **"Reached Safely"** (delivered 10 Mar 2027):
    - 18 → 10 Sep 2028 (promise not verified)
    - verified 24 → 10 Mar 2029
    - the deal's 18 after the product became 6
    - plant machines 9 → 10 Dec 2027 and never-set 12 → 10 Mar 2028
    - 0 → ends on delivery
    - a 2020 delivery → expired
  - **Customer Records:** covered / No warranty / Expired, and the order cover rules.
- **Regression:** `companyaccess` 42.
- **Not run:** the serial-trail suites (`s2*`, `gb`, `gc`). They test the trail itself; Customer Records only gained fields.
