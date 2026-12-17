# Feature 62: Agencies (changes)
15 Dec 2026. Logic note: [62-marketing-agencies-logic.md](62-marketing-agencies-logic.md) (decisions A–K as recommended, the user). Plan (slice 1): [62-marketing-agencies-plan.md](62-marketing-agencies-plan.md).

## Slice 1: the page, campaigns, scope and delivery, given-to list and exit (15 Dec)
### What it does
- **Marketing → Agencies** (Company Admin → Agencies for the Company Admin):
  - **The list:** name, services, who handles it, monthly fee, this month's delivery ("18 of 20"), how many items it holds.
  - **An agency's page:** details, its campaigns' ERP figures, scope and delivery, the given-to list, Exit / Reopen.
- **Campaigns get an Agency field** (active agencies; a campaign keeps an exited agency until changed). The list and its CSV show it.
- **The agency's page shows the ERP's own figures for its campaigns,** this month and last: leads, valid leads, lead quality, Hot %, spend, cost per lead. They are the Sales Funnel's campaign rows added up.
- **Scope, month by month:** lines (what, how many, due by in that month), "Copy last month". Each line is:
  - **From the library:** counted when a file marked "made by" the agency for that line is approved.
  - **By hand:** a number delivered and a note.
  - **Shown as "x of y";** red once the month is over and it's short.
  - **A line's kind is fixed once saved.** Removing a library line frees its files.
- **The Library's Add / Edit window:** "Made by agency" and "Delivers (scope line)", with this and last month's library lines. The card shows "By <agency>".
- **Given to the agency:** item, date, by whom; "Taken back / access removed" (with Undo). A hint: ad accounts stay Samtek's.
- **Exit:** refused while something is still with the agency, unless a reason of 10+ letters is written; Reopen is possible.
- **Marketing Dashboard:** last month's short lines ("Zz Agency: 1 of 4 Blog posts in November 2026.") for the Marketing Head and the Company Admin. A click opens Agencies.

### Rules worth knowing
- **Access:**
  - The Company Admin by role. Others need the new **Marketing → Agencies tick**.
  - **Given once at start** (stamp `agenciesGrantedAt`): the Marketing Head View / Add / Edit / Delete, a Marketing Employee View.
  - **Pickers** (`/options`): the Marketing roles and the Company Admin.
- **Everything is within the company:** an agency, a line, a person, a campaign of another company is "not found" or refused.

### Files
| What | Where |
|---|---|
| The agency (with the given list), a month's scope | `models/MarketingAgency.js`, `models/AgencyMonth.js` (new) |
| Everything about agencies | `services/marketing/agencies.js` (new) |
| `/api/marketing/agencies…` | `routes/agencies.routes.js` (new), `index.js` |
| The one-time grant | `services/hrPermissionBackfill.js` (`AGENCIES_GRANTS`), `services/startupUpdates.js` |
| A campaign's agency + index; saved and listed | `models/Campaign.js`, `routes/campaign.routes.js` |
| A file's agency and line + index; checked; the card | `models/MarketingAsset.js`, `services/marketing/library.js` |
| The short-month line | `services/marketing/dashboard.js` |
| **Client:** the page | `pages/marketing/Agencies.jsx` (new) |
| **Client:** routes, menus, the tick | `App.jsx`, `config/moduleRoutes.js`, `lib/roleModulesConfig.js` |
| **Client:** the Agency field, made by agency, the link | `pages/marketing/Campaigns.jsx`, `pages/marketing/Library.jsx`, `pages/marketing/Dashboard.jsx` |

**Backups before the change:** the scratchpad's `pre69/` (server) and `pre70/` (client) folders.
**On dev:** the grant ran at the restart: both Marketing Heads have the Agencies tick (dev has no Marketing Employee now).

### Tests
- **f62-agencies: 43 passed** (made-up companies; removed after, files on the disk too).
  - **Access:** the Head and the Company Admin add; the employee sees, can't add / change / reopen; a salesperson refused; another company not found.
  - **The agency:** a repeated name in another case refused; another company's person, an unknown service refused; editing keeps the rest.
  - **Campaigns:** tagged; another company's / an exited agency refused for a new one; an existing campaign keeps it; the list's name.
  - **Figures:** = the Sales Funnel's campaign row (4 leads, 3 valid, the quality); spend 6,000, cost per lead 1,500.
  - **Scope:** a due date outside the month and 0 refused; library line counted from approved files only (the waiting one after approval); another agency's line, a hand line, a line without its agency refused; removing a line frees its files; a saved line keeps its kind; the list's "2 of 13"; copy into the next month, not twice, not from an empty month.
  - **Given / exit:** refused while held, a short reason refused, exited when all is back, with a reason while holding; reopen.
  - **Dashboard:** the short line for the Head and the Company Admin (the full line not), not for the employee.
  - **Pickers:** library lines only; not for a salesperson.
  - **Grant:** the Head all, the employee View, once.
- **Regression:** f47-campaigns 62, f53-audit 20, f60-library 29, f60-approval 40, f60-sales 49, f60-happy 35, f59-marketing-dashboard 30, cadash1 19. Full production build of the frontend: OK.
- **At the deploy:** nothing to run. The tick is granted by itself once at start.

