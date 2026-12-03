# Feature 39: The Company Admin has Roles & Permissions only (plan)

## Context
- **The client:** for the Company Admin, Employee Management and Roles & Permissions are the same page, and Employee Management's extras are HR's work. So the Company Admin keeps only Roles & Permissions, with extra filters.
- **Decided 1 Dec, A–D as recommended:**
  - **A:** the page goes from the Company Admin's menu; its old address opens Roles & Permissions; the `hrms → employeeManagement` switch STAYS (it guards the Company Admin's POST / PUT / DELETE `/users` in `auth-routes.js`)
  - **B:** filters Department, Designation, Operating Unit (only when 2+), "Waiting for my approval"
  - **C:** people without a login are not shown
  - **D:** profiles are HR's
- **Logic:** `server/docs/client-features-2026-12/39-company-admin-one-people-page-logic.md`.

## Facts that shape it
- **Roles & Permissions** (`client/src/pages/RolePermissionManagement.jsx`) pages users from `GET /api/users`, with `login: 'yes'`, search, role and status. It already has Add User (feature 30), edit role / permissions / active, password, delete, and the HeadApprovals box.
- **`getUsers`** (`server/controllers/userController.js`) filters department / designation **by name across all companies' lists** (`Department.find({ name: regex })`). Most people have **no departmentId**: their department comes from the role (`services/departmentSeedService.js` `departmentOf` / `departmentNameForRole`). `services/kraTasks/kraTaskService.js:88-89` already builds the right query (set department, else the role's).
- **Operating units:** people carry a plain `unit` name (test-1: "test unit" ×23 and "" ×12; Nexora: "Alpha Unit", "Test Unit"). The Branches page lists Company records.
- **Feature 31:** a Head waiting for approval is `headApproval.status: 'pending'` (index `companyId + headApproval.status`). A "login"-kind request has no login yet.

## Server
- **`services/departmentSeedService.js`:** new `departmentPeopleQuery(dept, rolesInUse)` → the `$or` (`departmentId` = the department, or no departmentId and a role of that department). `kraTaskService.js:89` switches to it (same result).
- **`getUsers`** gets new exact parameters (older name-based ones untouched):
  - **`departmentId`:** a valid id of a department **in the caller's company** (else ignored), through `departmentPeopleQuery`
  - **`designationId`:** exact, the caller's company only
  - **`unitName`:** the exact unit name
  - **`headWaiting=1`:** `headApproval.status: 'pending'`, combined with the existing filters with `$and`, so it never overrides the company / role scoping
- **New `GET /api/users/unit-names`:** the distinct non-empty `unit` names in the caller's company (the same company scoping as `getUsers`), for the filter. It's declared before `/users/:id`.

## Client
- **`RolePermissionManagement.jsx`:**
  - **New filters:**
    - **Department:** `GET /api/departments?companyId=…`
    - **Designation:** `GET /api/designations?companyId=…`
    - **Operating Unit:** shown only when `unit-names` returns 2+
    - **a "Waiting for my approval" toggle:** Company Admin / Super Admin, beside the HeadApprovals box; it drops `login: 'yes'` so a Give Login request shows too
  - **Behaviour:** each filter goes into the `/api/users` query and its query key, resets to page 1 and shows as a chip with ✕, like search / role / status.
- **`config/moduleRoutes.js`:** remove "Employee Management" from `companyAdminMenuItems`.
- **`App.jsx`:** `/hrms/CompanyAdmin/employees` → a redirect to `/hrms/CompanyAdmin/user-management` (bookmarks, old bells).
- **`components/notifications/NotificationBell.jsx:257`:** an HR bell to the Company Admin → `/hrms/CompanyAdmin/user-management`.
- **Untouched:**
  - HR's Employee Management (`/hrms/SuperAdmin/employees`)
  - the Super Admin's pages
  - the Company Admin's server rights (the switch, `companyAccess.js`)

## Tests and docs
- **New kit suite `capeoplepage`** (made-up company, people on Production / Sales / Accounts roles, one with a set department, one Head waiting, two unit names):
  - `departmentId` = Production returns the set one plus the role ones, not Sales'; another company's department id is ignored
  - `designationId`
  - `unitName`
  - `unit-names` gives the company's distinct names only
  - `headWaiting=1` → only the waiting person (also with `login` unset)
  - the Company Admin's add / edit / delete still work (the switch stayed)
  - another company's users are never returned
- **Regression:** `headapprove`, `caadduser`, `kratasks` (the shared department query), `companyaccess`.
- **Checks:** ESM syntax; an esbuild of the changed client files.
- **Docs:** `39-*-changes.md`, `39-*-test-roadmap.md`, the README row, the daily report, memory.

**Copied to** `server/docs/client-features-2026-12/39-company-admin-one-people-page-plan.md` once approved.

## Verification
1. **The suites** above pass.
2. **In the browser:**
   - **The Company Admin's menu:** no Employee Management, and `/hrms/CompanyAdmin/employees` lands on Roles & Permissions.
   - **Roles & Permissions:**
     - Department = Production lists the Production people
     - Designation works
     - the unit filter is hidden on test-1 (one unit name) and shown on Nexora
     - "Waiting for my approval" lists the waiting Head
     - the chips clear
   - **HR's Employee Management** is unchanged.
