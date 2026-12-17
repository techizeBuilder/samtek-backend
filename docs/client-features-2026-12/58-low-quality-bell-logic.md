# Feature 58: the monthly bell for low lead quality (logic note)

*From the client's deck, slide 20 (automatic alerts). Agreed in the deck review on 11 Dec ([marketing-deck-2-review.md](marketing-deck-2-review.md)). Batch B, fifth piece. Written 14 Dec. **Decided 14 Dec (the user): A–G as recommended.***

## What happens today
- **Marketing gets campaign bells for money and silence:** budget used up, no new leads, cost per lead jumped.
- **No bell says "this source is bringing bad leads".** Somebody has to open the Sales Funnel and notice.

## What was agreed on 11 Dec, and why it needs changing
*"First working day of the month; each source / campaign with at least N leads last month and a qualified % below a limit; to the Marketing Head and Sales Head."* I checked it against test-1's leads, January to November 2026:

| Problem | What the leads show | Change |
|---|---|---|
| **The 1st is too early** | Of the leads that get qualified, 78% are within 1 day and 98% within 7. Junk is marked more slowly: 83% within 3 days, 89% within 7. | Ring on the first working day **from the 8th** |
| **"Lead quality" leaves the junk out** (feature 56) | In July, 30 of the Website's 54 leads were junk, yet its lead quality was still 75% | Count **good leads out of all leads** |
| **One fixed limit misses a fall** | The Website fell from 52% to 33% in July. That is a big fall, but still far above any low limit. | Also ring when a source **falls well below its own usual** |

## The proposal
### 1. What is measured
- **Good leads % = qualified valid leads ÷ all the source's leads that month.** Junk, duplicates, wrong numbers and poor enquiries all pull it down.
- Both numbers are already in the Sales Funnel's Breakdown.

### 2. When it rings
Once a month, on the first working day from the 8th, for the month before. A source or campaign is named when it had **at least 20 leads** and one of these is true:
1. **Too low:** good leads are below **15%**
2. **Fallen:** good leads % is **25% or more below** its own figure for the 3 months before together (needs at least 20 leads in those months)

### 3. What it says
One bell per person, with every source and campaign that has a problem:

> **Low lead quality in July 2026**
> Website: 18 of 54 leads were good (33%), usually 52%. 30 were junk, duplicates or wrong numbers.

- If one campaign holds nearly all of a source's leads (90% or more), only the campaign is named, so the same leads aren't reported twice.
- No problem that month: no bell.

### 4. Who gets it
- **The Marketing Heads** (the Company Admin when there is none) and **the Sales Heads.**
- **A campaign's owner,** for their own campaign only, as with the other campaign bells.

### 5. Settings
Three fields under "Campaign bells" on the Company Admin's lead rules card: good leads below (15%), fallen by (25%), at least (20 leads).

## What it would have rung in 2026 (test-1, hand-checked)

| Month | Source | Good leads | Usual (3 months before) | Why |
|---|---|---|---|---|
| January | IndiaMART | 110 of 879 = 12.5% | 14.3% | Too low |
| February | YouTube | 12 of 21 = 57.1% | 76.5% | Fallen by 25% |
| May | IndiaMART | 135 of 994 = 13.6% | 28.9% | Too low, and fallen by 53% |
| June | IndiaMART | 185 of 1,141 = 16.2% | 23.2% | Fallen by 30% |
| July | Website | 18 of 54 = 33.3% | 52.1% | Fallen by 36% |

- **The other six months: silence,** November included (IndiaMART 26.1%, usually 21.6%).
- **The July sum by hand:** the 3 months before: 34 + 34 + 5 = 73 good of 140 → 52.1%. 33.3 ÷ 52.1 = 0.64, so it fell by 36%.

## Decisions for you (my recommendation first)
| | Question | Recommendation |
|---|---|---|
| **A** | What to measure | **Good leads out of all leads,** so junk counts against the source |
| **B** | When it rings | **Too low, or fallen well below its own usual.** Option 2: only "too low", as on 11 Dec; it would have rung for January and May only. |
| **C** | The day | **The first working day from the 8th,** for the month before |
| **D** | The starting limits | **Below 15%, fallen by 25%, at least 20 leads;** the Company Admin can change them |
| **E** | Who gets it | **Marketing Heads and Sales Heads,** and a campaign's owner for their own campaign |
| **F** | What is checked | **Sources and campaigns.** Not products, states or salespeople |
| **G** | Build order | **One piece** |

## Not in this feature
- **A bell about a salesperson's results:** this one is about the source, not the person.
- **Emails or WhatsApp:** it is a bell in the app, like the others.

## Corrected on 14 Dec, while building
My first count started in January 2026 and missed the 2025 leads. With them, the bell also rings for **YouTube in February** (21 leads, just past the 25% limit), and January has a usual figure (14.3%). So it is five months, not four. Checked by counting the leads directly.
