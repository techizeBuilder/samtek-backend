# Feature 55: the first Hot / Warm / Cold label + lead quality (logic note)

*From the client's deck, slide 9 (qualification). The client's intent: Sales already marks Hot / Warm / Cold; make that useful for Marketing. Agreed in the deck review on 11 Dec ([marketing-deck-2-review.md](marketing-deck-2-review.md), slide 9). Batch B, second piece. Written 14 Dec. **Decided 14 Dec (the user): A–H as recommended.***

## What happens today
- **The label is the lead's Status,** picked by hand with the star button: Hot, Warm, Cold, Pending, Star Lead, Followup.
- **It gets lost:** marking the lead Lost writes the lost reason over it, and Deal Won writes "Won" over it. Only the history line keeps the old label.
- **Nothing reports on it.** The Sales Funnel and Campaigns pages don't show it.

### What the old leads show (test-1 on the dev database, 13,417 leads, counted 14 Dec)
- **Only 674 leads (5%) were ever labelled:** Cold 583, Warm 55, Hot 32, Star Lead 4.
- **It isn't only the old months.** November 2026, 1,028 leads by first label:

| Not qualified | Cold | Warm | Hot | Not labelled |
|---|---|---|---|---|
| 322 (31%) | 43 (4%) | 3 (0.3%) | 0 | 660 (64%) |

- **So the report alone won't help Marketing much:** a campaign would show "Hot 0%" because nobody labelled its leads, not because they were bad. Decision C is about that.
- **Labels rarely change:** 25 of the 674 were changed later, 7 of them on the same day.

## The proposal
### 1. Save the first label
- **The first Hot / Warm / Cold given to a lead is kept, with its date.** Star Lead counts as Hot. New, Pending and Followup are not labels.
- **Why the first:** it is the lead as Marketing delivered it. Hot turning Cold after a slow follow-up is Sales' data.
- **A correction on the same day replaces it** (a wrong click). From the next day the first label is fixed.
- **The latest label is kept too,** so Won and Lost no longer wipe it out. It feeds the "Current label" view.
- **Set by the system only.** No screen or form can write these fields.

### 2. Ask for the label once (new, because of the 5%)
- **When a lead moves to the Contacted stage or a later one and has no label yet,** the stage dialog also asks Hot / Warm / Cold (three buttons). It is asked once per lead.
- **Not asked:** for "Call Not Picked", for Deal Won, or when marking a lead Lost or Nurture.

### 3. "Lead quality" in the Sales Funnel
- **A table under the Breakdown,** for the breakdown picked (source, campaign, product, region …), next to "Lost by group".
- **Five columns, as % of the row's leads.** Each lead is in exactly one, so a row adds up to 100%:
  1. **Not qualified:** lost with a reason from that group (feature 54's map), even if it was labelled before
  2. **Hot**
  3. **Warm**
  4. **Cold**
  5. **Not labelled**
- **A "First label / Current label" switch.** First is the default.
- **Counts on hover, a Total row, in the CSV, and an ⓘ** in English / Hinglish.

### 4. Hot % on the Campaigns page
- **Hot % = leads whose first label is Hot ÷ the campaign's leads.** The hover shows how many were labelled ("6 Hot of 40 leads, 25 labelled"), so a low figure from missing labels is visible.
- **Cost per Hot lead waits** for the client's answer about Marketing and money.

### 5. Old leads
- **A one-time script fills both labels from the history lines** (the old system's lines and ours read the same way). On test-1 that is 674 leads; the rest stay "Not labelled".
- **Same safety as features 51 and 52:** dry run, backup, batch number, undo. Production is a deploy step.

### 6. Reopening a lost lead (small, the same field)
- **Today** a reopened lead becomes "Pending", so its label is gone. **Proposed:** it gets its latest label back, or Pending if it never had one.
- **A bug found while checking:** a lead lost with the reason "Other" keeps "Other" as its status after reopening (1 such lead on test-1). Fixed by the same change.

## Worked example (one campaign, 40 leads)
- **12 lost as Junk / Irrelevant,** 2 of them labelled Cold before → Not qualified **12 = 30%**
- **The other 28:**
  - first label Hot 6 → **15%**
  - Warm 8 → **20%**
  - Cold 9 → **22.5%**
  - never labelled 5 → **12.5%**
- **Check:** 12 + 6 + 8 + 9 + 5 = 40.
- **Switch to Current:** 2 of the 6 Hot leads went Cold two weeks later → Hot 4 (10%), Cold 11 (27.5%); the rest is the same.
- **Campaigns page:** Hot % = 6 ÷ 40 = **15%** (hover: 25 labelled = 6 + 8 + 9 + the 2 junk ones).

## Decisions for you (my recommendation first)
| | Question | Recommendation |
|---|---|---|
| **A** | Which label counts | **The first Hot / Warm / Cold, with its date;** Star Lead = Hot; New / Pending / Followup = not a label |
| **B** | A wrong click | **A change on the same day replaces the first label;** fixed from the next day |
| **C** | Only 5% of leads are labelled | **Ask once, when the lead moves to Contacted or later.** It is one extra click for Sales. Without it the report is right but mostly "Not labelled". Option 2: don't ask, and tell the client that Sales must label. |
| **D** | A labelled lead later lost as junk | **Counts as Not qualified only** (so each row adds up to 100%) |
| **E** | Where it shows | **Sales Funnel:** Lead quality table with the First / Current switch. **Campaigns:** Hot %. |
| **F** | Old leads | **Fill from history** with a script; production at the deploy |
| **G** | A reopened lead | **Gets its latest label back,** else Pending; fixes the "Other" bug |
| **H** | Build order | **One piece** |

## Not in this feature
- **Cost per Hot lead:** on hold (the client's money answer).
- **"Valid leads" for lead quality %** (junk, duplicates and wrong numbers leave the base): the next piece. Here the % is of all leads.
- **The low-quality bell:** later in batch B.
- **A suggested label and a follow-up limit per label:** left out on 11 Dec.
