# Feature 39: The Company Admin has Roles & Permissions only, not Employee Management (logic and decisions)

*1 December 2026, from the client.*

## What the client asked
- **The two pages overlap:** Employee Management and Roles & Permissions are largely the same page for the Company Admin.
- **Employee Management's extras are HR's work.** So the Company Admin **won't have Employee Management**, only Roles & Permissions, **with whatever extra filters fit**.

## The two pages today (Company Admin)
| | Employee Management (`/hrms/CompanyAdmin/employees`) | Roles & Permissions (`/hrms/CompanyAdmin/user-management`) |
|---|---|---|
| **Who's listed** | everyone, **including people without a login** (feature 2's manpower) | people **with a login** |
| **Filters** | name / ID, designation, unit, department, cost centre, manager, joining / probation / confirmation / exit dates, employment type, contact, gender, login, employment status | search (username, email, name), **role** (every role, custom ones too), status |
| **Actions** | open the employee's **profile** (job details, documents, salary…), activate / deactivate, delete | **Add User** (feature 30), edit **role and permissions**, active switch, change password, delete |
| **Head approvals** (feature 31) | a badge on the person | the **Head approvals box** at the top |

**So the Company Admin keeps, on Roles & Permissions:**
- adding people
- changing roles and permissions
- activating / deactivating
- deleting
- passwords
- Head approvals

**What goes (HR's work):**
- the profile pages (documents, salary, job details)
- the HR filters (cost centre, the dates, employment type…)
- people without a login (HR's attendance-only workers)

**A server point:** the Company Admin's add / edit / delete of users is guarded by the **Employee Management switch** (`hrms → employeeManagement`). Only the **page** goes; the switch stays, or Roles & Permissions would stop saving.

## What changes (my take)
1. **The Company Admin's menu** loses **Employee Management**.
   - **Old address:** `/hrms/CompanyAdmin/employees` (bookmarks, an old bell) opens **Roles & Permissions** instead.
   - **Bells:** an HR bell to a Company Admin opens Roles & Permissions.
2. **Roles & Permissions** gets the filters a Company Admin actually uses. They're read and paged on the server (`/api/users` already supports all of them):
   - **Department** (people's departments come from their roles)
   - **Designation**
   - **Operating Unit** (shown only when the company has more than one)
   - **Waiting for my approval:** people whose Head role waits for the Company Admin (feature 31). It's a quick filter beside the Head approvals box.

   The search, role and status filters stay. The active filters show as chips with ✕, as now.
3. **Unchanged:**
   - **HR's Employee Management**, with everything it has
   - **The Super Admin's pages**
   - **The Company Admin's rights on the server** (the switch stays)

## Decisions for you (my recommendation first)
| # | Question | Recommendation |
|---|---|---|
| **A** | Employee Management for the Company Admin | **Gone from the menu;** its old address opens Roles & Permissions. The server switch behind it **stays** (Roles & Permissions' add / edit / delete need it) |
| **B** | Extra filters on Roles & Permissions | **Department, Designation, Operating Unit** (when there's more than one), and a **"Waiting for my approval"** quick filter |
| **C** | People without a login (HR's attendance-only workers) | **Not shown** (as today on Roles & Permissions): they have no role or permissions to set. HR keeps them on Employee Management. *(Option: a "Without login" filter showing them read-only)* |
| **D** | The employee profile (documents, salary, job details) | **HR's only.** The Company Admin no longer opens profiles |

**Decided 1 Dec (you): A–D as recommended.**

**Next:** the plan (in plan mode), then the build, the changes doc and the test roadmap.
