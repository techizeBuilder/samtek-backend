# HR Employee list: filters as dropdowns, every filter working (22 December 2026)

*Asked by the user (HR → Employee, list view, the Filters panel). Decisions: the columns fixed too; dates as a month picker; Cost Center hidden (23 Dec, after what a cost centre is was explained).*

## What was wrong
- **Typed text where a choice fits:** Designation, Company, Unit, Department, Reporting Manager, Employment Type were text boxes matched by part; the dates were typed "01/2024".
- **Four filters did nothing:** Probation Ends, Confirmation Date, Termination / Resigned Date and Employment Status were sent by the page but never applied by the server.
- **Cost Center can't work:** cost centres were never built on the server (the settings page calls an address that doesn't exist and isn't in any menu; no person has one).
- **The table (list view) showed "—" for everyone** in Designation, Department, Manager and Employment Type: the list sent only ids, and the page read `managerId` / `employmentType` where the record has `reportingManager` / `employeeType`. Status showed PROBATION for resigned / terminated people.

## The fix
**Server** (`controllers/userController.js`, `auth-routes.js`):
- `GET /api/users` applies **Probation Ends / Confirmation / Termination-Resigned by month**, **Employment Status** (Probation = not confirmed and not resigned / terminated, as the profile reads it; Confirmed; Resigned; Terminated), and **the reporting manager by id** (`reportingManagerId`).
- **Months in India time** (the old code used the server's clock: 5½ hours off on a UTC server), for DOJ too; a bad month is ignored.
- The list sends **`designationName`, `departmentName`, `reportingManagerName`** beside the ids (other pages read the ids; they stay as they were).
- **New `GET /api/users/filter-options`:** the company's designations, departments, reporting managers (people someone reports to), units and employment types, sorted; HR / Company Admin / Super Admin (with `?companyId`) / Manager only.

**Page** (`client/src/pages/hrms/Employee.tsx`):
- **Dropdowns:** Designation, Department, Reporting Manager (exact, by id), Unit, Employment Type; Company only when there's more than one company (the Super Admin).
- **Month pickers:** DOJ, Probation Ends, Confirmation, Termination / Resigned.
- **Employment Status:** Probation, Confirmed, **Resigned**, Terminated.
- **The filter tags** show names and months ("Jan 2026"), not ids.
- **The columns** show the designation, department, manager and employment type; Status shows RESIGNED / TERMINATED from the profile's marks.
- **Cost Center: hidden** (the user's decision, 23 Dec): the filter, its tag and the table column are gone from this page until cost centres are built (nowhere on the server to save one, no person has one).

## Checked
- `hr-filters` 30/30 (made-up companies): options (X's only, sorted; a Sales Employee 403; the Super Admin picks Y), and **each filter**: designation (another company's ignored), unit, department, manager, employment type, DOJ (incl. a date saved at India midnight), probation, confirmation, termination ×2, status ×4, gender, login, contact, name, three together; the names sent and the ids unchanged.
- Regression: f79-hr-details 35, sec-hr-fixes 22, sec-recheck-fixes 40, people 123, capeoplepage 11. f71-details 48/51 (the same 3 in the date-shifted copy): KRA daily duties on fixed December dates now in the past ("can't apply from a past date"), not the list.
- Files compile. Browser: next.
- Backups: scratchpad `pre-hrfilters/`.

## Also (23 Dec 2026)
- **Super Admin settings, "Current Logo":** the preview loaded from `http://localhost:5000…` (written in the code), so it was broken on the live site; now the app's API address (`client/src/pages/super-admin/SuperAdminSettings.jsx`), as the sidebar logo does. Found while checking the live build after the certificate problem.
- **After the browser check (the user, 23 Dec): HR filters PASSED**, with two asks, both done:
  - **Employment Type** offers Add User's four (Full-Time, Part-Time, Intern, Contract), then any other spelling found on older records (it listed only the types people had).
  - **A Role filter** (in the slot Cost Center left): the built-in roles people have plus the company's own roles (feature 34); the server's existing `role` filter takes both. Clear All resets it.
  - `GET /api/users/filter-options` now also sends `roles`. `hr-filters` 34/34 (+ the types list, the roles list, Role = HR-Admin / Production Head).
