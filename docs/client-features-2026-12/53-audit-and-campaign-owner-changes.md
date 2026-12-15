# Feature 53: lead field history, campaign edit history, campaign owner (changes)
12 Dec 2026. Logic note and decisions A–G: [53-audit-and-campaign-owner-logic.md](53-audit-and-campaign-owner-logic.md). Plan: [53-audit-and-campaign-owner-plan.md](53-audit-and-campaign-owner-plan.md).

## What it does
- **A lead edit that changes an important field adds one history line, "Details edited",** listing every change old → new, with who and when. For example: "Mobile: 9876543210 → 9123456780; City: – → Indore; Deal value: ₹0 → ₹2,50,000".
  - **Fields:** mobile, alternate mobile, email, company, contact person, product, state, city, deal value.
  - **Compared as they will be saved:** a mobile typed "+91 91234-56780" is the cleaned 10 digits; an email is compared in lower case; spaces are ignored. An unchanged field sent back never counts.
  - **The requirement text and the address** only say "Requirement edited" / "Address edited".
  - **Untracked here** (each has its own line already): status / stage, result / lost reason, owner, campaign, source / lead date, notes.
  - **Shown** in the Leads page's Lead History dialog. **From 12 Dec on;** older edits can't be recovered.
- **Every campaign has an owner:**
  - **Picked from** the company's active Marketing Heads, Marketing Employees, Sales Heads and Company Admins (`GET /api/campaigns/owners`).
  - **A new campaign:** its creator. The Company Admin / Marketing Head may pick someone else.
  - **Campaigns made before:** read their creator, so nothing had to run.
  - **Changing the owner:** only the Company Admin / Marketing Head. An employee's attempt → "Only the Company Admin or Marketing Head can change the owner"; someone outside the list → refused.
  - **The Campaigns page:** "Owner: …" under each name; an **All owners / Mine / a person** filter; the CSV has an Owner column. The form has an Owner select (read-only for others).
- **The campaign bells also go to the owner** (when active): budget used up, no new leads, cost per lead jumped.
- **A campaign edit history:**
  - Each save that changes something adds one entry with who, when and the changes: Paused / Resumed; Start / End old → new; Platform / Product / Region / Objective / Source old → new; Ad ids; "Notes edited"; "Owner: Riya → Arjun".
  - The budget keeps its own history.
  - **Shown** in the edit dialog (last 10, newest first), above the budget history. The last 100 are kept.

## Files
| What | Where |
|---|---|
| `detailsLine` (the lead's "Details edited") | `services/leads/fieldAudit.js` (new) |
| `updateLead` adds it (after feature 52's lock) | `controllers/leadController.js` |
| `campaignChanges`, `changesOwner`, `OWNER_ROLES`, `ownerOf`, `HISTORY_KEEP` | `services/campaigns/editHistory.js` (new) |
| `owner`, `editHistory` | `models/Campaign.js` |
| `GET /owners`; the owner on create / edit; `ownerId` / `ownerName` in the list; the edit history | `routes/campaign.routes.js` |
| `ownerIds`; the 3 bells include the owner | `services/campaigns/alerts.js` |
| **Client:** Owner select, edit history, Owner line, owner filter, CSV column | `pages/marketing/Campaigns.jsx` |

## Tests
- **f53-audit: 20 passed.**
  - **Lead:** one line per save (cleaned mobile, deal value, city; unchanged company / email in another case not listed; the name); the same values again → none; long text → "edited"; untracked fields → none.
  - **Owner:** `/owners` = the 4 roles, active only; an employee's campaign is theirs (a picked owner ignored); the Marketing Head picks Arjun; an older campaign reads its creator.
  - **Edit history:** pause; resume + end + notes in one entry; no change → none; owner change refused for an employee, someone outside the list refused, the Marketing Head's recorded; the current owner sent back accepted; 100 kept.
  - **Bells:** no-leads to the head + the owner (not the former owner), an older campaign's creator; budget used up + the owner.
- **Regression:** f47-campaigns 62, f47-control 48, f47-leads 55, f52-sourcelock 22, f51-repeat 35.
- Client files compile (esbuild).
