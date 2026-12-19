# Feature 79: HR's "Other Details", the profile's contact / work split, and the joining date (plan)

## Context
- **The client, on feature 71's Add User and profile (through the user, 19 Dec):**
  1. **An "Other" field** for extra things HR records about a person, e.g. a company bank account given to the Accounts Head, or a company mobile given to the Sales Head.
  2. **Profile corrections:**
     - the joining date can't be edited;
     - Contact Information should show the **personal** email and mobile;
     - Work Details should show the **official** email and mobile.
- **Logic note + decisions (all as recommended, 19 Dec):** `server/docs/client-features-2026-12/79-hr-other-details-profile-contact-logic.md`.
  - **A:** rows of What / Details / Given on.
  - **B:** seen by the person, HR and the Company Admin, not the Manager; kept with Bank & ID.
  - **C:** on Add User and both profiles; not in "Missing details".
  - **D / E / E2:** the contact / work split; Add User's "Mobile" becomes "Personal Mobile".
  - **F:** the joining date is edited by HR / the Company Admin, refused when it touches a month already Processed or Paid.
- **No production step:** new optional data only; the `mobile` field stays as it is.

## Server
### Other Details (A, B, C)
- **`models/EmployeePrivate.js`:** add `otherDetails: [{ _id: false, what, details, givenOn /* 'YYYY-MM-DD' or '' */ }]`, default `[]`.
- **`services/people/employeeChecks.js`:**
  - **new `cleanOtherDetails(v)`:** takes an array, or a JSON string (Add User posts FormData). It trims each row and drops all-empty rows.
    - Refused: What empty while Details is filled; What over 80 or Details over 300 characters; a bad date; more than 20 rows.
  - **`cleanPrivate`** cleans `otherDetails` when it's sent.
  - **`PRIVATE_LABELS.otherDetails`** = "Other details".
  - **Not in `PRIVATE_FIELDS`:** that list drives feature 71's sheet import and its undo, which stay as they are.
- **`services/people/employeeDetails.js`:**
  - `shape()` returns `otherDetails` (`[]` when none);
  - `writePrivate` compares arrays as JSON, so an unchanged list isn't logged as a change;
  - the change log records "otherDetails" (field names only, as now).
  - The rules are reused unchanged: `readPrivate` / `savePrivate`, `canReadPrivate` (the person, HR, the Company Admin) and `canWriteDetails` (HR, the Company Admin).
- **`controllers/userController.js`, `extraDetailsFor`:** `privateSet` also drops an empty list (`[]` is truthy). Both create paths (Add User with login, and without) already go through it.

### Joining date (F), in `updateUser`
- **When `joiningDate` is sent and differs (by India day) from the stored one:**
  - **Only the Super Admin and the admin tier** (HR-Admin, Company Admin) may change it. Anyone else gets 403: "The joining date is set by HR." The person's own change is already refused (security E2).
  - **Paid-month check:** refused with 400 when a `Payroll` of this person with status Processed / Paid exists **in a month between the old and new dates' months** (inclusive). Message: "… pay for November 2026 is already processed. The joining date can't move into or across a processed month."
  - It's a precise version of the weekly-off rule (`earliestWeeklyOffChange` in `employeeDetails.js`). A small helper `processedMonthBetween(userId, fromDay, toDay)` goes next to it.
- **Clearing the joining date:** stays as today (`null`). The check uses the old date's month only.

## Client
- **`components/users/EmployeeDetailsSections.tsx`** (shared by HR's profile and the person's own page):
  - **Family & Emergency:** Personal Email removed (display and modal).
  - **Work Details:** **Official Email (login)** (`email`) + Official Mobile + Weekly Off.
    - HR's modal edits the official email and mobile, with the note "This email is the login. Changing it changes how they sign in."
  - **New "Other Details" section**, under Bank & ID, shown only when `priv` loaded (the same access as Bank & ID):
    - **A table:** What / Details / Given on, or "None recorded".
    - **HR's pencil** opens a rows editor (add / remove rows), saved with `PUT /users/:id/private { otherDetails }`. The change log line already shown covers it.
- **`pages/hrms/Profile.tsx` (HR):**
  - **Contact Information:** Personal Email (`personalEmail`), Personal Mobile (`mobile`), Current Address.
    - The modal edits those three (`form` gets `personalEmail` + `address`; `updateUser({ personalEmail, mobile, address })`).
  - **Job Information modal:** a **Joining Date** box, only for the admin tier (the stored user's role). It's sent only when changed, so a Manager's Job Information save isn't refused.
- **`pages/hrms/Employee/Profile/PersonalInformation.tsx` (the person's own page):**
  - the same Contact box and modal (Personal Email, Personal Mobile, Address);
  - **the person no longer edits their official (login) email here.** It sits in Work Details, which HR edits (decision E).
- **`components/users/EmployeeExtras.tsx` + `pages/hrms/AddUser.tsx`:**
  - a new **"Other Details"** card with rows (`otherDetails: []` in `EMPTY_EXTRAS`), checked in `validateExtras` (What needed when Details is filled);
  - `appendExtras` posts the filled rows as JSON;
  - `missingDetails` is unchanged;
  - Add User's "Mobile" label → **"Personal Mobile"**.

## Docs
- `79-…-plan.md` (a copy), `-changes.md`, `-test-roadmap.md`; README row; daily report; memory.

## Verification
- **`f79-hr-details` (a server suite, run from the scratchpad kit like f71-details, on dev test-1):**
  - **Other Details:**
    - HR saves rows (cleaned, empty rows dropped);
    - refusals (no What, too long, a bad date, over 20);
    - the person reads their own; the Manager gets 404; another company 404; a salesperson can't write (403);
    - the change log says "otherDetails" without values; an unchanged save logs nothing;
    - Add User with rows (FormData JSON) saves them, and with none makes no private record;
    - Bank fields are untouched by an Other Details save, and the reverse.
  - **Joining date:**
    - HR changes it (no payroll) → saved;
    - a Manager → 403; the person → 403 (existing);
    - a Processed month between old and new → 400;
    - a change entirely after the last processed month → saved;
    - the same date re-sent → saved, no check.
  - **Cleanup:** test people and payroll rows removed at the end (fake email domains only, per the email rule).
- **Regression:** f71-details 51, f71-import 25 (the shared checks / private record), hrname 4, sec-hr-fixes 22, people 123.
- **Client:** esbuild on each changed file, then the full `vite build`.
- **Browser (dev test-1, HR), in the test roadmap:**
  - profile Contact / Work boxes;
  - edit personal / official details;
  - add Other Details rows;
  - the joining date edit and the refusal on a processed month;
  - the person's own page (sees Other Details, can't edit it, Contact shows personal);
  - a Manager doesn't see Other Details;
  - Add User's card and the "Personal Mobile" label.
