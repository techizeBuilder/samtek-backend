# Feature 42: The Company Admin's dashboard (logic and decisions)

*2 December 2026, from the client: "the Company Admin dashboard, the way a dashboard is supposed to be".*

## Today
**Page:** `/hrms/CompanyAdmin/dashboard` (`pages/hrms/CompanyAdmin/CompanyAdminDashboard.tsx`).
- **No figures at all:**
  - four tiles: "My Company: Organization", "Operating Units: test unit", "Departments: Manage", "Designations: Manage"
  - three fixed links (Roles & Permissions, Organization Structure, Job Roles)
  - an "Account Details" box (tenant, name, email, Active)
- **The links use a different router** (`react-router-dom`) from the rest of the app (`wouter`), so they may not even open.

**What the Company Admin is for** (from their menu and the server):
- **They decide:** Head roles from HR, POs above the limit and cancellations, outsource orders, vendors (new / changes / suspend), standard hours, incentives above the cap, immediate-action warnings, Lead & Quotation setting requests.
- **They set up:** the company, units, departments, roles and permissions, pricing value, performance and delivery settings, KRAs.
- **They can't open** Sales, Production, Store or Accounts pages: their permissions are HR-side and Purchase Approvals. So the dashboard is their one window onto the business.

## The idea
**One page that answers, in this order:**
1. **What is waiting for me?**
2. **What's happening today?**
3. **How is the month going?**
4. **What's going wrong?**

**Rules:**
- **Every number** belongs to **their own company** only.
- **Every number has an ⓘ** saying how it's worked out, in English / Hinglish (the toggle is remembered).
- **A tile opens the page where they act** when that page is theirs. Otherwise the tile opens a short list on the dashboard itself (e.g. the 5 latest late orders), never a page they can't open.

## What's on it (proposed)

### 1. Waiting for you (top, always first)
**A banner:** "**N things are waiting for you**" or "All clear ✓". Under it, one small card per queue; a queue with 0 is shown grey.

| Card | Counts | Opens |
|---|---|---|
| **Head roles** | people HR made a Head, waiting for your approval (new user, role change) | Roles & Permissions, "Waiting for my approval" ticked |
| **Purchase orders** | POs above the approval limit + cancellation requests | Purchase Approvals → PO Approvals |
| **Outsource orders** | outsource orders waiting for approval | Purchase Approvals → Outsource Orders |
| **Vendors** | new vendor, vendor change, suspend / blacklist / reinstate requests | Purchase Approvals → Vendors |
| **Standard hours** | step figures from R&D waiting for approval, + runs Production flagged | Standard Hours |
| **Incentives above the cap** | incentives HR gave above the cap, waiting for you | Employee Performance → requests |
| **Immediate-action warnings** | warnings HR sent up for immediate action | Employee Performance → notes |
| **Lead & Quotation settings** | Sales Head's change requests | Lead & Quotation Settings |

**The oldest waiting item's age** shows on each card (e.g. "oldest 3 days"); red after 3 days.

### 2. Today
| Tile | How it's worked out |
|---|---|
| **People today** | **Present** = punched in today (Present or Half day); **On leave** = an approved leave covering today; **Not in yet** = the rest of the active people who use attendance. Out of **N people** |
| **Deliveries due** | Orders not yet delivered whose delivery date is **today**, and in the **next 7 days** |
| **Money in today** | Customer payments **verified today** (₹, count) |
| **In production** | Orders now In production |

### 3. This month (with a period choice: This month / Last month / Last 3 months / This year)
Each figure shows the change against the same length of time just before (▲ 12% / ▼ 5%).

