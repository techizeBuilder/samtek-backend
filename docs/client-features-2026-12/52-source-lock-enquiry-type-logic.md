# Feature 52: lock the source and lead date + IndiaMART enquiry type (logic note)

*From the client's deck, slide 3 rule 2 ("Source … और timestamp सुरक्षित रहें"). Agreed in the deck review on 11 Dec ([marketing-deck-2-review.md](marketing-deck-2-review.md), rule 2): lock source and lead date after creation (only the Company Admin / Sales Head can correct them, with old → new in the history); save IndiaMART's enquiry type as a field so it can be filtered and counted. UTM stays "only if the client asks". Batch A, item 3. Written 12 Dec. **Decided 12 Dec (the user): A–G as recommended.***

## What happens today
### Source and lead date
- **The server accepts a change to both from anyone who can edit a lead.** `source` and `leadDate` are in `LEAD_EDITABLE` (`controllers/leadController.js`). Nothing is written to the history.
- **The Leads page's Edit form** shows Source **greyed out** but still sends it with every save (the same value). There's no lead date field in the form. The lead date is set once, on Add Lead ("Enquiry date").
- **The campaign link** (feature 47 slice 3) is chosen from the source **when the lead is made** (`pickCampaign`). A later source change leaves the old campaign in place.

### IndiaMART's enquiry type
- **IndiaMART tells us the kind of each enquiry** (`QUERY_TYPE`): Direct enquiry (W), Buy-lead (B, a lead the client paid credits for), Call (PNS) (P), Catalog view (BIZ), WhatsApp enquiry (WA).
- **It's only written into the history note** ("Auto-imported via … type: Buy-lead"), so it can't be filtered or counted.
- **The leads brought from the old system** (feature 45, 13,325 on production) also carry it only in their history line, spelled the old system's way: "source IndiaMART Buy-leads (Buy-Lead)", "(PNS Call)", "(Direct Enquiry)".

## The proposal
### 1. Source and lead date are locked once a lead is made
- **A change to either** from anyone but the **Company Admin or Sales Head** (or Super Admin) is **refused**: "Only the Sales Head or Company Admin can correct the source / lead date."
  - The same value sent back (as the Edit form does) is quietly accepted, so nothing breaks.
- **A head's correction** adds a history line with who, when and **old → new**: "Source corrected: Website → IndiaMart" / "Lead date corrected: 3 Dec 2026 → 1 Dec 2026".
- **The campaign follows a corrected source** when it was set automatically: the campaign rule runs again, and a "Campaign changed" line is added if it moves. A campaign a head picked by hand stays.
- **The Edit form:**
  - **For the heads:** Source becomes a list (the company's sources) and a **Lead date** field appears, with "corrections are recorded" under them.
  - **For everyone else:** both stay locked (as Source already looks).

### 2. IndiaMART's enquiry type as a field
- **New field `enquiryType`**, one spelling for both systems: Direct enquiry / Buy-lead / Call (PNS) / Catalog view / WhatsApp enquiry (anything else kept as IndiaMART sends it).
- **Set on every IndiaMART lead** by the shared builder (pull, Sync button, push, and the feature 50 retry).
- **Shown on the lead card** next to the source: "IndiaMart · Buy-lead".
- **The Sales Funnel gets an "IndiaMART type" breakdown:** leads → contacted → qualified → quotation → won (and the money, under today's rule) per type. Then the client sees, for example, whether **buy-leads** (paid credits) turn into orders as well as **direct enquiries** do.
- **Old leads** get it from their history notes by a one-time script (dry run / run / undo by batch):
  - "type: Buy-lead" (this ERP's IndiaMART notes)
  - "(Buy-Lead)" / "(PNS Call)" / "(Direct Enquiry)" (the old-system line), mapped to the one spelling
  - **Dev now; production as a deploy step** (as feature 51).

### Worked example
- **A Sales Employee edits LD-245 and changes the source from Website to IndiaMart** (a mistake, or a guess): refused with the message. Every other change in the same save is still saved.
- **The Sales Head corrects it.** The history gets "Source corrected: Website → IndiaMart (by Sumit Verma)". The lead's campaign was set automatically as "Website – Pulverizer"; the rule runs again and finds "IndiaMART – Spice", so another line is added: "Campaign changed: IndiaMART – Spice (source corrected)".
- **December's IndiaMART type breakdown:**

  | Type | Leads | Qualified | Won |
  |---|---|---|---|
  | Direct enquiry | 70 | 22 | 5 |
  | Buy-lead | 40 | 6 | 1 |
  | Call (PNS) | 25 | 9 | 2 |
  | Catalog view | 6 | 0 | 0 |

## Decisions for you (my recommendation first)
| | Question | Recommendation |
|---|---|---|
| **A** | Who may correct the source / lead date | **The Company Admin and the Sales Head** (and Super Admin). Anyone else's change is refused; the same value sent back is accepted. |
| **B** | A refused change in a save with other changes | **Refuse the whole save with the message** (nothing half-saved), so the person knows. The Edit form never sends a changed source for them anyway. |
| **C** | The history line | **"Source corrected: old → new" / "Lead date corrected: old → new"**, with who and when (the start of rule 4's audit) |
| **D** | The campaign after a source correction | **Re-run the campaign rule when the campaign was set automatically;** a hand-picked one stays |
| **E** | Where the enquiry type shows | **The lead card next to the source + an "IndiaMART type" breakdown in the Sales Funnel.** A Leads-page filter only if you want it. |
| **F** | Old leads' enquiry type | **A one-time script from the history notes** (both spellings mapped); dev now, production as a deploy step |
| **G** | Build order | **One piece** (lock + history + campaign re-run, the field + builder + card + funnel breakdown, the script on dev) |

## Not in this feature
- **UTM / medium:** only if the client asks (rule 2).
- **Old-value history for other fields:** rule 4 (batch A, item 4).
