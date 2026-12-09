# Plan: Feature 47 slice 4 — bells, budget approval, targets

## Context
The client's deck (slides 14, 16, 18, 21) wants the marketing side controlled: alerts when money or leads go wrong, budgets approved, agency work tracked, and the month measured against targets.
- **Logic note:** `server/docs/client-features-2026-12/47-marketing-slice4-control-logic.md`, decided 9 Dec, A–H as recommended.
- **Agency work = KRA tasks** (decision C): nothing is built for it.
- **Build in two parts** (decision H): (a) bells + budget approval; (b) targets.
- **Backups first:** `D:\cs\db-backups\f47-slice4-2026-12-09\`.

## Part A — bells and budget approval

### Data
- **`models/Campaign.js`:**
  - `budgetRequest: { amount, status ('pending'), requestedBy, requestedByName, requestedAt }`
  - `budgetHistory: [{ amount, from, status ('approved' | 'rejected' | 'withdrawn' | 'replaced'), reason, requestedByName, requestedAt, decidedByName, decidedAt }]`
  - `alerts: { budgetMonths: [String 'YYYY-MM'], noLeadsFor: Date, cplMonth: String }`
- **`models/Lead.js`:** the campaign index becomes `{companyId, campaignId, createdAt: -1}`, for the latest lead per campaign.
- **Settings:** `AdminSettings.leadDiscipline` + `campaignNoLeadDays` (7), `cplJumpPct` (50), `cplJumpMinLeads` (5).
  - `DEFAULT_DISCIPLINE` in `services/leads/leadDiscipline.js`
  - `saveLeadDiscipline` (optional fields: 1–90, 10–500, 1–1000)
  - `LeadDisciplineSettings` card in `components/leads/leadDiscipline.jsx`

### `services/campaigns/alerts.js` (new)
- **`marketingHeads(C)`:** active Marketing Heads, else the Company Admin. `companyAdmins(C)`.
- **`bell`:** the same shape as in `services/leads/leadReminders.js` (`notificationService.createNotification`, type 'campaign').
- **`checkBudgetBell(campaignId, dates)`:**
  - for each India month of the saved expense dates, up to this month
  - month spend ≥ the approved `monthlyBudget` (> 0) and the month is not in `alerts.budgetMonths` → bell the Marketing Heads + Company Admins
  - then `$addToSet` the month
  - called after spend is saved in `routes/campaign.routes.js` (`/:id/spend`) and in `controllers/marketingExpenseController.js` (create / update with a campaign)
- **`runCampaignMorning({ companyId, now, send })`**, called from `runLeadMorning`'s per-company loop after its working-day check (`services/leads/leadReminders.js`), so it only runs on working days:
  - **No leads:**
    - live campaigns: not paused, `startDate ≤ now − N days`, no end or end ≥ now
    - per campaign (a handful), `Lead.findOne({companyId, campaignId}).sort({createdAt: -1})`
    - `last = max(latest lead, startDate)`; if `now − last ≥ N days` and `alerts.noLeadsFor ≠ last` → bell the Marketing Heads, set `noLeadsFor = last`
  - **CPL jump:**
    - when `alerts.cplMonth ≠ lastMonth`: two grouped queries over the 4 months before this one, spend per campaign per month (`MarketingExpense`) and leads per campaign per month (`Lead`)
    - CPL per month where there is spend and leads
    - **average** of the CPLs among the 3 months before last month (at least one)
    - if last month's leads ≥ the minimum and CPL ≥ avg × (1 + pct ÷ 100) → bell the Marketing Heads + Company Admins
    - set `cplMonth = lastMonth` (checked once a month)

### Budget approval (`routes/campaign.routes.js`)
- **On create / edit**, when the person is not the Company Admin (or Super Admin) and the budget differs from the approved one:
  - `monthlyBudget` stays (0 on a new campaign)
  - a waiting `budgetRequest` is set (one already waiting is replaced → history 'replaced')
  - a bell to the Company Admins
- **The Company Admin's own budget change** applies at once; a waiting request becomes 'replaced'.
- **New routes:**
  - `POST /:id/budget/approve` (Company Admin): `monthlyBudget = amount`, history, bell to the requester
  - `POST /:id/budget/reject { reason }` (Company Admin, reason required)
  - `POST /:id/budget/withdraw` (the requester, or a person with Campaigns edit)
- **`statusOf` + the list** return `budgetRequest` and `budgetHistory`.
- **`services/companyDashboard/waiting.js`:** a new queue `campaignBudgets` = `countOldest(Campaign, {companyId, 'budgetRequest.status': 'pending'}, 'budgetRequest.requestedAt')`.
- **Client `pages/hrms/CompanyAdmin/CompanyAdminDashboard.tsx`:** its label, ⓘ and link `/hrms/CompanyAdmin/campaigns`.
- **Client `pages/marketing/Campaigns.jsx`:**
  - a "₹30,000 waiting" chip on the budget
  - Approve / Reject (with reason) for the Company Admin; Withdraw for the requester
  - budget history in the edit dialog
  - the form says a Marketing Head's budget change waits for the Company Admin

## Part B — targets

### Data and routes
- **`models/SalesTarget.js`** (new):
  - `companyId`, `month` ('YYYY-MM')
  - `company: { leads, qualified, ordersWon, billed, collected }` (null = not set)
  - `people: [{ person, name, ordersWon, billed }]`
  - `updatedBy` / `At`
  - unique `{companyId, month}`
- **`routes/salesFunnel.routes.js`** (`salesFunnelAccess` already applied):
  - `GET /targets?month=`
  - `PUT /targets/company { month, figures }`: Company Admin only; numbers ≥ 0 or null
  - `PUT /targets/people { month, people }`: Sales Head or Company Admin; people must be the company's
  - `POST /targets/copy { month }`: last month into this one; the Company Admin copies both, the Sales Head the people part

### On the dashboard (`services/salesFunnel/dashboard.js`)
- Load this month's target.
- **For each of new leads, qualified (count), orders won, billed, collected:** `{ target, pct, pace, ahead }`
  - `pace = target × (day of month ÷ days in month)`
  - `ahead = achieved ≥ pace`
  - qualified achieved = `funnelCur.funnel.qualified`
- **Per salesperson:** orders won (already in the team rows) and **billed this month** = Pakka bills dated this month (`PAKKA_REAL`) on orders made from their leads (Sale → order → lead owner; bounded by the month); target figures added to the team rows.

### Client
- **`components/salesFunnel/FunnelDashboard.jsx`:**
  - tiles show "x% of target · ahead / behind" when set
  - Team table: "Orders / target", "Billed / target"
  - a **Targets** button (Company Admin, Sales Head) opens a dialog: the 5 company figures (Company Admin), the people's orders / billed (Sales Head, Company Admin), "Copy last month"

## Verification
- **Suite `f47-control`** (scratchpad kit, through the real routes and the morning run with `send: false`, made-up companies):
  - **budget bell:** at 75% none; at 100% one (to the Marketing Head + Company Admin); 105% no second; next month again; a spread over future months doesn't bell for future months
  - **no leads:** a 7-day gap → bell once; next day none; a new lead then 7 quiet days → bell again; paused / not yet 7 days old → none
  - **CPL jump:** Aug–Nov ₹500 / ₹400 / ₹400 / ₹833 (12 leads) → bell; with 4 November leads → none; +40% → none; checked once a month
  - **approval:**
    - a Marketing Head's change waits (budget used still against the old figure); the Company Admin approves → applies (70%); reject needs a reason; withdraw
    - the Company Admin's own change at once; a new campaign's budget waits
    - the dashboard's `campaignBudgets` count; bells
  - **targets:**
    - the note's table (52% ahead, 45% behind, 33.3%, 35.4%, 39.5%) with a fixed `now` of the 15th
    - per-salesperson rows; copy last month
    - who may set what (Sales Employee 403, Sales Head can't set company figures)
- **Regression:** `f47-campaigns` (campaign routes changed), `f47-funneldash` (the dashboard grew), `f47-leads` (the morning run, settings), `cadash1` / `cadash2` (the waiting queues), `hrperms`.
- **ESM check;** batched server edits; wait for 401 before suites.
- **Docs:**
  - the plan → `47-marketing-slice4-plan.md`
  - `47-marketing-slice4-changes.md`
  - `47-marketing-slice4-test-roadmap.md`
  - README, daily report, memory
