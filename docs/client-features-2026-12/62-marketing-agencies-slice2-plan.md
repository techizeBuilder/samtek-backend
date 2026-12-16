# Feature 62, slice 2: agency bills approved by the Company Admin, and the Marketing Expenses permission fix (plan)

## Context
- **Where it comes from:** the client's deck, slide 13 (agency invoice approval). Decided 15 Dec with feature 62's decisions F, G, H, I, J, K (`docs/client-features-2026-12/62-marketing-agencies-logic.md`). Slice 1 (the Agencies page) is built.
- **The problem today:**
  - An agency's bill is a plain Marketing Expense: it counts in spend at once, whoever enters it, with nothing checking it against the work delivered.
  - **The Marketing Expenses addresses have no permission check** (security row 16): anyone signed in to the company can list, add, change or delete marketing spend (their own entries; a Marketing Head any).

## How it works
1. **Bills on the agency's page** (a new "Bills" section):
   - **"Add a bill":** amount, bill date, **the month it pays for**, category (default Marketing Consultant Cost), campaign (optional), note.
   - **It is a Marketing Expense** with the agency and the month.
2. **Who decides:**
   - **Entered by the Company Admin:** approved at once.
   - **Entered by anyone else:** **Waiting** for the Company Admin, who gets a bell and an **"Agency bills" card** in "Waiting for your approval" (it opens Company Admin → Agencies).
3. **The Company Admin's decision:**
   - **Shown beside the bill:** that month's scope vs delivered ("Reels 10 of 12").
   - **Approve:** a note is required when the month was short.
   - **Send back:** a reason is required.
   - **The person who added it gets a bell** either way.
4. **Sent back:** the person who added it (or the Marketing Head) changes the amount / note and sends it again. A waiting or sent-back bill can be deleted by them; an approved one only by the Company Admin.
5. **A bill not approved counts nowhere:**
   - **Left out of:** campaign spend and cost per lead, the budget and cost-per-lead bells, the Marketing Expenses totals and summary, the Company Admin's finance figures.
   - **Where it shows:** as "₹… waiting" on the agency, in the agencies list and in Marketing Expenses.
6. **In Marketing Expenses,** an agency bill shows its agency and status, read-only ("change it on the Agencies page"). Its own addresses refuse to change or delete it, so the approval rules live in one place.
7. **Marketing Dashboard:** "N agency bills waiting for the Company Admin (₹…)" for the Marketing Head.
8. **The permission fix (decision I):**
   - **The Marketing Expenses addresses take the Marketing → Expenses tick:** View for the list / summary / categories, Add, Edit, Delete. The existing rule stays: own entries, a Marketing Head any.
   - **Granted once at start** (stamp `expensesGrantedAt`) to Marketing Heads (all) and Marketing Employees (View / Add / Edit / Delete, today's defaults) **who have no Expenses tick at all**, so nobody loses today's page. On dev, Nexora's Marketing Head has none. A tick someone turned off stays off.

## Files that will change
| File | Change |
|---|---|
| `server/models/MarketingExpense.js` | `agency`, `forMonth`, `bill { status Waiting / Approved / Sent back, by, at, note, reason, addedByName }`; index `{companyId, agency, forMonth}`; `COUNTED` (the condition "not a waiting / sent-back bill") exported |
| `server/services/marketing/agencyBills.js` (new) | List an agency's bills, add, change, send again, delete, approve, send back; the bells; the waiting totals |
| `server/routes/agencies.routes.js` | `/:id/bills…`; approve / send back by the Company Admin only |
| `server/services/campaigns/spend.js`, `services/campaigns/alerts.js`, `services/finance/financeSummary.js`, `controllers/marketingExpenseController.js`, `routes/campaign.routes.js` (spend list) | Each spend sum adds `COUNTED` (financeSummary: a per-model extra match, only Marketing's) |
| `server/controllers/marketingExpenseController.js` | An agency bill can't be changed / deleted here; the list says agency + status; totals counted only |
| `server/routes/marketingRoutes.js` | The Expenses tick on each address |
| `server/services/hrPermissionBackfill.js`, `services/startupUpdates.js` | `EXPENSES_GRANTS` once |
| `server/services/companyDashboard/waiting.js` | The `agencyBills` queue |
| `server/services/marketing/agencies.js`, `services/marketing/dashboard.js` | "₹… waiting" on the agency and the list; the dashboard line |
| `client/src/pages/marketing/Agencies.jsx` | The Bills section (add, change, send again, delete; approve / send back with the month's delivery) |
| `client/src/pages/marketing/Expenses.jsx` | Agency + status, read-only for bills |
| `client/src/pages/hrms/CompanyAdmin/CompanyAdminDashboard.tsx` | The "Agency bills" card |

**Reused:**
- `companyAdmins` and `bellTo` (`services/campaigns/alerts.js`)
- `countOldest` (`services/companyDashboard/waiting.js`)
- `grantModuleFeatureOnce` (`services/hrPermissionBackfill.js`)
- The month view of `services/marketing/agencies.js`, for scope vs delivered
- The campaign budget approval pattern (`routes/campaign.routes.js`)

**Speed:** bills are read by agency (indexed, at most 24 months a page); the waiting queue by `{companyId, bill.status}` (index added).

## Verification
- **New suite `f62-bills`** (made-up companies, removed after):
  - **A bill:**
    - by the Head: Waiting, the Company Admin's bell and queue;
    - by the Company Admin: approved at once.
  - **Not counted while waiting / sent back:** campaign spend, the agency's figures, the budget bell, the Expenses total and summary, the finance figures. Counted once approved.
  - **Approve:**
    - a short month needs a note; a full month doesn't;
    - send back needs a reason; the submitter's bell; send again;
    - only the Company Admin decides; delete rules.
  - **Marketing Expenses:** a bill can't be changed / deleted there; it lists agency + status.
  - **The permission fix:**
    - without the Expenses tick: refused; with View only: can't add;
    - the grant gives a Head with no tick all, leaves a turned-off tick alone, runs once.
  - **Dashboard:** the Head's waiting line; the Company Admin's `agencyBills` card.
- **Regression:** f62-agencies, f47-campaigns, f47-control, f59-marketing-dashboard, cadash1 (its queue list gains `agencyBills`), cadash2, the finance suites that read department expenses.
- **Checks:** syntax checks, a full production build of the frontend.
- **Browser steps** added to `62-marketing-agencies-test-roadmap.md` (slice 2).

## Docs and deploy
- The plan copied to `docs/client-features-2026-12/62-marketing-agencies-slice2-plan.md`, the changes doc, the README row, the security row 16 note, the daily report, memory.
- **At the deploy:** nothing to run. Both grants run by themselves once at start.
