# Feature 42: The Company Admin's dashboard, and the money rule (what was built)

*Built 2 December 2026. Logic and decisions (A–J, K–P): [42-company-admin-dashboard-logic.md](42-company-admin-dashboard-logic.md). Plan: [42-company-admin-dashboard-plan.md](42-company-admin-dashboard-plan.md). Browser test: [42-company-admin-dashboard-test-roadmap.md](42-company-admin-dashboard-test-roadmap.md).*

## Slice 0: the money rule (Accounts and MIS)
**Money figures show the billed (Pakka) side only:** real Pakka bills (Bill + GST), never a Kachha bill (which holds the order form's cash) and never Store's placeholder records. The cash stays behind the hidden ways: Accounts' gestures, Cash Access, and now the Company Admin's double-click.

| Where | Before | Now |
|---|---|---|
| **Accounts dashboard: Total Revenue, this month, vs last month, Revenue Breakdown** | every Sale: Pakka + Kachha + placeholders (test-1 this year **₹73.4 lakh**) | real Pakka bills only (test-1 **₹35.0 lakh** = the Financial Summary's Gross Sales) |
| **Accounts dashboard: Net Profit / margin** | year revenue − Accounts' own expenses − **all-time** purchase bills | **the Financial Summary's Net Profit for this year:** Pakka net sales − every department's expenses; margin on net sales |
| **Accounts dashboard: Pending Transactions** | each order's **deal value** (cash included) | the Pakka bill's balance, else the order form's Bill + GST, else "—" (not billed yet) |
| **Accounts dashboard: who** | also the old "Sales", "Sales Person", "Salesman" roles | those removed |
| **MIS Finance Report** (MIS Admin) | every Sale everywhere, plus a "Pakka / Kachha" split with the Kachha amount | real Pakka bills everywhere (revenue by month, payment methods, ageing, GST, totals); the split is gone from the answer and the page |
| **Financial Summary** | | **unchanged;** its calculation now lives in `services/finance/financeSummary.js`, shared by all three |

## Slices 1–2: the Company Admin's dashboard (`/hrms/CompanyAdmin/dashboard`)
### Header
- **"Welcome, name"**, the company name + unit
- **Refresh** with "updated N min ago"
- **shortcuts:** Roles & Permissions, Departments, Designations, Company Settings
- **removed:** the old "Manage" tiles and "Account Details"

### 1. Waiting for you
**A banner:** "**N things are waiting for you**" or "All clear". **8 cards,** each with its count, "oldest N days" (red after 3 days), grey at 0; each opens the page where you decide.

| Card | Counts | Opens |
|---|---|---|
| Head roles | Head roles from HR waiting (new user, role change, login) | Roles & Permissions with **"Waiting for my approval" ticked** (it now reads `?headWaiting=1`) |
| Purchase orders | POs to approve + cancellation requests (both shown) | Purchase Approvals → PO Approvals |
| Outsource orders | waiting for approval | Purchase Approvals → Outsource Orders |
| Vendor requests | new vendor / change / suspend-blacklist-reinstate | Purchase Approvals → New Vendors |
| Standard hours | R&D figures + history proposals, and Production's flags (both shown) | Standard Hours |
| Incentives above the cap | HR's incentives above the cap | Employee Performance → requests |
| Immediate-action warnings | warnings HR sent up | Employee Performance → notes |
| Lead & Quotation settings | Sales Head's requests | Lead & Quotation Settings |

### 2. Today (India time)
- **People today:** present / active people, on leave, not in yet
- **Deliveries due:** today, and within 7 days
- **Money in today:** payments verified today
- **In production**

### 3. This month (or Last month / Last 3 months / This year)
**Each figure shows ▲ / ▼ against the same stretch of the period before** ("vs the same days last month"):
- **Billed:** the Financial Summary's Net Sales
- **Orders approved**
- **Leads:** new · converted (orders made from a lead) · conversion %
- **Received**
- **Customers owe:** today
- **Orders completed**
- **Late orders:** today
- **We owe vendors:** now / overdue, the Purchase Dashboard's own figures; opens it
- **Attendance rate:** change in points

**The chart:** Billed by month, the last 6 months (single blue columns, hover tooltip, a screen-reader table).

### 4. Needs attention
- **Late orders:** the 5 oldest, with days late
- **Low stock:** the 5 furthest below their minimum
- **Vendor payments overdue:** opens the Purchase dashboard

### The hidden double-click (decision P)
- **Double-click "Billed" or the chart:** they flip to **"Billed + cash"**, and a **"Cash still to collect"** tile appears.
- **Double-click again** flips back and throws the cash figures away.
- **Nothing on the page hints at it.** The cash comes from `GET /api/company-dashboard/cash`, called only at the double-click, Company Admin only (HR, Accounts and MIS get 403). The normal dashboard answer never carries a cash figure (tested).
- **Billed + cash** = Billed + the cash on order forms submitted in the period, so it's never below Billed and the difference is the cash.
- **Cash still to collect** = cash on submitted order forms Accounts hasn't marked received (all open orders).

### Every figure has an ⓘ
**English / Hinglish,** remembered. The ⓘ texts in the normal view never mention the double-click.

## Different from the logic doc / plan
- **"Won / win rate" became "converted / conversion":** a lead has no won date, so "converted" = orders made from a lead in the period.
- **Purchase value isn't on this page:** the "We owe vendors" tile and the Needs-attention card open the Purchase dashboard, which has it. That way the two pages can't disagree.
- **"Billed + cash" is Billed + the forms' cash, not the Financial Summary's Kaccha:**
  - **Why:** that report's Kaccha counts only bills made from order forms, by form date, and on test-1 this year it came out **below** Pakka (₹27.9 lakh vs ₹35.0 lakh).
  - **Your decision text:** "Pakka + the order forms' cash".
  - **Open point:** the Financial Summary's own Kaccha flip has that quirk. Not changed here; tell me if it should match.

## Speed and indexes
- **The whole dashboard is one request** (waiting + today + the period), each part a grouped, bounded query:
  - open work (waiting queues, open orders)
  - the period (bills, payments, attendance rows)
  - the company's headcount
  - catalogue items with a minimum
- **test-1:** about 0.6–1.4 s; the cash view about 0.25 s.
- **New indexes:**
  - Purchase `{companyId, status}` and `{companyId, cancellations.status}` (it had none on the company)
  - Leave `{employee, status, fromDate}`
  - LeadPayment `{companyId, status, verifiedDate}`

## Code
- **Server, new:**
  - `services/finance/financeSummary.js`
  - `services/companyDashboard/{waiting,today,month}.js`
  - `routes/companyDashboard.routes.js` (`/api/company-dashboard`, `/cash`)
- **Server, changed:**
  - `controllers/financeController.js` (uses the shared calculation)
  - `controllers/accountsController.js` (dashboard)
  - `routes/accountsRoutes.js`
  - `controllers/misAdminController.js` (finance report)
  - `services/purchaseDashboardService.js` (`moneyTiles` exported)
  - models `Purchase`, `Leave`, `LeadPayment` (indexes)
  - `index.js` (mount)
- **Client:**
  - `pages/hrms/CompanyAdmin/CompanyAdminDashboard.tsx` (rewritten)
  - `pages/AccountsDashboard.jsx` ("—" when not billed)
  - `pages/mis/MISFinanceReport.jsx` (split removed)
  - `pages/RolePermissionManagement.jsx` (`?headWaiting=1`)

## Tests
- **`moneyrule` (16):**
  - Accounts dashboard ₹1,50,000 / profit ₹1,15,000 / margin 82.1% by hand (Kachha, placeholder and the other company excluded)
  - pending amounts ₹50,000 / ₹47,200 / none
  - no deal value or Kaccha in the answer
  - the Financial Summary unchanged (Kaccha as before)
  - MIS ₹1,50,000 with no split
  - old Sales role 403
- **`cadash1` (19):** the 8 queues and their oldest ages; today's people / deliveries / money / production; other company never counted; HR / Accounts 403.
- **`cadash2` (23):**
  - every month figure by hand; the other periods; the chart
  - late and low-stock lists
  - **no cash in `GET /`**
  - the cash view: ₹1,15,000 vs ₹55,000, chart, ₹25,000 to collect; HR / Accounts / MIS 403
- **Regression:** `superadmin` 31.
- **Checked on real data:** test-1, read-only.
