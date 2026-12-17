# Feature 59: the Marketing Dashboard, "My work", the Company Admin's Marketing card (changes)
14 Dec 2026. Logic note and decisions A–H: [59-marketing-dashboard-logic.md](59-marketing-dashboard-logic.md). Plan: [59-marketing-dashboard-plan.md](59-marketing-dashboard-plan.md). **The last piece of batch B.**

## What it does
- **The Marketing Dashboard** (Marketing → Dashboard), this month against the same days of last month:
  - **Tiles:** leads and how many are qualified, lead quality, Hot %, spend and budget, cost per lead, cost per qualified lead.
  - **Needs attention,** only what applies: a lead connection that isn't working or is quiet; a campaign over its budget or without new leads; budgets waiting for the Company Admin; last month's cost-per-lead jumps and low lead quality; the team's overdue and blocked tasks.
  - **Leads by source,** and **complaints by machine** (service tickets, last 90 days).
- **"My work":** my tasks that are overdue, due today or in the next 7 days, and the campaigns I own.
- **The Company Admin's "Marketing" card,** for the period picked on their dashboard: spend of budget, qualified leads, orders, Billed, Collected, ROAS.
- **The Marketing Employee** has "Dashboard" in the menu, and it opens after login instead of Marketing Expenses.
- **The old file counts are gone** until the library redesign.

## Who sees what
| Part | Who |
|---|---|
| My work | Marketing Head, Marketing Employee |
| Leads, lead quality, Hot %, leads by source, last month's low quality | With the Sales Funnel tick |
| Spend, budget, cost per lead | With the Sales Funnel or Campaigns tick |
| Campaign lines in Needs attention | With the Campaigns tick |
| Connections, complaints by machine, the team's tasks | The Marketing Head |
| The Marketing card | The Company Admin only |

- **The server decides,** and sends only those parts. Before, anyone logged in could read the dashboard's address; now other roles are refused.
- **Billed, Collected and ROAS are never sent to a Marketing role by this page.** The Sales Funnel and Campaigns pages are unchanged and still show them, as before.

## Rules worth knowing
- **Every figure comes from the Sales Funnel's report,** so it matches that page.
- **Budget** = the approved monthly budgets of the live campaigns; on the card, times the months in the period.
- **The two monthly bells now keep their line** on the campaign / in the settings, and the dashboard shows it until the month ends. It doesn't work them out again.
- **No spend** → cost per lead shows "–", not ₹0.
- **A Marketing Employee's menu has no Sales Funnel or Campaigns item,** even with the tick (as before). The dashboard's links open those pages.

## Files
| What | Where |
|---|---|
| `marketingDashboard`, `marketingCard`, `partsFor`, `mayOpen` | `services/marketing/dashboard.js` (new) |
| `GET /api/marketing/dashboard` | `controllers/marketingController.js`, `routes/marketingRoutes.js` |
| `GET /api/company-dashboard/marketing` | `routes/companyDashboard.routes.js` |
| The bells' lines kept: `alerts.cplJump`, `qualityBellLines` | `services/campaigns/{alerts,qualityBell}.js`, `models/{Campaign,AdminSettings}.js` |
| Index on company + date | `models/ComplaintServiceModel.js` |
| **Client:** the page | `pages/marketing/Dashboard.jsx` (rewritten) |
| **Client:** the card | `pages/hrms/CompanyAdmin/CompanyAdminDashboard.tsx` |
| **Client:** menu, first page, who may open it | `config/moduleRoutes.js`, `components/layout/RoleBasedDashboard.jsx`, `App.jsx` |
| **Client:** no longer loads the old counts | `contexts/MarketingContext.jsx` |

**At the deploy:** nothing to run.

## Tests
- **f59-marketing-dashboard: 30 passed.** The logic note's example by hand, who gets what, no money leak to Marketing, each attention line, My work, the card against the Sales Funnel.
- **Regression:** f47-control 48, f53-audit 20, f58-quality-bell 23, cadash1 19, cadash2 23: all passed.
- **Real leads, test-1:** the same figures as the Sales Funnel page for this month.
- The frontend's full production build works. Not browser-tested yet.
