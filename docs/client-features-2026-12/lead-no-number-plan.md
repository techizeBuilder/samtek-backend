# F2: a lead with no number keeps its mobile empty (plan)

## Context
- **The problem:** today the Lead record requires a mobile, so our automatic doors make one up (`0000000000`) when the buyer gave none. The old system's data also has fakes (`9999999999` on LD-0001 / LD-10725, which feature 51 links as one buyer).
- **Why it matters:** Sales sees these as real numbers (Call, WhatsApp, the quotation PDF). A second no-number lead marked Won attaches to the first one's customer (test-1 has 11 customers with `0000000000`).
- **What was decided** (logic note `docs/client-features-2026-12/lead-no-number-logic-2026-12-21.md`, the user, 21 Dec, A–E as recommended):
  - Add Lead by hand still needs 10 digits.
  - **All ten one-digit numbers** (`0000000000` … `9999999999`) count as "no number".
  - The whole sweep is in scope.
  - Won and payment need a real number first.
  - A clean-up runs on dev, then on production as a deploy step.

## Backend (`Samtek-Backend/Samtek-Backend/server`)
1. **`services/leads/buyerKey.js`:** one shared test.
   - `isNoNumber(m)`: true when there are no digits, or the last 10 digits are one digit repeated.
   - `realMobile(m)`: returns `''` for a no-number value, the value otherwise.
   - `keyOf` uses `isNoNumber` instead of its own `/^0+$/` (so `9999999999` gets no key, no repeat link).
2. **`models/Lead.js`:**
   - `mobile` is no longer `required`.
   - **The save hook, before `cleanMobile`:** a no-number value is set to `undefined`, the safety net for every door.
