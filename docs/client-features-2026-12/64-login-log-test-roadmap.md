# Feature 64: login log, browser test steps (dev test-1)
Before you start, reload the app.

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | Anyone of test-1 | Sign in | (it works as before) |
| 2 | The Company Admin | Sidebar → "Login log" | **Sign-ins:** step 1's sign-in at the top, with "Success", the IP and the device (e.g. "Chrome · Windows") |
| 3 | – | Sign out. Sign in as an employee with a wrong password once | – |
| 4 | The Company Admin | Login log → Result "Failed only" | Step 3's attempt, with "Wrong password" and the employee's name |
| 5 | – | Sign in with a login name that doesn't exist | – |
| 6 | The Company Admin | Login log | **Not** in the list (an unknown login has no company) |
| 7 | The Super Admin | Super Admin menu → "Login log", Company: "Unknown logins (no company)" | Step 5's attempt, with "Unknown login" |
| 8 | – | Sign in as the same employee with a wrong password 5 times within 15 minutes | – |
| 9 | The Company Admin | The bell | "5 failed sign-ins for <name> … last from <IP>". It opens the Login log. A 6th wrong try that day: no second bell |
| 10 | Same | Login log → "Last sign-in per person" tab | Everyone who can sign in; never-used first; step 1's person with today's time |
| 11 | Same | Filters: person, result, a From / To date, then empty them | The list follows; 50 a page with Previous / Next |
| 12 | A salesperson | Open `/hrms/CompanyAdmin/login-log` | No menu item; the page says "Only the Company Admin sees the login log." |
| 13 | A Sales Head | Leads | Leads can still only be marked Lost. There is no delete anywhere (as before) |

## Log
- (empty)
