# F2: a lead with no number keeps its mobile empty (changes)
21 Dec 2026. From the marketing browser walkthrough, step 2.7 (fix list F2).
- **Logic note:** [lead-no-number-logic-2026-12-21.md](lead-no-number-logic-2026-12-21.md) (A–E, all as recommended). **Plan:** [lead-no-number-plan.md](lead-no-number-plan.md).
- **Test steps:** [lead-no-number-test-roadmap.md](lead-no-number-test-roadmap.md).
- **Production step:** the clean-up (bottom of this note), with the deploy.

## What changed, in plain words
- **A lead that came with no number now has no mobile.** Before, our own code put in `0000000000`, which Sales could take for a real number.
  - This covers IndiaMART, the website form, Google Ads, Facebook, the AI Bot, lead import and the old-system import.
  - **"No number" also means a made-up number:** one digit repeated ten times (`0000000000`, `1111111111` … `9999999999`). No real mobile looks like that.
- **The screens:**
  - **The lead card and the lead details** show *No number* (grey).
  - **The Call and WhatsApp buttons are hidden** on such a lead.
  - **The quotation** leaves out its "Mobile:" line.
  - **Marketing Requests and Payment Requests** say *No number*.
  - **The IVR calls window** says the lead has no number.
- **Add Lead by hand** still needs a 10-digit mobile. A one-digit-repeated number is refused: "This isn't a real mobile number…".
- **Edit Buyer:**
  - A number can be **added** to a no-number lead, or **changed** to another real one.
  - A real number can't be **removed**: "A lead's mobile number can be changed, not removed."
  - Once added, the number gets its buyer key, so later enquiries link to it. The lead's own "Repeat" link isn't worked out again (feature 51 sets that once, when a lead is made).
- **Deal Won and payments need a number.** On a no-number lead these are refused with "Add the buyer's mobile number first (Edit Buyer)…":
  - Deal Won (the button, and an edit to Won / Deal Won)
  - the payment request (documents step, payment check)
  - Accounts adding a payment
  - Before, a second no-number lead marked Won was put on the first one's customer (test-1 has 11 customers with `0000000000`). Customers are not changed here.
- **Matching:**
  - The Repeat link, auto-assign's "same customer", the Duplicates report and the funnel's buyer count now skip **every** made-up number, not only `0000000000`.
  - So LD-0001 and LD-10725 (`9999999999`) are no longer one buyer.

