# Feature 47, slice 2: the Sales Funnel: what was built (9 December 2026)

*Logic: [47-marketing-slice2-funnel-logic.md](47-marketing-slice2-funnel-logic.md) (decided A–P as recommended). Plan: [47-marketing-slice2-plan.md](47-marketing-slice2-plan.md). Both parts (A, the report; B, the dashboard) built the same day.*

## What people see now
**A new page, "Sales Funnel":**
- **Sales menu:** `/sales/funnel`
- **Marketing menu:** `/marketing/funnel`
- **Company Admin's menu:** `/hrms/CompanyAdmin/sales-funnel`

**Who opens it:**
- the Company Admin, by role
- anyone with the **"Sales Funnel (report + dashboard)"** View tick in Sales or Marketing
- the tick was given once to every **Sales Head** and **Marketing Head**
- a new Sales / Marketing **Employee** does not get it by default; the Company Admin can tick it for anyone

**Tab 1, Funnel report** (period: this month / last month / last 3 months / this financial year / from–to up to 12 months):
- **Filters:** source, product group, state, industry, salesperson, and "leave out old-system leads"
- **The funnel:** Leads → Contacted → Qualified → Quotation → Won, each with ▸ % of the step before and % of all
- **Money:** Billed (Pakka), Collected, Still to collect on bills
- **KPI tiles:** contact rate, lead quality, quotation rate, quotation → order, lead → order, win rate of closed leads, days to win, first response (median + % within the limit), repeat leads
- **Breakdown tabs:** Source / Product / Capacity / Region / Industry / Salesperson, with a Total row and Download CSV. A state row opens its cities (top 20)
- **Lists:**
  - lost reasons
  - first response per salesperson
  - **duplicate leads:** per source, the repeated numbers, the leads marked lost as "Duplicate"

**Tab 2, Dashboard:**
- **Today:**
  - new leads
  - waiting for first contact (and past the limit)
  - not assigned
  - follow-ups today / overdue
  - quotations sent
  - orders won
  - collected
- **This month** (▲/▼ against the same days of last month): new leads, qualified %, quotations sent, orders won, Billed (Pakka), Collected
- **Team:** per salesperson
- **Lost this month** by reason
- **A 6-month chart:** new leads and orders won

Tiles open the matching Leads tab when the person can open Leads. Every figure has an ⓘ in English / Hinglish (the dashboards' shared, remembered choice).

**Company Admin → Lead & Quotation Settings → the rules card** now also has:
- "Contacted" from stage and "Quotation" from stage ("Found by name" = the stage called "Contacted" / the one with "quotation" in its name)
- the **product groups** editor: name + words, order, add / remove, "Back to the built-in groups"

**Marketing → Reports:** the **Sales Report tab is gone** (decision I). It added up the won leads' **deal value, which holds the cash** (the 2 Dec money rule), and read all history. The page now links to the Sales Funnel.

## Server
| What | Where |
|---|---|
| **The report:** one grouped query over the period's leads (per-lead flags + one group per breakdown); orders and ERP quotations since the period began; Pakka bills (`PAKKA_REAL`) and verified payments of the won leads only | `services/salesFunnel/funnel.js` (`funnelReport`, `funnelOptions`, `funnelCities`, `periodMatch`) |
| **Duplicates:** the period's leads, plus ONE query for older leads with the same numbers (as 10 digits, with 0, 91 or +91 in front) | `services/salesFunnel/duplicates.js` |
| **Clean-up rules** (pure): source spelling, product groups, state (GST state list + new spellings "Delhi (NCT)", "Uttarkhand", "Utttakhand", "Uttrakhand"), capacity in kg/hr and its range, last 10 digits, median | `services/salesFunnel/clean.js`, `services/gstStateService.js` |
| **Periods** (financial year from 1 April; from–to at most 366 days, not in the future) | `services/salesFunnel/ranges.js` |
| **The dashboard:** one request, parts run together. Billed = `computeFinanceSummary().netSales`, the Company Admin dashboard's own figure | `services/salesFunnel/dashboard.js` (`funnelDashboard`, `openLeadsByOwner`) |
| **The slice 1 team panel** now uses the shared open-lead count (same answer) | `controllers/leadController.js` `getTeamFollowups` |
| **Routes:** `GET /api/sales-funnel/report`, `/options`, `/duplicates`, `/cities`, `/dashboard`; query checked (period list, salesperson id, text ≤ 80) | `routes/salesFunnel.routes.js`, mounted in `index.js` |
| **Who may open it** | `middleware/permissions.js` (`hasSalesFunnelAccess`, `salesFunnelAccess`) |
| **The one-time grant** (stamp `salesFunnelGrantedAt`): Sales Head → sales, Marketing Head → marketing, View | `services/hrPermissionBackfill.js` (`SALES_FUNNEL_GRANTS`), `services/startupUpdates.js` |
| **Settings:** `leadDiscipline.contactStage`, `quotationStage` ('' = found by name), `productGroups` (none saved = the built-in 9); saving checks stages are on the list and groups (≤ 30, name ≤ 40, 1–20 words of ≤ 40, not "Other", no repeats) | `models/AdminSettings.js`, `services/leads/leadDiscipline.js` (`DEFAULT_PRODUCT_GROUPS`, `resolveStage`), `controllers/leadController.js` (`saveLeadDiscipline`) |
| **New indexes** | `Lead {companyId, createdAt}`, `LeadQuotationHistory {companyId, sentAt}`, `Sale {order}` |
| **Removed:** `GET /api/marketing/reports/leads` (`getLeadReports`) | `routes/marketingRoutes.js`, `controllers/marketingController.js` |

## Client
| What | Where |
|---|---|
| The page (tabs, filters, funnel, tiles, breakdown, cities, lost reasons, response, duplicates) | `pages/sales/SalesFunnel.jsx` (new) |
| The dashboard tab | `components/salesFunnel/FunnelDashboard.jsx` (new) |
| Settings: the two stages and the product groups editor | `components/leads/leadDiscipline.jsx` (`LeadDisciplineSettings`) |
| Menus and routes | `config/moduleRoutes.js`, `App.jsx` |
| The tick on Roles & Permissions; on for the Sales Head and Marketing Head defaults; **kept off employees' defaults** (`HEAD_ONLY_FEATURES`) | `lib/roleModulesConfig.js` |
| The Sales Report tab removed | `pages/marketing/Reports.jsx` |

## Differences from the logic note
- **Response time and days to win** are over the period's leads (the funnel's own leads, so the filters apply), not "leads assigned in the period".
- **Follow-ups overdue** is on the dashboard (a today figure), not among the report's KPIs.
- **Dashboard tiles for someone who can't open Leads** (the Marketing Head, the Company Admin) are plain figures, not links to the funnel (as on the Company Admin's dashboard, decision E there).
- **The dashboard's "Orders won"** leaves out cancelled / rejected orders; the Company Admin dashboard's "converted" counts every order made from a lead.
- **"Repeat of an older lead"** looks for the number written plainly, with 0, 91 or +91 in front (the only spellings on dev); "+91 98765…" with a space is still matched within the period.
- **A state the list doesn't know** ("State", "Oklahoma") shows as "Other"; blank as "Not given".

