# Feature 71: the employee details from HR's Google Form (changes)
17 Dec 2026.
- **Logic note:** [71-employee-details-logic.md](71-employee-details-logic.md) (decisions A–I, all decided 17 Dec). **Plan:** [71-employee-details-plan.md](71-employee-details-plan.md).
- **Test steps:** [71-employee-details-test-roadmap.md](71-employee-details-test-roadmap.md).

## What changed, in plain words
- **Add User asks for the whole form.** New cards:
  - Family & Emergency;
  - Work Details: second manager, official mobile, monthly salary, weekly off;
  - Bank & ID;
  - Education & Experience.
  - "Email" is now "Official Email (login)"; "Address" is "Current Address".
  - All the new fields are optional (decision B).
- **Documents on Add User for everyone,** not only people with no login.
  - HR's uploads are saved as Verified. Aadhaar stays required only for someone with no login.
  - Two new document types: **Highest Qualification** and **Experience Letter**.
- **Monthly Salary** makes the person's Salary Structure with the whole amount as Basic (decision F); HR splits it later.
- **Bank, PAN and Aadhaar are kept apart** (decision C):
  - only the person, HR and the Company Admin see them, **not the Manager**;
  - HR / the Company Admin change them;
  - a change log says who changed which fields, never the values.
- **Checks** (decision H): PAN, IFSC, Aadhaar, bank account, mobiles, emails, passing year, experience.
  - A PAN or Aadhaar already on someone else **still saves, with a warning naming them**.
- **Each person's own weekly off** (decision E): one or more days, changed from a date.
  - **Payroll** counts this person's days: e.g. Tuesday off means Tuesdays aren't absent and Sundays are working days.
  - **Also by the person's own days:** labour cost (the hourly rate), the scorecard's attendance, the estimate's past days, and KRA tasks (routine items, daily updates, reminders, days overdue for escalation).
  - **A change can't start inside a month whose pay is already Processed or Paid.**
  - **Not changed:** the plant calendar, and lead reminders / discipline, stay on the company's days.
- **Profile pages** (HR's and the person's own) show the new sections.
  - HR edits them, including "Change weekly off" (days + from date).
  - The person edits their own family and education details.
  - HR sees **"Missing details"**: what the form asks that's still empty.
- **"Fill details from form responses"** (Add User, HR) (decision I):
  - upload the Google Form's response sheet (.xlsx);
  - each answer is matched by mobile, and the latest answer per person wins;
  - **a filled cell is saved, a blank one leaves the value**;
  - name / date of birth / gender / joining date only fill blanks;
  - a bad cell blocks the whole file;
  - every import has a batch and can be undone.
- **Fixed on the way:** Profile's "Employment Type" was always blank (it read the wrong name).

