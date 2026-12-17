# Feature 53: old → new history for lead fields, campaign edit history, campaign owner (logic note)

*From the client's deck, slide 3 rules 3 and 4 ("हर lead, campaign और task का एक accountable owner हो"; "हर महत्वपूर्ण बदलाव का user, date-time और old/new value रिकॉर्ड हो") and slide 10 ("Pause / resume / edit history"). Agreed in the deck review on 11 Dec ([marketing-deck-2-review.md](marketing-deck-2-review.md), rules 3 and 4). Batch A, item 4 (the last). Written 12 Dec. **Decided 12 Dec (the user): A–G as recommended.***

## What happens today
### Lead history
- **Every history line has who and when.** Old → new is kept only for:
  - status and stage ("Lead status changed from 'Warm' to 'Hot'")
  - the result (feature 47: "Lost: Quoted Price Is High", reopen)
  - the owner (with the reason)
  - the campaign
  - and since feature 52, the source and lead date
- **An edit of the buyer's details** (Edit Buyer: mobile, email, company, contact, address, city / state …) or the product / deal value **leaves no trace.** Nobody can tell that a mobile was changed, or from what.
- **The history shows** in the Leads page's "Lead History" dialog (action + note + who + when).

### Campaigns
- **The budget has a full history** (feature 47 slice 4).
- **Other edits leave no trace:** platform, product, region, dates, **pause / resume**, the match rule (source, ad ids), notes. The name is built from the fields, so it changes with them.
- **Owner:** only `createdBy` (who made it), never shown.
- **The campaign bells** go to the Marketing Heads (and Company Admins), never to a particular person:
  - budget used up
  - no new leads for 7 days
  - cost per lead jumped
- **Roles in Marketing:** Marketing Head, Marketing Employee (and the Company Admin).

## The proposal
### 1. Old → new for the important lead fields
- **Tracked:** mobile, alternate mobile, email, company name, contact person, product required, deal value, state, city.
- **One save = one history line** "Details edited" listing every change: "Mobile: 9876543210 → 9123456780; Deal value: ₹2,00,000 → ₹2,50,000; City: – → Indore".
  - Who and when, as every line.
  - Only real changes count. The form sends every field; the unchanged ones and blank ↔ empty don't.
- **Long text** (the requirement description, the address): the line says only "Requirement edited" / "Address edited", with no before / after.
- **Not tracked here:**
  - already recorded elsewhere: result / lost reason, owner, status / stage, source / lead date, campaign, notes
  - quotation line items: the quotation has its own history
- **From now on only:** older edits can't be recovered.

### 2. A campaign edit history
- **Each save of a campaign** that changes something adds an entry with who, when, and the changes, old → new:
  - Paused / Resumed
  - start / end date
  - platform, product, region, objective
  - match source, ad ids
  - owner
  - notes ("Notes edited")
- **The budget keeps its own history** (unchanged).
- **Shown in the campaign's edit dialog**, under the budget history, newest first.
- **Bounded:** the last 100 entries per campaign.

### 3. An owner on every campaign
- **`owner`:** one person, picked from the company's active **Marketing Heads, Marketing Employees, Sales Heads and Company Admins**.
  - **A new campaign:** the person creating it (changeable on the form).
  - **Existing campaigns:** their creator. Read as "owner, else creator", so there's nothing to run.
- **Who may change the owner:** the **Company Admin and the Marketing Head**. Others see it read-only. A change is an edit-history line.
- **The campaign bells also go to the owner** (when not already a recipient): budget used up, no new leads, cost per lead jumped.
- **The Campaigns page:**
  - an **Owner** column
  - a filter: **All / Mine / a person** ("Mine" lets a Marketing Employee see their own)

### Worked example
- **Riya (Marketing Employee) creates "Google Ads – Spice – UP"** → owner Riya.
- **The Marketing Head pauses it on 5 Dec** → edit history "Paused" (Marketing Head, 5 Dec). **Resumes it on 8 Dec** → "Resumed".
- **The Company Admin moves it to Arjun on 9 Dec** → "Owner: Riya → Arjun".
- **On 16 Dec it has had no new lead for 7 days** → the bell goes to the Marketing Head and **Arjun**.
- **On a lead, a salesperson changes the mobile and the deal value in Edit Buyer** → history "Details edited: Mobile: 9876543210 → 9123456780; Deal value: ₹0 → ₹2,50,000".

## Decisions for you (my recommendation first)
| | Question | Recommendation |
|---|---|---|
| **A** | Which lead fields get old → new | **Mobile, alternate mobile, email, company name, contact person, product required, deal value, state, city;** one line per save listing every change |
| **B** | Long text (requirement, address) | **"Requirement edited" / "Address edited"**, no before / after |
| **C** | Campaign edit history | **Every saved change** (pause / resume, dates, platform, product, region, objective, match source / ad ids, owner; notes as "Notes edited"), last 100, in the edit dialog. The budget keeps its own history. |
| **D** | Campaign owner | **One person** (Marketing Head / Employee, Sales Head, Company Admin); **defaults to the creator**; existing campaigns read their creator (no script); **changed by the Company Admin / Marketing Head** |
| **E** | Bells | **The owner also gets** the budget, no-leads and CPL bells |
| **F** | Campaigns page | **Owner column + filter (All / Mine / a person)** |
| **G** | Build order | **One piece** |

## Not in this feature
- **History for older edits:** they can't be recovered.
- **A separate audit page / export:** the history sits on the lead and the campaign. The login log (slide 19) comes later (batch E).
