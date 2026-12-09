# Feature 46: browser test steps

## Slice 1: who reviews, reporting manager, Complaint and Marketing pages
Restart the backend once (the permission switch is given at start), reload the app, and sign in again.

**Set up first:** as HR, open one Store (or QC) employee and set their **Reporting Manager** to a Manager. Check that their role and "Sales Employee" have a KRA.

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | HR | Give the Sales Employee a one-time task | Saved |
| 2 | Sales Employee | My Task → submit it | Bell goes to HR **and** the Sales Head |
| 3 | Sales Head | Task Management → To review → Accept | Accepted |
| 4 | Manager | Task Management | The list picker has **My team (reporting to me)** |
| 5 | Manager | New task → pick the person who reports to you | Their KRA loads; the task saves |
| 6 | That person | Submit it | Bell goes to the Manager and their department head |
| 7 | Manager | My team → To review → Accept | Accepted |
| 8 | Company Admin | Give the Sales Head a task; the Sales Head submits | The Sales Head's To review does **not** list it. HR or the Company Admin can accept it |
| 9 | Company Admin | Give HR a task; HR submits | Only the Company Admin gets the bell and the Accept button |
| 10 | Complaint Head | Look at the menu | **Task Management** and **My Task**; both pages open |
| 11 | Marketing Head | Look at the menu | The same two |
| 12 | Complaint or Marketing Employee | Look at the menu | **My Task** only |

Step 9 needs a KRA on the HR-Admin role.

## Slice 2: daily duties with review
**The switch applies from the next day.** Turn it on today, test tomorrow.

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | HR | KRA → Sales Head role → change → on "daily sales report" tick **Needs review** → save with a reason | The duty shows "tracked daily in My tasks · reviewed" |
| 2 | Sales Head (next day) | My Task → Mark done (attach the file) | **Waiting for review** |
| 3 | HR | Bell, or Task Management → To review → open it | The file, with **Accept** and **Send back** |
| 4 | HR | Send back (Minor, with a reason) | The Sales Head gets a bell; redo by the next day |
| 5 | Sales Head | Mark done again | Waiting for review again |
| 6 | HR | Accept | Done; no rating asked |
| 7 | HR | A duty **without** the switch, marked done | Done at once, as before |

## Slice 3: KRA approval
| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | HR | KRA → a role → change something → **Send for approval** | The box "Waiting for the Company Admin's approval"; the old KRA still shown |
| 2 | HR | Same role again | No change button until you withdraw |
| 3 | Company Admin | Bell, or KRA page → **Review** | **Now** and **Proposed** side by side |
| 4 | Company Admin | **Reject** with a reason | HR gets a bell with the reason; History shows "Rejected" |
| 5 | HR | Send it again | Waiting again |
| 6 | Company Admin | **Approve** | The new KRA is in force; HR gets a bell |
| 7 | HR | Change the **HR-Admin** role's KRA (your own) | It waits like any other |
| 8 | Company Admin | Change any KRA yourself | Applies at once |
