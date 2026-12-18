# Feature 71: employee details from HR's Google Form (plan)

## Context
- **What HR asked for:** every field on their "Employee Management" Google Form in the ERP, alongside Employee ID and Device Code.
  - The form has 33 questions plus a document upload. 12 fields already exist; 21 are new.
- **Decisions:** all made on 17 Dec, recorded in `server/docs/client-features-2026-12/71-employee-details-logic.md`.
  - E: each person has their own weekly off, which payroll uses, for everyone. Days are fixed, change with a "from" date, and can be more than one.
  - A–D and F–I as recommended.
- **Outcome:** HR can record the whole form for each person on Add User and Profile, and can fill in the 11 people already on production from the form's response sheet.
  - Bank / PAN / Aadhaar are seen only by the person, HR and the Company Admin.
  - Payroll and the other day counts honour each person's own weekly off.

## Slice 1: server
### 1a. New fields on the person (`models/User.js`), all optional (B)
| Group | Fields |
|---|---|
| Personal | `relativeName` (Father/Mother/Spouse), `maritalStatus` (Single / Married / Divorced / Widowed), `bloodGroup` (8 groups), `personalEmail`, `permanentAddress` |
| Emergency | `emergencyContact: { name, relation, mobile }` |
| Job | `reportingManager2` (ref User; a record only, D), `officialMobile` |
| Background | `qualification`, `passingYear`, `previousCompany`, `previousDesignation`, `experienceYears` |
| Weekly off | `weeklyOff: [{ days: [0..6] \| null, from: 'YYYY-MM-DD', by, at }]`. `null` = the company's; an empty list = the company's |

- **Existing fields:**
  - Official Mail = the existing login `email` (A); Current Address = the existing `address`.
  - Department, designation and manager stay pickers.
- **Self-edit guard** (`updateUser`, the "Security E2" list): `reportingManager2`, `officialMobile` and `weeklyOff` join the job fields only HR / the Company Admin set.
  - A person may still edit their own personal, emergency and background fields.

### 1b. Bank / PAN / Aadhaar in a separate record (C)
- **New model `models/EmployeePrivate.js`:**
  - fields: `{ companyId, user (unique), bankName, accountNumber, ifsc, pan, aadhaar, changes: [{ at, by, fields[] }] }`;
  - the change log lists only which fields changed, never their values;
  - indexes `{companyId, pan}` and `{companyId, aadhaar}`, for the duplicate warning.
- **New routes** `GET` / `PUT /api/users/:id/private` (in `auth-routes.js`, next to `/users/:id`):
  - **read:** the person, HR / Company Admin / Super Admin (`isAdminTier` / `isSuperAdmin`, `services/access/companyAccess.js`), same company only. **Not the Manager**; everyone else gets 404;
  - **write:** HR / Company Admin / Super Admin only.
- **Checks (H)**, in a new `services/people/employeeChecks.js`, shared with the import:
  - PAN `AAAAA9999A`, IFSC `AAAA0XXXXXX`, Aadhaar 12 digits, mobiles 10 digits, emails valid;
  - a PAN or Aadhaar already on someone else in the company still saves, and the reply carries a `warnings[]` line naming that person.
- **Salary** stays in `SalaryStructure` (already separate).

### 1c. Add User creates the extras (F, G)
- **`createUser` / `createManpower`** (`controllers/userController.js`) take the 1a fields and the bank / ID fields. They write the `EmployeePrivate` record and, when Monthly Salary is given, a `SalaryStructure { basic: amount }`.
  - The salary follows `addSalaryStructure`'s rules plus `refillLabour` (`controllers/salaryStructureController.js`); that's moved into a small shared function so both paths use it.
  - **On failure:** the same clean-up as `createManpower` (no transactions on a standalone Mongo).
- **Documents for everyone (G):**
  - `POST /users` uses `manpowerUpload` (`middleware/upload.js`) in place of `profileUpload.single`;
  - HR's uploads are saved `VERIFIED`, as `createManpower` does;
  - Aadhaar stays required only for people with no login.
- **Two new document types,** "Highest Qualification" (`QUALIFICATION`) and "Experience Letter" (`EXPERIENCE_LETTER`):
  - added to `DEFAULT_HRMS_DOCUMENT_TYPES` (`controllers/adminSettingsController.js`);
  - a one-time script `scripts/addHrmsDocTypes.mjs --db dev|prod [--yes]` adds them where missing (dev now; production is a deploy step).

### 1d. Each person's weekly off (E)
- **New `services/people/weeklyOff.js`:**
  - `offDaysOn(person, day, companyDays)` returns the days of the latest entry with `from ≤ day`, else the company's;
  - `isOffFor(person, day, companyDays)`.
- **Payroll** (`services/payroll/payrollCalc.js` `dayKinds`): `offDay` uses `offDaysOn(person, date, weeklyOffDays)`. People on the device still follow the device's WO, as today.
  - `loadCompanyInputs` / `payFor` (`payrollService.js`) load and pass `weeklyOff`.
