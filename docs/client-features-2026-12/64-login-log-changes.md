# Feature 64: login log, and the unused lead-delete route removed (changes)
15 Dec 2026. Logic note: [63-65-batch-e-logic.md](63-65-batch-e-logic.md) (decisions E–H as recommended, the user). Plan: [64-login-log-plan.md](64-login-log-plan.md). From the client's deck, slide 19 (security); batch E.

## What it does
- **Every sign-in attempt is recorded:**
  - **What is kept:** the time; the person and their company (when the login name is known); the login name typed; the result; the IP; the device ("Chrome · Windows", "Safari · iPhone" …).
  - **The results:** Success, Unknown login, Wrong password, No login allowed (Manpower), Disabled, Waiting for approval.
  - **An empty login or password** is a plain 400 and is not recorded.
  - **The IP** is the first X-Forwarded-For address (the server is behind a proxy), else X-Real-IP, else the connection's.
  - **Kept 180 days;** old records go by themselves (a TTL index).
  - **A failed write never stops the sign-in.** It is only noted in the server log.
- **On success, the person's "last sign-in" is set.** Before this, `/auth/login` never set `lastLogin`.
- **5 failed attempts on one account within 15 minutes** → one bell to the company's Company Admins: "5 failed sign-ins for <name> (<login>) in 15 minutes, last from <IP> …".
  - At most once a day per account.
  - The bell opens the Login log.
- **Company Admin → "Login log"** (sidebar, History icon), with two tabs:
  - **Sign-ins:** newest first, 50 a page. Filters: person (name or login), result ("Failed only" or one result), From / To.
  - **Last sign-in per person:** the company's people who can sign in, never-used first, then the oldest. A login nobody uses stands out.
- **A Super Admin → "Login log"** (`/super-admin/login-log`):
  - Every company's attempts.
  - A company filter, with "Unknown logins (no company)".
- **The lead-delete route is removed** (decision H; security row 16).
  - `DELETE /api/leads/:id` removed a lead completely, with no record, and no screen used it.
  - The route, its controller function and the client's unused `leadApi.delete` are gone.
  - A lead can only be marked Lost, as on every screen today.
- **Not changed:**
  - No rate limit was added to the sign-in. That would be its own decision.
  - The unused `controllers/authController.js` is left as it is.

## Files
| What | Where |
|---|---|
| The record (indexes `{company, at}`, `{company, user, at}`, `{user, result, at}`, TTL `expireAt`) | `models/LoginLog.js` (new) |
| `recordLogin`, `ipOf`, `deviceOf`, the failed-attempts bell, `listLog`, `lastSignIns` | `services/access/loginLog.js` (new) |
| A record at each of the sign-in's 6 endings | `auth-routes.js` |
| `GET /api/login-log`, `/api/login-log/people` (the Company Admin, own company; a Super Admin, any) | `routes/loginLog.routes.js` (new), `index.js` |
| The lead-delete route removed | `routes/leadRoutes.js`, `controllers/leadController.js` |
| **Client:** the page; the routes; the menu items; `leadApi.delete` removed | `pages/hrms/CompanyAdmin/LoginLog.jsx` (new), `App.jsx`, `config/moduleRoutes.js`, `api/leadService.js` |

**Backups before the change:** the scratchpad's `pre75/` (server and leadService) and `pre76/` (App, moduleRoutes) folders.

## Tests
- **f64-login-log: 28 passed.** It used made-up companies and people, removed afterwards, and signed in through the running server's `/api/auth/login`.
  - **Each result is recorded:**
    - Success: the person, the company and `lastLogin`.
    - Wrong password.
    - Unknown login: no company or person, and the name is kept in lower case.
    - No login allowed, Disabled, Waiting for approval.
    - An empty password: 400, not recorded.
    - The IP from X-Forwarded-For (203.0.113.7), and the device "Chrome · Windows".
  - **Failed attempts:**
    - 4 failures: no bell.
    - The 5th: one bell to the Company Admin, with the name and the IP.
    - A 6th: no second bell.
    - Another account counts on its own.
  - **The log:**
    - The Company Admin sees their own company only, newest first.
    - The filters work: person, failed only, one result, from a date.
    - Paging: 2 pages of 50.
    - Another company's Company Admin sees none of these; a salesperson is refused.
    - A Super Admin sees the unknown logins, and one company.
    - The last sign-in per person: people who can't sign in and inactive people are left out, and never-used comes first.
  - **The TTL index** exists, and each record is kept 180 days.
  - **The lead-delete route is gone:** `DELETE /api/leads/:id` gives 404, and the lead stays.
- **Regression:** f47-leads 58, sec-sales-fixes 55 (its cross-company delete check still gets 404), sec-s9 35, headapprove 34, people 123.
  - These suites sign in, so they now leave login records of their made-up people. I removed those records afterwards (the scratchpad's `kit/f64-clean.mjs`).
- **The frontend:** the full production build is OK.
- **At the deploy:** nothing to run. The collection and its indexes are made at start.
