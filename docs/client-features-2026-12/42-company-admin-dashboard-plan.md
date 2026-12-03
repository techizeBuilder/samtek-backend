*Feature 42, approved 2 Dec 2026 (plan mode). Logic: [42-company-admin-dashboard-logic.md](42-company-admin-dashboard-logic.md).*

# Plan: Feature 42, the Company Admin's dashboard (+ the money fixes)

## Context
The Company Admin's dashboard (`/hrms/CompanyAdmin/dashboard`, `pages/hrms/CompanyAdmin/CompanyAdminDashboard.tsx`) shows no figures. The client wants it to be a real dashboard. Logic: `docs/client-features-2026-12/42-company-admin-dashboard-logic.md`.

**Decided 2 Dec:**
- **A–J as recommended:** Waiting for you / Today / This month + chart / Needs attention; an ⓘ in EN / Hinglish; two slices.
- **K–O as recommended:** the **money rule** (billed Pakka side only), and the Accounts dashboard and MIS finance report fixed.
- **P changed:** the Company Admin gets the hidden **double-click** (Billed ↔ Billed + cash, the chart, "cash still to collect"), fetched only at the click.

**Facts checked:**
- **The Accounts dashboard** (`accountsController.getAccountsDashboardData`, ~l.2139) sums **all** Sales: test-1 this year ₹73.4L vs Pakka ₹35.0L (₹16.1L Kachha + ₹22.3L placeholders, which are typed `Kachha`).
- **The Financial Summary** (`financeController.getFinanceSummary`) is right: Pakka; the placeholders are excluded by their type.
- **The MIS finance report** (`misAdminController.getFinanceReport`) sums all Sales everywhere and sends `invoiceTypeSplit`.

## Slice 0: the money fixes (first)
1. **New `services/finance/financeSummary.js`:** `computeFinanceSummary({ companyId, unit, start, end })`.
   - **What it is:** the body of `getFinanceSummary` moved **unchanged** (Pakka Sales by `saleDate`, approved Returns, Accounts Expense + the 8 department expense models, Kaccha from OrderForm).
   - **Extra guard:** `isPlaceholder: {$ne: true}` added to the Pakka match.
   - **Output:** the same object.
   - **Who uses it:** `financeController.getFinanceSummary` calls it (same response).
2. **`getAccountsDashboardData`** (decision M):
   - **Revenue** this month / last month / year, and the **revenue breakdown:** only `{ invoiceType: 'Pakka', isPlaceholder: {$ne: true} }`.
   - **Net Profit / margin:** `computeFinanceSummary` for **this year** (company only), i.e. `netProfit` and `netSales`. This replaces year revenue − Accounts expenses − all-time purchases.
   - **Pending Transactions' amount:** the order's real Pakka Sale `balanceAmount`, else its Submitted OrderForm's `totals.billAmount + totals.gstAmount`, else "—". **Never** `Order.totalAmount` (the deal value). Done as one grouped lookup for the 5 orders, not per row.
   - **The route** (`accountsRoutes.js` l.161) drops `'Sales', 'Sales Person', 'Salesman'`.
3. **`getFinanceReport` (MIS)** (decision N):
   - **Every Sale match** gets `{ invoiceType: 'Pakka', isPlaceholder: {$ne: true} }`: revenue by month, payment methods, ageing, GST, overall.
   - **`invoiceTypeSplit`** is removed from the response.
   - **`pages/mis/MISFinanceReport.jsx`:** the "Invoice Type (Pakka / Kachha)" block is removed.
4. **Suite `moneyrule`:**
   - **The fixture:** a made-up company with Pakka ₹1,00,000 + ₹50,000, a Kachha ₹2,00,000 (bill + cash), a placeholder ₹90,000, an approved return ₹10,000, expenses ₹20,000 (Accounts) + ₹5,000 (HR).
   - **Hand totals:** Accounts dashboard revenue ₹1,50,000; net profit ₹1,15,000; MIS overall ₹1,50,000 and no Kachha key; Financial Summary unchanged (₹1,50,000 / Kaccha as before).
   - **Refused:** a 'Sales' role on `/accounts/dashboard` → 403.
   - **Regression:** suites touching finance and MIS.