- **Scorecard** (`services/score/scoreService.js` ~335) and **the estimate's past days** (`services/estimate/history.js` ~342): pass `person.weeklyOff`. The plant calendar (`planner.js`) is unchanged.
- **Labour cost** (`services/crew/labourCalc.js`): `workingDaysIn` / `hourlyRate` / `personLabour` count working days per date with the person's days. `priceRun` and `refillMissingLabour` (`crewService.js`) load `weeklyOff`.
- **KRA tasks:** `calendarFor` (`services/kraTasks/kraCalendar.js`) gains `isWorkingFor(person, day)`, meaning not a holiday and not this person's off day.
  - **Used in:** routine creation and missed-marking (`kraRoutineService.js`), the daily-update check (`kraTaskService.js` `dayCtx` / `needsUpdate`), working-days-overdue (`kraEscalation.js`) and the reminders.
  - **The company-wide "not a working day" gate becomes "a holiday".** On a weekday that's off for the company, people whose own days make it a working day still get their items.
- **Unchanged:** lead reminders / lead discipline (`services/leads/*`) stay on the company calendar (not in E3).
- **Changing a person's days:**
  - the `from` date defaults to today;
  - it is refused inside a month whose payroll row for this person is Processed or Paid (`models/Payroll.js` status), so saved pay never disagrees with the days.

## Slice 2: screens (frontend `client/src/pages/hrms/`)
- **`AddUser.tsx`:**
  - new groups for Family & Emergency, Bank & ID, Education & Experience, and Weekly Off (day ticks, "Same as the company (Sunday)" ticked by default, from = the joining date);
  - Monthly Salary; Reporting Manager 2; Official Mobile; Permanent Address with "Same as current";
  - "Email" becomes "Official Email (login)", plus Personal Email;
  - document uploads for everyone, and the dropdowns as in 1a;
  - format checks as in H.
- **`Profile.tsx`:**
  - the new sections, each with an edit modal (reusing its `Section` / `Info` / `Modal` / `Input`);
  - Bank & ID loads from `/users/:id/private` and is shown only when that returns (so never to the Manager);
  - Weekly Off shows the current days and their history, editable by HR;
  - **"Missing details"** for HR: the form's fields still empty for this person.
  - **Also fixed** (the found bug, the same line): "Employment Type" reads `employeeType`.

## Slice 3: fill from the form's response sheet (I)
- **New `services/bulkImport/peopleDetailsImport.js`,** mounted as `people-details` in `routes/bulkImport.routes.js` (gate `hrPeopleAdd`).
  - It reuses `readSheet` / `ImportError` / `sortProblems` from `services/bulkImport/common.js`.
- **Columns:**
  - the form's question texts exactly (Google Sheets → Download → .xlsx, first sheet);
  - department, designation, managers, salary and the Drive file links are ignored and listed as "not imported";
  - documents are added by hand, since Drive links need a sign-in.
- **Matching rows to people:**
  - each row is matched to a person by **Mobile Number** (last 10 digits) in the company;
  - when a person answered more than once, the **latest Timestamp** wins.
- **Check step lists:** rows matched (name + employee ID), not matched, two people with the same mobile, and format problems (1b checks).
- **Import:**
  - **filled cells overwrite, blank cells leave the value alone**;
  - bank / ID go to `EmployeePrivate`, weekly off as an entry from the import day;
  - every person written is marked with a batch for an undo (`--undo <batch>` script, like the lead backfills).
- **Screen:** a "Fill details from the form's responses" button next to the existing people import, using its dialog.

## Docs
- `71-employee-details-plan.md` (a copy of this plan), `71-…-changes.md`, `71-…-test-roadmap.md`;
- a README row; the daily report; memory.

## Verification
- **New suite `f71-employee-details`** (from the scratchpad kit, run through the resolve hook):
  - create with every field, for login and no-login people, including the salary structure and documents;
  - the private record: self / HR / Company Admin read it, the Manager and others get 404;
  - formats, and the duplicate PAN / Aadhaar warning;
  - self-edit refused for job fields, allowed for personal ones;
  - **the hand-worked Ramesh case, December 2026:** company Sunday, Ramesh Tuesday from 1 Dec.
    - Not on the device and present on every other day: Sundays count as present, Tuesdays as weekly off, and no pay is cut.
    - A change to Thursday from 15 Dec gives Tuesday off before the 15th and Thursday from it;
  - a backdate into a Processed month is refused;
  - labour hourly rate with the person's days; a KRA routine item is skipped on the person's own off day and given on the company's off day;
  - the import: check and import by mobile, the latest timestamp wins, blanks are kept, the undo is exact.
- **Regression:** the kit's payroll, labour-cost / crew, scorecard, KRA task (f46, f63), people import, no-login people, document verification and security user-access suites.
- **Client:** esbuild on each changed file, then the full `vite build`.
- **Browser test** afterwards, from the test roadmap on test-1.
- **Deploy steps:** `addHrmsDocTypes.mjs --db prod` (dry run first). The response-sheet import is HR's own action.
