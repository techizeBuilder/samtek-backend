# Feature 53: lead field history, campaign edit history, campaign owner (plan)

## Context
- **Where it comes from:** the client's deck, rules 3 and 4 (an accountable owner for every campaign; user, time and old / new value for every important change) and slide 10 (pause / resume / edit history).
- **The problems today:**
  - Edits to a lead's buyer details, product or deal value leave no trace.
  - Campaign edits other than the budget leave no trace.
  - A campaign has no owner (only `createdBy`), and its bells go to the heads only.
- **Logic note:** `server/docs/client-features-2026-12/53-audit-and-campaign-owner-logic.md`. **Decided 12 Dec: A–G as recommended.**

## Backend
1. **New `services/leads/fieldAudit.js`:** `detailsLine(lead, updates, user)` → one history line or null.
   - **Fields:** mobile, alternateMobile, email, companyName, contactPerson, productRequired, dealValue, state, city.
   - **Compare as saved:**
     - mobile / alternateMobile through `cleanMobile` (`services/leads/buyerKey.js`); email through `cleanEmail`
     - text trimmed, so blank = empty
     - dealValue as a number, shown `₹2,00,000`
   - **Long text** describeRequirements / address → "Requirement edited" / "Address edited".
   - The line: `{ action: 'Details Edited', notes: 'Mobile: 98… → 91…; Deal value: ₹0 → ₹2,50,000; Address edited', performedBy, byName }`. Empty / "–" for a missing old value.
2. **`controllers/leadController.js` `updateLead`:** after the feature 52 lock and before `Object.assign(lead, updates)`: `const d = detailsLine(lead, updates, req.user); if (d) lead.history.push(d);`.
3. **`models/Campaign.js`:**
   - `owner: { type: ObjectId, ref: 'User', default: null }` (null = read the creator)
   - `editHistory: [{ _id: false, at, byName, changes: [String] }]`
4. **`routes/campaign.routes.js`:**
   - **Owners:**
     - `ownerOf(c) = c.owner || c.createdBy`
     - `changesOwner(u)`: Company Admin / Super Admin / Marketing Head
     - `ownerCandidates(cid)`: active users of the company with role Marketing Head / Marketing Employee / Sales Head / Company Admin
   - **`GET /owners`** (`can('view')`) → `[{ id, name, role }]`.
   - **`GET /`** adds `ownerId` + `ownerName` (one `User.find` for the listed owners).
   - **`POST /`:** owner = `req.body.owner` if `changesOwner(req.user)` and it is a candidate, else `req.user._id`.
   - **`PUT /:id`:**
     - **A different `req.body.owner`:** allowed only for `changesOwner` (else 403 "Only the Company Admin or Marketing Head can change the owner"); must be a candidate (400).
     - **Before `Object.assign`:** `campaignChanges(old, fields, ownerChange)` (new `services/campaigns/editHistory.js`, pure) gives:
       - "Paused" / "Resumed"
       - "Start: 1 Dec 2026 → 5 Dec 2026", "End: – → 31 Dec 2026"
       - Platform / Product / Region / Objective / Source old → new
       - "Ad ids: a, b → a, c"
       - "Notes edited"
       - "Owner: Riya → Arjun"
     - **Pushed** as one entry; the array is trimmed to the last 100.
5. **Bells to the owner too** (`services/campaigns/alerts.js`):
   - `checkBudgetBell` people + the owner; `runCampaignMorning` no-leads (heads + the owner) and the CPL jump (heads + admins + the owner).
   - **Rules:** an owner who is inactive is skipped (one `User.exists`); `bellTo` already de-duplicates.

## Frontend (`pages/marketing/Campaigns.jsx`)
- **The form (`CampaignForm`):**
  - An **Owner** select (`GET /api/campaigns/owners`), enabled for the CA / Marketing Head, read-only otherwise. A new campaign defaults to me.
  - Under the budget history, an **"Edit history"** list (newest first, last 10 shown): date, who, the changes.
- **The table:** under each campaign's name line, "Owner: Arjun".
- **Above the table, a filter:** **All / Mine / <person>** (in the browser; the register is a handful per company). The CSV gets an Owner column.

## Docs
- **Feature docs:** `53-…-{plan,changes,test-roadmap}.md`, and a README row.
- **Session records:** the daily report and the memory.

## Verification
- **Suite `f53-audit`** (kit; a made-up company + `companies` doc; users with sales / leads + marketing / campaigns permissions; removed after):
  - **Lead:**
    - Edit mobile (as "+91 91234-56780") + deal value + city in one save → one "Details Edited" line with three changes and the name.
    - The same values sent again → no line.
    - Address / requirement → "Address edited" with no values.
    - A save of only unrelated fields → no line.
  - **Campaign:**
    - Create as a Marketing Employee → owner = them (`body.owner` ignored).
    - Create as the Marketing Head with an owner → that owner.
    - Edit: pause → "Paused"; resume + end date → one entry with 2 changes; notes → "Notes edited".
    - An owner change by an employee → 403; by the Marketing Head → "Owner: A → B".
    - A non-candidate owner → 400.
    - 101 edits → 100 kept.
    - The list carries ownerName; `/owners` lists only the 4 roles, active.
  - **Bells:** the no-leads bell (`runCampaignMorning` with send false) includes the owner; the budget bell includes the owner.
- **Regression:** `f47-campaigns`, `f47-control` (bells), `f47-leads`, `f52-sourcelock`, `f51-repeat` (updateLead).
- **Checks:** syntax per backend file; esbuild for the client files.
- **Browser roadmap (test-1):** the owner on create / edit / list / filter, the edit history in the dialog, a lead's "Details edited" line in Lead History.
