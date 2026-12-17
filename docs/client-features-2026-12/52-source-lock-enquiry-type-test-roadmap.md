# Feature 52: source lock + IndiaMART type, browser test steps (dev test-1)
Restart the backend, reload the app, sign in again.
- **test-1 people:**
  - Company Admin rahulpramanik007007@gmail.com
  - Sales Head testsalesadmin@gmail.com
  - Salesperson newtestsalesemployee@gmail.com

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | Salesperson | Edit Buyer on one of your leads | No Source / Lead date fields; saving other changes works |
| 2 | Sales Head | Edit Buyer on a Website lead | **Source** (a list) and **Lead date** fields, with the "recorded" line |
| 3 | Sales Head | Change the source to IndiaMart, save | Saved; History: "Source corrected: Website → IndiaMart (Sales Head's name)"; if it had an automatic campaign: "Campaign changed: … (source corrected)" |
| 4 | Sales Head | Move the lead date 2 days back, save | History "Lead date corrected: … → …"; the card's Lead Date shows the new day, same time |
| 5 | Sales Head | Pick a date in the future | Refused: "The lead date cannot be in the future." |
| 6 | Sales Head | Leads → an IndiaMART lead | Source shows "IndiaMart · Buy-lead" (or Direct enquiry / Call (PNS) …) |
| 7 | Company Admin | Sales Funnel → Breakdown → **IndiaMART type** | Rows per type + "Not IndiaMART / no type"; ⓘ → Hinglish; Download CSV has the column "IndiaMART type" |

## Log
- **15 Dec, by script on the user's word** (`_f52_steps.mjs` in the kit), through the running server on test-1. **11 checks, all passed.** Steps 2 and the ⓘ / CSV of step 7 are screen-only: browser test later.
  - **1:** salesperson 1 on own LD-13444: source → 403 "Only the Sales Head or Company Admin can correct the source.", nothing saved (not even the city sent with it); lead date → 403; city alone → saved.
  - **3:** the Sales Head on LD-13445: "Source corrected: ZZ Landing (F51 test) → IndiaMart" by rahul (no automatic campaign on it, so no campaign line).
  - **4:** 15 Dec 12:06:15 pm → 13 Dec 12:06:15 pm, same time; "Lead date corrected: 15 Dec 2026 → 13 Dec 2026".
  - **5:** a future date → 400 "The lead date cannot be in the future."
  - **6:** real IndiaMART leads carry their type (LD-13416 "IndiaMart · Buy-lead"); the untyped ones on page 1 are all script-made test leads.
  - **7:** this month: Buy-lead 59 · Not IndiaMART / no type 48 · Direct enquiry 40 · Catalog view 15 · Call (PNS) 7 = the month's 169.
