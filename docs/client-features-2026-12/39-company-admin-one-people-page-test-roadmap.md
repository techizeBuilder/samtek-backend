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
