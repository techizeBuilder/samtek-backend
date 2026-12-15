# Feature 59: the Marketing Dashboard, "My work", the Company Admin's Marketing card (plan)

## Context
- **Where it comes from:** the client's deck, slide 16. The last piece of batch B.
- **The problems today:**
  - The Marketing Dashboard only counts files of the old, empty library, so every figure is 0.
  - Its server address checks only that somebody is logged in.
  - The Marketing Employee has no dashboard, and the Company Admin sees nothing about marketing spend or results.
- **Logic note:** `server/docs/client-features-2026-12/59-marketing-dashboard-logic.md`. **Decided 14 Dec: A–H as recommended.**
- **No Billed, Collected or ROAS for the Marketing roles.** Auto-assign is not touched.

## Files that will change
| File | Change |
|---|---|
| `server/services/marketing/dashboard.js` (new) | Works out the dashboard, My work and the Company Admin's card |
| `server/routes/marketingRoutes.js`, `server/controllers/marketingController.js` | `/api/marketing/dashboard` gives the new data, only to the right people; the old file-count function goes |
| `server/routes/companyDashboard.routes.js` | New address `/marketing` for the Company Admin's card |
| `server/services/campaigns/alerts.js`, `qualityBell.js`, `server/models/Campaign.js`, `AdminSettings.js` | The two monthly bells also keep their line, so the dashboard can show it without working it out again |
| `server/models/ComplaintServiceModel.js` | One index (company + date) for complaints by machine |
| `client/src/pages/marketing/Dashboard.jsx` | Rewritten |
| `client/src/contexts/MarketingContext.jsx` | No longer loads the old dashboard. Sales' Marketing Content page uses this file too, and would otherwise get "access denied" |
| `client/src/pages/hrms/CompanyAdmin/CompanyAdminDashboard.tsx` | The Marketing card |
| `client/src/config/moduleRoutes.js`, `components/layout/RoleBasedDashboard.jsx` | The employee's "Dashboard" menu item and first page after login |

## Backend
1. **`marketingDashboard(user)`** gives only the parts the person may see:

   | Part | Who |
   |---|---|
   | My work | Every Marketing Head and Marketing Employee |
   | Leads, lead quality, Hot %, leads by source | With the Sales Funnel tick |
   | Spend, budget, cost per lead, cost per qualified lead | With the Sales Funnel or Campaigns tick |
   | Campaign lines in Needs attention | With the Campaigns tick |
   | Connections, team tasks, complaints by machine | The Marketing Head |

   - The Company Admin gets everything except My work. Any other role gets 403.
   - **Figures:** `funnelReport` (`services/salesFunnel/funnel.js`) for this month and for the same days of last month (`periodRanges` in `services/companyDashboard/month.js`). So they match the Sales Funnel page. Only the figures above are sent; Billed, Collected and ROAS never leave the server here.
   - **Budget:** the approved monthly budgets of the live campaigns.
2. **Needs attention,** only lines that apply:
   - connections not working or quiet: `healthView` (`services/integrations/integrationHealth.js`), name and since when only, not the technical error
   - campaigns at or over this month's budget; live campaigns with no new lead for the days set in the lead rules; budgets waiting for the Company Admin
   - last month's cost-per-lead jumps and low lead quality: the lines the bells kept
   - the team's overdue and blocked tasks: `listTasks` (`services/kraTasks/kraTaskService.js`), the same numbers as Task Management
3. **My work:** my open tasks by due date (overdue, today, next 7 days; at most 20 shown, with the full count), and the campaigns I own with this month's leads, spend, budget and status.
4. **Complaints by machine:** service tickets of the last 90 days, the top 5.
5. **`marketingCard(companyId, period)`:** spend, budget (for the months the period touches), qualified leads, orders, Billed, Collected, ROAS, from the same report. It has its own address, so the Company Admin's dashboard doesn't get slower.
- **Speed:** two reports, each bounded to a month; everything else is small and indexed.

## Frontend
- **`Dashboard.jsx`:** tiles with ⓘ and ▲ / ▼ from the shared kit (`components/dashboard/DashboardKit.jsx`), Needs attention, Leads by source, Complaints by machine, My work. Lines and tables open their page when the person can open it.
- **Nothing is shown as 0 when it isn't known:** no spend → cost per lead "–"; no budget → "no budget set".
- **Company Admin's card:** one row under the period tiles, following the period picked there; loads by itself; opens the Sales Funnel.

## Verification
- **New suite `f59-marketing-dashboard`** (test kit, made-up companies, removed after), worked out by hand:
  - the logic note's example: budgets 50,000 + 30,000, spend 60,000 → 75%; 200 leads → ₹300; 80 qualified → ₹750; a paused campaign's budget isn't counted
  - **who gets what:** Marketing Head with and without ticks; an employee with none, with Sales Funnel, with Campaigns; the Company Admin; a salesperson and Accounts → 403; another company's data never
  - **no Billed, Collected or ROAS** in what any Marketing role receives
  - each Needs-attention line appears when it should and not otherwise
  - My work: overdue / today / 7 days; only my campaigns
  - the card for the Company Admin equals the Sales Funnel's figures for the same period; others → 403
- **Regression (what this touches):** `f47-control`, `f53-audit`, `f58-quality-bell` (the bells), `cadash1`, `cadash2` (the Company Admin's dashboard).
- **Real data, read-only:** test-1 for this month against the Sales Funnel page's figures.
- **Checks:** syntax check of the backend files; a full production build of the frontend into a temporary folder, because routes and menus change.
- **Your dev server** is running again and restarts by itself when I save the backend files, once. I'll test on it, or on a temporary one (port 5001) if it's off.
- **Browser test steps** for you: the three roles on test-1 and Nexora. There is no Marketing Employee on dev yet; the steps say how to make one.

## Docs and deploy
- `59-marketing-dashboard-{plan,changes,test-roadmap}.md`, the README row, the daily report, memory; batch B marked complete in the deck review.
- **At the deploy:** nothing to run.
