# Feature 52: lock source + lead date, IndiaMART enquiry type (plan)

## Context
- **Where it comes from:** the client's deck, rule 2 ("Source … और timestamp सुरक्षित रहें").
- **The problems today:**
  - Anyone who can edit a lead can change its **source** and **lead date** on the server (both in `LEAD_EDITABLE`), with no history. The Edit form greys Source out but still sends it.
  - A corrected source leaves the old automatic campaign in place.
  - IndiaMART's **enquiry type** (Direct enquiry / Buy-lead / Call (PNS) / Catalog view / WhatsApp) lives only in history notes, so it can't be counted.
- **Logic note:** `server/docs/client-features-2026-12/52-source-lock-enquiry-type-logic.md`. **Decided 12 Dec: A–G as recommended.**
  - Heads (CA / Sales Head / Super Admin) correct; others refused, the whole save.
  - History "Source corrected: old → new".
  - Automatic campaign re-run.
  - The type on the card + a funnel breakdown.
  - Old leads from history notes (dev now, production at deploy).

## Backend
1. **New `services/leads/sourceLock.js`:**
   - `SOURCE_HEADS = ['Company Admin', 'Sales Head', 'Super Admin', 'Superadmin']`.
   - **`applySourceLock(lead, updates, user)`:**
     - **Source:** trimmed; empty or equal to `lead.source` → removed from `updates`.
     - **Lead date:** a `YYYY-MM-DD` day or an ISO date. The same India day as `lead.leadDate` → removed; a new day keeps the old time of day. Invalid → `LeadRuleError(400)`.
     - **A real change by a non-head** → `throw new LeadRuleError(403, 'Only the Sales Head or Company Admin can correct the source / lead date.')` (reuse `LeadRuleError` + `ruleError` from `services/leads/leadDiscipline.js` / the controller).
     - **Returns** `{ lines: [history lines with action 'Source Corrected' / 'Lead Date Corrected', notes "Source corrected: A → B", performedBy, byName], sourceChanged }`.
2. **`controllers/leadController.js` `updateLead`:**
   - Right after `pickEditable`: `const lock = applySourceLock(lead, updates, req.user)` inside the existing `LeadRuleError` try / catch pattern, so a refusal returns before anything is saved (decision B).
   - Push `lock.lines`.
   - **If `lock.sourceChanged` and `lead.campaignBy !== 'hand'`:** remember the old campaign; clear `campaignId / campaignBy / campaignAt`; `Object.assign(lead, { source })`; `await pickCampaign(lead)` (`services/campaigns/match.js`). If the campaign moved, push "Campaign changed: <name or No campaign> (source corrected)" (one `Campaign.findById` for the name).
3. **IndiaMART enquiry type:**
   - **`models/Lead.js`:** `enquiryType: { type: String, default: undefined }` and `enquiryTypeBatch` (the backfill's undo).
   - **`services/integrations/indiamartLeads.js`:** export `ENQUIRY_TYPES` (one spelling: W Direct enquiry, B Buy-lead, P Call (PNS), BIZ Catalog view, WA WhatsApp enquiry) and `enquiryTypeOf(code)`. `indiamartLeadFields` sets `enquiryType`, so every IndiaMART door (pull, Sync, push, feature 50 retry) gets it.
   - **`enquiryTypeFromNotes(history)`** (same file, pure): "type: Buy-lead" (this ERP) or the old-system "(Buy-Lead)" / "(PNS Call)" / "(Direct Enquiry)" / "(Catalog view)" → the one spelling.
4. **The funnel** (`services/salesFunnel/funnel.js`):
   - `DIMENSIONS` + `'indiamartType'`.
   - `RAW_KEY.indiamartType = '$enquiryType'`.
   - `flagStages` `$project` + the `won` facet `$project` add `enquiryType: 1`.
   - `cleaner('indiamartType')` → the type, or "Not IndiaMART / no type".
   - The won loop maps `indiamartType → l.enquiryType`.
5. **Backfill script `scripts/backfillEnquiryType.mjs`** (same shape as `backfillMobileKeys.mjs`):
   - `--company`, `--db`, `--dry-run`, `--yes`, `--undo <batch>`.
   - It covers the company's IndiaMART leads (`source: /^indiamart$/i`) with no `enquiryType`: it reads the type from their history notes (cursor, projection `history.notes`) and bulk-writes `enquiryType` + `enquiryTypeBatch` in batches of 500.
   - The dry run prints the counts per type and how many were not found. Undo unsets both for the batch.
   - **Run on dev now; production at deploy.**

## Frontend
- **`pages/sales/Leads.jsx`:**
  - **The Edit (buyer) form** (fill ~1474, Source field ~3142, save ~3320):
    - **Heads** (`['Company Admin','Sales Head','Super Admin','Superadmin']`) get the Source as a list (`dynSources`, as Add Lead) plus a **Lead date** (date) field, with "Corrections are recorded in the history".
    - **Others** keep it locked (as now), and the save **no longer sends `source`** for them.
    - The heads' save sends `source` + `leadDate`.
  - **The lead card's source** (~2592): "IndiaMart · Buy-lead" when `lead.enquiryType`.
- **`pages/sales/SalesFunnel.jsx`:** `DIMS` + `["indiamartType", "IndiaMART type"]` (its CSV follows), and a tip text (English / Hinglish).

## Docs
- **Feature docs:** `52-…-{plan,changes,test-roadmap}.md`, and a README row.
- **Session records:** the daily report and the memory.

## Verification
- **Suite `f52-sourcelock`** (kit; a made-up company + `companies` doc; users with sales / leads permissions; fake domains; removed after):
  - **The lock:**
    - A Sales Employee changing the source → 403, nothing saved (another field in the same save is not saved either).
    - The same source sent back → 200.
    - The Sales Head → 200 + history "Source corrected: Website → IndiaMart" with the name.
    - Lead date: same day → no line; a new day → a line, the time of day kept; invalid → 400.
    - The CA is allowed.
  - **The campaign:**
    - An auto-linked lead's source corrected → re-linked to the matching campaign + a "Campaign changed" line.
    - A hand-picked campaign stays.
  - **The enquiry type:** `indiamartLeadFields` sets it for W / B / P / BIZ / WA / an unknown code; `enquiryTypeFromNotes` for both spellings.
  - **The funnel:** an `indiamartType` breakdown with hand-worked counts (3 Buy-lead, 2 Direct enquiry, 1 non-IndiaMART).
  - **The backfill:** dry run counts; a run sets types from notes; a second run writes nothing; undo clears exactly.
- **Regression:**
  - `f47-leads` and `f47-control` (updateLead / the discipline)
  - `f47-campaigns` (the campaign rule)
  - `f47-funnel` (the breakdowns)
  - `f50-health` and `f50-retry` (the IndiaMART builder)
  - `phpimport` skipped (insertMany; the backfill covers it)
- **Checks:** syntax per backend file; esbuild for the client files.
- **Dev backfill:** backup `D:\cs\db-backups\f52-enqtype-2026-12-12\` (id + enquiryType of the IndiaMART leads), dry run, then the run on test-1 + Nexora.
- **Browser roadmap (test-1):**
  - A salesperson can't change the source; the Sales Head corrects it and the history shows it; the campaign follows.
  - The card shows "IndiaMart · Buy-lead".
  - The funnel shows the IndiaMART type tab.
