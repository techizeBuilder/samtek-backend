# Feature 44: The Production Dashboard: what was built (5 December 2026)

*Logic: [44-production-dashboard-logic.md](44-production-dashboard-logic.md) (decided A–L as recommended). Plan: [44-production-dashboard-plan.md](44-production-dashboard-plan.md). Both slices built the same day.*

## What a Production user sees now
`/production/dashboard`, the first item of the Production menu. It replaces the old batch-flow page (production groups / batches), which always showed zeros.

1. **Header:** "Welcome, name", the company, Refresh + "updated N min ago", and shortcuts (Orders, Work Planning, Process & QC, Manpower), only those the person can open.
2. **My work today** (only when the person is on a step's crew): order, step, Running / Planned / Ready / Waiting (with the reason), planned hours, hours so far (red when over).
3. **Needs your action:** a banner ("N things need you" / "All clear") and five cards, each with its count and **oldest** age (red after 3 days):

   | Card | Counts | Opens (if the person has the switch) |
   |---|---|---|
   | New orders to start | open orders with no step started on any unit | Orders |
   | Sent back by QC | steps QC rejected, open again to fix and resubmit | Process & QC |
   | Material arrived | material lines Store sent, not yet marked received (count only: no date is stored) | Process & QC |
   | Ready to start | Work Planning's "Ready" | Work Planning |
   | Flags with the Company Admin | your flagged steps still undecided (shown, not counted in the banner) | Process & QC |

4. **Today on the floor** (Work Planning's own numbers): people present / working / free / not in; steps running, planned, ready, waiting; finished today; **why work is waiting**, by reason.
5. **This month** (or Last month / Last 3 months / This year), each against the period before:
   - Orders completed (by kind, with units)
   - On time (share completed on or before their delivery date; change in points)
   - Step timing (Early / On time / Late, the performance score's rule)
   - QC rejections
   - Production expenses (₹; opens Expenses)
   - Top 3 teams
   - **Chart:** orders completed per month, last 6 months, stacked by kind
6. **Needs attention** (5 rows + "N more"): late orders, due in the next 7 days, waiting longest, running over time, at the vendor longest.

Every figure has an **ⓘ** (English / Hinglish). Every number is the person's own company. **No sales or customer money** on it (decision E).

## Server
| What | Where |
|---|---|
| **The order now records when it was completed** (decision G): a save hook sets `completedAt` when the status becomes Completed and clears it when QC reopens the order. Covers all 11 completion paths (all load, change and save). New index `(company, completedAt)` | `models/ProductionOrder.js` |
| **One-time fill for dev:** 7 completed orders got a date (none of their steps had one, so the order's last update). Production has no production orders | `scripts/backfillProductionOrderCompletedAt.mjs`; backup + undo `D:\cs\db-backups\dev-f44-completedAt-2026-12-05\` |
| Work Planning's board rows (ready / waiting) carry **`since`**: when the step before finished, else when the order came in. Work Planning ignores it | `services/planning/boardService.js` |
| **The dashboard:** one request; the board, the open orders and the people strip are read once and shared | `routes/productionDashboard.routes.js` → `GET /api/production-dashboard?period=` |
| | `services/productionDashboard/`: `openWork.js`, `action.js`, `today.js`, `mine.js`, `month.js` (reuses the Company Admin's period ranges), `attention.js` |
| **Who may open it:** the Production access rule from security P3 (the Production module with a View tick, a Unit Head with Production, Super Admin), now shared | `middleware/permissions.js` (`productionAccess`, `hasProductionAccess`) |
| **Removed (decision J):** `GET /api/production/dashboard` and `/ungrouped-items`, and the whole old batch-flow controller (nothing else used it) | `routes/productionRoutes.js`; `controllers/productionController.js` deleted (copy kept: `D:\cs\db-backups\f44-removed-code-2026-12-05\`) |

## Client
| What | Where |
|---|---|
| **The page, rewritten** | `pages/production/ProductionDashboard.jsx` (old one kept in the scratchpad: `ProductionDashboard.before-f44.jsx`) |
| **The shared dashboard kit:** the ⓘ (one remembered language, carrying over the Company Admin's earlier choice), action card, tile, ▲/▼, banner, period choice | `components/dashboard/DashboardKit.jsx` (new) |
| The Company Admin's dashboard now uses the kit; its texts and look are unchanged | `pages/hrms/CompanyAdmin/CompanyAdminDashboard.tsx` |

## Tests
- **`proddash1` 27/27** (slice 1, through the real route):
  - who may open it: no login 401; QC, Sales, the Company Admin and a Production user with no View tick 403; the Production Head and a Production Employee 200; the two old addresses 404
  - each card hand-worked: 1 new order (oldest 5 days), 1 sent back (oldest = the **latest** rejection, 3 days), 2 material lines, 1 flag (shown, not in the banner), Ready = the board's; another company's records counted nowhere
  - Today = Work Planning's board and people strip for the same data
  - My work: the employee's one running step; the Head (no crew) none
  - the completion hook: set on Completed, cleared on reopen, left alone otherwise
- **`proddash2` 19/19** (slice 2, hand-worked):
  - completed 2 (1 machine, 1 child part, 3 units), was 1 → ▲ 100%; on time 1 of 2 = **50%**, before 100% → −50 pts
  - step timing **1 / 1 / 1** of 3 (a rework round, an untimed step, last month's and another company's ignored)
  - QC rejections 2, was 1; expenses **₹2,000**, was ₹500 → ▲ 300% (the other company's ₹99,999 not counted)
  - the chart: 6 months, this month 1 machine + 1 child part, last month 1 sub child part; "Last month" period: 1 completed, 100% on time, ₹500
  - late 6 → 5 shown, oldest first (6, 5, 4, 3, 2 days); due soon today then in 3 days; at the vendor 1 (Painting, 4 days); waiting longest and over time = the board's
  - **Not shown by data:** a step actually over its planned hours (0 in the test); the list reads the board's own over-plan flag, which Work Planning's tests cover
- Cleanup 0 left in both. ESM check on every changed server file; esbuild on the three client files.
- **Regression, all green:** planboard 30 (the board's `since`), slice3 28, slice4-cost 30, jobwork-qc 23, alllost 50 (every order save goes through the new hook). Not run: cadash1 / cadash2 (their server code is unchanged; the Company Admin page change is client-only, checked in the browser test step 9).

## Decision L: the old Rework / Repair flow removed (5 Dec, the same day)
**Checked first:** could a QC rejection still create a separate "QC rejected" order (the old flow)? **Yes, one way.**
- A job Production built and QC decides **whole-job** (a Machine order on the legacy fixed steps, i.e. its BOM has no Process Definition; or a stock / re-made order) with **2 or more pieces**: the QC screen showed a **Reject Quantity** box, and a part-reject (say 1 of 3) created a separate order waiting for a Rework / Repair decision that no screen offered. Nothing could act on it.
- Per-unit jobs (Child Part, a Machine from a Process Definition) and per-step jobs (Sub Child Part batches) were already decided in their own panels and never reached it.

**What changed:**
| What | Where |
|---|---|
| **A built job is rejected whole.** The server refuses a part-reject of it (400: "A built job is rejected whole: all N go back to Production, who fix them on the same order and send them back to QC"). A whole reject already reopens the **same** order's last step on every unit (since 2 Sep); it doesn't record which unit failed, so a part-reject couldn't reopen the right one. Purchase, Store and job-work part-rejects are unchanged | `controllers/qcController.js` (`decideJob`) |
| The QC screen no longer shows the Reject Quantity box for a built job; on Fail it says "All N go back to Production. Production fixes it on the same order and sends it back to QC." | client `pages/quality-control/QCInspection.jsx` |
| The function that made the separate "QC rejected" order is deleted (`createRejectedProductionOrder`), with its now-unused import | `controllers/qcController.js` |
| **Removed:** Repair Production (menu item, page, its 3 addresses `/repair-jobs`, `/orders/:id/repair/start`, `/repair/complete`) and the Rework / Repair decision (`/orders/:id/decide-rework`, `/decide-repair`, their handlers, the unused buttons in `ProductionContext`). `/production/repair` now opens the Dashboard | `routes/productionMfgRoutes.js`, `controllers/productionMfgController.js`; client `config/moduleRoutes.js`, `components/production/ProductionModule.jsx`, `contexts/ProductionContext.jsx`, `pages/production/RepairProduction.jsx` (deleted) |
| The **"Repair Production" switch** is gone from the role editor and the profile's list, and no longer counts as Production access | client `lib/roleModulesConfig.js`, `pages/hrms/Profile.tsx`; server `middleware/permissions.js` |

**Copies of everything removed:** `D:\cs\db-backups\f44-removed-code-2026-12-05\` (qcController, productionMfgController and productionMfgRoutes as they were before; RepairProduction.jsx). The order fields `reworkDecision` / `repair` stay in the model (old data only; dev and production have 0 such orders).

**Tests:** suite **`decisionL` 14/14**, cleanup 0, through the real routes:
- a part-reject (1 of 3) of a legacy machine job → 400 with the message; the job unchanged; no separate order
- the whole reject → 200; Final Testing In Progress again on all 3 units, with a rework entry carrying QC's reason; no separate order
- the 5 removed addresses → 404
- a user whose only Production tick is the old Repair switch → the Dashboard refuses (403)
- `proddash1` re-run 27/27 (the access list changed)
- **Regression (the QC decision code is shared):** chk 15, rb2 21, jobwork-qc 23, scrap-replacement 7, alllost 50 all green. **`rb` 14/18 and `s2` 5/9: the same known old failures** (Purchase rejects written before the 30 Oct reject-lines rule; logged since Nov in `qc-store-purchase-final-checklist-2026-11.md` and the daily reports). Their built-job checks pass; my change doesn't touch the Purchase path.
