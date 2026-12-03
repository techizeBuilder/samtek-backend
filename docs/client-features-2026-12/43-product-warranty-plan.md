*Feature 43, approved 2 Dec 2026 (plan mode). Logic: [43-product-warranty-logic.md](43-product-warranty-logic.md).*

# Plan: Feature 43, the Company Admin sets each product's warranty

## Context
The client wants the Company Admin to set warranty on products. Logic: `docs/client-features-2026-12/43-product-warranty-logic.md`, **decided A–J as recommended** (F not needed; I answered: the "sticker" is the vendor-part trail).

**Today:**
- **On the product:** `Item.warranty` {period default 12, type, terms} exists, but **no screen sets it**.
- **Sales at Deal Won:** promises warranty as **free text** (salesChecklist key `warranty`).
- **Deal Verifications:** compares it with "Real Warranty (Item Master)".
- **Dispatch, "Reached Safely":** stamps `DispatchOrder.warrantyExpiryDate` = delivery + the item's months (`ServiceDispatchController.computeWarrantyAndAmc`).
- **Support → Customer Records** (`ComplaintServiceController.getCustomerHistory`): shows "Active until …", and separately "Vendor parts in these orders".

**Outcome:**
- the Company Admin sets months / type / terms on Pricing Value
- the deal keeps its agreed warranty
- delivery uses it
- Support shows the customer's cover next to each vendor part, with a plain verdict (J)

## Server
1. **`models/Inventory.js`:** `warranty` gains `setAt: Date` and `setBy: ObjectId` (null = "default, not confirmed"). Type enum stays (Comprehensive / Parts Only / Labor Only).
2. **New `services/warranty/productWarranty.js`:**
   - `warrantyOf(item)` → `{ months, type, terms, confirmed }` (months default 12)
   - `resolveLeadProduct(lead, companyId)`: the Item lookup moved unchanged from `leadController.markAsWon` (name / code match), used by both
   - `agreedFor(order, machineCode, machineName)` → the months / type / terms / source for one delivered machine:
     - **promise:** a verified Sales promise
     - **order:** the snapshot, when the machine is the order's product
     - **product:** the machine's own item, e.g. plant machines and old orders (H, G)
3. **Pricing Value** (`controllers/pricingValueController.js`, `routes/pricingValueRoutes.js`):
   - `PRICING_FIELDS` + `warranty`
   - new `PUT /api/pricing-value/items/:id/warranty`, **Company Admin (+ Super Admin) only**: months an integer 0–120, type in the enum, terms ≤ 500 chars; sets setAt / setBy; 400 otherwise
   - the existing price update is unchanged
4. **Deal Won:**
   - **New `GET /api/leads/:id/product-warranty`** (leads view guard, own company): `{ product: { code, name } | null, warranty }`. `product: null` for a plant / free-text product.
   - **`markAsWon`:** validates `salesChecklist.warranty` when present and checked: `months` an integer 0–120; if it differs from the product's months, `reason` is required (400).
   - **The order is saved with `warranty`:** `{ productCode, productName, months, type, terms, confirmed, promised: { months, reason } | null, at }`.
   - **`models/Order.js`:** new `warranty` (Mixed).
5. **Dispatch** (`ServiceDispatchController.computeWarrantyAndAmc`):
   - **Months come from** `agreedFor()`, with the Order (`warranty`, `salesChecklist.warranty.verified`) read once per order in the existing cache.
   - **New fields stamped** on `DispatchOrder` with the end date: `warrantyMonths`, `warrantyType`, `warrantyTerms`, `warrantySource`.
   - **AMC** unchanged (12 months after the warranty).
6. **Support** (`getCustomerHistory`):
   - **Each past machine:** `warrantyMonths`, `warrantyType`, `warrantyTerms` and a `cover` verdict: `covered` (until) / `expired` / `none` (0 months) / `unknown` (not delivered yet).
   - **Each vendor-parts order group:** `customerCover`, the verdict of that order's machines (`covered` / `expired` / `none` / `mixed` / `unknown`), so the screen can say "chargeable for the customer, claim it from the vendor".
   - One extra lookup of the order's DispatchOrders, already loaded there.

