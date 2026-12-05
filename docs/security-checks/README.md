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
| 9 | Packing | |
| 10 | Packing and Dispatch | |
| 11 | Store | |
| 12 | QC | |
| 13 | R&D | |
| 14 | Complaint Head | |
| 15 | Complaint Agent | |
| 16 | Marketing | |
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

## Notes
- **The probes live in the scratchpad test kit,** e.g. `sec-superadmin-probe.mjs`. They clean up after themselves.
- **Your separate security chat** may cover the same ground. These logs say what was checked here.
