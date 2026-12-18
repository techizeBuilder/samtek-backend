# Feature 71: browser test steps
- **Reload the app first. On dev test-1.** The two new document types are already added on dev.
- **People:** HR (test-1's HR), a Manager, and the new person you add in step 1 (give them a login).

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | HR | Add User → Gets a login: Yes. Fill the basics, then every new card: Family & Emergency, Company & Job Details: Reporting Manager 1 and 2 (side by side); Work Details (Official Mobile, Monthly Salary 25000, Weekly Off: tick Tue), Bank & ID, Education & Experience. Attach a Highest Qualification document. Save | "User Created". "Email" reads "Official Email (login)", "Address" reads "Current Address" |
| 2 | HR | Type a PAN like ABCD1234F, or an IFSC like SBIN1001234, and save | Red message under the field; nothing saved |
| 3 | HR | Open the new person's profile | Family & Emergency, Work Details ("Weekly Off: Tuesday · from <joining date>"), Education & Experience, Bank & ID with the values; "Missing details" lists only what you left empty; Employment Type shows (it was always blank before) |
| 4 | HR | Salary Structure page: the new person | Basic 25000, the rest 0 |
| 5 | HR | Document Verification: the new person | The qualification document, already Verified. The list of types has Highest Qualification and Experience Letter |
| 6 | HR | Profile → Work Details → "Change weekly off": Thu, from the 1st of next month. Save | "Weekly off saved: Thursday from …"; the history shows both |
| 7 | HR | Change weekly off again, with a date in a month whose payroll is Processed (if any) | Refused: "pay up to … is already processed … can start from …" |
| 8 | HR | Profile → Bank & ID → pencil: change the IFSC | Saved; "Last changed by <you> … (ifsc)" |
| 9 | HR | Add a second person with the same PAN | Created, plus a "Please check" message naming the first person |
| 10 | Manager (the person's Reporting Manager) | Open the person's profile | Family, Work, Education shown; **no Bank & ID card** |
| 11 | The new person | My profile (Personal Information) | The new sections, and **their own Bank & ID**; the pencil on Family & Emergency / Education works; Work Details and Bank & ID have no pencil |
| 12 | HR | Payroll for this month: the new person | Their Tuesdays are weekly offs, not absences; with the company on Sunday, their Sundays count as working days |
| 13 | HR | Add User → "Fill details from form responses" → Download template. Fill 3 rows: one existing person's mobile with a blood group and a bank name, one unknown mobile, one with Weekly Off "Rotational". Check file | The "Rotational" row is a problem (row + column); nothing can be imported |
| 14 | HR | Fix the Weekly Off to "Sunday", check again, then Import | Ready: 1 person; the unknown mobile listed under "Not filled in"; after import "Imported 1 people" and a batch name; the person's profile shows the blood group and bank |
| 15 | HR | Better: download the real form's response sheet (Google Sheets → File → Download → .xlsx) and check it (don't import on dev unless the people exist) | Each answer is matched or listed with the reason |

## Log
- 17 Dec: built; f71-details 51, f71-import 25; regression in the changes doc; dev document types added (10 companies).
- 17 Dec: **browser test steps 1–14 PASSED** (the user, dev test-1; HR, test manager and the new person):
  - 1: everything saved, the photo too; no document attached that time;
  - 2: formats caught;
  - 3: the profile with "all filled in" and Employment Type showing;
  - 4: Basic 25000;
  - 5: the 2 new document types;
  - 6: weekly off Thu from 17 Dec, then Tue from 1 Jan (history);
  - 7: refused inside a processed November (a test payroll row, removed after);
  - 8: IFSC change logged "(ifsc)";
  - 9: the PAN warning, and the Highest Qualification document saved Verified;
  - 10: the Manager sees no Bank & ID;
  - 11: the person sees their own Bank & ID and edits family / education only;
  - 12: payroll's own calculation on his record: Dec offs Thu 17/24/31, Sundays 20/27 working; Jan offs Tuesdays;
  - 13: "Rotational" blocks, the unknown mobile is listed;
  - 14: 2 people filled (batch pdetails-20261217-155325), the DOB kept as HR's (a note).
  - **Changed during the test:** "Reporting Manager 1 / 2" side by side.
  - **Step 15** (the real response sheet) waits for production. Test files: `D:/cs/db-backups/f71-browser-test-2026-12-17/`.
- 17 Dec, after the test (the user, as recommended):
  - the import no longer notes a name that differs only in capitals / spaces;
  - days are shown Monday-first ("Saturday & Sunday"); stored days are unchanged.
  - f71-import 25, f71-details 51 pass again.
