# Feature 51: repeat-buyer link, browser test steps (dev test-1)
Restart the backend, reload the app, sign in again. The dev backfill has run (test-1: 13,417 leads keyed, 2,057 repeats), so old leads already show their links.
- **test-1 people:**
  - Company Admin rahulpramanik007007@gmail.com
  - Sales Head testsalesadmin@gmail.com
  - Salespeople newtestsalesemployee@gmail.com, newtestsalesemployee2@gmail.com

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | Sales Head | Leads, All Active | Some leads show an amber **"Repeat N"** and / or a blue **"Came again N"** next to the lead code |
| 2 | Sales Head | Click a badge | **"Same buyer: #LD-…"**: earlier and later leads with date, source, product, owner, result (Lost with its reason) |
| 3 | Sales Head | **Show** on one | The dialog closes; the Leads list searches for that lead |
| 4 | Sales Head | Add Lead → type the mobile of an existing lead → Save & Proceed | No "already exists" stop: **"This buyer has N earlier leads"** with the rows, **Add a new enquiry** / **Change number** |
| 5 | Sales Head | **Add a new enquiry** → fill step 2 → save | The new lead shows **"Repeat N"**; the earlier lead now shows **"Came again"** |
| 6 | Salesperson 1 | Add Lead with a number that has a lead of salesperson 2 | The warning lists it as "not yours" (no Show); your own leads have Show |
| 7 | Salesperson 1 | A badge on your lead whose buyer also has a colleague's lead | The colleague's row shows "not yours" |
| 8 | – | A lead arriving with mobile "+91 98765-43210" style (website form / IndiaMART / import; Add Lead's box takes only 10 digits, so it can't be typed there) | Saved as 10 digits; linked like any other spelling |
| 9 | Company Admin | Sales Funnel → This month | Under the funnel: "N leads · **M buyers** (… from buyers who came again)"; the ⓘ → Hinglish |
| 10 | Company Admin | Sales Funnel → Duplicates | No "0000000000" row in the numbers |

## Log
- **15 Dec, steps 1–10 by script on the user's word** (`_f51_steps.mjs` in the kit), through the running server on test-1, as the person in each step. **All passed** (the look of the badges and windows not checked: browser test later).
  - **1:** page 1 (100 leads): Repeat on 11, Came again on 4.
  - **2:** LD-13330: 6 earlier, 1 later; rows with date, source, product, owner, result + lost reason; no mobile / email in them.
  - **3:** a search for LD-12695 finds it.
  - **4:** salesperson 2's LD-13439's number: "exists" with 1 row, no stop, only the rows.
  - **5:** saved LD-13444 → Repeat 1 (latest LD-13439); LD-13439 → Came again 1.
  - **6–7:** salesperson 1: LD-13439 "not yours", own LD-13444 openable; the same in the badge's list.
  - **8 (corrected, see the table):** "+91 98477-05626" through the website form → saved as 9847705626 (LD-13445), Repeat 2, latest LD-13444.
  - **9:** this month "169 leads · 159 buyers".
  - **10:** no 0000000000 in Duplicates for this month, last month, 3 months, the financial year.
  - **My script's mistakes, not the app's:** notes sent as text (500; the screen never does that), period "all" (doesn't exist).
  - **Left on test-1:** ZZ AutoTest leads LD-13444 (salesperson 1's) and LD-13445.
