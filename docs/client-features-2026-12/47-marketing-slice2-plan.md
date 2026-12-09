# Plan: Feature 47 slice 2 — Sales Funnel report + management dashboard

## Context
The client's Marketing & Sales deck (slides 17–20) asks for a funnel and management view: leads by product / capacity / industry / region, Lead → Contact → Qualified → Quotation → Won, quality / conversion KPIs, lost reasons, duplicates, response time and a today / this-month dashboard. Logic note (decided 9 Dec, A–P all as recommended): `server/docs/client-features-2026-12/47-marketing-slice2-funnel-logic.md`. It holds every formula, the hand-worked example (10 leads → 9 → 7 → 5 → 3, Billed ₹3,54,000, Collected ₹3,16,000) and the money rule (Pakka billed + verified collected only, no deal value).
Also fixes a money-rule leak: Marketing → Reports → Leads sums `Lead.dealValue` (cash included) and reads all history. It is removed (decision I).

Build order (decision M): **Part A** funnel report + settings + removal, tested; then **Part B** dashboard, tested. Backups of every touched file first: `D:\cs\db-backups\f47-slice2-2026-12-09\`.

## Part A — the funnel report

### Settings (extend slice 1, no new collection)
- `models/AdminSettings.js` → `leadDiscipline`: add `contactStage`, `quotationStage` (String, default `''` = auto), `productGroups: [{ name, keywords: [String] }]` (default undefined = built-in list).
- `services/leads/leadDiscipline.js`:
  - `DEFAULT_PRODUCT_GROUPS` (the 9 groups of the note, Besan first)
  - `disciplineContext()` resolves:
    - **contactStage:** set value, else the stage named "Contacted", else the first stage matching /contact/i
    - **quotationStage:** set value, else the first stage matching /qu[oa]tation/i
    - **productGroups:** the defaults when not set
- `controllers/leadController.js` `saveLeadDiscipline`: accept the three fields.
  - **Stages:** must be in the company's stage list, or `''`.
  - **Product groups:** ≤ 30; name ≤ 40 chars; ≤ 20 keywords of ≤ 40 chars each, lower-cased, deduped. Keywords are matched with `includes`, never as a regex.
- Client `components/leads/leadDiscipline.jsx` `LeadDisciplineSettings`:
  - two stage selects: "Counts as contacted" and "Counts as quotation"
  - a **Product groups** editor: name + comma-separated keywords, move up / down, add / remove, "Back to defaults"
  - it sits on the existing card (`pages/hrms/CompanyAdmin/LeadSettingRequests.jsx`)

### Server: `services/salesFunnel/` (new)
- **`ranges.js`**, the periods (decision J):
  - month / lastMonth / 3m reuse `periodRanges` (`services/companyDashboard/month.js`)
  - new `fy`: 1 April, India time
  - `custom` from–to: from ≤ to ≤ today, span ≤ 366 days, else 400
- **`clean.js`** (pure, unit-tested):
  - `sourceKey`: trim + case-fold, keeping the first-seen label, so "IndiaMart" = "IndiaMART"
  - `productGroupOf(text, groups)`
  - `stateOf(text)`: reuses `stateFromText` (`services/gstStateService.js`), which handles GST codes like "33"; aliases are added there for "delhi (nct)", "uttarkhand", "utttakhand" and "jammu & kashmir" (normalised)
  - `capacityKgHr(qualCapacity, qualUnit, productText)` and `capacityRange()`: the note's conversions; a weight without a time → Not given; pcs/hr gets its own row
  - `last10(mobile)`
- **`funnel.js` `funnelReport(companyId, { period, from, to, filters, hideOld })`**, built from a few grouped queries:
  1. `ctx = disciplineContext()`: stage list → indexes of the contact, qualified and quotation stages.
  2. **Orders from leads:**
     - `Order.find({ companyId, leadId ≠ null, createdAt ≥ start, status ∉ [cancelled, rejected, rejected_by_service] })` → `orderLeadIds`
     - `Sale.aggregate({ order ∈ ids, ...PAKKA_REAL })` (`services/finance/financeSummary.js`) → billed per order
     - `LeadPayment.aggregate({ leadId ∈ wonIds, status: 'Verified' })` → collected per lead
  3. **ERP quotations:** `LeadQuotationHistory.distinct('leadId', { companyId, sentAt ≥ start })`.
  4. **One `Lead.aggregate`** on `{ companyId, createdAt ∈ range, + filters, importBatch null if hideOld }`:
     - `$project`: per-lead flags, using `$indexOfArray(stages, '$stage')`:
       - won = `result Won` | (no result & `status Won`) | `_id ∈ orderLeadIds`
       - quoted = won | stage ≥ quotation stage | `quotation > ''` | `_id ∈ quotedIds`
       - qualified = quoted | stage ≥ qualified stage
       - contacted = qualified | `firstContactAt` | stage ≥ contact stage
       - lost (not won) and its reason (`lostReason || status`)
       - plus the raw dimension keys
     - `$facet`: one `$group` per raw dimension (source, product text, state, industry, owner, capacity inputs) summing the flags; a lost-reason group; a won-lead list (ids + raw dims, short); response minutes (cohort, `responseMinutes ≠ null`) with owners.
     - The heavy `quotation` field (base64) is only compared to `''`, never projected out.
  5. **JS:** clean and merge the raw rows into the cleaned rows (groups, states, capacity ranges); attach billed / collected to dimension rows through the won-lead list; KPIs and medians (response time and days to win); Total row = the funnel.
  - Filters on product group / state / capacity: the product and state filters become a `$in` of the raw values that clean to the chosen value. Those come from one `distinct` on the period, so the filter still runs in the DB.
- **`duplicates.js` `duplicateReport(...)`:**
  - period leads `{ mobile, source, createdAt, companyName, assignedTo }` sorted by createdAt; repeats in the period found in JS
  - **one** older-lead query: `Lead.find({ companyId, createdAt < start, mobile ∈ variants })`, where variants = m, 0m, 91m, +91m of the distinct last-10 numbers, using the existing `{mobile:1}` index
  - returns rows per source, the top 20 numbers, and the count of leads marked lost as "Duplicate Leads"
- **`cities(companyId, state, …)`:** the drill-down, top 20 + "others".

### Access, routes, removal
- `middleware/permissions.js` `salesFunnelAccess`, who may open:
  - Company Admin by role
  - Super Admin (with a company)
  - anyone with `salesFunnel` view in **sales** or **marketing** (`userHasPermission`)
  - a user with no company → 400
- `routes/salesFunnel.routes.js`, mounted in `index.js` at `/api/sales-funnel`:
  - `GET /report`
  - `GET /duplicates`
  - `GET /cities`
  - (Part B) `GET /dashboard`
  - query parameters are validated (period list, ObjectId owner, strings ≤ 80)
- **One-time grant** in `services/startupUpdates.js`:
  - `grantModuleFeatureOnce('salesFunnel', 'salesFunnelGrantedAt', SALES_FUNNEL_GRANTS)`
  - Sales Head → sales; Marketing Head → marketing; view only
  - `SALES_FUNNEL_GRANTS` is exported from `services/hrPermissionBackfill.js`
- **Indexes:**
  - `Lead {companyId:1, createdAt:-1}`
  - `LeadQuotationHistory {companyId:1, sentAt:-1}`
  - `Sale {order:1}`
- **Removed:** `GET /api/marketing/reports/leads` and `getLeadReports` (`routes/marketingRoutes.js`, `controllers/marketingController.js`), and the "sales" tab of `client/src/pages/marketing/Reports.jsx`. Its asset tabs stay; the default tab becomes the first asset tab.

### Client
- **`pages/sales/SalesFunnel.jsx`** (new), tabs **Funnel report** | **Dashboard** (Dashboard in Part B):
  - **filters:** period, extending `PeriodSelect` with "This financial year" + "From–to"; source, product group, state, industry, salesperson (options from the report's rows); "Leave out old-system leads" switch
  - **funnel:** 5 count steps as horizontal bars (number, ▸ % of the step before, % of all), then Billed, Collected and "still to collect on bills"
  - **KPI tiles:** contact rate, lead quality, quotation rate, quotation-to-order, lead-to-order, win rate of closed leads, repeat %, days to win, response median + % within the limit
  - **breakdown tabs:** Source / Product / Capacity / Region / Industry / Salesperson, with a Total row and Download CSV; clicking a state row opens its cities
  - **also:** lost reasons table, duplicates section, response time per salesperson
  - **ⓘ:** on everything via `InfoTip` (`components/dashboard/DashboardKit.jsx`); a `TEXT` map of [English, Hinglish]
- **Menus** (`client/src/config/moduleRoutes.js`):
  - Sales "Sales Funnel" `/sales/funnel` (module sales, feature salesFunnel)
  - Marketing `/marketing/funnel` (module marketing, feature salesFunnel)
  - Company Admin `/hrms/CompanyAdmin/sales-funnel` (module hrms)
  - Routes in `App.jsx`; the CA route sits in its nested switch (~line 639)
- **`lib/roleModulesConfig.js`:**
  - `salesFunnel` feature in the sales and marketing feature lists (the ticks on Roles & Permissions)
  - in the Sales Head and Marketing Head defaults (view)

## Part B — the dashboard (`services/salesFunnel/dashboard.js`, `GET /dashboard`, the Dashboard tab)
- **Today:**
  - from one aggregation over **open** leads (`resultFilter('Open')`): waiting for first contact (red past the limit), not assigned, follow-ups today, overdue, per owner. This shares the team panel's aggregation, moved out of `getTeamFollowups` into the service; the slice 1 endpoint keeps its response.
  - new leads today
  - quotations sent today (distinct leads)
  - orders from leads today
  - payments verified today
- **This month** (`periodRanges('month')`, ▲/▼ vs the same days last month):
  - new leads; qualified % (`funnelReport` for the month, no filters)
  - quotations sent (distinct leads); orders won
  - **Billed** = `computeFinanceSummary(...).netSales`, exactly as `monthFor`
  - Collected = verified payments
  - lost this month by reason (`result Lost`, `resultAt` in the month)
- **Team:** the shared open-lead aggregation, plus this month's median response, quotations sent and orders won per owner (the lead's owner).
- **Chart:** the last 6 months, new leads and orders from leads per month (counts; recharts as on the CA dashboard).
- **Tiles open:**
  - Leads with `?tab=` where the person has `sales.leads` view (`Today's Follow-up`, `Pending Follow-up`, …)
  - otherwise the funnel with that filter
