# Feature 79: browser test steps
- **Reload the app first. On dev test-1.** HR: an HR-Admin login; the person: testnewfield2@gmail.com (EMP-TES-0045, profile `/hrms/SuperAdmin/employees/profile/6b23b0af6241769903822af8`); a Manager login for step 10.

| # | Who | Do | You should see |
|---|---|---|---|
| 1 | HR | Open the profile above | **Contact Information:** Personal Email (—), Personal Mobile (1254635421), Current Address. **Work Details:** Official Email (login) testnewfield2@gmail.com, Official Mobile, Weekly Off. **Family & Emergency:** no Personal Email |
| 2 | HR | Contact pencil → a personal email + a new address → Save | Saved; both show in Contact |
| 3 | HR | Work Details pencil | Official Email (login) + the amber "This email is the login" note + Official Mobile. Fill an official mobile → Save → it shows |
| 4 | HR | **Other Details** (under Bank & ID) | "None recorded". Pencil → add "Company mobile · 98xxxxxx21, Jio · today" and "Company bank account · HDFC …1234" → Save → both rows in the table; "Last changed by …" under it |
| 5 | HR | Pencil → a row with Details but no What → Save | "Each row needs a What"; nothing saved |
| 6 | HR | Pencil → remove "Company mobile" → Save | One row left |
| 7 | HR | Job Information pencil → **Joining Date** → move it a few days → Save | Saved; "Joined on" changes |
| 8 | HR | (Only if this person has a processed payroll month) move the date before / across it | "…'s pay for <month> is already processed…"; not saved |
| 9 | The person | Log in → My profile | Contact: their personal email / mobile / address, editable; Work Details: the official email, **not** editable; **Other Details** visible, no pencil |
| 10 | A Manager | Open the same person (Manager's employee profile) | **No Other Details** (and no Bank & ID); Job Information has no Joining Date box; saving Job Information still works |
| 11 | HR | Add User | "Personal Mobile" label; an **Other Details** card (rows) under Bank & ID; add a row → create → the profile shows it |

## Log
- 19 Dec: built. f79-hr-details 35, full build OK. Regression: f71-import 25, hrname 4, sec-hr-fixes 22, people 123 passed; f71-details 48/51, the 3 failures from its fixed KRA date (effectiveFrom 2026-12-17 is now past), its copy dated today (kit/f71-details-shifted-test.mjs) 51 passed. Browser test next.
- **19 Dec: browser test PASSED** (the user: all fine).
