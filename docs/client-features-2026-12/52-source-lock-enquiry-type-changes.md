# Feature 52: lock source + lead date, IndiaMART enquiry type (changes)
12 Dec 2026. Logic note and decisions A–G: [52-source-lock-enquiry-type-logic.md](52-source-lock-enquiry-type-logic.md). Plan: [52-source-lock-enquiry-type-plan.md](52-source-lock-enquiry-type-plan.md).

## What it does
- **A lead's source and lead date are locked once it is made.** Only the **Company Admin and the Sales Head** (and Super Admin) can correct them.
  - Anyone else's real change **refuses the whole save** with "Only the Sales Head or Company Admin can correct the source / lead date". Nothing in that save is changed.
  - The same value sent back is accepted quietly.
  - A lead date that isn't a date, or is in the future, is refused.
- **Each correction is a history line:** "Source corrected: Website → IndiaMart" / "Lead date corrected: 3 Dec 2026 → 28 Nov 2026", with who.
  - A corrected lead date keeps the old time of day.
- **The automatic campaign follows a corrected source:** the campaign rule runs again, with a "Campaign changed: <name> (source corrected)" line. A campaign a head picked by hand stays.
- **The Edit Buyer form:**
  - **Heads:** a **Source** list and a **Lead date** field ("Corrections … are recorded in the lead's history").
  - **Others:** don't see them, and their save no longer sends the source.
- **IndiaMART's enquiry type is a field** (`enquiryType`), one spelling: Direct enquiry / Buy-lead / Call (PNS) / Catalog view / WhatsApp enquiry (an unknown code kept as sent).
  - Set on every IndiaMART lead (pull, Sync, push, the feature 50 retry).
  - Shown on the lead card: "IndiaMart · Buy-lead".
- **The Sales Funnel has an "IndiaMART type" breakdown:** leads through the steps (and Billed / Collected as today) per type, plus "Not IndiaMART / no type". It has its own ⓘ, and the CSV follows.
- **Old leads get their type from their history notes** (script below): this ERP's "type: Buy-lead" and the old system's "source IndiaMART Buy-leads (Buy-Lead)".

## The backfill (existing IndiaMART leads)
- `node scripts/backfillEnquiryType.mjs --company <id> [--db dev|prod] [--dry-run] [--yes]`; undo: `--undo <batch> --company <id>`.
- **What it does:** the company's IndiaMART leads with no type: the type from the notes, marked `enquiryTypeBatch`. Leads whose notes carry no type are left alone (counted as "not found").
- **Dev, run 12 Dec** (backup of each IndiaMART lead's id + type: `D:\cs\db-backups\f52-enqtype-2026-12-12\`):
  - **test-1:** 12,520 IndiaMART leads, a type found for 12,424 (Direct enquiry 5,656, Buy-lead 5,152, Call (PNS) 1,093, Catalog view 523); 96 have none in their notes. Batch `enqtype-20261212-173720`.
  - **Nexora:** 5 IndiaMART leads, none with a type in the notes (made by hand in tests); nothing written.
- **Production: a deploy step** (with feature 51's), dry run first.

## Files
| What | Where |
|---|---|
| The lock + the history lines | `services/leads/sourceLock.js` (new) |
| `updateLead`: the lock first (a refusal before anything changes), the campaign re-run | `controllers/leadController.js` |
| `enquiryType`, `enquiryTypeBatch` | `models/Lead.js` |
| `ENQUIRY_TYPES`, `enquiryTypeOf`, `enquiryTypeFromNotes`; the builder sets the type | `services/integrations/indiamartLeads.js` |
| The `indiamartType` breakdown | `services/salesFunnel/funnel.js` |
| The backfill + undo | `scripts/backfillEnquiryType.mjs` (new) |
| **Client:** the heads' Source / Lead date in Edit Buyer; the save sends them only for heads; the card's type | `pages/sales/Leads.jsx` |
| **Client:** the IndiaMART type tab + ⓘ | `pages/sales/SalesFunnel.jsx` |

## Tests
- **f52-sourcelock: 22 passed.**
  - **The lock:** a salesperson's source change → 403 and nothing in the save saved; the same value accepted with no line; the Sales Head's correction → history with the name.
  - **The campaign:** follows (IndiaMART + a line); a hand-picked one stays.
  - **Lead date:** the same day → nothing; a salesperson refused; the CA moves it 5 days with the time of day kept; invalid / future → 400.
  - **The type:** builder W / B / P / BIZ / WA / unknown / none; notes in both spellings; saved on a lead.
  - **The funnel:** 3 Buy-lead / 2 Direct enquiry / 2 without a type, hand-worked.
  - **Backfill:** dry run, a run, a second run writes nothing, the undo exact.
- **Found while testing:** the notes reader cut "type: Call (PNS)" at its bracket. Fixed before the backfill.
- **Regression:** f47-leads 55, f47-control 48, f47-campaigns 62, f47-funnel 72, f50-health 42, f50-retry 35, f51-repeat 35.
- **Skipped:** phpimport (insertMany; the backfill covers those leads).
- Client files compile (esbuild).

## Run on production (17 Dec 2026)
- **After the 16 Dec deploy went live** (the user). Company SAMTEK MACHINERY.
- **Dry run:** 12,760 IndiaMART leads with no type; 12,664 found (Direct enquiry 5,737, Buy-lead 5,232, Call (PNS) 1,131, Catalog view 564); 96 with no type in their notes (left alone).
- **Run:** 12,664 written, batch `enqtype-20261217-103456`. **A second dry run:** 0 found.
- **Undo:** `node scripts/backfillEnquiryType.mjs --undo enqtype-20261217-103456 --company 6ad1afb2fdfd5bf04bc5a982 --db prod --yes`