## Slice 1: Waiting for you + Today + header
**Server:**
- **New `services/companyDashboard/waiting.js`:** `waitingFor(companyId)`, all in `Promise.all`; each item gives `{ key, count, oldestAt }`.

| Queue | Query (all indexed; open work only) |
|---|---|
| headRoles | `User.find({ companyId, 'headApproval.status': 'pending' }, 'headApproval.requestedAt')` (index `companyId+headApproval.status`) |
| purchaseOrders | `Purchase` with `status: 'Pending Approval'` + `cancellations.status: 'Requested'` (company field as `loadPOs` in purchaseDashboardService) |
| outsourceOrders | `OutsourceOrder { company, status: 'Pending Approval' }` |
| vendors | `VendorApprovalRequest { companyId, status: 'Pending' }` |
| standardHours | `waitingList(companyId)` (`services/standards/standardService.js`): rd + history + flags; oldest from `flaggedAt` / `editedAt` |
| incentives | `IncentiveRequest { company, status: 'AwaitingAdmin' }` |
| warnings | `ConductNote { company, status: 'Pending', immediate: true }` (as `conductNoteService.listNotes`) |
| leadSettings | `LeadSettingRequest { companyId, status: 'Pending' }` |

- **New `services/companyDashboard/today.js`:** `todayFor(companyId, now)`.
  - **People:** active people of the company (`User { companyId, isActive: { $ne: false }, role ≠ Super Admin }` ids) → Attendance `{ user: {$in}, date: today 'YYYY-MM-DD' (India) }` (PRESENT / HALF_DAY = present) + Leave `{ status: 'APPROVED', fromDate ≤ today ≤ toDate, user in ids }` → present / on leave / not in.
  - **Deliveries due:** Order `{ companyId, trackingDeliveredAt: null, status in OPEN_STATUSES, requestedDeliveryDate: today | next 7 days }` (OPEN_STATUSES from `services/superAdmin/superAdminStats.js`).
  - **Money in today:** `LeadPayment { companyId, status: 'Verified', verifiedDate: today }` sum + count.
  - **In production:** Order count `status: 'in_production'`.
- **Route:**
  - new `routes/companyDashboard.routes.js` at `/api/company-dashboard`
  - `GET /` → `{ waiting, today, generatedAt }`
  - guard: `req.user.role === 'Company Admin'` (own company from `req.user.companyId`), else 403
  - mounted in `index.js` next to the other feature routes

**Client:** `CompanyAdminDashboard.tsx` rewritten (wouter `Link`, not react-router-dom):
- **Header:** "Welcome, name", the company name + unit, **Refresh** + "updated N min ago", and a shortcuts row (Roles & Permissions, Departments, Designations, Company Settings).
- **Waiting for you:**
  - the banner "N things are waiting for you" / "All clear ✓"
  - 8 cards: count, "oldest N days" (red after 3), grey at 0
  - each opens its page: R&P `?headWaiting=1`, Purchase Approvals `?group=orders&tab=POApprovals` / `OutsourceApprovals` / `vendors`, Standard Hours, Employee Performance `?tab=requests` / `?tab=notes`, Lead & Quotation Settings
- **Today:** 4 tiles.
- **The ⓘ on every figure:** a popover with the EN / Hinglish text, the toggle remembered in localStorage (as earlier features).
- **"Account Details" and the old tiles are removed.**

**Suite `cadash1`:**
- **Made-up company + a second company:** each queue's count and oldest age by hand (e.g. 2 head roles, 1 PO + 1 cancellation, …); the other company's records not counted.
- **Today:** 5 people, 2 present, 1 on leave → 2 not in; deliveries today / within 7 days; a ₹25,000 payment verified today counted, yesterday's not.
- **Refused:** HR / Accounts → 403.

## Slice 2: This month + chart + Needs attention + the double-click
**Server, `services/companyDashboard/month.js`:** `monthFor(companyId, period, now)`.
- **Periods:** month / lastMonth / 3m / year, plus the same-length previous period for ▲▼.
- **Billed:** `computeFinanceSummary({ companyId, start, end }).netSales` (Pakka − returns), **company only, no unit**.
- **Orders:** approved in the period (`approvedAt` in range, status in VALUE_STATUSES), count only.
- **Leads:** new = created in range; **converted** = orders created in range with a `leadId`; conversion % = converted ÷ new.
  - *Small change from the doc:* "won / win rate" becomes "converted" because a lead has no won-date field. Noted in the changes doc.