3. **The doors:** drop the `|| '0000000000'` and pass the mobile through `realMobile`:
   - `services/integrations/indiamartLeads.js`
   - `leadBuilders.js` ×3 (so the website's "Mobile or Email required" check sees a fake as empty)
   - `aiBotLeads.js`
   - `services/leads/leadImport.js`:
     - `mobileOf` treats a fake as none, so the row then needs an email, as today.
     - the two `=== '0000000000' ? '' :` display spots become plain.
   - `scripts/lib/phpLeadMap.mjs`
   - IVR needs no change: it skips a call with no caller number.
4. **Hand entry and edit:**
   - **`controllers/leadController.js` `createLead`** keeps "Mobile number enter karein" + 10 digits, and adds: a one-digit fake → "This isn't a real number".
   - **`updateLead`:**
     - When `mobile` is in the update and the lead has a real number, an empty value → 400 "A lead's number can be changed, not removed".
     - A new value must be 10 digits and not a fake (the same messages).
     - Adding a number to a no-number lead is allowed. The save hook gives it a `mobileKey`; `repeatOf` isn't recomputed (feature 51 sets it once).
5. **Won / payment need a number** (decision D). One helper `needsNumber(lead)` gives 400 "Add the buyer's mobile number first (Edit Buyer)". It's used in:
   - `markLeadAsWon`
   - `updateLead`'s `wantsWon` branch
   - `uploadLeadDocuments` (the payment request's first step)
   - `requestPaymentCheck`
   - `controllers/leadPaymentController.js` `addLeadPayment` (Accounts' door)
6. **Matching parts switch to `isNoNumber`:**
   - `services/leads/autoAssign.js` (the `/^0+$/` check)
   - `services/salesFunnel/duplicates.js` / `clean.js`: `last10` skips no-number values
   - `services/salesFunnel/funnel.js` (already goes through `keyOf`: check only)
   - `services/marketing/material.js` line 111
7. **The clean-up, `scripts/clearFakeMobiles.mjs`.** It's laid out like `scripts/backfillMobileKeys.mjs`:
   - **Flags:** `--company <id> | --all`, `--db dev|prod`, `--dry-run`, `--yes` (needed for prod), `--undo <batch>`.
   - **What it finds:** leads whose mobile `isNoNumber` (any spelling, e.g. `+91 9999999999`).
   - **The dry run** prints counts per company / number / source, plus the leads that carry a `repeatOf` pointing at another fake.
   - **Before a run** it writes a backup (id, mobile, mobileKey, repeatOf) to `D:/cs/db-backups/f2-fakemobiles-<batch>/`.
   - **The run** `$unset`s mobile, mobileKey and repeatOf and sets `fakeMobileBatch` (new Lead field). It also pushes a history line: "Made-up number 0000000000 removed (no number)".
   - **`--undo`** puts back the backed-up values for that batch and pulls the history line.
   - **How it writes:** plain bulk writes in batches of 500, no transactions (standalone Mongo).
   - **What it leaves alone:** Customers (they keep their mobile; a Customer must have one).

## Frontend (`Samtek-Frontend/Samtek-Frontend/client/src`)
- **`pages/sales/Leads.jsx`:**
  - the lead list card and the lead details show "No number" (grey) when the mobile is empty
  - Call and WhatsApp are hidden for such a lead
  - Edit Buyer: an empty mobile stays allowed when the lead had none
  - Won / payment errors already come through the server's toast, so there's no extra check in the screen
- **`pages/sales/Quotation.jsx`:** the "Mobile:" line is left out when empty.
- **`pages/sales/MarketingRequests.jsx`, `PaymentRequests.jsx`:** "No number" instead of `N/A` / blank.
- **The IVR panel text in `Leads.jsx`:** "this lead has no number" instead of `()`.
- **`components/marketing/MaterialWindow.jsx`:** already treats zeros as empty (the server sends `''`). Check only.

## Docs (after the build)
- `lead-no-number-changes.md`, `lead-no-number-test-roadmap.md`, `lead-no-number-plan.md` (a copy of this plan)
- the README row
- the walkthrough's F2 row ("Built 21 Dec")
- the daily report `daily report/2026-12-21.md`
- memory
- **The production clean-up is written as a deploy step** (dry run first, then `--yes`, the undo command).

## Verification
- **New suite `f2-nonumber`** in the scratchpad kit, run through `run-hook.mjs` with `bash regress.sh` against the dev server. Real HTTP and DB checks:
  - `isNoNumber` / `realMobile` / `keyOf` cases: `''`, `0000000000`, `+91 9999999999`, `1111111111`, a real number, a 7-digit landline
  - **Each door saves an empty mobile with no `mobileKey`:** IndiaMART builder, website webhook (fake + no email → 400), Google, Facebook, AI Bot, lead import (fake + email → OK, fake alone → row error)
  - **Add Lead:** empty → 400, `9999999999` → 400, real → 201
  - **updateLead:** clearing a real number → 400; adding one to a no-number lead → saved with `mobileKey`
  - **No number → 400 "Add the buyer's mobile":** Won (both routes), the payment upload / request, Accounts' `addLeadPayment`
  - **Auto-assign:** a no-number lead never goes by "same customer"
  - **The Duplicates / funnel buyer counts** skip it
  - **The clean-up on a seeded test company:** dry run counts → run → fields unset + history → undo → restored exactly
  - every test row removed at the end (fake email domains only)
- **Regression** (only what the change touches): `f51-repeat`, `f49-autoassign`, `f65-lead-import`, `f77-aibot`, `f47-funnel`, `f1-leaddate`. The skipped suites are named in the report.
- **Checks:**
  - server files: `node --input-type=module --check < file`
  - client: esbuild per file + the full `vite build` to the scratchpad
  - wait for `/api/leads/check` → 401 after each backend change
- **Dev clean-up:** dry run (expect test-1 `0000000000` 7, `9999999999` 2, `1111111111` 1; Nexora `9999999999` 1, `1111111111` 1), then the run. Then check LD-0001 / LD-10725 no longer link.
- **Browser:** the user looks at a no-number lead (card, Call / WhatsApp hidden, quotation, Won refused, add number then Won). It's logged in the walkthrough doc.
