# Feature 57: the Money strip on the lead card (plan)

## Context
- **Where it comes from:** the client's deck, slide 7. Batch B, fourth piece.
- **The problem today:** the lead card doesn't show the order, the bill or what was paid. Sales has to ask Accounts.
- **Logic note:** `server/docs/client-features-2026-12/57-lead-money-strip-logic.md`. **Decided 14 Dec: A–G as recommended.**
  - Quotation: date and count, no amount. Order: Bill + GST from the Sales Order Form. Billed, Collected, left to collect.
  - Only on leads with a quotation, an order or a payment. Never for the Marketing roles.
- **Nothing else changes:** Deal Value stays as it is, and no payment, order or bill code is touched. Auto-assign is not touched.

## Files that will change (3) and 2 new
| File | Change |
|---|---|
| `server/services/leads/leadMoney.js` (new) | Works out the strip's figures for one page of leads |
| `server/controllers/leadController.js` | `getLeads` adds `money` to the leads it sends, for the people allowed |
| `server/models/Order.js` | One index, so finding a lead's order stays fast as orders grow |
| `client/src/components/leads/LeadMoney.jsx` (new) | The strip |
| `client/src/pages/sales/Leads.jsx` | One import and one line on the card |

## Backend
1. **`leadMoney.js`:** `moneyOf(companyId, leadIds)` gives each lead's figures. Leads with nothing to show are left out.
   - **Quotation:** how many were sent and the last date, from `LeadQuotationHistory`. An older one that only has the saved file counts as 1, without a date (as the card's own count does today).
   - **Order:** the lead's orders without the cancelled / rejected ones (`DEAD_ORDER` from `services/salesFunnel/funnel.js`): the latest order number, how many, and Bill + GST from the order form's totals. A form that was sent back ("Returned") gives no amount until it is submitted again.
   - **Billed:** `PAKKA_REAL` bills of those orders (`services/finance/financeSummary.js`), the funnel's own rule.
   - **Collected:** payments with status Verified. **Waiting:** status Pending.
   - **To collect:** billed − collected, never below 0, only once there is a bill.
   - **Cash:** the order form's cash amount, quotation amount and the order's total are never read, so they can't reach the screen through this.
2. **`getLeads`:** calls it once for the leads on the page (20).
   - **Who gets it (decision C):** the Sales Head, the Company Admin and the Super Admin for every lead; a salesperson only for leads assigned to them.
   - **Who doesn't:** Marketing roles, Accounts' and Sales' payment lists (they use the same route), the Manager role, and a Cruncher or observer on somebody else's lead.
   - A failure here is logged and the leads still load, without the strip.
3. **`Order.js`:** index `{ companyId, leadId }`. It is made by itself when the server starts.
- **Speed:** five small queries per page of leads, all by id and indexed. No all-history reads.

## Frontend
- **`LeadMoney.jsx`,** one line across the bottom of the card, above the progress steps; it wraps on a phone:
  - *Quotation sent 3 Dec (2 sent) → Order ORD-0065 · ₹35,400 → Billed ₹35,400 → Collected ₹10,000 · ₹25,400 to collect*
  - Not reached yet: "Not sent", "No order", "Not billed", in grey
  - Two orders: "ORD-0090 +1 more"; a waiting payment: "+ ₹20,000 waiting for Accounts"
  - ⓘ in English / Hinglish: what each figure is, and that cash is never included
- Nothing is shown when the server sends no figures for the lead.

## Verification
- **New suite `f57-lead-money`** (test kit, a made-up company, removed after), worked out by hand:
  - **The logic note's lead:** Bill 30,000 + GST 5,400, cash 20,000, order total 50,000, quotation 59,000, bill 35,400, paid 10,000 → order 35,400, billed 35,400, collected 10,000, to collect 25,400
  - **The `money` sent to the screen holds none of:** 50,000, 59,000, 20,000
  - a Kachha bill and Store's placeholder bill are not counted; a cancelled order is not counted
  - two orders add up; paid more than the bill → 0 to collect; a pending payment is separate, a rejected one ignored
  - an order without a form, and with a returned form → no amount; an old quotation → no date
  - a plain new lead → no strip
  - **Who sees it:** its salesperson, the Sales Head and the Company Admin yes; a Marketing Head with the Leads page, Accounts, a Cruncher and an observer no
  - **The Sales Funnel gives the same billed and collected** for the same leads
- **Regression (what this touches):** `f47-leads`, `f51-repeat`, `f54-nurture-groups`, `sec-sales-fixes`, `moneyrule`.
- **Real data, read-only:** Nexora's LD-0030 gives the logic note's figures.
- **Checks:** syntax check of the backend files, esbuild for the client files.
- **The test server:** if your dev server isn't running, I start a temporary one from the working folder (port 5001, timed jobs off) and stop it afterwards.
- **Browser test steps** for you, on Nexora (test-1 has no leads with quotations).

## Docs
- `57-lead-money-strip-{plan,changes,test-roadmap}.md`, the README row, the daily report, memory.
- **At the deploy:** nothing extra to do.
