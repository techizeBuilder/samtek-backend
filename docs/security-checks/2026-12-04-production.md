# Security check row 8: Production (4 December 2026)

*The full way, like rows 4–7. **Findings first; nothing is fixed until the user says.***

## What was checked
- **The menu** (client `config/moduleRoutes.js`): Dashboard, Orders, Repair Production, Work Planning, Process & QC, Manpower, Expenses. Task Management, My Task and Training were covered on rows 2–5. Production Sheet and Reports are hidden in the menu but their pages still open by URL (`ProductionModule.jsx`), so they were checked too.
- **Their server addresses: 93 routes in 2 route files:** `productionMfgRoutes` (81, `/api/production-mfg`) and `productionRoutes` (12, `/api/production`). The other addresses the pages call belong to rows already done or still to come: `/api/outsource-work` (row 7), `/api/dispatch-trips` (row 10), `/api/rd/machine-bom` (row 13), `/api/inventory`, `/api/items` (row 11).
- **Part A, probe `sec-prod-probe`:** every route × 9 callers, none skipped.
  - **The callers:**
    - no login
    - the Production Head (test-1's real switches, **reads only**)
    - a Production Employee (test-1's real switches: Orders view + add, Manpower view + add, Expenses view + add …)
    - a view-only Production employee
    - a QC Employee, a Store Employee, HR, a Sales Employee, the Company Admin
  - The others sent writes with `{}` and ids that don't exist.
- **Part B, `sec-prod-partB`:** two made-up companies. Company Y has a production order, a team, a production expense, an old-flow production batch and a Production person. X's Production Head (and X's Sales Employee, for the routes with no switch) tried Y's records. **Every write was checked in the database.**
- **Afterwards:** Part A made no records. Part B made 13, all removed. No test users were left.

## What held
- **No login is refused on all 93 routes.**
- **The switches hold:** the view-only employee and the Production Employee (no edit tick) couldn't write anything; QC, Store, HR, Sales and the Company Admin are refused on every `/api/production-mfg` route.
- **By id across companies (Part B 33 of 37 held):**
  - Y's production order: every read (BOM / design status, unit cost, material lists, crew, flag, parts QC) and every write tried (notes, start, approve, planned hours, flag, verify BOM, material demand) → 404. Y's order was unchanged in the database.
  - Y's team: edit / retire → 404; its history is empty; a new X team holding Y's person → refused.
  - Y's production expense: edit / delete → 404; X's list doesn't show it.
  - Y's person: skills, incentive request, conduct note, warnings, score → refused; the people picker doesn't find them.
- **No 500s on the probe.**
- **Self-certifying a step** (`approve-qc` / `reject-qc` on Production's "orders edit" switch) is by design: a step R&D flagged as a QC checkpoint is refused there and goes to QC's own review.
- **`?companyId[$ne]=…` in a query is plain text,** not a database condition (Express 5's simple query parser).

## Findings (open, waiting for the user)
| # | How serious | What |
|---|---|---|
| P1 | **Medium** | **Old-flow production reports read any company's records.** `GET /api/production/reports` takes `companyId` from the address (`companyId || the user's company`, `productionController.js` `getAllProductionReports`). Part B: X's Production Head **and X's Sales Employee** passed `?companyId=Y` and got Y's production batch. There's no switch on the route either (P3). **How much it matters:** this is the old batch flow (ProductionBatch); dev has **no** batches at all, so today it probably shows nothing. Production was not looked at. |
| P2 | **Medium** | **Another company's material-list PDF by id.** `GET /api/production-mfg/production-orders/:id/pdf` (`downloadMaterialListPDF`) finds the order by id alone. Part B: X's Production Head downloaded Y's order PDF (200, a real PDF). Every other order route checks the company. (Not security: the PDF header always says "SAMTEK MACHINERY", whichever company it's for.) |
| P3 | **Medium–Low** | **The old `/api/production` routes have no switch, only the login:** Dashboard, Reports, Ungrouped Items, Production Shift (list and by group) and **`PUT /ungrouped-items/production`** (writes). The code comment says it was left open on purpose because there was no switch for it; test-1's Production users do have `productionDashboard`, `productionReports` and `productionSheet` switches now.<br>• Part A: **QC, Store, HR and Sales** read all four.<br>• Part B: **X's Sales Employee created an old-flow production batch** in its own company (HTTP 200). |
| P4 | Low | `GET /api/production/reports?companyId=<not an id>` answers **500** instead of 400. Goes away with P1. |

**Notes (not findings, for the user):**
- **The Company Admin is refused 87 of the 93 Production routes** (only the four open old routes, one 400, one 404 answered). If the Company Admin is meant to look at Production's pages, that's a feature question.
- **On test-1 a Production Employee has Orders view + add, no edit,** so they can't start or complete a step (those need edit). A permission setting, not security.
- `approve-qc` saves `qcBy` as typed text (a name from the screen), not the logged-in person.

## Proposed fixes (when the user says)
- **P1:** the reports use the caller's company only; ignore `companyId` from the address.
- **P2:** find the order within the caller's company (404 otherwise), like the other 80 routes. Optionally put the company's own name on the PDF.
- **P3:** put Production's own switches on the old routes: Dashboard and Ungrouped Items → `productionDashboard` view (or any Production switch, since the Dashboard menu item has no feature); Reports → `productionReports` view; Production Shift list / by group → `productionSheet` view, its write → `productionSheet` edit. Or, if the old batch screens (Reports, Production Sheet) are not used any more, remove those routes and pages. **A question for the user.**
- **P4:** 400 with the reason (gone with P1).

## Kit
Scratchpad `kit/`: `sec-prod-probe.mjs` (`--list` prints the routes and calls nothing), `sec-prod-partB.mjs`, `_prodroles.mjs`, `sec-prod-b1b.mjs` (the reports query check), `sec-prod-left.mjs` (looks for left-over test users). Results: `sec-prod.json`, `sec-prod-partB.json`.

## Fixed
| # | Fix | Files |
|---|---|---|
| P1 + P4 (4 Dec, the user: "ok p1") | **The old production reports always use the caller's own company.** A `companyId` in the address is ignored (no screen sent one: the Reports page sends only page, limit, dates and status). A login with no company gets 400 "This login has no company." A bad `companyId` no longer answers 500 (it's ignored). | `controllers/productionController.js` (`getAllProductionReports`) |

**Tests:** suite `sec-prod-p1` **10/10**, cleanup 0 left. Checks:
- X's Production Head and X's Sales Employee asking `?companyId=Y` → only X's batch
- `?companyId=not-an-id` → 200, own batch (P4)
- `?companyId[$ne]=…` → own company only
- no company on the login → 400
- **The controls:** X without `companyId` sees its own batch; Y sees its own, not X's; the page's date / status filters still work

No regression run: only this one function changed, and no other suite reads it.

**P2 FIXED 4 Dec** (the user: "p2"): `downloadMaterialListPDF` finds the order within the caller's company (404 otherwise; a bad id → 404, not 500). **No screen calls this route** (it's unused), so nothing in the browser changes. File `controllers/productionMfgController.js`. Suite `sec-prod-p2` **6/6**, cleanup 0: another company's PDF → 404 both ways; each company still downloads its own (a real PDF); bad / unknown id → 404. No regression run (one function, nothing else calls it).

**P3 FIXED 4 Dec** (the user: "check if they are being used, I'll go with whatever you choose"). **What was in use:**

| Old address | Used by | Done |
|---|---|---|
| `GET /dashboard`, `GET /ungrouped-items` | the live **Dashboard** page (the Production menu's first item) | **Kept; now need Production access:** the Production module with at least one View tick (the menu's own rule for its Dashboard item, which has no feature), or a Unit Head with Production, or Super Admin. QC, Store, HR, Sales and the Company Admin → 403. |
| `GET /reports` | the old Reports page: in no menu (commented out), only by typing the address | **Removed** |
| `GET /production-shift`, `GET /production-shift/:groupId`, `PUT /ungrouped-items/production` | the old Production Sheet page (same; `:groupId` was called by nothing) | **Removed** (the write let any login create a batch) |

- Dev had **0 production groups and 0 batches**, so nothing is lost.
- **Client:** the Reports and Production Sheet page routes are removed from `ProductionModule.jsx` (Production, Super Admin and Unit Head versions); the two old Production addresses now go to the Dashboard. The unused `ProductionShift` import was removed from `App.jsx`. **The page files are left on disk, unused** (`pages/production/ProductionReports.jsx`, `ProductionShift.jsx`, `ProductionSheet.jsx`, and `hooks/useProductionAPI.js`); they can be deleted later.
- The P1 fix in `getAllProductionReports` stays in the controller, but nothing reaches it now. Suite `sec-prod-p1` is retired: its route is gone.
- Files: `routes/productionRoutes.js`; client `components/production/ProductionModule.jsx`, `App.jsx`.

**Tests:** suite `sec-prod-p3` **35/35**, cleanup 0.
- Dashboard and Ungrouped Items: the Head, the employee, view-only, a Unit Head with Production and Super Admin → 200. A Production user with no View tick, QC, Store, HR, Sales and the Company Admin → 403. No login → 401.
- The 4 removed addresses → 404 (Head and Sales); no batch made.
- Control: Production Expenses still work.
- **Part B re-run: 37/37 held** (B1, B2, B8 now hold).

**ROW 8 CLOSED.**