## Files
| Part | Files |
|---|---|
| Server | `services/leads/buyerKey.js` (`isNoNumber`, `realMobile`, `NO_NUMBER_MESSAGE`; `keyOf` uses `isNoNumber`); `models/Lead.js` (`mobile` not required; the save hook empties a no-number value; `fakeMobileBatch`); `services/integrations/indiamartLeads.js`, `leadBuilders.js` (website / Google / Facebook), `aiBotLeads.js`, `scripts/lib/phpLeadMap.mjs`, `services/leads/leadImport.js` (no `0000000000`; a made-up number counts as none); `controllers/leadController.js` (Add Lead's check, Edit's rule, the gate on Won / edit-to-Won / documents / payment check); `controllers/leadPaymentController.js` (`addLeadPayment` gate); `services/leads/autoAssign.js`, `services/marketing/material.js` (`isNoNumber` / `realMobile`); **new** `scripts/clearFakeMobiles.mjs` |
| Client | **new** `lib/leadMobile.js` (`isNoNumber`, `realMobile`, `NO_NUMBER`: the server's test); `pages/sales/Leads.jsx` (card, details, Call / WhatsApp hidden, Edit Buyer starts empty for a made-up number, IVR text); `pages/sales/Quotation.jsx`; `pages/sales/MarketingRequests.jsx`; `pages/sales/PaymentRequests.jsx` |

- **Unchanged on purpose:**
  - the Duplicates report and the funnel: they already go through `keyOf`
  - IVR: it skips a call with no caller number
  - the marketing material window: the server sends it `''`
- **Backups:** scratchpad `pre148/` (be + fe). Patches `kit/p148.cjs`–`p155.cjs`.

## Tests
- **f2-nonumber: 51 passed:**
  - the shared test (10 cases), `realMobile`, `keyOf`
  - each door's builder: website ×3, Google ×2, Facebook ×2, IndiaMART ×2 (a fake main number → the real alternate), AI Bot ×2, the old-system map
  - the save hook: none → saved without one; `0000000000` → emptied, two such leads not linked
  - Add Lead: none / `9999999999` refused, real made
  - Edit: clear refused; `1111111111` / 5 digits refused; another real number saved with its key; a no-number lead saved empty; an old made-up number emptied
  - Won / edit to Won / edit to Deal Won / documents / payment check / Accounts' payment: all refused, nothing saved; adding the number in the same save lifts the rule
  - Duplicates: the real repeat listed, `8888888888` not
  - the clean-up: dry run counts → run (backup file, fields, history line, real numbers untouched) → a second dry run finds nothing → undo restores the leads exactly
- **Regression: 8 suites passed:** f51-repeat 35, f49-autoassign 35, f49-doors 19, f65-lead-import 57, f77-aibot 42, f47-funnel 72, f1-leaddate 8, f60-sales 49. Three of them had their `0000000000` expectation changed to "no mobile" (see the test roadmap).
- **Checks:** every server file `node --input-type=module --check`; client files esbuild; the full `vite build` OK.

## Fix after the build (21 Dec)
- **Found by the f53-audit suite** (during the campaign sources regression): Edit refused a mobile written "+91 91234-56780", because the new 10-digit check ran **before** the feature 51 cleaning (which turns it into 9123456780). `updateLead` now cleans first, then checks. f53-audit 20, f2-nonumber 51 passed.

## The clean-up of existing leads (`scripts/clearFakeMobiles.mjs`)
- **What it does:** finds leads whose mobile is made up. On each it:
  - removes the mobile, the buyer key and the stored "Repeat" link
  - marks the lead with the run's batch
  - adds a history line ("Made-up number … removed: the buyer gave no number (clean-up <batch>)")
- **Before writing,** it saves a backup to `D:/cs/db-backups/f2-fakemobiles-<batch>/leads.ejson`. `--undo <batch>` puts every lead back from it and removes the line.
- **Customers are not touched.**
- **Dev, 21 Dec:** dry run found 12 (test-1 `0000000000` 7, `9999999999` 2, `1111111111` 1; Nexora `9999999999` 1, `1111111111` 1). **Run:** batch `f2-20261221-111654`, 12 written, backup in `D:/cs/db-backups/f2-fakemobiles-f2-20261221-111654/`.
- **Production (a deploy step, after the code is live):**
  1. `node scripts/clearFakeMobiles.mjs --all --db prod`: a dry run (prod writes need `--yes`). Read the counts per number / source.
  2. `node scripts/clearFakeMobiles.mjs --all --db prod --yes`: prints the batch and the undo command.
  3. **Undo, if ever needed:** `node scripts/clearFakeMobiles.mjs --undo <batch> --db prod --yes`.

## Production run (23 Dec 2026, after the deploy)
- Dry run, then the run: **17 leads emptied** (9999999999 Website ×6 + 1 of another company, 0000000000 IndiaMart ×5, 9999999999 IndiaMart ×2, 0000000000 CRM test ×1 (the AI Bot test lead LD-13866), 1111111111 Direct Visit ×1, 9999999999 Google Ads ×1). Batch **`f2-20261223-164018`**; backup `D:/cs/db-backups/f2-fakemobiles-f2-20261223-164018/leads.ejson`; undo `node scripts/clearFakeMobiles.mjs --undo f2-20261223-164018 --db prod --yes`. A second dry run finds 0.