## Files
| Part | Files |
|---|---|
| Rules (pure) | `services/people/weeklyOff.js` (whose days on a date), `services/people/employeeChecks.js` (cleaning + checks) |
| Data | `models/User.js` (new fields + `weeklyOff`), new `models/EmployeePrivate.js` |
| Private record, weekly off, salary | `services/people/employeeDetails.js`, `controllers/employeeDetailsController.js`; routes in `auth-routes.js`: `GET/PUT /api/users/:id/private`, `PUT /api/users/:id/weekly-off`; `POST /users` now takes documents (`manpowerUpload`) |
| Add User / edit | `controllers/userController.js` (`extraDetailsFor`, `saveExtras`, `removeExtras`; the self-edit guard lists the second manager and official mobile) |
| Weekly off readers | `services/payroll/payrollCalc.js` (`dayKinds`), `payrollService.js`, `services/score/scoreService.js`, `services/crew/labourCalc.js` + `crewService.js`, `services/kraTasks/kraCalendar.js` (`isWorkingFor`, `weeklyOffOn`, `anyOwnWeeklyOff`), `kraRoutineService.js`, `kraTaskService.js` (`dayCtx`), `kraEscalation.js` |
| Import | `services/bulkImport/peopleDetailsImport.js`, `routes/bulkImport.routes.js` (`people-details`, HR with Employee Management edit), `scripts/undoPeopleDetailsImport.mjs` |
| Document types | `controllers/adminSettingsController.js` (defaults), `scripts/addHrmsDocTypes.mjs` (companies made before) |
| Client | `components/users/EmployeeExtras.tsx` (Add User's cards, checks, missing list), `components/users/EmployeeDetailsSections.tsx` (profile sections), `pages/hrms/AddUser.tsx`, `pages/hrms/Profile.tsx`, `pages/hrms/Employee/Profile/PersonalInformation.tsx`, `components/inventory/BulkImportDialog.jsx` (`peopleDetails`) |

## Choices made while building (within the decisions)
- **The weekly off has its own route** (HR / the Company Admin only). A Manager, who may edit their team's job details, doesn't set it.
- **The import's weekly off starts on the 1st of this month** (or the 1st after the last paid month), not on the import day. The answer describes the person's weekly off now, so this month's earlier days shouldn't count it as absence. A weekly off that's already in force isn't added again.
- **The import's identity fields** (name, date of birth, gender, joining date) only fill blanks, because HR's record wins. A different answer is shown as a note in the check.
- **"Reporting Manager 2"** is picked from the same list as the first (Managers). **Changed in the browser test (the user, 17 Dec):** the first is now labelled **"Reporting Manager 1"** (it approves, as before), and Manager 2 sits right beside it on Add User (Company & Job Details) and on both profiles (Job Information; edited in HR's Job Information box). Work Details keeps the official mobile and the weekly off.

## Tests
- **f71-details: 51 passed.**
  - the checks;
  - Add User with every field (person, private record, salary, documents, weekly off);
  - a refusal saves nothing and removes the upload;
  - the no-login path;
  - the duplicate warning;
  - who reads / writes Bank & ID;
  - the edits and the self guard;
  - weekly off changes and the paid-month refusal;
  - **the hand-worked Ramesh case (Dec 2026):** Tuesday off: 5 offs, 26 present, full ₹31,000; moved to Thursday from the 15th: off 1, 8, 17, 24, 31;
  - labour working days 26 vs 27;
  - KRA items on his own Sunday / Thursday.
- **f71-import: 25 passed.** Who may use it, problems block, matching (latest answer, unknown, shared mobile), blanks kept, HR's record kept, the import, a second check adds nothing, the undo exact.
- **Regression passed:** labour 34, score 50, scorecard 113, kratasks 43, f46-routine 19, f46-review 41, f63-task-number 28, people 123, peopleimport 21, hrname 4, sec-hr-fixes 22, kradaily-shifted 62.
- **Out of date, not this change:**
  - payroll (8 failed), crew (7) and hrroutes (2) get 403 "No edit permission for hrPolicy": their HR test users predate the HR-policy permission (commit 18573ea, 27 Nov);
  - kradaily (2) uses fixed November dates, and a KRA saved today doesn't apply to 30 Nov. Its date-shifted copy passes (62).
- **Client:** esbuild on each changed file; the full `vite build` is OK.
- **Dev:** `addHrmsDocTypes.mjs --db dev --yes` added the two types to 10 companies (a second dry run: 0).

## At the deploy
- `node scripts/addHrmsDocTypes.mjs --db prod` (dry run), then `--yes`.
- **DONE 18 Dec (after the deploy of b9904a6 / 76e52e1):** dry run 2 companies (4 → 6 types) → run: 2 changed → second dry run: 0. Backup of both settings rows: `db-backups/prod-before-f71-doctypes-2026-12-18/adminsettings-hrmsDocumentTypes.json`. **Undo:** `node scripts/addHrmsDocTypes.mjs --db prod --undo --yes` (removes only the two keys, where no document uses them).
- Nothing else: the new collection and its indexes build at start; people with no own weekly off behave exactly as before.

## Found while checking (not changed)
- **Add User never saved the profile picture of someone with a login:** `createUser` ignored the uploaded picture. The no-login path saves it.
- **One of production's 11 active people has no Employee ID.**
