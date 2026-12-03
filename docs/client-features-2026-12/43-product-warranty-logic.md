# Feature 43: The Company Admin sets each product's warranty (logic and decisions)

*2 December 2026, from the client: "the Company Admin sets warranty on products", on Pricing Value.*

## Today (checked in the code)
**Two different warranties exist. This feature is about the first.**

| | The customer's warranty (our products) | The vendor's warranty (parts we buy) |
|---|---|---|
| **What** | How long **we** cover a machine we sold | How long a **vendor** covers a part they sold us |
| **Where** | Item master `warranty` → stamped at delivery → Complaints → Support | Typed at Purchase receive, warranty cards, `PurchasedUnit` per serial, Vendor Warranty Claims, the serial / sticker trail (label carriers) |
| **This feature** | **yes** | no change |

**The customer warranty, step by step:**
1. **On the product (Item master):** `warranty.period` (months, **default 12**), `type` (Comprehensive / Parts Only / Labor Only), `terms`.
   - **Nobody can set it:** the item form only gives it the default; it isn't shown on R&D's Product Master or Motor Master, nor on Pricing Value. **So every product today is "12 months, Comprehensive".**
2. **Sales, at Deal Won** (Leads): the company's Sales Checklist has a point **"Warranty Committed?"** with a **free-text** answer (e.g. "1 Year / 6 months"). It's only a note; nothing reads it as months.
3. **Complaints → Deal Verifications:** the service team sees "Value declared by Sales" next to **"Real Warranty (Item Master)"** and ticks Verified.
   - **The product shown** is the one the lead named; if no item matched, a generic one.
4. **Dispatch → "Reached Safely":** each delivered machine is stamped **warranty end = delivery date + the product's months** (`ServiceDispatchController.computeWarrantyAndAmc`, the item matched by machine code or name). AMC (if the order form has an AMC charge) = 12 months after that.
5. **Complaints → Support:** the customer's machines show **"Warranty: Active until dd/mm/yyyy"** or "Expired" (and AMC).

**Pricing Value** (`/hrms/CompanyAdmin/pricing-value`): the Company Admin's list of **every product the company sells** (the same list Sales picks from on a lead), with Profit %, Discount %, Bill Amount %, MRP and Sale Price.

## What changes (proposed)
1. **Pricing Value gets a Warranty column:** months, type (Comprehensive / Parts only / Labour only), optional terms, set per product by the Company Admin.
   - **Products never set** show "12 months (default, not confirmed)" until the Company Admin saves one.
   - **The Company Admin can set warranty = 0** ("No warranty").
2. **R&D's Product Master and Motor Master show it, read-only** ("Warranty: 18 months · Comprehensive, set by the Company Admin"). R&D doesn't set it.
3. **Sales at Deal Won:** the warranty point shows **the product's warranty** and is pre-filled with it.
   - **If Sales promises something different,** they type months (a number now, not free text) and a reason.
   - **The difference is marked** for the service team.
4. **The order keeps the warranty agreed at Deal Won** (months + type + terms), so a later change on Pricing Value doesn't change a deal already won.
5. **Deal Verifications** shows: the product's warranty / what Sales promised / **"Different"** in red if they differ. The service team verifies as today.
6. **At "Reached Safely" the end date uses the order's agreed months** (the verified promise if there was one, else the product's), instead of today's item lookup. Delivery date + months, as today.
7. **Complaints → Support** shows the type and terms next to "Active until …" (e.g. "Parts only: labour charged"), so the engineer knows what's free.
8. **Customer warranty and vendor-part warranty side by side** (decision J): today Support → Customer Records shows the machine's warranty, and separately "Vendor parts in this order" (vendor serial, part, vendor, the vendor's months, received / delivered; "Under warranty" by hand). The two are never put together. **Each machine gets a plain verdict:** the customer's cover from the order's agreed warranty (covered until … / none / expired), and each vendor part with its vendor facts and "claim it from the vendor". So a part still under the vendor's warranty inside an uncovered machine reads as *chargeable for the customer, claimable from the vendor*.

## Decisions for you (my recommendation first)
| # | Question | Recommendation |
|---|---|---|
| **A** | Where the Company Admin sets it | **Pricing Value, a Warranty column** per product: months, type, terms; "default, not confirmed" until saved |
| **B** | Who else sees it | **R&D read-only** on Product / Motor Master; **Sales** at Deal Won; **Complaints** on Deal Verifications and Support. Only the Company Admin edits |
| **C** | Can Sales promise a different warranty? | **Yes, with months + a reason,** shown "Different" in red on Deal Verifications. The service team's verification stands as today |
| **D** | Which months the customer gets | **The order's agreed warranty:** Sales' verified promise if different, else the product's warranty **as it was at Deal Won** (kept on the order) |
| **E** | When it starts | **Delivery ("Reached Safely"), as today.** (Could be installation completion instead) |
| ~~F~~ | ~~Machines already delivered~~ | **Not needed (you, 2 Dec):** dev data only; the live server has only product master data |
| **G** | Orders won but not yet delivered | **Use the product's warranty at the time of this change** (12 unless the Company Admin sets it first); from now on every deal keeps its own |
| **H** | A plant (several machines in one deal) | **Each machine its own product warranty** (each is delivered and stamped separately, as today) |
| **I** | "Warranty sticker" | **Answered (you, 2 Dec):** it's the vendor-part trail (procurement v2 §28–§29 + the serial number work: vendor serials, stickers on parts, claims by customer / order / serial). No customer sticker is wanted. Your point is J below |
| **J** | **A product with no (or expired) warranty holds a bought part still under its vendor's warranty.** The customer may ask for that part free | **The customer's cover is only the Company Admin's product warranty.** The vendor's warranty is between us and the vendor. Support shows both side by side with a plain verdict per machine, so nobody gives free service by mistake: *"Customer warranty: none / expired, service chargeable"* and, per part, *"Motor MTEST-03: 24 months from the vendor, received 1 Jan 2026: claim it from the vendor"*. The vendor claim still recovers the part for us. *(Alternative: pass bought parts' vendor warranty on to the customer, per product, a "part-only" cover. Not recommended: it makes our promise depend on each vendor)* |

**Not in this change:**
- the vendor (purchase) warranty and claims
- AMC terms (still 12 months after warranty)
- the units question (on hold)

## How it will be tested
- **A suite with hand-worked dates:**
  - a product set to 18 months Parts only
  - a deal won at 18 → delivered 10 Mar 2027 → ends 10 Sep 2028
  - a deal where Sales promised 24 (verified) → 10 Mar 2029
  - a product changed to 6 after the deal → the deal still 18
  - "not set" → 12
- **Only the Company Admin can set it** (R&D / Sales / Complaints refused).
- **Then your browser test:** Pricing Value → a lead to Deal Won → Deal Verifications → Dispatch "Reached Safely" → Support.

**Decided 2 Dec (you): A–J as recommended** (F not needed; I answered).

**Built 2 Dec:** see [43-product-warranty-changes.md](43-product-warranty-changes.md). As decided; Sales' promise counts once the service team verifies the warranty point.
