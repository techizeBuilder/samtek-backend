# Feature 64: login log, and the unused lead-delete route removed (plan)

## Context
- **Where it comes from:** the client's deck, slide 19 (security); batch E.
- **Decided 15 Dec (the user): E–H as recommended** in `docs/client-features-2026-12/63-65-batch-e-logic.md`.
- **The problem today:**
  - Nothing records who signed in, when, from where, or who failed. `User.lastLogin` exists but `/auth/login` never sets it.
    - The only code that sets it, `controllers/authController.js`, is imported nowhere.
  - **Security row 16:** `DELETE /api/leads/:id` removes a lead completely with no record. No screen uses it; the client's `leadApi.delete` has no caller.

## How it works
1. **Every attempt at `/auth/login` is recorded** (an empty login or password is a plain 400, not an attempt):
   - **What:** when; the person (when the login name is known) and their company; the login name typed (lower case, 120 letters); the result; the IP; the device.
   - **Results:** **Success**, **Unknown login**, **Wrong password**, **No login allowed** (Manpower), **Disabled**, **Waiting for approval**.
   - **The IP:** the first address in X-Forwarded-For (the server is behind a proxy), else X-Real-IP, else the connection's.
   - **The device:** "Chrome · Windows", "Safari · iPhone" … (a small reader of the browser's User-Agent), and the raw text cut to 300 letters.
   - **Kept 180 days** (a TTL index).
   - **Never in the way:** a failed write is logged on the server, and the sign-in goes on.
2. **On success, `lastLogin` is set.**
3. **Five failed attempts on one account within 15 minutes →** one bell to the company's Company Admins ("5 failed sign-ins for <name> (<login>) from <IP>"), at most once a day per account (a claim on the user: `loginAlertDay`).
4. **Company Admin → "Login log":**
   - **Sign-ins:** newest first, 50 a page; filters: person (search), result ("Failed only" or one result), From / To.
   - **Last sign-in per person:** the company's people with their last sign-in (`lastLogin`), oldest first, so a login nobody uses stands out.
5. **A Super Admin** sees every company's attempts and the unknown-login ones (no company): `/super-admin/login-log`, a company filter.
6. **The lead-delete route is removed** (decision H): the route, its controller function and the client's unused `leadApi.delete`. A lead can only be marked Lost, as on every screen today.

## Rules
- **The addresses:** `GET /api/login-log` and `GET /api/login-log/people`; the Company Admin (own company) or a Super Admin (any).
- **Not changed:** the sign-in itself (no rate limit is added; it would be its own decision). The unused `controllers/authController.js` is left as is.

## Files that will change
| File | Change |
|---|---|
| `server/models/LoginLog.js` (new) | The record; indexes `{company, at}`, `{company, user, at}`, `{user, result, at}`, TTL `expireAt` |
| `server/services/access/loginLog.js` (new) | `recordLogin(req, { user, loginName, result })`, `ipOf`, `deviceOf`, the failed-attempts bell, `listLog`, `lastSignIns` |
| `server/auth-routes.js` | `/auth/login`: a record at each of its 6 endings; `lastLogin` on success |
| `server/routes/loginLog.routes.js` (new), `server/index.js` | `/api/login-log` |
| `server/routes/leadRoutes.js`, `server/controllers/leadController.js` | `DELETE /:id` and `deleteLead` removed |
| `client/src/api/leadService.js` | `delete` removed |
| `client/src/pages/hrms/CompanyAdmin/LoginLog.jsx` (new) | The page (two tabs; the Super Admin's company filter) |
| `client/src/App.jsx`, `client/src/config/moduleRoutes.js` | Company Admin and Super Admin routes and menu items |

**Reused:**
- `notificationService` and the Company Admins' ids (as `services/campaigns/alerts.js` `companyAdmins`)
- The page / table pattern of the Company Admin pages

**Speed:**
- **Each attempt:** one insert; a failure adds one count by `{user, result, at}`.
- **The page:** reads by `{company, at}`, 50 a page; old records go by themselves after 180 days.

## Verification
- **New suite `f64-login-log`** (made-up companies and people with a known password, .invalid emails; through the running server's `/api/auth/login`):
  - **Each result recorded:** success (and `lastLogin`), wrong password, unknown login, Manpower, disabled, waiting for approval. An empty password is not recorded.
  - **The IP** from X-Forwarded-For; **the device** from a Chrome / Windows User-Agent.
  - **Failed attempts:** 5 within 15 minutes → one bell to the Company Admin; a 6th → no second bell; another account counts on its own.
  - **The page:**
    - the Company Admin sees only their company (not another's, not unknown logins); the filters (person, failed only, dates); paging; Last sign-in per person;
    - a Super Admin sees unknown logins; a salesperson is refused.
  - **The TTL index** exists (180 days).
  - **The lead-delete route is gone:** `DELETE /api/leads/:id` → 404 and the lead stays.
- **Regression:** the suites that sign in through `/auth/login` (security row checks) and `f47-leads`, `sec-sales-fixes` (lead routes).
- **Checks:** syntax checks, a full production build of the frontend.
- **Browser steps:** `64-login-log-test-roadmap.md` (new).

## Docs and deploy
- The plan copied to `docs/client-features-2026-12/64-login-log-plan.md`, the changes doc, the README row, the security row 16 note, the daily report, memory.
- **At the deploy:** nothing to run.