- One request; the parts run in `Promise.all`.

## Differences from the note, to record in changes.md
- Response time and days to win are taken over the **period's leads** (the funnel's cohort, so the filters apply to them), not "leads assigned in the period".

## Verification
- **Kit** (scratchpad `kit/`, through `run-hook.mjs`, never copied into `server/`):
  - **`f47-funnel` (Part A)**, a made-up company with the worked example, through the real routes:
    - every number of the note's tables (funnel, KPIs, 6 breakdowns, duplicates, response medians)
    - each left-out case: the 31 Oct lead, the other company, the Kachha bill, the placeholder, the pending payment, a cancelled order, Deal Won with no order, "100 Kg Ribbon Blender", another company's same mobile
    - settings validation; `hideOld`; a custom range > 12 months → 400
    - access: CA / Sales Head / Marketing Head 200; Sales Employee, Marketing Employee and another company's head 403; no login 401
    - old `/api/marketing/reports/leads` → 404
    - pure tests for `clean.js`
  - **`f47-funneldash` (Part B):** hand-worked today / month tiles; its Billed equals `/api/company-dashboard` Billed for the same month; team rows; the chart.
- **Speed:** a timed read-only run of `/report` for "this financial year" on test-1 (~12k leads); target under 3 s, with the measured time recorded.
- **Regression:** only what's touched:
  - `f47-leads` (settings / team panel)
  - the Company Admin dashboard suite (shared month code)
  - one permission suite (grant + menu keys)
- **ESM check** (`node --input-type=module --check`) on every changed server file before the dev server reloads; wait for 401 before running suites.
- **Docs:**
  - the plan copied to `47-marketing-slice2-plan.md`
  - `47-marketing-slice2-changes.md`
  - `47-marketing-slice2-test-roadmap.md`: browser test on test-1 (volume, speed) and Nexora (money steps)
  - README row, daily report, memory
