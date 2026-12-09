# Feature 39: The Company Admin's people page (browser test)

*On test-1, as the Company Admin. What changed: [39-company-admin-one-people-page-changes.md](39-company-admin-one-people-page-changes.md).*

## 1. The menu
1. **The sidebar:** no **Employee Management**; Roles & Permissions is there.
2. **Type `/hrms/CompanyAdmin/employees`** in the address bar: it opens Roles & Permissions.

## 2. Roles & Permissions: the new filters
1. **A second filter row:** Department, Designation, and the "Waiting for my approval" box. **No Operating Unit on test-1** (only one unit name).
2. **Department = Production:** the Production Head and workers, including people with no department set (their role decides). The chip says "Department: Production"; ✕ clears it.
3. **Department = Sales:** the Sales Head, Sales Employees and the Cruncher.
4. **Designation** (e.g. Cruncher): only those people.
5. **Combine** Department + Role + Status: the list narrows; **Clear all** resets everything, back to page 1.
6. **Waiting for my approval:** empty unless a Head role waits. To see one, have HR change someone to a Head role (feature 31), then tick the box: the person is listed, and the Head approvals box above shows them too.

## 3. Still the Company Admin's
1. **Create New User, edit a role, the active switch, change password, delete:** as before.

## 4. HR unchanged
1. **As HR:** Employee Management is there with all its filters and profiles.

## 5. Nexora (optional)
1. **As Nexora's Company Admin:** the **Operating Unit** filter appears (Alpha Unit, Test Unit) and filters the list.

## Result log
| Step | Result | Notes |
|---|---|---|
| 1 | **PASSED** (4 Dec) | The menu is right (the user, as test-1's Company Admin rahulpramanik007007@gmail.com). |
| 2 | **PASSED** (4 Dec) | Second row: Department, Designation, "Waiting for my approval"; no Operating Unit (one unit). Production → the Production Head + 2 Production Employees; Sales → 2 Sales Employees, the Cruncher, the Sales Head; Sales + Designation Cruncher → only the Cruncher; chips with ✕ and Clear all show. The user: "done and fine". |
| 3 | **PASSED** (4 Dec) | Create user, edit role, password, active switch, delete: as before (the user: "done and fine"). The throwaway user `zz-f39@test.invalid` (left inactive) removed by script at the user's call; nothing pointed at it; backup `D:\cs\db-backups\dev-f39-test-cleanup-2026-12-04\user.json`. |
| 4 | **PASSED** (4 Dec) | HR (testhr@gmail.com): Employee Management with its filters and profiles, as before. |
| 5 | **PASSED** (4 Dec) | Nexora's Company Admin: the "Filter by Operating Unit" dropdown shows All units / Alpha Unit / Test Unit. |

**Feature 39 browser test COMPLETE, all 5 steps passed (4 Dec 2026).**
