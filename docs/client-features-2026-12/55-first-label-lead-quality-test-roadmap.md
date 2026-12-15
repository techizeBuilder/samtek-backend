# Feature 55: first label + lead quality, browser test steps (dev test-1)
Restart the backend, reload the app, sign in again.
- **test-1 people:**
  - Company Admin rahulpramanik007007@gmail.com
  - Sales Head testsalesadmin@gmail.com
  - Salesperson newtestsalesemployee@gmail.com

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | Salesperson | A lead never marked Hot / Warm / Cold, with a follow-up date → Change Stage → **Call Not Picked** | No question; it saves |
| 2 | Salesperson | Same lead → Change Stage → **Contacted** | "How is this lead?" Hot / Warm / Cold; Submit stays off until one is picked |
| 3 | Salesperson | Pick Warm, Submit | The stage and the status both change; Lead History has a line for each |
| 4 | Salesperson | Same lead → another stage | Not asked again (a qualified stage still asks for capacity and timeline) |
| 5 | Salesperson | Star button → Hot, then mark the lead Lost (Quoted Price Is High) | Lost as before |
| 6 | Sales Head | Reopen that lead (reason + follow-up date) | Its status is Hot, not Pending |
| 7 | Sales Head | Mark another lead Lost with "Other" + a note, reopen it | Its status is its old label or Pending, not "Other" |
| 8 | Company Admin | Sales Funnel, From – to 1–30 Nov 2026, Breakdown → Source | "Leads by label" under the table. Total: 1,028 leads; Not qualified 31.3%, Hot 0%, Warm 0.29%, Cold 4.2%, Not labelled 64.2% |
| 9 | Company Admin | Switch to **Current label**, hover a figure | Hot 0.29%, Warm 0.39%, Cold 3.8%; hover shows "3 of 1,028 leads" |
| 10 | Company Admin | Breakdown → Campaign, then Product; Download CSV | The table follows; the CSV has the label counts |
| 11 | Company Admin | Marketing → Campaigns | A Hot % column; hover: "… Hot of … leads, … labelled"; ⓘ → Hinglish |

Steps 8 and 9 assume the lost-reason groups are still the defaults, and no November lead was relabelled or reopened since 14 Dec.

## Log
- **15 Dec, by script on the user's word** (`_f55_steps.mjs`, `_f55_nextday.mjs` in the kit), through the running server on test-1, on two new ZZ AutoTest leads of salesperson 1 (LD-13446, LD-13447). **All passed.** The look (the question window, Submit staying off, the hover, the CSV, the ⓘ) is screen-only: browser test later.
  - **1:** Call Not Picked: not asked, saved.
  - **2:** Contacted without a label → 400 "Pick Hot, Warm or Cold for this lead first.", nothing saved; Pending isn't an answer.
  - **3:** Warm → stage and status both changed; history: "Lead status changed from 'New' to 'Warm'" and "Lead stage changed from 'Call Not Picked' to 'Contacted'".
  - **4:** Product Qualified asks for capacity and timeline, not the label; with them, saved.
  - **5:** star → Hot, then Lost (Quoted Price Is High): Lost as before, labels kept. **My script first expected the first label to stay Warm on the same day; decision B says a same-day change replaces it (a wrong click).** Checked the next day too: a Warm label dated the day before stays the first label, Hot becomes the latest, both kept when Lost.
  - **6:** reopened by the Sales Head → Hot, not Pending.
  - **7:** Lost with Other + a note, reopened → Pending (never labelled), not "Other".
  - **8:** 1–30 Nov: 1,028 leads; Not qualified 322 (31.3%), Hot 0, Warm 3 (0.3%), Cold 43 (4.2%), Not labelled 660 (64.2%): the hand count. Every Source row adds up.
  - **9:** Current: Hot 3 (0.3%), Warm 4 (0.4%), Cold 39 (3.8%).
  - **10:** Campaign (1 row) and Product (10 rows) add up, first and current.
  - **11:** Campaigns: every row has Hot % (No campaign 0.58% this month).
- (empty)
