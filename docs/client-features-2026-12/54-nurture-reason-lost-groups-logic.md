# Feature 54: a Nurture reason + lost-reason groups (logic note)

*From the client's deck, slide 8 ("No Response", "Not Qualified", "Nurture" और "Lost" के लिए अलग reason codes) and rule 6 (lead quality back to Marketing). Agreed in the deck review on 11 Dec ([marketing-deck-2-review.md](marketing-deck-2-review.md), slide 8): include a Nurture reason, and include lost-reason groups (set once in settings; for the reports per source / campaign; nothing changes for Sales). Batch B, first piece. Written 12 Dec. **Decided 12 Dec (the user): A–F as recommended.***

## What happens today
- **Lost reasons:**
  - **The list:** the platform's list (Super Admin, 16 reasons), plus the company's own reasons (a Sales Head asks, the Company Admin approves, "Lead & Quotation Settings").
  - **Marking a lead Lost** needs one of them ("Other" needs a short note).
- **The Sales Funnel's "Lost reasons"** lists the period's lost leads per reason (16 rows), and each breakdown row (source, campaign …) keeps its own reason counts. **There are no groups**, so "is this channel bringing junk, or are we losing on price?" can't be read off.
- **Nurture** ("not buying now"):
  - It needs only a "come back on" date. The text box for a reason is **optional, free text**.
  - Nothing reports why leads are parked.

## The proposal
### 1. A Nurture reason (required)
- **When moving a lead to Nurture,** the salesperson picks a reason from a short list (radio buttons, like Lost), plus the "come back on" date.
  - **The default list:**
    - Project on hold
    - Budget next year
    - Waiting for land / licence / loan
    - Other
  - "Other" needs a short note.
- **The list is a company setting** on the Company Admin's lead rules card (add / rename / remove; "Other" always stays).
- **Saved on the lead** (`nurtureReason`, `nurtureNote`) and in the history line: "Nurture until 15 Mar 2027: Budget next year".
- **Leads already in Nurture** keep what they have and show "Not given".

### 2. Lost-reason groups (for the reports; nothing changes for Sales)
- **Every lost reason gets one of four groups**, set once on the Company Admin's lead rules card:
  - **Not qualified:** the lead was bad from the start, Marketing's signal
  - **No response:** a follow-up problem, or a cold lead
  - **Lost to price / terms:** a Sales / pricing problem
  - **Other**
- **Starting map** (the default, editable):
  - **Not qualified:** Junk Enquiry, Irrelevant Product Enquiry, Low / Retail Quantity, Invalid Contact Number, Not Potential, Duplicate Leads
  - **No response:** Client Is Not Responding, Quoted But Delaying Decision
  - **Lost to price / terms:** Quoted Price Is High, Freight Charged Are High, Payment Term Is Out Of Scope, Purchased From Local Vendor, Payment Not Received
  - **Other:** Legal Issue, Delivery Location Is Out Of Scope, Client Dropped His Purchase Requirement, and **any reason not yet grouped** (the company's own, new ones, "Other")
- **Salespeople never see the groups.** Marking a lead Lost is exactly as today.

### 3. Where it shows (the Sales Funnel)
- **"Lost reasons" gets a group view:** four bars (Not qualified / No response / Price or terms / Other) with counts and %, above today's per-reason list.
- **"Lost by group" table for the breakdown you picked** (source, campaign, product, salesperson …): each row's lost leads split into the four groups as %.
  - e.g. "IndiaMART: 45% Not qualified · 20% No response · 30% Price · 5% Other".
  - This is rule 6's lead-quality signal, per channel and per campaign.
- **"Nurture reasons":** the period's leads now in Nurture, per reason.
- **ⓘ** in English / Hinglish on each.

### Worked example (December, IndiaMART row)
- **40 lost:**
  - 18 Not qualified (Junk 10, Irrelevant 5, Retail 3) → **45%**
  - 8 No response → **20%**
  - 12 Price / terms → **30%**
  - 2 Other → **5%**
- **Google Ads row, 10 lost:** 1 Not qualified (10%), 2 No response (20%), 6 Price (60%), 1 Other (10%).
- **Reading:** IndiaMART brings more junk; Google's buyers are real but price-sensitive.

## Decisions for you (my recommendation first)
| | Question | Recommendation |
|---|---|---|
| **A** | The Nurture reason | **Required, from a short list** (Project on hold / Budget next year / Waiting for land, licence or loan / Other + note); the list editable on the lead rules card |
| **B** | Who sets the groups and the Nurture list | **The Company Admin, on the lead rules card** (like the other lead rules) |
| **C** | The four groups and the starting map | **As above;** a reason not yet grouped counts as **Other** |
| **D** | Where it shows | **Sales Funnel:** group bars on Lost reasons; a "Lost by group" table for the chosen breakdown (source / campaign …); Nurture reasons. Salespeople see nothing new. |
| **E** | Old Nurture leads | **Keep as they are** ("Not given") |
| **F** | Build order | **One piece** |

## Not in this feature
- **The first warmth label and lead quality** (slide 9): the next piece.
- **Money figures for Marketing:** on hold (the client).
