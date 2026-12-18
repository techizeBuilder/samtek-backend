# Feature 51: repeat-buyer link + clean mobile / email (changes)
12 Dec 2026. Logic note and decisions A–I: [51-repeat-buyer-link-logic.md](51-repeat-buyer-link-logic.md). Plan: [51-repeat-buyer-link-plan.md](51-repeat-buyer-link-plan.md).

## What it does
- **Every lead knows its buyer:** `mobileKey` = the mobile's last 10 digits, whatever the spelling. The placeholder `0000000000` and short numbers get none and are never linked.
- **New leads (and edits of the mobile / email) are cleaned:**
  - An Indian mobile (+91 / 91 / 0 / spaces / dashes) is saved as the 10 digits; anything else is kept as given (trimmed).
  - Email is trimmed and lower case.
  - Old leads' mobiles are **not** rewritten.
- **A new lead from a buyer who came before is linked:**
  - It records how many earlier leads the buyer had and the latest of them.
  - The Leads list shows an amber **"Repeat N"** badge next to the lead code.
  - The earlier lead shows a blue **"Came again N"**.
  - Either badge opens **"Same buyer"**: the earlier and later leads (up to 10 each, newest first) with date, source, product, owner and result (Lost with its reason).
  - **"Show"** searches the Leads list for a lead you may open. A colleague's lead shows "not yours" (a Sales Employee opens only their own, as before; a Cruncher every lead).
- **Add Lead no longer blocks a returning buyer.** Step 1 shows "This buyer has N earlier leads" with the same rows, then:
  - **"Add a new enquiry":** goes on; the new lead is linked.
  - **"Change number"**
  - **"Show"** (when allowed): closes the form and finds the lead.
- **The check behind it is safe now.** `GET /api/leads/check` returns only those rows, for your own company. Before, it sent the **whole lead** of any owner to anyone with Leads view.
  - It matches the mobile by its last 10 digits (any spelling), or the same real email (placeholder `…@noemail.com` ignored).
- **The Sales Funnel** shows "120 leads · **104 buyers** (16 from buyers who came again)" under the funnel, with an ⓘ (English / Hinglish).
- **Matching everywhere uses the key:**
  - **Feature 49:** the repeat enquiry goes to the earlier owner.
  - **The funnel's Duplicates report:** older leads now match by key. Leads not yet given a key still match by the old spellings.
- **Fixed on the way:** the Duplicates report counted every lead with the placeholder mobile `0000000000` as one repeated number. It no longer does.

## The backfill (existing leads)
- `node scripts/backfillMobileKeys.mjs --company <id> [--db dev|prod] [--dry-run] [--yes]`
- **What it does:** oldest first, it sets the key where it is missing or wrong, and the repeat link where a lead has none. It never changes the stored mobile.
  - Leads saved since feature 51 keep what their save set, but count as earlier leads.
  - An older imported lead becomes the "earlier lead" of a newer one, which is right.
- **Undo:** `--undo <batch> --company <id>` removes exactly what that run wrote (`mobileKeyBatch` for keys, `repeatBatch` for links).
- **Dev, run 12 Dec** (backup of each lead's id + buyer fields: `D:\cs\db-backups\f51-repeat-2026-12-12\`):
  - **test-1:** 13,417 leads, 11,353 buyers, 2,057 repeats (7 without a usable mobile); batch `mkey-20261212-142026`.
  - **Nexora:** 43 leads, 41 buyers; batch `mkey-20261212-142036`.
- **Production: a DEPLOY STEP** (the user, 12 Dec: done when the code is deployed). With the deploy: dry run, then the run, on SAMTEK MACHINERY (`--db prod --company 6ad1afb2fdfd5bf04bc5a982`, `--yes` to write); keep the printed undo command.
- **Before the backfill,** old leads still show the right links where their mobile is one of the 4 usual spellings; others are linked once the backfill (or the lead's next save) gives them a key.

## Files
| What | Where |
|---|---|
| `mobileKey`, `repeatOf`, `mobileKeyBatch`, `repeatBatch`; index `{companyId, mobileKey, createdAt}`; the save hook (clean, key, link) before the auto-assign hook | `models/Lead.js` |
| `keyOf`, `cleanMobile`, `cleanEmail`, `buyerMatchQuery` (pure) | `services/leads/buyerKey.js` (new) |
| `relatedOf`, `buyerCheck` (rows + canOpen) | `services/leads/relatedLeads.js` (new) |
| `checkExistingLead` replaced; `getRelatedLeads`; `laterCount` in `getLeads` (one query for the page's buyers) | `controllers/leadController.js` |
| `GET /api/leads/:id/related` | `routes/leadRoutes.js` |
| Feature 49's repeat rule by key | `services/leads/autoAssign.js` |
| Duplicates by key, the placeholder fix | `services/salesFunnel/duplicates.js` |
| `funnel.buyers` | `services/salesFunnel/funnel.js` |
| The backfill + undo | `scripts/backfillMobileKeys.mjs` (new) |
| **Client:** badges, the "Same buyer" dialog, the shared rows | `components/leads/RepeatBuyer.jsx` (new) |
| **Client:** the badge on each lead; Add Lead's warning | `pages/sales/Leads.jsx` |
| **Client:** "N leads · M buyers" + ⓘ | `pages/sales/SalesFunnel.jsx` |

## Tests
- **f51-repeat: 35 passed.**
  - **Cleaning:** Indian forms → 10 digits; foreign / landline kept; placeholder no key; email lower case; an edit moves the key.
  - **Links:** counts and the latest; another company never linked.
  - **`/related`:** lists, a colleague's lead 404 for a salesperson, canOpen, no mobile / email in rows.
  - **`/check`:** any spelling; email any case; placeholder email ignored; no full lead; own company only.
  - **The Leads list:** Repeat / Came again counts.
  - **The funnel:** 6 leads → 4 buyers, hand-worked. **Duplicates:** the placeholder isn't listed; 2 repeats.
  - **Backfill:** dry run, a run (an older raw lead becomes the earlier lead), a second run writes nothing, the undo exact.
- **Regression:** f49-autoassign 35, f47-leads 55, f47-funnel 72, f50-health 42, f50-retry 35.
- **Skipped:** phpimport (it inserts with insertMany, so no save hook; the backfill covers those leads).
- Client files compile (esbuild).

## Run on production (17 Dec 2026)
- **After the 16 Dec deploy went live** (the user). Company SAMTEK MACHINERY (`6ad1afb2fdfd5bf04bc5a982`).
- **Dry run:** 13,778 leads, 13,765 with a key, 13 with none, 11,616 buyers, 2,149 repeat leads; 13,777 to write.
- **Run:** 13,777 written, batch `mkey-20261217-103447`. **A second dry run:** 0 to write.
- **Undo:** `node scripts/backfillMobileKeys.mjs --undo mkey-20261217-103447 --company 6ad1afb2fdfd5bf04bc5a982 --db prod --yes`
- **Noticed:** one of the top "buyers" is a number ending 9999 (9 leads), probably a placeholder number like 9999999999. Only 0000000000 is treated as no number.