## Client
- **`pages/hrms/CompanyAdmin/PricingValue.tsx`:**
  - a **Warranty** column: "18 mo · Comprehensive", "No warranty" for 0, "12 mo (default)" in grey when not confirmed
  - an **edit dialog:** months, type, terms
  - a sentence in the page's help text
- **`pages/ResearchDevelopment/ProductMaster.jsx`, `MotorMaster.jsx`:** a read-only **Warranty** column ("set by the Company Admin" in the title tooltip).
- **`pages/sales/Leads.jsx`, Deal Won checklist, the `warranty` point:**
  - fetches `/product-warranty`, shows "This product's warranty: 18 months · Comprehensive", and **pre-fills months**
  - a number input (months) replaces the text for this point
  - if it differs → a required "Reason" box and an amber "Different from the company's warranty" note
  - for a plant / no product: "Each machine keeps its own product warranty"
- **`pages/complaintsAndServices/DealVerifications.jsx`:**
  - the warranty row shows the order's snapshot (product warranty at Deal Won), Sales' promise, and **"Different"** in red with the reason
  - old orders fall back to today's item display
- **`pages/complaintsAndServices/CustomerHistoryDashboard.tsx`** (+ `TicketCreationForm.tsx` badge):
  - **per machine:** "Warranty: Active until … · 18 mo Parts only (labour charged)" / "Expired" / "No warranty"
  - **in "Vendor parts in these orders":** per order, a line *"Customer warranty: expired / none: service chargeable. Vendor parts below: claim from the vendor."* (or "covered until …")

## Files
- **Server:**
  - new: `services/warranty/productWarranty.js`
  - changed: `models/Inventory.js`, `models/Order.js`, `models/DispatchOrder.js` (4 fields), `controllers/pricingValueController.js`, `routes/pricingValueRoutes.js`, `controllers/leadController.js` (markAsWon + new handler), `routes/leadRoutes.js`, `controllers/ServiceDispatchController.js`, `controllers/ComplaintServiceController.js`
- **Client:** `PricingValue.tsx`, `ProductMaster.jsx`, `MotorMaster.jsx`, `Leads.jsx`, `DealVerifications.jsx`, `CustomerHistoryDashboard.tsx`, `TicketCreationForm.tsx`
- **Docs:**
  - `43-…-plan.md` (copy), `-changes.md`, `-test-roadmap.md`
  - README, logic marked built
  - daily report, memory

## Verification
- **Syntax:** `node --input-type=module --check` on server files; esbuild on client files.
- **New suite `warranty`** (made-up company, hand-worked dates; India dates):
  - **Pricing Value:** a Company Admin sets 18 / Parts Only → stored, `confirmed`; HR / Unit Head / Sales / R&D → 403; 121 months or a bad type → 400.
  - **`/product-warranty`** for a lead naming the product → 18; for a plant name → `product: null`.
  - **markAsWon:**
    - same 18 → the order snapshot 18
    - 24 without a reason → 400; 24 + reason → `promised` 24
  - **Product changed to 6 after the deal:** the order still 18.
  - **Reached Safely** (the updateCustomerConfirmation path), delivery 10 Mar 2027:
    - snapshot → ends 10 Sep 2028
    - verified promise 24 → 10 Mar 2029
    - unverified promise → 18
    - a plant machine (no snapshot) → its own item months
    - an unset item → 12
    - months 0 → ends on delivery, verdict `none`
  - **getCustomerHistory:** the verdicts covered / expired / none, and the vendor-parts `customerCover`.
- **Regression:** the suites touching deal won / dispatch / customer history / pricing (found in the kit by grep).
- **Your browser test (roadmap):** Pricing Value → R&D masters → a lead to Deal Won (same and different) → Deal Verifications → Dispatch "Reached Safely" → Support.
