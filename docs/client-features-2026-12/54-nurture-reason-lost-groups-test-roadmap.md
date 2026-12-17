# Feature 54: Nurture reason + lost groups, browser test steps (dev test-1)
Restart the backend, reload the app, sign in again.
- **test-1 people:**
  - Company Admin rahulpramanik007007@gmail.com
  - Salesperson newtestsalesemployee@gmail.com

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | Salesperson | A lead → Mark as Lost / Nurture → **Nurture** | A date and "Why is it parked?" with Project on hold / Budget next year / Waiting for land / licence / loan / Other; Save stays off until a reason is picked |
| 2 | Salesperson | Pick **Other** | A note box; Save needs 3+ letters |
| 3 | Salesperson | Save with "Budget next year" | Lead History: "Nurture until …: Budget next year" |
| 4 | Company Admin | Lead & Quotation Settings → lead rules card | "Nurture and lost reasons": the Nurture list, and every lost reason with its group |
| 5 | Company Admin | Add "Seasonal" to the Nurture list, move "Junk Enquiry" to Other, save, reload | Kept; the salesperson's Nurture choices now include Seasonal |
| 6 | Company Admin | Reset both, save | Back to the defaults |
| 7 | Company Admin | Sales Funnel → Lost reasons | 4 group bars above the list; ⓘ → Hinglish |
| 8 | Company Admin | Breakdown → Source, then Campaign | "Lost by group" under the table: each row's lost leads in the 4 groups as % |
| 9 | Company Admin | Nurture reasons | The period's Nurture leads per reason; older ones "Not given" |

## Log
- **15 Dec, by script on the user's word** (`_f54_steps.mjs` in the kit), through the running server on test-1. **16 checks, all passed.** The look (Save staying off, the note box, the bars, the ⓘ) is screen-only: browser test later.
  - **1–3:** salesperson 1 on own LD-13444: the 3 choices + Other; no reason / a reason not on the list → 400 "Nurture: pick why it is parked."; Other with "ab" → 400 ""Other": write a short explanation."; Budget next year → "Nurture until 2027-02-13: Budget next year".
  - **4:** the Nurture list (3) and 16 lost reasons with their groups.
  - **5:** Seasonal added + Junk Enquiry → Other: kept after a reload, the other rules unchanged, the salesperson sees and can save Seasonal.
  - **6:** reset → defaults (Junk Enquiry back to Not qualified).
  - **7:** this month: Not qualified 31 · No response 9 · Lost to price / terms 4 · Other 14.
  - **8:** Source (8 rows) and Campaign (1 row) each with their lost groups.
  - **9:** Nurture reasons: Budget next year 1 (no older Nurture lead without a reason this month).
  - **test-1's lists put back** as before (both were the defaults). LD-13444 left in Nurture.
