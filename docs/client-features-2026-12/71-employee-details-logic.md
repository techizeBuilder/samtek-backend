# Feature 71: the employee details HR's Google Form asks for (logic note)
17 Dec 2026.
- **The request (the client's HR, through the user):** "We need all the details mentioned in this form to be integrated into our ERP, along with Employee ID & Device Code (already existing)." The form is "Employee Management", a Google Form, last date 19/12/2026 (read from the user's screenshots; the link needs a Google sign-in).
- **Decisions:** ALL decided 17 Dec. E by the client + the user; A–D and F–I as recommended (the user).

## The form (33 questions + one upload)
- **Personal:** Full Name\*, Date of Birth\*, Gender\* (dropdown), Father/Mother/Spouse Name, Marital Status (dropdown), Mobile Number\*, Email ID (Personal)\*, Current Address\*, Permanent Address\*.
- **Emergency:** Emergency Contact Person Name\*, Relation\*, Emergency Contact Number\*, Blood Group\* (dropdown).
- **Job:** Date of Joining\*, Department\*, Designation\*, Reporting Manager 1\*, Reporting Manager 2\*, Employment Type\* (dropdown), Official Mail (Company) Allotted\*, Official Mobile Number (Company) Allotted\*, Weekly Off\*, Monthly Salary\*.
- **Bank and ID:** Bank Name\*, Bank Account Number\*, IFSC Code\*, PAN Number\*, Aadhar Number\*.
- **Background:** Highest Qualification\*, Passing Year\*, Previous Company\*, Previous Designation\*, Total Work Experience (Years)\*.
- **Documents\*:** one upload, up to 5 files, 10 MB each: PAN Card, Aadhar Card, Bank Passbook photo / cancelled cheque, Highest Qualification, Previous Company Experience Letters (if applicable).
- \* = required on the form. Department, Designation and the managers are free text there. **The dropdowns' choices weren't visible** in the screenshots.

## Today (code read 17 Dec)
- **Already on a person (`models/User.js`, Add User `pages/hrms/AddUser.tsx`, Profile `pages/hrms/Profile.tsx`):**
  - Full Name, Date of Birth, Gender (Male / Female / Other), Mobile, Joining Date;
  - Email: **one, the login email** (optional for people with no login);
  - Address: **one** field;
  - Department, Designation: HR's own lists;
  - Reporting Manager: **one**, picked from people. It approves leave / attendance / expenses / travel and reviews KRA tasks (feature 46);
  - Employment Type: Full-Time / Part-Time / Intern / Contract;
  - Employee ID (made automatically, e.g. EMP-SAM-0006) and Device Code.
- **Salary:** a separate Salary Structure (`models/SalaryStructure.js`: Basic, HRA, Other Allowance + deductions). Payroll's gross = Basic + HRA + Other (`services/payroll/payrollCalc.js` `computePay`).
- **Documents:** typed uploads with verification (`models/UserDocument.js`, types in Admin Settings → HRMS document types). Add User offers them **only for people with no login**; the others upload on Document Verification.
- **Weekly off: one for the whole company** (`AttendancePolicy.weeklyOffDays`, Sunday by default). People on the attendance device follow the device's own WO. Read by:
  - payroll's day rules (`dayKinds`: an off day is neither worked nor absent);
  - labour cost (`services/crew/labourCalc.js`: hourly rate = gross ÷ the month's working days);
  - the scorecard's attendance (`services/score/scoreService.js`);
  - KRA task working days (`services/kraTasks/kraCalendar.js`);
  - the delivery estimate (a person's past days in `services/estimate/history.js`; the plant's calendar in `planner.js`).
- **Who reads a person's full record** (`getUserById`): the person, HR, the Company Admin, the Super Admin **and the person's own Manager**. Everyone else in the company gets a short card. About 49 server files read the User record; some return it whole.
- **Not anywhere:** the 21 other fields (bank, PAN, Aadhaar number, emergency contact, blood group, etc.).

## Production (read 17 Dec)
- **11 active people**, all with a login. Employee ID 10 of 11, Device Code 0, Reporting Manager 7, Address 2, Employment Type 1 ("Full-Time").
- **Salary Structures: 0. Uploaded documents: 0.**
- **Document types:** Aadhaar Card, PAN Card, 12th Marksheet, Bank Passbook.

## Decisions
| | Question | Decided (17 Dec) |
|---|---|---|
| **A** | The form's two emails | **The login email is the Official Mail;** Personal Email is a new field. A person with no login may have neither |
| **B** | Required fields | **Today's required fields stay; the new ones are optional.** Each profile shows HR a "missing details" list. (The form's "everything required" would stop HR creating anyone until every detail is in hand) |
| **C** | Who sees bank, PAN, Aadhaar, salary | **The person, HR and the Company Admin only,** not the Manager. Kept in **a separate record**, read only by them, so no other screen can carry it by accident. Elsewhere: the last 4 digits |
| **D** | Reporting Manager 2 | **A record on the profile only;** approvals stay with Manager 1 |
| **E** | Weekly Off | **DECIDED (the client + the user, 17 Dec): each person's own, used by payroll,** for everyone (staff and manpower). Empty = the company's |
| **E1** | How it changes | **DECIDED: fixed days, changed now and then with a "from" date;** past dates keep the old days |
| **E2** | How many days | **DECIDED (the user): one or more** (ticks, like the company setting) |
| **E3** | Where it applies | **DECIDED (Claude's recommendation): everything that counts this person's days:** payroll, labour cost, scorecard attendance, KRA task working days, the estimate's past days of the person. The plant's calendar stays the company's. People on the device still follow the device's WO |
| **F** | Monthly Salary | **Add User's Monthly Salary creates the Salary Structure** with the whole amount as Basic; HR splits it later. (Or: a display-only figure) |
| **G** | Documents | **Upload on Add User for everyone,** not only no-login people; add **Experience Letter** and **Highest Qualification** types |
| **H** | Checks | PAN (AAAAA9999A), IFSC (AAAA0XXXXXX), Aadhaar 12 digits, mobiles 10 digits; **a warning** when a PAN or Aadhaar is already someone else's |
| **I** | The 11 people already in | **The people import fills them from the form's response sheet,** matched by mobile, empty cells left alone |

## What follows
- **Current Address = today's Address;** Permanent Address is new, with "same as current".
- **Department, Designation, the managers stay picked from lists,** not free text.
- **Dropdown lists:** Marital Status Single / Married / Divorced / Widowed; Blood Group the 8 groups; Gender and Employment Type as today. To confirm against the client's form.
- **Employee ID and Device Code:** unchanged.

## Found while checking (not changed)
- **The Profile page's "Employment Type" is always blank:** it reads `employmentType`, the record keeps `employeeType`. Saving works.
- **One of production's 11 active people has no Employee ID.**
