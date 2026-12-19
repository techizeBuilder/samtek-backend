# Feature 73 part 2: browser test steps
- **Reload the app first. On dev test-1,** as the salesperson newtestsalesemployee@gmail.com (any lead with an email address).
- **Dev data for this test:**
  - **PRO-0014 "3 in 2"** needs Motor 15 HP · 1440 RPM, and **MTR-001** (15 HP · 1440 RPM) fits it;
  - **PRO001 "200kg/h"** has only the old single "Motor" entry (no HP);
  - **BP816 "8x16"** has no power need recorded.

| # | Do | You should see |
|---|---|---|
| 1 | Lead → Quotation → **Customer** → the product picker | Under PRO-0014: "Needs: Motor 15 HP · 1440 RPM"; its price has "without motor" under it. BP816: "Power need not set" in grey. Motors (MTR-001): neither |
| 2 | Add PRO-0014 → Proceed | Its text: "Capacity: … \| … \| Power: Motor 15 HP · 1440 RPM … \| Usage: …" (every application); "Needs: Motor 15 HP · 1440 RPM" under the code; **"Without Motor"** in amber under the unit price; a **Matching motors** button |
| 3 | Click **Matching motors** | The picker with a blue strip ("Motors for … 3 in 2: Motor 15 HP · 1440 RPM"), showing only MTR-001 (not MTR-002: 20 HP) |
| 4 | Add MTR-001 → Proceed | PRO-0014 now says **"Motor included (15 HP motor, line 2)"** in green; no Matching motors button. The motor line: its own text (HP: 15 \| KW … \| RPM: 1440 …), no note |
| 5 | Preview | Under PRO-0014's "Per Piece": "Motor included (15 HP motor, line 2)". Nothing under the motor's price |
| 6 | Download PDF | The same note under "Per piece" in the PDF, inside the row (not cut off) |
| 7 | Back → remove MTR-001 → Preview | "Without Motor" under "Per Piece" again |
| 8 | Add PRO001 | "Without Motor", but **no** Matching motors button (its old power entry has no HP) |
| 9 | Edit a line's text with the pencil → Preview / PDF | Your text, as before |
| 10 | Send / Download → leave → open the lead's **Update Quotation** | The same lines and texts as saved |
| 11 | A lead whose quotation was saved **before today** (if there is one) → Update Quotation | Its old text (old specifications + first application) stays |
| 12 | Price List → Price List Format → untick Brand → **Save as my default** → a new Customer quotation, add PRO-0014 | Its text has no Brand. (Then **Back to company format**) |
| 13 | **Dealer** and **PI** quotations with PRO-0014 | The same text and notes |

## Log
- 19 Dec: built. f73b-lines 26, f73-pricelist-table 25 (regression), full build OK. Browser test next.
