# F2: a lead with no number: browser test steps
- **Reload the app first. On dev test-1, after the dev clean-up.** Sales Head testsalesadmin@gmail.com.
- **The leads:** LD-0004 and LD-0017 (IndiaMART, had `0000000000`), LD-0001 and LD-10725 (had `9999999999`).

| # | Who | Do | You should see |
|---|---|---|---|
| 1 | Sales Head | Leads → search LD-0004 | The card says **Mobile: No number** (grey); **no Call and no WhatsApp button** (Email and Meeting still there) |
| 2 | Sales Head | Open LD-0004's details | Mobile: *No number* |
| 3 | Sales Head | LD-0001, then LD-10725 | Both *No number*; **no "Repeat" / "Came again"** badge linking them any more |
| 4 | Sales Head | LD-0004 → Deal Won (if the button shows) or send for payment | "Add the buyer's mobile number first (Edit Buyer)…"; nothing changes |
| 5 | Sales Head | LD-0004 → Edit Buyer | The Mobile box is empty. Save without a number → saved (the lead stays *No number*) |
| 6 | Sales Head | Edit Buyer → type 9999999999 → Save | "This isn't a real mobile number…"; not saved |
| 7 | Sales Head | Edit Buyer → type a real test number (e.g. 9123400001) → Save | Saved; the card shows the number with Call / WhatsApp back |
| 8 | Sales Head | Edit Buyer → empty the number → Save | "A lead's mobile number can be changed, not removed."; the number stays |
| 9 | Sales Head | Add Lead → mobile 1111111111 | Refused at the end ("This isn't a real mobile number…") |
| 10 | Sales Head | A quotation for a no-number lead (preview) | No "Mobile:" line under the buyer |
| 11 | Claude | Put LD-0004's number back to none after step 7 (dev DB) | — |

## Log
- 21 Dec: built. f2-nonumber 51 passed; full build OK.
- **Regression 21 Dec:** f51-repeat 35, f49-autoassign 35, f49-doors 19, f65-lead-import 57, f77-aibot 42, f47-funnel 72, f1-leaddate 8, f60-sales 49: all passed.
  - Three suites checked for the old `0000000000` (f77 email-only, f49 no-number leads, f65 mail-only row). Their expectation is now "no mobile"; originals kept as `kit/*.pre-f2`.
  - **Not run** (they don't touch the mobile): the other feature 47 / 60 suites, marketing, quotation, HR.
- **Dev clean-up 21 Dec:** batch `f2-20261221-111654`, 12 leads emptied; a second dry run finds 0.
  - Backup: `D:/cs/db-backups/f2-fakemobiles-f2-20261221-111654/`.
  - LD-0001, LD-10725, LD-0004, LD-0017 checked: no mobile, no key, the history line there.
- **21 Dec: browser test PASSED** (the user, steps 1–14 with test leads LD-99901 / LD-99902 in place of step 4–5's Won / payment on LD-0004; all logged in the walkthrough doc). Test data removed.