| Area | Figures | How it's worked out |
|---|---|---|
| **Sales** | **Orders** (count), ~~**Order value**~~ → **Billed** (₹, see decision L) | Orders **approved** in the period (approved, in production, completed). *Order value (the deal value) was dropped: it holds the cash* |
| | **Leads:** new / won / **win rate** | New = created in the period. Won = status Won or stage Deal Won in the period. Win rate = won ÷ (won + lost) of leads closed in the period |
| **Money** | **Received** (₹) | Customer payments verified in the period |
| | **Customers owe** (₹) | Approved orders' value not yet paid: order value − verified payments, open orders only. **Today's figure**, not the period's |
| **Production** | **Completed** | Orders completed in the period |
| | **Late** | Open orders past their delivery date, not delivered (today's figure) |
| **Purchase** | **Purchase value**, **we owe vendors** (now / overdue) | The Purchase Dashboard's own figures for the company (the same numbers as its management view) |
| **People** | **Attendance rate** | Present days ÷ working days of active people in the period |

**One chart:** order value by month, the last 6 months (bars), with the month's order count on each bar.

### 4. Needs attention (short lists, 5 each, newest first)
- **Late orders:** order no., customer, delivery date, days late
- **Low stock:** items below their minimum stock (count + the 5 furthest below)
- **Overdue vendor deliveries:** PO lines past their date
- **Overdue vendor payments:** bills past their due date

### 5. Header
- **"Welcome, name"**, the company name and unit
- **a Refresh button and "updated 2 min ago"**
- **the shortcuts** (Roles & Permissions, Departments, Designations, Company Settings) as a small row
- **the "Account Details" box goes:** it's on /profile

## Decisions for you (my recommendation first)
| # | Question | Recommendation |
|---|---|---|
| **A** | The sections | **All four:** Waiting for you, Today, This month, Needs attention |
| **B** | The queues in "Waiting for you" | **The 8 above,** all shown, zeros grey, oldest age on each |
| **C** | The period | **This month by default,** with Last month / Last 3 months / This year, and the change against the period before |
| **D** | Money on the dashboard | **Yes:** order value, received, customers owe, purchase value, vendors owed. It's the Company Admin's own company |
| **E** | Tiles about pages they can't open | **A short list on the dashboard** (5 rows), never a link to a page they can't open |
| **F** | The chart | **One:** order value by month, last 6 months |
| **G** | Refreshing | **When the page opens + a Refresh button** (no automatic polling) |
| **H** | "How it's worked out" | **An ⓘ on every figure,** English / Hinglish, remembered |
| **I** | Build order | **Two slices:** (1) Waiting for you + Today + the header; (2) This month + the chart + Needs attention. The first is usable on its own |
| **J** | The old tiles and "Account Details" | **Removed** (shortcuts kept as a small row) |

## Speed (growing data)
- **Every figure is one grouped query** on the company, bounded:
  - open work only (waiting queues, open orders, today)
  - or the chosen period (month figures)
  - or the company's headcount (people)
- **No reading all history, and no one-query-per-row.**
- **New indexes only where a query needs one,** checked in the plan.
- **The whole dashboard is one request** that runs its parts together.

## How it will be tested
- **A suite on a made-up company with hand-worked totals:** e.g. 3 approved orders of ₹1,00,000 / ₹2,50,000 / ₹50,000 in the month → ₹4,00,000; one pending order not counted; one from another company not counted.
- **Each waiting queue's count** on made-up records.
- **Then your browser test** on test-1.

**Decided 2 Dec (you): A–J as recommended, on one condition: cash amounts are hidden from the software.**
- **Before the plan:** check how money is shown today:
  - the order form in Leads
  - the Company Admin's cash password
  - Accounts → Financial Summary (the double-click report)
  - the Accounts dashboard, against the reports
- **Fix Accounts too** where it shows cash it shouldn't.
- **This dashboard must follow the same rule.**

## Money and cash: what I found (2 Dec, read-only)
**How the money is split** (the Sales Order Form, filled from the lead's page). Each row has:
- **Quotation Amount:** the whole deal
- **Bill Amount** (+ 18% GST): what goes on the books
- **Cash Amount:** the unbilled part, "Fill Remaining" = Quotation − Bill

On dev: 27 submitted forms, 19 with cash, ₹17.3 lakh cash in all.

**Where each figure comes from:**
- **The customer's outstanding:** Bill + GST − advance, so the billed side only ✓.
- **The order's own total** (`Order.totalAmount`): the lead's **deal value**, the whole price, **cash included** (not split out).
- **Two bills per order** (Accounts → Sales Orders):
  - **Pakka** = Bill + GST
  - **Kachha** = Bill + GST + **Cash**, made by a **triple-click**. So a Kachha bill **contains the Pakka part as well as the cash**.

**The Company Admin's Cash Password:**
- **Set on** My Company.
- **To see one customer's cash:** Accounts enters it, then an **OTP is emailed to the Company Admin**, then **5 minutes** to view and mark cash received (`/api/cash-access`).

**The hidden ways in today (gestures, no password):**
- **Order form:** the Cash column is blank for Accounts; a **double-click** shows a row's cash, and the total's.
- **Financial Summary:** the profit is **Pakka** (Pakka bills − returns − all department expenses); a **double-click** flips it to **Kaccha** (Bill + GST + Cash from the order forms).
- **Sales Orders / Sales Invoices:** a **triple-click** makes or downloads the **Kachha** bill.

**The gap:** the cash figures reach the browser **before** the gesture:
- the order form sends every cash amount
- Financial Summary sends `kacchaCashAmount`, `kacchaRevenue` and `kacchaProfit` every time

So anyone with those pages and the browser's developer tools can read them.

### What's wrong
1. **The Accounts dashboard counts cash, and counts some bills twice.**
   - **What it does:** "Total Revenue" and "Revenue Breakdown" add **every Sale**: Pakka + **Kachha** + Store's **placeholder** records.
   - **This year on dev:**

     | | Dashboard | Pakka (as Financial Summary) | Kachha in it | Placeholders in it |
     |---|---|---|---|---|
     | test-1 | **₹73.4 lakh** | ₹35.0 lakh | ₹16.1 lakh | ₹22.3 lakh |
     | Nexora | **₹2.42 crore** | ₹1.11 crore | ₹45.8 lakh | ₹85.7 lakh |

   - **"Net Profit" is built differently from the report:** the year's revenue − Accounts' own expenses only − **all-time** purchase bills. The report uses net Pakka sales − every department's expenses for the period.
   - **"Pending Transactions"** shows each order's **deal value** (cash included).
   - **Who can open it:** the route also lets old Sales roles in.
2. **The MIS Finance Report** shows an "Invoice Type (Pakka / Kachha)" split **with the Kachha amount**, to the MIS Admin.
3. **This dashboard's first draft** used the deal value ("Order value") and "Customers owe" = deal value − payments: **both carry the cash.** Corrected below.

## Decisions K–P (the money rule; my recommendation first)
| # | Question | Recommendation |
|---|---|---|
| **K** | The money rule, everywhere | **Money figures show the billed (Pakka) side only:** Bill + GST, real (not placeholder) Pakka bills. The cash amount, and anything holding it (Kachha bills, Kaccha profit, a deal value used as money), shows only through the existing hidden ways (the gestures, Cash Access) |
| **L** | This dashboard's money | **Billed** = Pakka bills (by bill date) − approved returns, with the order count. **Customers owe** = the customers' outstanding (Bill + GST − advance). **Received** = verified payments. The chart = billed by month. **No deal value anywhere** |
| **M** | Fix the Accounts dashboard | **Yes, to match the Financial Summary:** Revenue and its breakdown = real Pakka bills only; Net Profit = the report's formula for the same period; Pending Transactions shows the Pakka amount (Bill + GST), not the deal value; the old Sales roles taken off its route |
| **N** | The MIS Finance Report's Pakka / Kachha split | **Pakka only:** remove the Kachha amount from the MIS Admin's report |
| **O** | Cash figures reach the browser before the gesture | **A later, separate change:** the gesture asks the server for the cash only when it's used (same gestures, same people), so it's never in the page before. Not in this feature |
| **P** | The Company Admin's own view of cash | **Not on the dashboard.** They hold the Cash Password and get the OTP; cash stays in Cash Access |

**Build order with this:** slice 0 = the money fixes (M, N, the Accounts dashboard suite), then slices 1–2 of the dashboard as before.

**Decided 2 Dec (you): K–O as recommended; P changed: "the Company Admin will see their money".**
- **The Company Admin gets the same hidden double-click on their dashboard,** as Accounts has on Financial Summary:
  - **"Billed"** and the 6-month chart flip to **"Billed + cash"** (Pakka + the order forms' cash: the Kaccha figure)
  - **"Cash still to collect"** (order-form cash Accounts hasn't marked received) shows only while flipped
- **Nothing on the page hints at it.**
- **The cash figures come from a separate Company Admin-only address,** fetched only at the double-click, so they're never in the page before.
- **Who has the gestures:** Accounts (as now) and the Company Admin. MIS gets Pakka only, with no gesture.


**Built 2 Dec:** see [42-company-admin-dashboard-changes.md](42-company-admin-dashboard-changes.md).
- **"Won / win rate" became "converted":** a lead has no won date.
- **Purchase value:** stays on the Purchase dashboard (linked).
- **"Billed + cash" = Billed + the forms' cash in the period:** the Financial Summary's Kaccha counts form-made bills only and came out below Pakka on test-1.