## Slice 2: agency bills approved by the Company Admin, and the Marketing Expenses permission fix (15 Dec)
Plan: [62-marketing-agencies-slice2-plan.md](62-marketing-agencies-slice2-plan.md). **With this, feature 62 is built.**

### What it does
- **Bills on the agency's page** (a Bills section): amount, bill date, the month it pays for, category (default Marketing Consultant Cost), campaign (optional), note. A bill is a Marketing Expense with the agency and the month.
- **Who decides:**
  - **Entered by Marketing:** **Waiting** for the Company Admin (a bell; an "Agency bills" card in "Waiting for your approval").
  - **Entered by the Company Admin:** approved at once ("Entered by the Company Admin").
- **The Company Admin decides on the agency's page,** with that month's scope vs delivered beside the bill.
  - **Approve:** a short month needs a note.
  - **Send back:** a reason is required.
  - **The person who added it gets a bell.**
- **Sent back:** changed (amount, date, note …) and **sent again**.
- **Who changes and deletes:** a bill not approved by its adder, the Marketing Head or the Company Admin; an approved one only by the Company Admin.
- **Only an approved bill counts:** campaign spend and cost per lead, the agency's figures, the budget and cost-per-lead bells, the Marketing Expenses totals and summary, the Company Admin's finance figures. A waiting one shows as "₹… waiting" on the agency, the list, and Marketing Expenses ("not counted").
- **Marketing Expenses:** an agency bill shows its agency and status; it is changed or deleted only on the Agencies page.
- **Marketing Dashboard:** "N agency bills waiting for the Company Admin (₹…)" for the Marketing Head.
- **Payment unchanged:** the approval is the "OK to pay"; Accounts pays as today.
- **Security row 16 (decision I): the Marketing Expenses addresses now check the Marketing → Expenses tick** (View for the list / summary / categories, Add, Edit, Delete; the own-entry rule stays).
  - **Given once at start** (stamp `expensesGrantedAt`) to Marketing Heads / Employees with no Expenses tick at all; a tick someone turned off stays off.
  - **On dev at the restart:** Nexora's Marketing Head got it (they had none); test-1's already had it.

### Files
| What | Where |
|---|---|
| `agency`, `forMonth`, `bill`; two indexes; `COUNTED` | `models/MarketingExpense.js` |
| The bills | `services/marketing/agencyBills.js` (new), `routes/agencies.routes.js` |
| Scope vs delivered for a month; "₹… waiting" on the list | `services/marketing/agencies.js` (`monthSummary`) |
| Approved bills only in every sum | `services/campaigns/spend.js`, `services/campaigns/alerts.js`, `services/finance/financeSummary.js`, `routes/campaign.routes.js`, `controllers/marketingExpenseController.js` |
| Bills read-only in Marketing Expenses | `controllers/marketingExpenseController.js` |
| The Expenses tick, the one-time grant | `routes/marketingRoutes.js`, `services/hrPermissionBackfill.js` (`EXPENSES_GRANTS`), `services/startupUpdates.js` |
| The queue, the dashboard line | `services/companyDashboard/waiting.js`, `services/marketing/dashboard.js` |
| **Client:** Bills, the list's column, Expenses, the card | `pages/marketing/Agencies.jsx`, `pages/marketing/Expenses.jsx`, `pages/hrms/CompanyAdmin/CompanyAdminDashboard.tsx` |

**Backups before the change:** the scratchpad's `pre71/` (server) and `pre72/` (client) folders.

### Tests
- **f62-bills: 36 passed** (made-up companies, removed after).
  - **Waiting:** the Company Admin's bell and card; not counted anywhere (campaign spend, the agency's figures, Marketing Expenses with ₹ waiting, finance); no budget bell; the Head's line; the list's ₹ waiting.
  - **Deciding:** only the Company Admin; a short month needs a note; approved: counted everywhere and the budget bell rings; a full month needs no note; no second decision.
  - **Send back:** needs a reason; the bell; not counted; changed; sent again; not twice.
  - **Changing / deleting:** an approved bill by the Head refused; the employee (Agencies View) can't add; a waiting one deleted by the Head; the Company Admin's own approved at once and deletable; another company not found.
  - **Marketing Expenses:** agency + status in the list; a bill can't be changed / deleted there; the summary counts approved only.
  - **The permission fix:** no tick refused; View only can't add; with the tick a plain expense is added; the grant (a Head with none gets all, a turned-off tick stays off, once).
- **Regression:** f62-agencies 43, f47-campaigns 62, f47-control 48, f53-audit 20, f56-valid-leads 13, f59-marketing-dashboard 30, cadash1 19, cadash2 23, spendday 8, f47-funnel 72, moneyrule 16.
  - **Updated:** cadash1 (its queue list gains `agencyBills`); f47-control (its made-up Marketing Head now has the Expenses tick, as a real one does).
  - Full production build of the frontend: OK.
- **At the deploy:** nothing to run. Both grants run once at start.
