# Fix: HR couldn't change an employee's name (16 Dec 2026)
- **What was seen (the client, then the user on dev):** HR edits an employee's profile (`/hrms/SuperAdmin/employees/profile/:id` → Personal details), changes the name and saves. The toast says "Saved", but the name doesn't change.

## Cause
- **The page sent the name as `name`** (`client/src/pages/hrms/Profile.tsx`, the Personal details Save).
- **The server's user update (`updateUser`, `server/controllers/userController.js`) reads only `fullName`.** It ignored `name`, saved the other fields (gender, date of birth), and answered 200, so the page said "Saved".
- **The employee's own profile page** already sends `fullName`, so it worked.
- **Not the cause:** permissions. Production's HR for SAMTEK MACHINERY (Priya Verma) has the Employee Management edit tick (read 16 Dec). The page's other saves (email / mobile, job details, probation, resignation) send names the server reads.

## Fix
- **The Personal details Save now sends `fullName`.** One line, client only.

## Test
- **hrname: 4 passed** (made-up company):
  - the old `name` → 200 but unchanged (the bug);
  - `fullName` → renamed by HR (gender saved too);
  - renamed by the Company Admin;
  - an HR without the Employee Management edit tick → 403, as designed.

## Note
- **Dev only:** one HR-Admin on a dev company (saket k maurya) has no Employee Management tick, so they would get "Access denied". Production's HR users all have it.
