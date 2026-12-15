# Feature 53: history + campaign owner, browser test steps (dev test-1)
Restart the backend, reload the app, sign in again.
- **test-1 people:**
  - Company Admin rahulpramanik007007@gmail.com
  - Sales Head testsalesadmin@gmail.com
  - Salesperson newtestsalesemployee@gmail.com
  - A Marketing Head / Employee if test-1 has them (else the Company Admin covers the head's steps)

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | Salesperson | Edit Buyer: change the mobile (type "+91 9…" with spaces), the city; save | Lead History: "Details Edited: Mobile: … → …; City: … → …" with your name |
| 2 | Salesperson | Edit Buyer again, change nothing, save | No new "Details Edited" line |
| 3 | Salesperson | Change the address | "Address edited" (no before / after) |
| 4 | Company Admin | Campaigns → New campaign | An **Owner** select (default: you); pick someone; save; the list shows "Owner: …" under the name |
| 5 | Company Admin | Edit it: tick Paused, save; untick and set an end date, save | The edit dialog's **Edit history**: "Paused", then "Resumed; End: – → …" with your name |
| 6 | Marketing Employee (if any) | Edit a campaign | Owner shown read-only; other edits save and appear in the history |
| 7 | Company Admin | Owner filter: Mine / a person | Only those campaigns; CSV has an Owner column |
| 8 | – | (I run the morning campaign check for test-1) | The "no new leads" bell also reaches the campaign's owner |

## Log
- **15 Dec, by script on the user's word** (`_f53_steps.mjs` in the kit), through the running server on test-1. **All passed.** The look (Owner select, read-only owner, CSV column) is screen-only: browser test later.
  - **Made for the test:** a user **ZZ Marketing Employee** (zz-marketing-employee@zz-test.invalid, made-up address; kept for features 59 / 60, removed after) and a test campaign (source "ZZ No Such Source", so no lead links to it; deleted at the end).
  - **1:** salesperson 1 on LD-13446: "+91 9xxxx xxxxx" with spaces through the server (Edit Buyer's box itself takes 10 digits only) → saved as 10 digits; "Mobile: 9716778126 → 9678431700; City: – → Bhopal" with their name.
  - **2:** the same values again → no new line. **3:** the address → "Address edited".
  - **4:** the Owner list (CA, Marketing Head, the ZZ Marketing Employee, …); saved with owner ZZ Marketing Employee; the list shows it.
  - **5:** Edit history "Paused", then "Resumed; End: – → 4 Jan 2027" by Rahul Pramanik.
  - **6:** the Marketing Employee changing the owner → 403 "Only the Company Admin or Marketing Head can change the owner."; their notes edit saved, "Notes edited" by ZZ Marketing Employee.
  - **7:** the filter runs in the page over the owners the server sends: Mine → their 1 campaign; a person → theirs (the Marketing Head's own campaign too).
  - **8:** the morning check (no bells sent): "no new leads" for the test campaign to the Marketing Head and the owner. test-1's own campaign's alert marks put back.
  - **My script's mistakes, not the app's:** an owner filter sent to the server (it is in the page), the campaign's name (the app names it), a second run expecting the city to change again.
