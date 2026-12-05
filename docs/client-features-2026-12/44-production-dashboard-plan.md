# Feature 44: The Production Dashboard (plan, approved 5 Dec 2026)

## Context
`/production/dashboard` (first item of the Production menu) still reads the **old batch flow** (production groups, batches, daily summaries), which nothing uses. It always shows zeros and the misleading "All items are assigned to production groups!". The user asked for a redesign like the Company Admin dashboard (feature 42). Logic doc: `server/docs/client-features-2026-12/44-production-dashboard-logic.md`. **Decided 5 Dec: A–L all as recommended.**

The page answers, in order: **Needs your action → Today on the floor → This month → Needs attention**, plus **My work today** for an employee. Every number is the user's own company, has an ⓘ (English / Hinglish), and "today" numbers come from Work Planning's own code so the two pages never disagree. Money: Production expenses only.

Facts checked (read-only): an order never records its completion date (all 7 completed orders on dev have none) → G. **Production DB has 0 production orders / step runs**, so the date fill is for dev only. QC rejection reopens the same order's step (no Rework / Repair decision in use) → card "Sent back by QC".

## Server

### 1. Completion date on the order (decision G)
- `models/ProductionOrder.js`: a `pre('save')` hook: when `status` changes to **Completed** and `completedAt` is empty → set it now; when it changes **away** from Completed (a QC reopen) → clear it. Every completion (11 places in productionMfg / qc / outsourceWork / subChildPartJobWork controllers) changes a loaded order and saves, so the hook covers them all (no `updateOne` sets an order's status; checked).
- New index `{ company: 1, completedAt: -1 }`.
- `scripts/backfillProductionOrderCompletedAt.mjs` (dev only): completed orders with no date get their **last step's** `completedAt` (main + extra units), else `updatedAt`. Writes a backup (ids + before) for undo to `D:\cs\db-backups\dev-f44-completedAt-<date>\`.

### 2. Work Planning board: a `since` on ready / waiting rows
- `services/planning/boardService.js` `board()`: add `since` = previous step's `completedAt` (same unit), else the order's `createdAt`. Additive; Work Planning ignores it.

### 3. The dashboard service (new `services/productionDashboard/`)
One request runs the parts together; `board()` and `peopleToday()` are called **once** and shared.
- `action.js` → the 5 cards `{ key, count, oldestAt }`:
  - **newOrders**: open orders with status Pending and no step started in any unit; oldest = `createdAt`
  - **sentBack**: steps In Progress with at least one rework entry (QC sent it back; unit QC sets In Progress + pushes a rework, final reject also sets qcStatus Rejected); oldest = latest rework date
  - **materialArrived**: material demand lines **In Transit** (Store sent, Production to receive); no date is stored → count only
  - **ready**: `board.ready`; oldest = `since`
  - **flags**: `StepFlag` Pending for the company; oldest = `createdAt`
- `today.js` → people (`peopleToday` counts), steps (running / planned / ready / waiting / finished today from `board`), waiting by reason (`WAIT_REASONS` labels, biggest first).
- `mine.js` → the caller's open crew entries (`StepCrewEntry` company + person + leftAt null, indexed) matched to board rows: order, step, unit, running / planned / waiting, planned hours.
- `month.js` (slice 2) → reuse `periodRanges` / `PERIODS` from `services/companyDashboard/month.js`; each figure with the period before (`pair`):
  - **completed** orders by kind + units (`completedAt` in range)
  - **onTime** %: completed in range whose India completion date ≤ `deliveryDate`
  - **stepTiming**: `StepRun` (indexed company + completedAt), not rework, planned > 0 → `timingBand` (`services/score/scoreCalc.js`)
  - **qcRejections**: rework entries dated in range, on orders updated since the range start (indexed company + updatedAt)
  - **expenses**: `ProductionExpense` sum in range
  - **topTeams**: `teamScores()` (`services/score/scoreService.js`) top 3
  - **chart**: completed orders per India month, last 6 months, by kind
- `attention.js` (slice 2) → 5 rows + total each: **late** (open, deliveryDate < today, steps done / total), **dueSoon** (next 7 days), **waitingLongest** (`board.waiting` by `since`), **overTime** (`board.running` with `overPlan`, most over first), **atVendor** (open orders' outsource rounds still Sent, oldest `sentAt`).
- One lean query of open orders (projected fields) serves action / attention; no per-row queries.

### 4. Route and old code (decision J)
- New `routes/productionDashboard.routes.js` at `/api/production-dashboard` (`GET /?period=`), guarded by the same **Production access** rule as P3 (move `productionAccess` from `routes/productionRoutes.js` into `middleware/permissions.js` and reuse).
- Remove `GET /api/production/dashboard` and `/ungrouped-items` from `productionRoutes.js`; delete `controllers/productionController.js` if nothing else imports it (only productionRoutes does today; checked at build).

## Client
- **Shared kit** `components/dashboard/DashboardKit.jsx`: `InfoTip` (takes the [English, Hinglish] text; one remembered language key, reading the old Company Admin key as a fallback), `ActionCard`, `Tile`, `Change`, period picker, the bar-chart frame. Moved out of `pages/hrms/CompanyAdmin/CompanyAdminDashboard.tsx`, which then imports them (same look).
- **`pages/production/ProductionDashboard.jsx` rewritten**: header (welcome, company, Refresh + "updated N min ago", shortcuts only for pages the user can open via `usePermissions().hasFeatureAccess('production', …)`), My work today (when the user has crew entries), the 5 action cards (a card links only if the user has that page's switch: Orders → `orders`, Process & QC → `processQc`, Work Planning → `workPlanning`), Today, then (slice 2) This month with the period picker + stacked chart by kind, and Needs attention. Same route; nothing else changes in `ProductionModule.jsx`.

## Build order (decision K)
- **Slice 1:** completion hook + index + dev fill; board `since`; route + action / today / mine; shared kit + CA page switched to it; new page (header, My work, action, today); old routes removed.
- **Slice 2:** month + chart + attention on server and page.
- Docs after each slice: `44-production-dashboard-changes.md`, then `44-production-dashboard-test-roadmap.md`; README row; daily report. Decision L (old Rework / Repair clean-up) is a separate change afterwards.

## Verification
- **Suite `proddash1`** (made-up company, hand-worked, through the real HTTP route): each card's count and oldest (e.g. 2 new orders, 1 step sent back with a rework dated 3 days ago, 2 In Transit lines, 1 pending flag); "Today" equals `board()` / `peopleToday()` for the same data; My work shows only the caller's crew steps; another company's records counted nowhere; QC / Sales / CA refused, Production Employee and Head allowed; completion hook sets and clears `completedAt`.
- **Suite `proddash2`**: 2 orders completed this month (one on its delivery date, one 2 days late) → completed 2, on time **50%**; 3 step runs planned 2 h took 1.5 / 2.1 / 3 → **1 / 1 / 1**; expenses ₹1,200 + ₹800 this month, ₹500 last month → **₹2,000 ▲ 300%**; chart months; each attention list's order and cap of 5.
- **Regression** (shared code touched): the Work Planning board suite (`since` added), order-flow suites for the save hook (slice3, slice4-cost, jobwork-qc, alllost), cadash1 / cadash2 (shared period helpers). ESM check on every changed server file; esbuild on changed client files.
- **Browser test** (the user, test-1): a few fresh orders first; roadmap written after slice 2.
