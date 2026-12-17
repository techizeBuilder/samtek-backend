# Feature 55: first Hot / Warm / Cold label + lead quality (plan)

## Context
- **Where it comes from:** the client's deck, slide 9. Sales marks leads Hot / Warm / Cold; Marketing should be able to use it.
- **The problems today:**
  - The label is the lead's `status`. Lost and Won write over it, and no report uses it.
  - Only 674 of test-1's 13,417 leads (5%) were ever labelled.
- **Logic note:** `server/docs/client-features-2026-12/55-first-label-lead-quality-logic.md`. **Decided 14 Dec: A–H as recommended.**
  - Keep the first label and its date (Star Lead = Hot); a same-day change replaces it.
  - Ask for the label once, when the lead moves to Contacted or later.
  - Lead quality table in the Sales Funnel (First / Current switch), Hot % on Campaigns.
  - Old leads filled from their history; a reopened lead gets its label back.
- **Nothing new is logged or sent.** Cost per Hot lead stays on hold.

## Backend (paths under `Samtek-Backend/Samtek-Backend/server/`)
1. **New `services/leads/warmth.js`** (pure, imports nothing, so `Lead.js` can use it):
   - `LABELS = ['Hot', 'Warm', 'Cold']`; `labelOf(status)`: Star Lead → Hot, anything else → `''`.
   - `labelsFromHistory(history)` → `{ first, firstAt, last }`:
     - reads "Lead status changed from 'X' to 'Y'" in time order (the old system's lines and ours have the same words), only from lines whose action is a status change, so a note quoting the words doesn't count
     - applies the same-day rule (India day)
   - `applyLabel(lead, now)`: the rule for one save.
     - **No first label yet:** start from `labelsFromHistory`. This covers an old lead that is changed, won or lost before the backfill runs.
     - **Then the new status, if it is a label:** set the first label if empty, replace it if the first was given the same India day, and always set the last label.
2. **`models/Lead.js`:**
   - Fields, no defaults: `firstLabel`, `firstLabelAt`, `lastLabel`, `labelBatch` (the backfill's undo).
   - A `pre('save')` hook: on a new lead or a changed `status`, call `applyLabel`. A failure is logged and never stops the save (same as feature 51's hook). Every way of changing the status is covered: star button, Won, Lost, reopen.
3. **`controllers/leadController.js`, `createLead`:** drop the four fields from the body. `updateLead` already only takes its allowed list, so they can't be set there.
4. **`services/leads/leadDiscipline.js`:**
   - **`applyLeadChange`, ask once (C):** a check at the very end, so today's messages (qualification, follow-up date) still come first.
     - **When:** the stage changes to the company's contact stage or a later one (`settings.contactStage`, by position in `stages`), the new stage isn't Deal Won, and the lead is Open or Nurture.
     - **Has a label if:** `firstLabel`, its history, its current status, or the `status` sent with this change gives one.
     - **Otherwise:** `LeadRuleError(400, 'Pick Hot, Warm or Cold for this lead first.')`
     - The screen sends the label as the normal `status` with the stage, so the history line is written as today. No new field or route.
     - A company with no contact stage is never asked.
   - **`setLeadResult`, reopening (G):** both places that write "Pending" now write `lastLabel` (or the history's), else Pending. They also catch the status "Other", which fixes the bug.
5. **`services/salesFunnel/funnel.js`:**
   - **`flagStages`:** add `firstLabel` / `lastLabel`, and `notQual` = lost with a reason whose group is "Not qualified" (from `ctx.settings.lostGroups`, so a regrouped reason moves here too).
   - **`SUMS`:** not qualified; first Hot / Warm / Cold and last Hot / Warm / Cold (each without the not-qualified ones); labelled (any first label).
   - **Each breakdown row and the total get:**
     - `quality: { notQualified, labelled, first: { Hot, Warm, Cold, none }, current: { … } }`
     - `hotPct` = first Hot ÷ leads (existing `pct`; null with no leads)
   - No extra query: it is the same grouped read, bounded by the period. Platform rows add up from the campaign groups, as today.
6. **New `scripts/backfillFirstLabels.mjs`,** a copy of `backfillEnquiryType.mjs`'s shape:
   - `--company`, `--db`, `--dry-run`, `--undo <batch>`, `--yes` needed on prod; 500 per write, no transactions
   - only leads without a `firstLabel`; from the history, else from the current status if it is a label (date = the lead's creation)
   - prints counts per label

`campaign.routes.js` needs no change: `/results` already returns the funnel's campaign rows.

## Frontend (paths under `Samtek-Frontend/Samtek-Frontend/client/src/`)
- **`pages/sales/Leads.jsx`, Change Stage dialog:**
  - When the picked stage is Contacted or later (from `discipline.settings.contactStage` and `discipline.stages`) and the lead has no label, show "How is this lead?" with Hot / Warm / Cold buttons. Submit waits for one.
  - `handleStageSubmit` sends `{ stage, status }` in that case, else `{ stage }` as today.
- **`pages/sales/SalesFunnel.jsx`:**
  - **"Lead quality" table** in the Breakdown section, above "Lost by group", for the breakdown picked:
    - columns: Leads, Not qualified, Hot, Warm, Cold, Not labelled (as %, count on hover), and a Total row
    - the First label / Current label switch
  - **CSV:** the counts as extra columns (first and current).
  - **`TEXT.quality`** in English / Hinglish.
- **`pages/marketing/Campaigns.jsx`:** a Hot % column after Qualified (hover: "6 Hot of 40 leads, 25 labelled"), in the "No campaign" row and the CSV too, with its ⓘ.

## Verification
- **New suite `f55-first-label`** (test kit, made-up company, cleaned up after):
  - **First label:**
    - Hot, then Cold the same day → first = Cold
    - Hot yesterday, Cold today → first Hot, last Cold
    - Star Lead → Hot; Pending → none
    - Lost and Won keep both labels
    - an old lead with only history lines → filled when it is marked Lost
    - the fields sent in create / update → ignored
  - **Asking:**
    - Contacted without a label → 400; with `status: 'Warm'` → saved, with both history lines
    - a second stage change isn't asked
    - Call Not Picked isn't asked; a company with no contact stage isn't asked
  - **Reopen:** Hot → Lost → reopened = Hot; never labelled → Pending; lost as "Other" → not "Other"
  - **Report:** the logic note's 40-lead campaign by hand
    - First: 12 / 6 / 8 / 9 / 5, Hot 15%, 25 labelled
    - Current: Hot 4, Cold 11
    - every row adds up to its leads; regrouping a reason moves its leads
  - **Backfill:** dry run writes nothing; run; a second run writes 0; undo
- **Suites to update:** `f47-leads` moves leads to Contacted with no label, so its saving steps send one too.
- **Regression (what this touches):** `f47-leads`, `f47-funnel`, `f47-funneldash`, `f47-campaigns`, `f47-control`, `f51-repeat`, `f52-sourcelock`, `f54-nurture-groups`. Everything else is skipped.
- **Checks:** ESM syntax check for each backend file before saving over the running server's copy; esbuild for the three client files.
- **Dev backfill:** dry run on test-1 first (expect 674: Cold 583, Warm 55, Hot 36 with Star Lead, give or take the same-day corrections). Backup in `D:\cs\db-backups\f55-labels-2026-12-14\`, then the real run. **Production is a deploy step, not run now.**
- **Browser roadmap (test-1):** the stage dialog asking once, Lost and reopen, the funnel table with its switch, Campaigns Hot %.

## Docs
- `55-first-label-lead-quality-{plan,changes,test-roadmap}.md`, the README row, the daily report `2026-12-14.md`, memory.
