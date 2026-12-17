# Daily security checks

*Started 25 November 2026, at your manager's request: a little every day, one department at a time.*

## How a department is checked
1. **Its pages.** From the department's menu in the client's `config/moduleRoutes.js`: the page files and which server addresses each page calls.
2. **The guard on each address:**
   - is the login checked?
   - is the role or the permission tick checked, on the route or inside the code?
3. **Live tries through the real server,** on a made-up company, with fake people:
   - **no login, and other roles** (the Company Admin, HR, an employee, another department) → must be refused
   - **another company's records** → must be "not found" or refused
   - **the permission ticks:** someone with only **View** can't add, edit or delete; only **Add** can't edit or delete; and so on
   - **the department's own role** → must work (a control)
4. **The data is checked afterwards,** so a "refused" reply that still changed something is caught.
5. **A log per day:** what was checked, what held, the findings (with how serious they are) and what was fixed.

## Departments (from the client's menus)
| # | Department (menu) | Status |
|---|---|---|
| 1 | Super Admin | **Checked 25 Nov:** guards hold; 5 findings, **all fixed** the same day |
| 2 | Company Admin | **Checked 26 Nov, re-checked the full way (all 289 CA + HR routes) and M1–M6 fixed 27 Nov:** 11 pages read (9 already covered by suites); 1 finding (Operating Units had no company check, **fixed**), 1 low note left
| 3 | HR Admin | **Checked 26 Nov (re-checked with row 2):** 6 findings (leave types and HR policy documents high, HR expenses medium, holidays, documents, dashboard low), **all fixed** the same day at the user's call
| 4 | Manager | **Checked 27–28 Nov (full way: 129 routes × 7 callers + team scope 48/48):** 7 findings (N1 high: any Manager could override anyone's leave balance; N2 /leaves/all company-wide; N4 interview feedback on any candidate; N5 public résumé upload served as a page; N3, N6, N7 low), **all fixed** 28 Nov at the user's call |
| 5 | Employee (self-service) | **Checked 28 Nov (full way: 150 routes × 6 callers + own-records 63 checks):** 7 findings: **E1, E2, E3, E7 fixed 28 Nov** (high: any travel request editable incl. its status; an employee setting their own reporting manager / department / unit; a travel receipt onto anyone's request + unsafe file types + the Upload receipt button never worked); E4 (direct route removed), E5 (400 not 500), E6 (Leave Balance fixed; the rest are pages nothing opens) done 30 Nov. **Closed.** E7 = uploads saved under the uploader's extension + refused uploads left on disk, one shared rule now) |
| 6 | Sales | **Checked 30 Nov (full way: 145 routes × 7 callers + records across 2 companies + own-order approvals):** 11 findings, **all fixed 30 Nov**: S1 webhook key text-only; S2 debug routes removed; S3–S5 by id own company; S4 customer switches; S6 order steps per department; S7 returns; S8 lead payments; S9 Sales Employees own records; S10 400s; S11 Payment Requests page works. Probe re-run: 80/80, no no-login routes, no 500s. **Closed.** Six are high: the website webhook key skipped (no login), debug routes leaking customers (no login), leads / customers / orders by id across companies (read, change, delete), and a Sales Employee approving their own order (shared switch names). |
| 7 | Accounts (and Purchase) | **Checked 3 Dec (full way: 246 routes × 9 callers + records across 2 companies sharing a unit name):** 7 findings. **A2–A7 FIXED 3 Dec** (suite `sec-accounts-fixes` 40/40; regression green); **A1 FIXED 4 Dec** (one set of books per company; suite `sec-a1-books` 32/32, 12 regression suites green; dev backfill done, production had no books). **A8 + A9 FIXED 4 Dec** (A8 lead-payment status across companies; A9 Bank & Cash receipt/payment + salesman settlement never saved on our standalone MongoDB; suite `sec-a1-books` 49/49). **Row 7 CLOSED.** A1 high: the books (accounts, transactions, ledger, Bank & Cash) are kept by unit name, so two companies with the same unit name share them. A2 high: general Expenses open to any login, edited across companies. A3 purchase request status across companies. A4 expense claims by role name (the purchaser reads / pays them). A5 debug routes leak returns. A6 Store can create / pick vendor quotes (leftover permission, not in the flow). A7 500s. |
| 8 | Production | **Checked 4 Dec (full way: 93 routes × 9 callers + records across 2 companies):** 4 findings. **P1 + P4 FIXED 4 Dec** (suite `sec-prod-p1` 10/10); **P2 FIXED 4 Dec** (suite `sec-prod-p2` 6/6); **P3 FIXED 4 Dec** (Dashboard addresses need Production access; old Reports / Production Sheet addresses removed; suite `sec-prod-p3` 35/35; Part B re-run 37/37). **Row 8 CLOSED.** P1 old-flow production reports read any company's records via `?companyId=` (any login); P2 another company's material-list PDF by id; P3 the old `/api/production` routes have no switch (QC / Store / HR / Sales read them; Sales wrote a batch); P4 a 500. Everything else held: the new `/api/production-mfg` routes all check the company and the switches. |
| 9 | Packing | **Checked 7 Dec (full way: 21 routes × 11 callers + records across 2 companies):** 4 findings, **all fixed 7 Dec** (pages kept; suite `sec-pack-fixes` 44/44; probe re-run clean). **Row 9 CLOSED.** K1 medium: a packing sheet could be saved "approved" from the body, skipping Approve (even with Add only). K2 low: a batch id from another company was accepted and its quantity read. K3 low: an empty body made a blank sheet. K4 low: ten 500s. Everything by id across companies held (6/6). The shared Packing + Dispatch Expenses list is intended (one department). |
| 10 | Packing and Dispatch | **Checked 7 Dec (full way: 75 routes × 13 callers + records across 2 companies sharing a unit name):** 6 findings, **all fixed 7 Dec** (9 unused routes removed; DC routes / challan / direct order within the company; DC numbers per company; 400s; suite `sec-disp-fixes` 59/59; probe re-run clean). **Row 10 CLOSED.** D1 high: old dispatch entries read / edited / deleted across companies (unit name only). D2 high: the DC-number routes acted on another company's challan (qty, approve, invoice; a sale booked in X for Y's customer and Y's customer outstanding raised). D3 high: the old "create dispatch order" wrote into another company. D4 medium: challan / direct order accepted another company's customer / item. D5 low: from-packing / check-existing (unused, the first broken). D6 low: sixteen 500s. Held: the switches; the new packaging / dispatch-order / trips flow across companies (20/20); 22 lists. |
| 11 | Store | **Checked 7 Dec (full way: 139 routes × 14 callers + records across 2 companies):** 7 findings, **all fixed 7 Dec** (old import + 3 broken exports removed; items / returns / low stock within the company; Store's ticks on Store's writes; 400s; suite `sec-store-fixes` 72/72; 16 regression suites green). **Row 11 CLOSED.** T1 high: the old Excel item import (not the R&D bulk import) needed only a login and takes the company from the sheet (a Sales Employee imported into another company). T2 high: items by id changed / deleted across companies (stock audit, adjust, edit incl. price, delete, bulk delete; reads for Sales / QC / Production). T3 medium: material returns accepted / rejected across companies. T4 medium: low stock (and stats) show every company. T5 medium: Store write routes ignore the ticks (role name only). T6 low: the 3 Excel exports are broken and unscoped. T7 low: sixteen 500s. Held: categories / groups / unit types / options, labels, store info, purchase requests across companies; other departments refused. |
| 12 | QC | **Checked 7 Dec (full way: 19 routes × 13 callers + records across 2 companies):** 3 findings, **all fixed 7 Dec** (job edit removed; decisions look items up within the job's company; 400s; suite `sec-qc-fixes` 26/26; 13 regression suites green). **Row 12 CLOSED.** Q1 high: editing a QC job took the whole body (straight to "Passed", moved into another company, pointed at another company's item; no screen uses it). Q2 high: a QC decision moves stock on the item its item code names in any company (another company's stock went 5 → 6 → 7). Q3 low: ten 500s. Held: every QC route against other departments; another company's job by id (16/16); lists. |
| 13 | R&D | **Checked 7 Dec (full way: 160 routes × 12 callers + every id route with another company's records):** the cleanest row. **Across companies 84 / 84 held**, lists clean, switches hold. 2 low findings, **both fixed 7 Dec** (id check on all 80 id routes, 58 → 0 500s; documents only for the own machine; suite `sec-rd-fixes` 13/13). **Row 13 CLOSED.** |
| 14 | Complaint Head | **Checked 7 Dec (full way: 32 routes × 13 callers + records across 2 companies):** clean. **Across companies 20 / 20 held**, lists clean, switches hold, the public customer links use random expiring tokens. 1 low finding, **fixed 7 Dec** (C1 eleven 500s on bad ids → 400; suite `sec-cmp-fixes` 36/36; regression green). **Row 14 CLOSED.** The Complaint Employee / technician (row 15's routes) was tested here too. |
| 15 | Complaint Agent | **Checked 8 Dec (short check: technician against technician in one company; the routes themselves were row 14):** 4 findings, **all fixed 8 Dec** (suite `sec-agent-fixes` 29/29; regression green). **Row 15 CLOSED.** G1 high: a technician gets the customer's private approval code and can answer as the customer. G2 medium: same with the feedback code (rates their own installation as the customer). G3 low: any technician downloads any ticket's invoice. G4 low: negative part quantity → 500. |
| 16 | Marketing | **Checked 15 Dec (full way: 91 routes × 12 callers + records across 2 companies and 2 people), [log](2026-12-15-marketing.md):** V2 **high** (`createLead` keeps fields the form never sends: paid / Won / amounts / an owner from another company …), V1 medium (Event Flyer has no permission check), V3 low (lead import reads the file before the role); **all 3 fixed 15 Dec** (sec-mkt-fixes 32). **Closed.** Noted beforehand (deck review, 11–12 Dec): Marketing Expenses routes have no permission check (**fixed 15 Dec with feature 62 slice 2, decision I:** the Expenses tick on each address, given once to Marketing people who had none; suite `f62-bills`); `createLead` spreads the request body; `DELETE /api/leads/:id` (no screen uses it) removes a lead with no record (**removed 15 Dec with feature 64, decision H:** the route, its controller function and the client's unused call; now 404; suite `f64-login-log`). **Fixed already by feature 51 (12 Dec):** `GET /api/leads/check` returned the whole lead of any owner to anyone with Leads view; it now returns only the warning's fields, own company. |
| 17 | Marketing Employee | |
| 18 | MIS Admin | |
| 19 | Trainee | |

## Logs
- [2026-11-25: Super Admin](2026-11-25-super-admin.md)
- [2026-11-26: super_user and the old dashboard](2026-11-26-super-user-and-dashboard.md) (found in a browser test)
- [2026-11-26: Company Admin](2026-11-26-company-admin.md)
- [2026-11-26: HR Admin](2026-11-26-hr-admin.md)
- [2026-11-26: re-check of Company Admin and HR the full way](2026-11-26-recheck-company-admin-hr.md) (M1–M6 fixed 27 Nov)
- [2026-11-27: seed routes and the lost customers](2026-11-27-seed-routes-and-lost-customers.md)
- [2026-11-28: Manager](2026-11-28-manager.md)
- [2026-11-28: Employee](2026-11-28-employee.md) (all fixed)
- [2026-11-30: Sales](2026-11-30-sales.md) (all fixed)
- [2026-12-03: Accounts and Purchase](2026-12-03-accounts-purchase.md) (A1–A9 fixed; row closed)
- [2026-12-04: Production](2026-12-04-production.md) (all fixed; row closed)
- [2026-12-07: Packing](2026-12-07-packing.md) (all fixed; row closed)
- [2026-12-07: Packing and Dispatch](2026-12-07-packing-dispatch.md) (all fixed; row closed)
- [2026-12-07: Store](2026-12-07-store.md) (all fixed; row closed)
- [2026-12-07: QC](2026-12-07-qc.md) (all fixed; row closed)
- [2026-12-07: R&D](2026-12-07-rd.md) (both fixed; row closed)
- [2026-12-07: Complaint Head](2026-12-07-complaint-head.md) (fixed; row closed)
- [2026-12-08: Complaint Agent](2026-12-08-complaint-agent.md) (all fixed; row closed)

## Notes
- **The probes live in the scratchpad test kit,** e.g. `sec-superadmin-probe.mjs`. They clean up after themselves.
- **Your separate security chat** may cover the same ground. These logs say what was checked here.
