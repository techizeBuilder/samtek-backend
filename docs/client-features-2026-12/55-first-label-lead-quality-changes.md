# Feature 55: the first Hot / Warm / Cold label + lead quality (changes)
14 Dec 2026. Logic note and decisions A–H: [55-first-label-lead-quality-logic.md](55-first-label-lead-quality-logic.md). Plan: [55-first-label-lead-quality-plan.md](55-first-label-lead-quality-plan.md).

## What it does
- **Every lead keeps its first Hot / Warm / Cold label** (with the date) and its latest one. Star Lead counts as Hot; New, Pending and Followup are not labels.
  - **A change on the same day (India time) replaces the first label.** From the next day it is fixed.
  - **Won and Lost no longer wipe the label out.**
- **Sales is asked for the label once:** moving a lead to the Contacted stage or a later one, when it has no label yet, shows "How is this lead?" Hot / Warm / Cold in the Change Stage dialog.
  - **Not asked:** for a stage before Contacted (Call Not Picked), for Deal Won, when marking Lost / Nurture, or in a company with no contact stage.
- **A reopened lead gets its latest label back,** else Pending. A Star Lead comes back as Hot.
  - **Bug fixed:** a lead lost with the reason "Other" kept "Other" as its status after reopening.
- **Sales Funnel, "Leads by label" table** (called "Lead quality" until feature 56) under the Breakdown, for the breakdown picked: Not qualified / Hot / Warm / Cold / Not labelled as % of the row's leads (counts on hover), a Total row, and a First label / Current label switch. The counts are in the CSV.
- **Campaigns, Hot %:** hover for "6 Hot of 40 leads, 25 labelled". Also in the "No campaign" row and the CSV.

## Rules worth knowing
- **Each lead is in one column.** Lost for a reason in the "Not qualified" group (feature 54's map) counts only there, even if it was Hot. So Hot % leaves those out too.
- **"Labelled" counts every lead that ever had a label,** the not-qualified ones included.
- **The fields are set only by the lead's save and the script.** Add Lead and the update route ignore them.
- **A lead from before this feature** is filled from its history the first time its status changes, even if the script hasn't run.

## Files
| What | Where |
|---|---|
| The rule: `labelOf`, `labelsFromHistory`, `latestLabel`, `applyLabel` | `services/leads/warmth.js` (new) |
| `firstLabel`, `firstLabelAt`, `lastLabel`, `labelBatch`; the save hook | `models/Lead.js` |
| Asking at Contacted (`applyLeadChange`); the reopened lead's label (`unlose`) | `services/leads/leadDiscipline.js` |
| Add Lead ignores the fields | `controllers/leadController.js` |
| `quality` and `hotPct`, per row and in total | `services/salesFunnel/funnel.js` |
| Old leads | `scripts/backfillFirstLabels.mjs` (new) |
| **Client:** the question in Change Stage | `pages/sales/Leads.jsx` |
| **Client:** Lead quality table, CSV | `pages/sales/SalesFunnel.jsx` |
| **Client:** Hot % | `pages/marketing/Campaigns.jsx` |

## Old leads: the script
- **Dev run, test-1, 14 Dec:** 674 of 13,417 leads filled (first label Cold 580, Warm 55, Hot 39). 18 of them have a different latest label.
  - Batch `flabel-20261214-110559`; the leads as they were: `D:\cs\db-backups\f55-labels-2026-12-14\`
  - Undo: `node scripts/backfillFirstLabels.mjs --undo flabel-20261214-110559 --company 6a2111880239bcb8cfedf6a7 --db dev`
- **Production is a deploy step** (with features 51 and 52), dry run first:
  - `node scripts/backfillFirstLabels.mjs --company 6ad1afb2fdfd5bf04bc5a982 --db prod --dry-run`
  - then the same with `--yes` instead of `--dry-run`; it prints its undo command
- **Checked against a hand count:** November 2026 on test-1 (1,028 leads) gives 322 Not qualified, 0 Hot, 3 Warm, 43 Cold, 660 Not labelled, the same as the count in the logic note.

## Tests
- **f55-first-label: 36 passed.** The rule, saving, asking, reopening, the logic note's 40-lead campaign by hand, regrouping a reason, the script and its undo.
- **Regression:** f47-leads 55, f47-funnel 72, f47-funneldash 24, f47-campaigns 62, f51-repeat 35, f52-sourcelock 22, f54-nurture-groups 17: all passed. f47-control 48 (its 2 failures before noon were an older bug in campaign spend, fixed the same day: see `daily report/2026-12-14.md`).
  - **f47-leads was updated:** its move to Contacted now sends a label (decision C).
- Client files compile (esbuild). Not browser-tested yet.

## Run on production (17 Dec 2026)
- **After the 16 Dec deploy went live** (the user). Company SAMTEK MACHINERY.
- **Dry run:** 13,778 leads with no first label; 674 found from their history (Cold 580, Warm 55, Hot 39; 18 changed label later); 0 from status alone; 13,104 have never had a label (left alone).
- **Run:** 674 written, batch `flabel-20261217-103507`. **A second dry run:** 0 found.
- **Undo:** `node scripts/backfillFirstLabels.mjs --undo flabel-20261217-103507 --company 6ad1afb2fdfd5bf04bc5a982 --db prod --yes`
