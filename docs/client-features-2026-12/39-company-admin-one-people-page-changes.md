# Feature 39: The Company Admin has Roles & Permissions only (what changed)

*Built 1 December 2026. Logic and decisions (A–D as recommended): [39-company-admin-one-people-page-logic.md](39-company-admin-one-people-page-logic.md). Plan: [39-company-admin-one-people-page-plan.md](39-company-admin-one-people-page-plan.md). Browser test: [39-company-admin-one-people-page-test-roadmap.md](39-company-admin-one-people-page-test-roadmap.md).*

## In one line
**The Company Admin no longer has Employee Management** (it's HR's work). Their people page is **Roles & Permissions**, which gets the filters they use.

## The Company Admin's menu
- **Removed:** Employee Management.
- **Its old address** (`/hrms/CompanyAdmin/employees`, from bookmarks or an older bell) opens **Roles & Permissions**.
- **Bells:** an HR bell to a Company Admin now opens Roles & Permissions.
- **The Company Admin's right to add / edit / delete people is unchanged:** the switch behind it (Employee Management in their permissions) stays, because Roles & Permissions uses it.

## Roles & Permissions: the new filters
A second row of filters, under search / role / status. All are filtered and paged on the server, and each shows as a chip with ✕ ("Clear all" clears them too):
- **Department:**
  - **Who counts:** the department set on the person, or, when none is set (most people), the department of their **role**, the same rule the scorecard and Task Management use. So Department = Production lists Production Heads / Employees plus anyone set to Production.
  - **The list:** the company's own departments.
- **Designation:** the company's own designations.
- **Operating Unit:** the unit names in use in the company. **Shown only when there are two or more** (test-1 has one, "test unit", so it's hidden there; Nexora has "Alpha Unit" and "Test Unit").
- **Waiting for my approval** (Company Admin, Super Admin): the people whose Head role waits for their approval (feature 31). It includes a **Give Login** request, which has no login yet.

**Unchanged:**
- HR's Employee Management
- the Super Admin's pages
- people without a login (not shown here, decision C)
- profiles (HR's, decision D)

## Fixed on the way
- **The users list's department / designation filters** matched **by name, across every company's lists**. The new ones are **exact ids from the caller's own company**; an id from another company is ignored. The older name filters (used by HR's Employee Management) are unchanged.

## Files
- **Server:**
  - `services/departmentSeedService.js` (**new** `departmentPeopleQuery`, shared with Task Management's people list in `services/kraTasks/kraTaskService.js`)
  - `controllers/userController.js` (`getUsers`: `departmentId`, `designationId`, `unitName`, `headWaiting`; **new** `getUnitNames`)
  - `auth-routes.js` (`GET /api/users/unit-names`)
- **Screens:**
  - `pages/RolePermissionManagement.jsx` (the filters)
  - `config/moduleRoutes.js` (menu)
  - `App.jsx` (the old address → Roles & Permissions)
  - `components/notifications/NotificationBell.jsx`

## Tested
- **`capeoplepage` 11/11** (made-up companies, 0 left):
  - Department by the set department and by role, and another company's department ignored
  - Designation, Unit, the unit names (own company, distinct)
  - Waiting (with and without the login filter, combined with other filters)
  - the Company Admin still deactivates and deletes people
- **Regression, all green:** `headapprove` 34, `caadduser` 19, `kratasks` 43 (it uses the shared department query), `companyaccess` 42, `hrperms` 36 (its menu bundle rebuilt for the new menu).
