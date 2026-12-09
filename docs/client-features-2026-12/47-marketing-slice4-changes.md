# Feature 47, slice 4: bells, budget approval, targets: what was built (9 December 2026)

*Logic: [47-marketing-slice4-control-logic.md](47-marketing-slice4-control-logic.md) (decided A–H as recommended). Plan: [47-marketing-slice4-plan.md](47-marketing-slice4-plan.md). Both parts built the same day. The agency's work goes through KRA tasks (decision C): nothing was built for it.*

## What people see now
**Bells** (in the bell, type Marketing):
- **"Campaign budget used up":**
  - **who:** the Marketing Head and the Company Admin
  - **when:** the moment saved spend brings a month to 100% of the approved budget, from the Campaigns page or from Marketing Expenses
  - **how often:** once per campaign per month; months ahead of today are not checked
- **"Campaign with no new leads":**
  - **who:** the Marketing Head (the Company Admin when there is none)
  - **when:** the 9:32 working-day run, when a running campaign has had no new lead for 7 days
  - **how often:** once, and again only after a lead has come in and 7 more quiet days have passed
- **"Campaign cost per lead jumped":**
  - **who:** the Marketing Head and the Company Admin
  - **when:** the first working-day morning of a month, when last month's cost per lead is 50%+ above the average of the 3 months before, with at least 5 leads
  - **how often:** once a month

**Budget approval:**
- **A Marketing Head's new or changed monthly budget waits** for the Company Admin. Meanwhile the approved one applies, and the Campaigns page shows "₹30,000 waiting".
- **The Company Admin** gets a bell and a new **"Campaign budgets"** card under "Waiting for you" on their dashboard. On the Campaigns page they **Approve** or **Reject** (a reason is required); the Marketing Head is told either way.
- **The Marketing Head can Withdraw** a waiting change.
- **The Company Admin's own changes apply at once;** one that was waiting becomes "replaced".
- **Budget history** shows in the campaign's edit dialog.

**Targets** (the Sales Funnel → Dashboard → "Targets" button, for the Company Admin and the Sales Head):
- **The Company Admin sets** the month's new leads, qualified, orders won, Billed (Pakka) and Collected.
- **The Sales Head (or the Company Admin) sets** each salesperson's orders won and billed.
- **"Copy last month's targets":** the Sales Head copies the salespeople's part; the Company Admin copies both.
- **This month's tiles** show "52% of 100 · ahead / behind", where ahead / behind = achieved against target × days passed ÷ days in the month.
- **The Team table** gets "Billed (month)", and "/ target" next to orders and billed.

**Settings** (Company Admin → Lead & Quotation Settings → the rules card → "Campaign bells"): no-lead days (7), CPL jump % (50), minimum leads (5).

## Server
| What | Where |
|---|---|
| **The bells:** `checkBudgetBell` (on saved spend), `runCampaignMorning` (no leads, CPL jump), recipients, `bellTo` | `services/campaigns/alerts.js` (new) |
| **The morning run** calls the campaign bells per company, on working days | `services/leads/leadReminders.js` |
| **Spend saved → budget check** | `routes/campaign.routes.js` (`/:id/spend`), `controllers/marketingExpenseController.js` (create, edit) |
| **Budget approval:** waiting request on create / edit by anyone but the Company Admin; `/:id/budget/approve`, `/reject`, `/withdraw`; history; bells | `routes/campaign.routes.js`, `models/Campaign.js` (`budgetRequest`, `budgetHistory`, `alerts`) |
| **The Company Admin's "Waiting for you":** `campaignBudgets` | `services/companyDashboard/waiting.js` |
| **Targets:** one document per company per month | `models/SalesTarget.js` (new) |
| **Target routes:** `GET /targets`, `PUT /targets/company` (Company Admin), `PUT /targets/people` (Sales Head / Company Admin, the company's people only), `POST /targets/copy` | `routes/salesFunnel.routes.js` |
| **The dashboard against targets** (`againstTarget`: target, achieved, %, pace, ahead) and each owner's billed this month (Pakka bills dated in the month on their leads' orders) | `services/salesFunnel/dashboard.js` |
| **Settings** `campaignNoLeadDays`, `cplJumpPct`, `cplJumpMinLeads` | `models/AdminSettings.js`, `services/leads/leadDiscipline.js`, `controllers/leadController.js` |
| **Index:** leads by company + campaign + date (the latest lead per campaign) | `models/Lead.js` |

## Client
| What | Where |
|---|---|
| Budget waiting chip, Approve / Reject / Withdraw, history, the form's note | `pages/marketing/Campaigns.jsx` |
| The "Campaign budgets" card | `pages/hrms/CompanyAdmin/CompanyAdminDashboard.tsx` |
| Targets on the tiles, the Team columns, the Targets dialog | `components/salesFunnel/FunnelDashboard.jsx` |
| The three bell settings | `components/leads/leadDiscipline.jsx` |

## Differences from the logic note
- **A person's "billed this month"** (Team table) is Pakka bills dated in the month on their leads' orders, **before returns**; the company's Billed tile stays the Company Admin dashboard's (Pakka − returns).
- **The CPL jump** compares with the months among the three before that had both spend and leads (at least one), not strictly all three.
- **Found while testing:** the notification "type" list didn't have a campaign type, so the first version's bells were never saved (only logged). They now use the existing type **Marketing**.

## Tests
- **`f47-control` 48/48** (through the real routes; the morning bells through the service with fixed dates):
  - **approval:**
    - a Marketing Head's new campaign: ₹0 + ₹20,000 waiting; the Company Admin's bell; "Waiting for you" = 1
    - the Sales Head / Marketing Head can't approve
    - approved (history, bell)
    - the raise to ₹30,000 waits with budget used still 105% of ₹20,000; approved → 70%
    - reject needs a reason, the reason in the bell; withdraw
    - the Company Admin's own change at once, the waiting one "replaced"
  - **budget bell:**
    - 75% none; 100% one each to the Marketing Head and Company Admin; 105% no second
    - last month rings once too
    - a fee spread ahead only checks this month
    - spend from Marketing Expenses rings
  - **no leads:** 6 days nothing; 7 days the Marketing Head's bell; no repeat; paused / too new none; a new lead then 6 days nothing, 7 days a new bell
  - **CPL jump:** ₹833 vs ₹433 = +92% with 12 leads → bell; +43% none; 4 leads none; once a month
  - **targets:**
    - who sets what; another company's person 400; bad month / negative 400
    - on "15 Nov": 52% ahead, 45% behind, 33.3% behind, 35.4% behind, 39.5% behind; Asha 1 of 2 orders, ₹1,18,000 of ₹2,00,000; Ravi ₹2,36,000 with no target
    - copy (the Sales Head: people only; the Company Admin: both; nothing to copy: 400); reading back
- **Regression:**
  - f47-campaigns 62 (one step added: the Company Admin approves C2's budget, as slice 4 now requires)
  - cadash1 19 (now 9 queues; originals kept as `*.pre-f47s4.bak`)
  - cadash2 23, f47-funneldash 24, f47-leads 52, hrperms 36: all pass

## Before deploying
- **Backend and frontend together.** No data change; the new index builds on start.
- **Backups:** `D:\cs\db-backups\f47-slice4-2026-12-09\`.