- **Received:** LeadPayment Verified, `verifiedDate` in range.
- **Customers owe:** Σ `Customer.outstandingAmount` (company), today's figure.
- **Production:** completed (status completed, `updatedAt` in range); late = open, not delivered, `requestedDeliveryDate < today`.
- **Purchase:** `buildDashboard({ companyId, view: 'admin', period })` (purchaseDashboardService): `purchaseValue.total`, `money` (owed now / overdue), approvals already in Waiting.
- **People:** attendance rate = (PRESENT + 0.5·HALF_DAY) ÷ (PRESENT + HALF_DAY + ABSENT) of the period's records for the active people.
- **Chart:** Billed by month for 6 months, from one Sale aggregate grouped by month (Pakka, not placeholder) minus returns by month.

**Needs attention** (5 rows each):
- **late orders:** order no., customer, date, days late
- **low stock:** non-fabrication items with `minStock > 0` and `qty < minStock`, count + the 5 furthest below
- **purchase:** overdue deliveries / payments as counts linking to Purchase Approvals → Dashboard (the Company Admin's own page)

**The double-click (P), `GET /api/company-dashboard/cash?period=`:** Company Admin only.
- **Returns:**
  - `billedPlusCash` = `kacchaNetSales` of `computeFinanceSummary` (the same as Financial Summary's Kaccha)
  - the 6-month chart with cash (OrderForm bill + GST + cash by `createdAt` month)
  - `cashToCollect` = Σ `totals.cashAmount` of Submitted forms with `cashReceived: false`
- **Never in `GET /`.**

**Client:**
- **The period select;** Sales / Money / Production / Purchase / People tiles with ▲▼.
- **The chart:** recharts bar chart, built following the `dataviz` skill.
- **Needs attention lists.**
- **The double-click:** on the Billed figure or the chart, fetches `/cash` and flips them (another double-click flips back). No hint on the page; "Cash still to collect" appears only while flipped. The data is dropped when flipped back.

**Suite `cadash2`:**
- **Billed:** the hand-worked Pakka − returns for each period; placeholders / Kachha excluded.
- **`/` carries no cash key;** `/cash` = billed + cash; `cashToCollect` excludes the received ones; `/cash` refused for HR / Accounts / MIS.
- **Other figures:** late / low-stock lists, conversion, attendance rate by hand.

## Files
- **Server, new:**
  - `services/finance/financeSummary.js`
  - `services/companyDashboard/{waiting,today,month}.js`
  - `routes/companyDashboard.routes.js` (+ controller in the route file, like `standardHours.routes.js`)
- **Server, changed:**
  - `controllers/financeController.js`
  - `controllers/accountsController.js` (dashboard)
  - `routes/accountsRoutes.js`
  - `controllers/misAdminController.js` (finance report)
  - `index.js` (mount)
- **Client:**
  - `pages/hrms/CompanyAdmin/CompanyAdminDashboard.tsx` (rewrite)
  - `pages/mis/MISFinanceReport.jsx`
  - `services/api.js` (or `apiRequest` directly)
- **Docs:**
  - `42-…-plan.md` (copy), `42-…-changes.md`, `42-…-test-roadmap.md`
  - README, logic doc marked built (with the leads change)
  - daily report, memory

## Verification
- **Each slice:**
  - `node --input-type=module --check` on the server files
  - esbuild on the client files
  - its suite (scratchpad kit, made-up companies, hand totals, cleanup)
  - regression `superadmin`, `purchsep` / purchase dashboard suites where touched
- **Slice 0 on dev, read-only check:** the test-1 Accounts dashboard year revenue = ₹35.0L (the Pakka figure found on 2 Dec) and equals Financial Summary's Gross Sales for the year.
- **Your browser test after each slice:**
  - the test-1 Company Admin dashboard
  - the Accounts dashboard vs Financial Summary
  - the MIS finance report without Kachha
  - the double-click
