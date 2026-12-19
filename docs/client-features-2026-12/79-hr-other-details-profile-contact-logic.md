# Feature 79: HR's "Other Details", and the profile's contact / work split + joining date (logic note)
19 Dec 2026.
- **The request (the client, through the user), on feature 71's Add User and profile:**
  1. **An "Other" field** for extra details HR wants to record about a person. The client's examples: the company gave a bank account to the Accounts Head, or a mobile to the Sales Head.
  2. **Profile corrections** (HR's profile, `/hrms/SuperAdmin/employees/profile/:id`):
     - the joining date can't be edited;
     - **Contact Information** should show the **personal** email and **personal** mobile;
     - **Work Details** should show the **official** email and **official** mobile.

## Today (code + dev read, 19 Dec)
- **The fields on a person:**
  - `email` is the **official email and the login** (feature 71, decision A);
  - `mobile` is the number Add User asks for. The no-login card already calls it "Personal Mobile". It's also the number the F71 import matches on;
  - `personalEmail` and `officialMobile` came with feature 71 (optional; only 1 person on dev has either filled).
- **HR's profile (`pages/hrms/Profile.tsx`) today:**
  - **Contact Information:** Official Email (`email`), Mobile (`mobile`), Current Address. The pencil edits email + mobile; the address isn't in that box.
  - **Family & Emergency** (feature 71's sections, `components/users/EmployeeDetailsSections.tsx`): has **Personal Email**.
  - **Work Details:** Official Mobile + Weekly Off.
- **The person's own page** (`pages/hrms/Employee/Profile/PersonalInformation.tsx`): the same Contact box (Official Email, Mobile) and the same feature 71 sections.
- **Joining date:**
  - shown as "Joined on …" under the photo;
  - **no box edits it** on either profile;
  - **the server already accepts it** from HR / the Company Admin on `PATCH /users/:id` (a person changing their own is refused, security E2);
  - **payroll uses it:** days before joining aren't counted. Changing it would make a month already Processed or Paid disagree with its pay;
  - probation's end date is its own field (not worked out from the joining date).
- **Nothing like "Other details"** exists on a person.

## Recommendations
| | Question | Recommended |
|---|---|---|
| **A** | **Other Details: its shape** | **A list of rows**, each: **What** (e.g. "Company bank account", "Company mobile"), **Details** (e.g. "HDFC …1234, net banking", "98xxxxxx21, Jio"), **Given on** (date, optional). HR adds, edits or removes rows. A list reads better than one text box when there are several things, and each can be removed when it's taken back |
| **B** | **Who sees it** | **The person, HR and the Company Admin**, like Bank & ID: it can hold account numbers. **Not the Manager.** Stored with the Bank & ID record (`EmployeePrivate`), which has that rule and the change log already |
| **C** | **Where** | **Add User** (a new "Other Details" card, rows optional) and **both profiles** (HR edits; the person only sees). In "Missing details"? **No** (it's extra, not part of the form) |
| **D** | **Contact Information** | **Personal Email** (`personalEmail`), **Personal Mobile** (`mobile`), Current Address. The pencil edits these three (the address too, missing today). **Personal Email moves out of Family & Emergency** |
| **E** | **Work Details** | **Official Email (login)** (`email`), **Official Mobile** (`officialMobile`), Weekly Off. HR's pencil edits the official email and mobile. A changed official email = a changed login, so the box says so |
| **E2** | **Add User's labels** | "Mobile" → **"Personal Mobile"**, so Add User and the profile say the same (no data change) |
| **F** | **Joining date** | **HR / the Company Admin edit it** in Job Information (not the Manager, not the person). **Refused when the change would touch a month whose pay is already Processed or Paid** (the same rule as the weekly off). The "Joined on" line updates |

- **No production data change** for A–F: new optional data only; `mobile` stays the same field.

## Decisions (the user, 19 Dec): ALL as recommended. **BUILT 19 Dec:** [changes](79-hr-other-details-profile-contact-changes.md) · [test](79-hr-other-details-profile-contact-test-roadmap.md)
- **A:** a list of rows (What / Details / Given on). **B:** the person, HR and the Company Admin (not the Manager), kept with Bank & ID. **C:** Add User + both profiles; not in "Missing details". **D / E / E2:** the contact / work split as described, Add User's "Mobile" → "Personal Mobile". **F:** HR / the Company Admin edit the joining date; refused when it touches a month already Processed or Paid.
