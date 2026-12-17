# Feature 57: the Money strip on the lead card (changes)
14 Dec 2026. Logic note and decisions A–G: [57-lead-money-strip-logic.md](57-lead-money-strip-logic.md). Plan: [57-lead-money-strip-plan.md](57-lead-money-strip-plan.md).

## What it does
- **One line across the bottom of the lead card:** Quotation sent … → Order … · ₹ → Billed ₹ → Collected ₹ · ₹ to collect.
  - **Quotation:** the last date and how many were sent, never the amount. One sent before the ERP kept dates shows "sent".
  - **Order:** the latest order number ("+1 more" when there are two), and Bill + GST from the submitted Sales Order Form. A form that was returned gives no amount until it is submitted again.
  - **Billed:** the real Pakka bills of the lead's orders.
  - **Collected:** payments verified by Accounts. A pending one shows as "+ ₹… waiting for Accounts"; a rejected one isn't shown.
  - **To collect:** billed − collected, never below 0, only once there is a bill.
- **Only on leads with a quotation, an order or a payment.**
- **Who sees it:** the Sales Head, the Company Admin (and the Super Admin) on every lead; a salesperson on the leads assigned to them.
  - **Not:** the Marketing roles (even with the Leads page), Accounts, the Manager role, and a Cruncher or an observer on somebody else's lead.
- **Cash never leaves the server through the strip:** the quotation amount, the order's total and the form's cash amount aren't read.
- **The same rules as the Sales Funnel,** so billed, collected and to collect agree.

## Rules worth knowing
- **The Deal Value on the card is unchanged** (decision F). It can include the cash.
- **The strip is worked out fresh** for the 20 leads on the page; nothing is saved on the lead.
- **If it fails,** the leads still load, without the strip.

## Files
| What | Where |
|---|---|
| `moneyOf`, `seesLeadMoney` | `services/leads/leadMoney.js` (new) |
| `lead.money` in the leads list (not on the payment lists) | `controllers/leadController.js` (`getLeads`) |
| Index on company + lead | `models/Order.js` |
| **Client:** the strip | `components/leads/LeadMoney.jsx` (new), one line in `pages/sales/Leads.jsx` |

**At the deploy:** nothing extra. The index is made when the server starts.

## Tests
- **f57-lead-money: 18 passed.** The figures by hand, no cash side in what is sent, who sees it, the same totals as the Sales Funnel.
- **Regression:** f47-leads 55, f51-repeat 35, f54-nurture-groups 17, sec-sales-fixes 55, moneyrule 16: all passed.
- **A real lead on dev** (Nexora, LD-0030): order 35,400, billed 35,400, collected 10,000, to collect 25,400, as in the logic note.
- Client files compile (esbuild). Not browser-tested yet.
