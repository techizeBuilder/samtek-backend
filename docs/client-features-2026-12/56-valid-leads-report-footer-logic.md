# Feature 56: valid leads, the attribution note, the report footer (logic note)

*From the client's deck, slides 15 (KPIs) and 19 (reports). Agreed in the deck review on 11 Dec ([marketing-deck-2-review.md](marketing-deck-2-review.md)). Batch B, third piece. Written 14 Dec. **Decided 14 Dec (the user): A–F as recommended.***

## What happens today
- **"Lead quality" = Qualified ÷ all leads** (the Sales Funnel's tile, and "Qualified %" on its Dashboard tab). Junk, duplicates and wrong numbers count in "all leads", so they pull the figure down.
- **The Breakdown shows how many leads are qualified per row, but no %.** Comparing IndiaMART with the Website needs a calculator.
- **Nothing says which source or campaign gets the credit** for a lead's order and money.
- **The downloaded CSV files don't say** when they were made, for which dates, or with which filters.

## The proposal
### 1. Lead quality on valid leads only
- **Valid leads = all leads, less those now lost as Junk Enquiry, Duplicate Leads or Invalid Contact Number.**
- **Lead quality = qualified valid leads ÷ valid leads.**
- **The three leave both sides of the sum.** Some of them had reached "Qualified" before being marked junk or duplicate (35 in November on test-1). Taking them off the bottom only would make the figure too high.
- **Other lost reasons stay in,** for example Irrelevant Product Enquiry or Low / Retail Quantity: real enquiries, just poor ones, and that is what the figure should show.
- **The tile shows both numbers:** "43.6%", and under it "315 of 723 valid leads (305 junk / duplicate / wrong number left out)".

### 2. A "Lead quality" % column in the Breakdown
- For whatever breakdown is picked (source, campaign, product …), by the same rule, and in the CSV.

### 3. The attribution note
- **Added to the ⓘ** of the Breakdown and of the Campaigns table, in English / Hinglish: *"A lead's order and money count for the source and campaign the lead came with."*
- That is how it works today. Only the words are new.

### 4. The report footer
- **At the bottom of the Sales Funnel and Campaigns pages, and as the last line of their CSV files:**
  - *Generated 14 Dec 2026, 12:30 pm IST · Period: 1–30 Nov 2026 · Filters: Source IndiaMART · Source of data: ERP leads*
- **In the CSV** it comes after an empty line, so the table above is not disturbed.

## Worked example (test-1 on the dev database, real leads)
**November 2026**

| | Leads | Junk / duplicate / wrong number | Valid | Qualified (valid) | Today | New |
|---|---|---|---|---|---|---|
| IndiaMART | 921 | 282 | 639 | 240 | 28.0% | **37.6%** |
| Website | 52 | 14 | 38 | 36 | 88.5% | **94.7%** |
| YouTube | 51 | 8 | 43 | 38 | 88.2% | **88.4%** |
| **All sources** | **1,028** | **305** | **723** | **315** | **34.0%** | **43.6%** |

- **All sources:** 1,028 − 305 = 723 valid; 350 qualified − 35 of the 305 = 315; 315 ÷ 723 = 43.6%.
- **October 2026:** 37.0% today, 44.2% by the new rule (443 of 1,002).

## Decisions for you (my recommendation first)
| | Question | Recommendation |
|---|---|---|
| **A** | Which lost reasons make a lead "not valid" | **The three agreed:** Junk Enquiry, Duplicate Leads, Invalid Contact Number. Fixed, no setting. |
| **B** | Not-valid leads that had reached Qualified | **Leave both sides of the sum** |
| **C** | Where the new rule applies | **The Lead quality tile, the Dashboard tab's Qualified %, and the new Breakdown column.** The figure goes up for past months too, because it is always worked out fresh. |
| **D** | What stays on all leads | **Leads, contact rate, lead → order, cost per lead, and Hot %.** Junk leads cost money too, so they stay in the cost figures. |
| **E** | The footer | **Sales Funnel and Campaigns only,** on the page and in the CSV. Accounts and Inventory downloads stay as they are. |
| **F** | Build order | **One piece** |

## Not in this feature
- **The low-quality bell:** the next pieces; it will use this figure.
- **Splitting the spend** into ads and agency fees: with the Agencies page.
- **The Marketing Reports page** (library shares): with the library redesign.
