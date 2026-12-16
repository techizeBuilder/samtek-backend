# Feature 63: task number and management escalation, browser test steps (dev test-1)
Reload the app and sign in again.

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | A head (e.g. the Sales Head) | Task Management → give a task to someone | It shows "T-0001" (the next number) beside the title; in My tasks of the person too |
| 2 | Same | Give a shared task to 2 people | One number for both |
| 3 | Same | Search "T-1" (or "1") | The task |
| 4 | HR / the Company Admin | The task settings card (KRA page) | "Tell management after 3 working days overdue"; change it to 2, Save, reload: kept; put back 3 |
| 5 | – | (I back-date a test task's due date and run the 9:35 job) | The department head and the Company Admin get "Task overdue 3+ working days" with its number; the task's window: "Told management on …" |
| 6 | The giver | Move that task's due date (with a reason) | "Told management" is gone; the count starts again |

## Log
- (empty)
