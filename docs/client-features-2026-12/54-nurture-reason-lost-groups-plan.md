# Feature 54: Nurture reason + lost-reason groups (plan)

## Context
- **Where it comes from:** the client's deck, slide 8 (separate reason codes for No Response / Not Qualified / Nurture / Lost) and rule 6 (lead quality back to Marketing).
- **The problems today:**
  - Nurture needs only a date; its reason box is optional free text and nobody reports on it.
  - Lost reasons (16 + the company's own) are never grouped, so "which channel brings junk vs which loses on price" can't be read off the Sales Funnel.
- **Logic note:** `server/docs/client-features-2026-12/54-nurture-reason-lost-groups-logic.md`. **Decided 12 Dec: A–F as recommended.**
  - A required Nurture reason from a list (Other + note).
  - The Company Admin sets the list and the groups on the lead rules card.
  - 4 groups with a starting map; ungrouped = Other.
  - Funnel only: group bars, "Lost by group" per the chosen breakdown, Nurture reasons.
  - Old Nurture leads "Not given".

## Backend
1. **`services/leads/leadDiscipline.js`:**
   - **Constants:**
     - `DEFAULT_NURTURE_REASONS = ['Project on hold', 'Budget next year', 'Waiting for land / licence / loan']` (+ `OTHER` always)
     - `LOST_GROUPS = ['Not qualified', 'No response', 'Lost to price / terms', 'Other']`
     - `DEFAULT_LOST_GROUPS` = the logic note's starting map (reason → group)
   - **`disciplineContext`:** `settings.nurtureReasons` (saved or the defaults) and `settings.lostGroups` (the defaults overlaid with the saved map). Add both to the excluded-from-spread keys, as `productGroups` is.
   - **`groupOfReason(reason, map)`:** the map's group, else 'Other'.
   - **`setLeadResult`, Nurture:**
     - **Required** `body.nurtureReason` in `settings.nurtureReasons` or `OTHER`; "Other" needs `body.nurtureNote` ≥ 3 letters (else `LeadRuleError(400)`).
     - Sets `lead.nurtureReason` / `lead.nurtureNote`.
     - The line: "Nurture until 2027-03-15: Budget next year" (+ the note).
   - **Moving out of Nurture** (Lost / Open) clears `nurtureReason` / `nurtureNote`.
2. **`models/Lead.js`:** `nurtureReason: { type: String, default: '' }`, `nurtureNote: { type: String, default: '' }`.
3. **`models/AdminSettings.js` `leadDiscipline`:**
   - `nurtureReasons: { type: [String], default: undefined }`
   - `lostGroups: { type: [{ _id: false, reason: String, group: String }], default: undefined }`
4. **`controllers/leadController.js` `saveLeadDiscipline`:**
   - **`nurtureReasons`:** up to 15, 60 letters each, unique, without "Other"; `null` = back to the defaults.
   - **`lostGroups`:** array of `{ reason, group }`; group must be one of `LOST_GROUPS`, reason ≤ 100 letters, up to 100 rows; `null` = the defaults. Left out = unchanged.
5. **`services/salesFunnel/funnel.js`:**
   - `flagStages` `$project` adds `nurtureReason`, and `nurture: { $eq: ['$result', 'Nurture'] }`.
   - Facet `nurtureReasons: [{ $match: { nurture: true } }, { $group: { _id: '$nurtureReason', n } }]`.
   - **The return adds:**
     - **`lostGroups`:** the 4 groups with count + share, from `agg.lostReasons` mapped by `groupOfReason(ctx.settings.lostGroups)`.
     - **Per breakdown row** (all dims), `lostGroups: { group: n }` from the row's `reasons`.
     - **`nurtureReasons`:** `[{ reason: label || 'Not given', count }]`.

## Frontend
- **`components/leads/leadDiscipline.jsx`:**
  - **`LeadResultDialog`, Nurture tab:**
    - radio buttons for `settings.nurtureReasons` + Other (from `useLeadDiscipline()`); "Other" → a required note
    - `ready` needs a reason; the body sends `nurtureReason` / `nurtureNote`; the old free-text `reason` box goes
  - **The lead rules card** (Company Admin), a "Nurture and lost reasons" block:
    - **Nurture reasons:** comma-separated text (like Industries) with "Reset to the defaults".
    - **Lost reason groups:** each reason in `d.reasons` with a group select (4 options), plus "Reset to the defaults". It saves `lostGroups` as `[{ reason, group }]`.
- **`pages/sales/SalesFunnel.jsx`:**
  - **"Lost reasons" section:** four group bars (count, %) above the per-reason table.
  - **"Lost by group" table:** for the chosen breakdown `dim` (`rep.breakdowns[dim]` rows with `lost > 0`): row label + 4 group % columns + lost count.
  - **"Nurture reasons":** a small table.
  - **`TEXT` tips** (English / Hinglish) for each.

## Docs
- **Feature docs:** `54-…-{plan,changes,test-roadmap}.md`, and a README row.
- **Session records:** the daily report and the memory.

## Verification
- **Suite `f54-nurture-groups`** (kit; a made-up company + `companies` doc; users with sales / leads + salesFunnel permissions; removed after):
  - **Nurture:**
    - without a reason → 400
    - a listed reason → saved + the history line
    - "Other" without a note → 400; with a note → saved
    - a reason not in the list → 400
    - moving to Lost clears the nurture reason
  - **Settings:**
    - the CA saves nurtureReasons + lostGroups; validation (a bad group → 400; "Other" in the nurture list dropped)
    - `null` resets
    - a salesperson → 403
  - **The funnel** (hand-worked; leads via save + `/result`):
    - **Lost:** Website 3 lost (Junk, Junk, Quoted Price) + IndiaMart 2 lost (Client Is Not Responding, a custom reason) → groups Not qualified 2, No response 1, Price 1, Other 1.
    - **Per source:** Website {Not qualified 2, Price 1}; IndiaMart {No response 1, Other 1}.
    - **Nurture:** 2 leads (Budget next year, Project on hold) + 1 with no reason → 'Not given' 1.
  - **A regrouped reason** (Junk → Other via the settings) moves in the report.
- **Regression:** `f47-leads` (setLeadResult), `f47-funnel`, `f47-funneldash`, `f47-control` (lead rules save), `f52-sourcelock`.
- **Checks:** syntax per backend file; esbuild for the client files.
- **Browser roadmap (test-1):**
  - Nurture with a reason (the salesperson).
  - The CA's lists / groups.
  - The funnel's group bars, Lost by group (source / campaign), Nurture reasons.
