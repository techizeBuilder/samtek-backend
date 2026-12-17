# Feature 58: the low lead quality bell, browser test steps (dev test-1)
Start the backend and frontend and reload the app.
- **Company Admin:** rahulpramanik007007@gmail.com
- **Sales Head:** testsalesadmin@gmail.com

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | Company Admin | Lead & Quotation Settings → lead rules card → Campaign bells | Three new fields: 15, 25, 20 |
| 2 | Company Admin | Change 15 to 30, Save, reload | 30 is kept |
| 3 | Company Admin | Type 95, Save | Refused: "good leads below 1–90% …" |
| 4 | Company Admin | Put 15 back, Save | Saved |
| 5 | Sales Head | Tell Claude "ring it": the July bell is made on purpose for this test | A bell "Low lead quality in July 2026" with the Website line |
| 6 | Sales Head | Click it from another page | The Sales Funnel opens on 1–31 Jul 2026; Breakdown → Source, Website: 54 leads, hover "18 of 24 valid leads" |
| 7 | Sales Head | Open the Sales Funnel from the menu | It opens on This month, as before |

**By itself:** with the dev server running at 9:32 on a working day, it checks November for test-1. November has no problem, so no bell is right.

## Log
- **15 Dec, by script on the user's word** (`_f58_steps.mjs` in the kit), through the running server on test-1. **7 checks, all passed.** Step 7 and the bell's click are in the page: browser test later.
  - **1–4:** 15 / 25 / 20; 30 saved and kept (the others unchanged); 95 → 400 "Low lead quality: good leads below 1–90%, fallen by 5–90%, at least 1–1000 leads."; 15 back.
  - **5:** the July bell rung on purpose (as on 8 Aug) to the Sales Head and the Marketing Head: "Website: 18 of 54 leads were good (33%), usually 52%. 30 were junk, duplicates or wrong numbers." (The bell counts junk as bad on purpose; the report's lead quality leaves it out: both by their decisions.)
  - **6:** its link /sales/funnel?period=custom&from=2026-07-01&to=2026-07-31; that report: Website 54 leads, 18 of 24 valid.
  - **Put back:** the three settings and the bell marks as before. The two July bells stay in test-1's bells.
