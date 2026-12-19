# Feature 79: HR's "Other Details", the profile's contact / work split, and the joining date (changes)
19 Dec 2026.
- **Logic note:** [79-hr-other-details-profile-contact-logic.md](79-hr-other-details-profile-contact-logic.md) (A–F, all as recommended). **Plan:** [79-hr-other-details-profile-contact-plan.md](79-hr-other-details-profile-contact-plan.md).
- **Test steps:** [79-hr-other-details-profile-contact-test-roadmap.md](79-hr-other-details-profile-contact-test-roadmap.md).
- **No production step:** the new data is optional and made on first save; `mobile` stays the same field.

## What changed, in plain words
- **"Other Details"**: rows of **What / Details / Given on**, for things the company gives a person or HR wants recorded.
  - E.g. "Company bank account · HDFC …1234, net banking" for the Accounts Head, "Company mobile · 98xxxxxx21, Jio" for the Sales Head.
  - **On Add User** (a new card) and **on both profiles** (a new section under Bank & ID).
  - **HR and the Company Admin** add, change or remove rows (remove one when the thing is taken back). Up to 20 rows; "What" is needed when a row has anything in it.
  - **Seen only by the person, HR and the Company Admin** (not the Manager), like Bank & ID. The section says when it was last changed and by whom, never what.
- **Contact Information** (both profiles) now shows **Personal Email, Personal Mobile, Current Address**.
  - Its pencil edits those three; before, it edited the official email and had no address on HR's page.
  - Personal Email left Family & Emergency.
- **Work Details** now shows **Official Email (login), Official Mobile, Weekly Off**.
  - HR's pencil edits the official email and mobile. The box warns that the email is the login.
  - **The person can no longer change their own official (login) email** from their page; HR does.
- **The joining date can be edited**: HR / the Company Admin, in Job Information on HR's profile.
  - **Refused when the change would move into or across a month whose pay is already Processed or Paid** (payroll counts the days from the joining date), with the month named.
  - A Manager can't change it (the server says "set by HR"), and neither can the person (as before).
  - A Manager's Job Information save still works: the date is only sent when HR changed it.
- **Add User:** "Mobile" is now **"Personal Mobile"** (the same field). HR's "Missing details" says "Personal Mobile" too.

## Files
| Part | Files |
|---|---|
| Server | `models/EmployeePrivate.js` (`otherDetails`); `services/people/employeeChecks.js` (`cleanOtherDetails`, `cleanPrivate` takes it, `PRIVATE_LABELS.otherDetails`; not in `PRIVATE_FIELDS`, so feature 71's sheet import and undo are unchanged); `services/people/employeeDetails.js` (`shape` returns it, `writePrivate` compares lists as a whole, new `processedMonthBetween`); `controllers/userController.js` (`extraDetailsFor` drops an empty list; `updateUser`'s joining-date rule) |
| Client | `components/users/EmployeeExtras.tsx` (`OtherRowsEditor`, `filledOthers`, `otherRowsError`, the Add User card, the check, the form post); `components/users/EmployeeDetailsSections.tsx` (Work Details with the official email, Personal Email out of Family, the Other Details section + editor, each card's own "last changed"); `pages/hrms/Profile.tsx` (Contact = personal; Joining Date in Job Information for the admin tier); `pages/hrms/Employee/Profile/PersonalInformation.tsx` (Contact = personal); `pages/hrms/AddUser.tsx` ("Personal Mobile") |

- **Backups:** scratchpad `pre139/`, `pre139fe/`. Patches `kit/p139a.cjs`–`p139e.cjs`.

## Tests
- **f79-hr-details: 35 passed:**
  - the checks;
  - Add User with rows / without (no private record) / a bad row (nobody made);
  - the profile save (the bank details untouched, and the reverse);
  - the change log (names only, nothing for an unchanged save);
  - the Company Admin;
  - who reads / writes (the person reads only, the Manager 404, another company 404, a colleague can't);
  - the joining date: HR saves; the Manager 403 "set by HR"; the person 403; the same date re-sent by the Manager's form saves; across / into a Processed month 400 naming it; a Draft month doesn't lock; a Paid month locks.
- **Regression:** f71-import 25, hrname 4, sec-hr-fixes 22, people 123 passed. f71-details: 48 of 51; the 3 failures come from the suite's fixed KRA date (`effectiveFrom: 2026-12-17`, now in the past), not this change. Its copy dated today (`kit/f71-details-shifted-test.mjs`) passes 51.
- **Client:** esbuild on each file; the full `vite build` OK.

## Choices made while building (within the decisions)
- **Add User keeps Personal Email in its Family & Emergency card** (only the profiles moved it), so the form HR fills from the Google Form keeps its order.
- **Someone with no login has no official email.** The Work Details box only sends the email when it was changed, so an empty one is never saved over the login index.