## Tests
- **`f47-funnel` 67/67** (part A), on a made-up company with the note's worked example, through the real routes:
  - **the clean-up rules:** capacities ("100 Kg Ribbon Blender" and "100 Kg Haldi" are not capacities), states, mobiles, median, groups, financial year, refused ranges
  - **who:** no login 401; Sales Employee, Marketing Employee (Reports tick only) and a Sales Head without the tick 403; the Company Admin, Sales Head and Marketing Head 200; another company's head sees only theirs; the grant gives a Sales Head the tick, not an employee; the old report 404
  - **the funnel:** 10 → 9 → 7 → 5 → 3; lost 4, open 3; Billed ₹3,54,000 on 2 orders (not the Kachha, the placeholder or the 31 Oct lead's bill); Collected ₹3,16,000 (not the pending); still to collect ₹68,000
  - **KPIs:** 90 / 70 / 71.4 / 60 / 30 / 42.9; days to win 10; response median 78 min, 3 of 4
  - **lost reasons:** 4 × 25%, the old-style "Junk Enquiry" read from the status
  - **all six breakdowns** row by row, as hand-worked; capacity order; UP 40% and its top reason; response per person
  - **filters:** "indiamart" = both spellings; product group, state spelling, owner, industry "Not given", leave out old-system leads; UP cities ("lucknow " = Lucknow); the filter choices
  - **duplicates:** 1 + 1 = 20%; IndiaMART 33.3%; the other company's same number not counted
  - **settings:** found by name; refusals; the Sales Head can't change them; a custom group and quotation stage are used, then back to the defaults
  - **bad requests:** more than 12 months, "all time", a bad salesperson id, cities without a state
- **`f47-funneldash` 24/24** (part B), dates placed relative to today:
  - today's 7 tiles
  - this month vs the same days of last month: 7 vs 2; qualified 42.9% vs 100%, −57.1 pts
  - quotations, orders (not the cancelled one)
  - **Billed ₹1,00,000** = ₹1,18,000 Pakka − ₹18,000 return, not the Kachha; **equal to the Company Admin dashboard's**
  - collected, lost by reason
  - the team rows and their order
  - the chart
  - the slice 1 team panel unchanged
  - no quotation amount, no Pakka + Kachha sum anywhere
- **Speed on test-1** (this financial year, 9,185 leads, through HTTP): report 1.2–1.4 s, duplicates 2.0 s, dashboard 0.76 s; "this month" 0.4 s (warm; the first call after a restart about 2.5 s). Inside the server the report is about 1.15 s, most of it the one lead query (0.87 s)
- **Regression:** f47-leads 52, hrperms 36, customroles 48, cadash1 19, cadash2 23, moneyrule 16: all pass. Not re-run (nothing they cover changed): the older KRA / task / delivery suites

## Before deploying
- **Backend and frontend together** (the new menu items call the new routes; the Marketing Reports page no longer calls the removed route).
- **On start:** the server gives the Sales Head / Marketing Head the tick (once) and builds the three indexes. No data change otherwise.
- **Backups** of every file changed: `D:\cs\db-backups\f47-slice2-2026-12-09\`.

## Changed during the browser test (9 Dec 2026)
- **Percentages under 1% keep two decimals** (3 of 9,185 = 0.03%, not "0%"): `services/salesFunnel/clean.js` (`pct`) and the funnel bars in `pages/sales/SalesFunnel.jsx`.
- **The breakdown's Lost column** reads "7,998 lost · top: Junk Enquiry (2,4xx)" (before: "7998 · Junk Enquiry", which looked like 7,998 junk enquiries).
