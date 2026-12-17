# Feature 51: repeat-buyer link + clean mobile / email (plan)

## Context
- **Where it comes from:** the client's deck, rule 1 ("एक customer enquiry का एक unique record; duplicates link हों") and slide 6 (mobile / email normalisation).
- **The problems today:**
  - The same buyer's leads aren't linked: nobody sees "this buyer came before".
  - Hand entry **blocks** a returning buyer.
  - The website saves mobiles as typed, so the existing last-10 matching (feature 49, the funnel's Duplicates report) misses spellings outside its 4 known forms.
  - The hand-entry check (`GET /api/leads/check`) returns the **whole lead** of any owner to anyone with Leads view, a data leak.
- **Logic note:** `server/docs/client-features-2026-12/51-repeat-buyer-link-logic.md`. **Decided 12 Dec: A–I as recommended.**
  - Match by the last 10 digits (`mobileKey`), all earlier leads count, clean new leads only.
  - "Repeat enquiry: N earlier" / "Came again: N later" with a live list; today's open rights.
  - Hand entry warns; a safe check; unique buyers in the funnel.
  - The backfill script: dev now, production only on the user's word.

## Backend
1. **`models/Lead.js`:**
   - **Fields:** `mobileKey: { type: String, default: '' }`, `repeatOf: { count: Number, leadId: ObjectId, leadCode: String }` (default undefined), `mobileKeyBatch: String` (the backfill's batch, for its undo).
   - **Index** `{ companyId: 1, mobileKey: 1, createdAt: 1 }`.
   - **A new pre-save hook registered BEFORE the existing one** (auto-assign then sees the clean mobile):
     - **When `isNew || isModified('mobile')`:** clean the mobile (`services/leads/buyerKey.js` `cleanMobile`) and set `mobileKey = keyOf(mobile)`.
     - **When `isNew || isModified('email')`:** a string email is trimmed and lower-cased.
     - **When `isNew && mobileKey`:** `repeatOf = { count, leadId, leadCode }` from `this.constructor.countDocuments({ companyId, mobileKey })` + `findOne(...).sort({ createdAt: -1 })` (indexed, bounded).
     - A failure only logs; it never stops the save.
2. **New `services/leads/buyerKey.js`** (pure + small queries):
   - `keyOf(m)`: the last 10 digits; '' when fewer, or all zeros.
   - `cleanMobile(m)`: an Indian pattern `^(\+?91|0)?[6-9]\d{9}$` after stripping spaces / dashes / brackets → the 10 digits; else trimmed as given.
   - `cleanEmail(e)`.
   - `buyerMatchQuery(companyId, key)` = `{ companyId, $or: [{ mobileKey: key }, { mobile: { $in: variants(key) } }] }`, so leads not yet backfilled still match.
   - `relatedOf(lead, user)` → `{ earlier: [...≤10], later: [...≤10], earlierCount, laterCount }`, rows `{ _id, leadCode, createdAt, source, productRequired, ownerName, result, lostReason, canOpen }`.
     - `canOpen` follows `middleware/salesOwnRecords.js` (`ownRecordsOnly`, own / observer / `isCruncher`).
     - The result is read via `resultOf` (`services/leads/leadDiscipline.js`) for old leads.
3. **`controllers/leadController.js`:**
   - **`checkExistingLead` replaced:**
     - The own company's leads matching the mobile key (`buyerMatchQuery`) or the same real email (lower case, not `@noemail.com`).
     - Returns `{ exists, count, matches: [≤10 rows as above] }`. **No full lead.**
   - **New `getRelatedLeads`:** `GET /api/leads/:id/related`. `router.param('id', ownLeadParam)` keeps a Sales Employee to their own lead.
   - **`getLeads`:** after the page is fetched, ONE query `Lead.find({ companyId, mobileKey: { $in: pageKeys } }).select('mobileKey createdAt')` → adds `laterCount` to each row (`repeatOf` is already on the doc). Bounded by the page's keys.
4. **`routes/leadRoutes.js`:** `router.get('/:id/related', leadsView, getRelatedLeads)`.
5. **Matching switched to the key:**
   - **feature 49** (`services/leads/autoAssign.js` ~147): the repeat lookup uses `buyerMatchQuery` (+ its existing open / 60-day / owner conditions).
   - **The funnel Duplicates report** (`services/salesFunnel/duplicates.js`): the older-leads query uses `$or: [{ mobileKey: { $in: numbers } }, { mobile: { $in: variants } }]`.
6. **Funnel buyers:** `services/salesFunnel/funnel.js` `funnelReport` adds `funnel.buyers`.
   - One aggregate on the same `match`: `$group` by `mobileKey` when non-empty (else `last10(mobile)`, else the lead `_id`) → `$count`.
   - Leads without a key count once each, so old leads work before the backfill.
7. **Backfill script `scripts/backfillMobileKeys.mjs`:**
   - **What it does:** per company (or `--company`), leads oldest first (`createdAt`, `_id`) via a cursor.
     - `mobileKey` from the stored mobile; the running count + latest per key → `repeatOf`.
     - `mobileKeyBatch = mkey-<stamp>`; `bulkWrite` in batches of 500.
   - **Options:** `--dry` prints counts (leads, keyed, repeats, top numbers); `--undo <batch>` unsets the three fields for that batch. **The stored mobile is never changed.**
   - **Mongo:** no transactions (standalone).
   - **Run on dev now** (with a backup); **production only on the user's word.**

## Frontend (`pages/sales/Leads.jsx` + a new `components/leads/RepeatBuyer.jsx`)
- **`RepeatBuyer.jsx`:**
  - `<RepeatBadge lead onOpen>`: amber "Repeat N" (`repeatOf.count`) and / or blue "Came again N" (`laterCount`), shown next to `#leadCode` in the list card.
  - `<RelatedLeadsDialog lead>`: `GET /api/leads/:id/related`; two short lists (earlier / later). Each row: code, date, source, product, owner, result. **"Show"** when `canOpen` (sets the Leads search to that code); plain text otherwise.
- **Add Lead step 1 (`handleInitialCheck` ~1588):**
  - **On `exists`:** a warning panel under the inputs: "This buyer has N earlier lead(s)" + the rows. Each row has **Show** (if `canOpen`: closes the dialog and searches for the code).
  - Buttons: **"Add a new enquiry"** (→ `setStep(2)`) and "Cancel".
  - The old toast-and-stop goes; `existingLead` holds the matches.
- **`pages/sales/SalesFunnel.jsx` (~209):** "120 leads · **104 buyers**" with an ⓘ (English / Hinglish) using the page's existing tip pattern (`TEXT`).

## Docs
- **Feature docs:** `51-repeat-buyer-link-{plan,changes,test-roadmap}.md`, and a README row.
- **Session records:** the daily report, the memory, and a security-checks note (the old `/check` leak, fixed here).

## Verification
- **Suite `f51-repeat` (scratchpad kit, a made-up company + `companies` doc, fake domains, everything removed):**
  - **Cleaning:**
    - "+91 98765-43210" → `9876543210` + key; a foreign "+1 415 555 0100" is kept as given, key `4155550100`.
    - `0000000000` → no key.
    - Email lower-cased.
    - An edit of the mobile updates the key.
  - **The link:**
    - 1st lead: no `repeatOf`; 2nd / 3rd: count 1 / 2 with the latest code.
    - Another company's same number isn't linked.
  - **`/related`:** earlier / later lists + counts; a Sales Employee gets 404 on a colleague's lead; `canOpen` false on a colleague's row.
  - **`/check`:** matches by key and by real email, not by a placeholder email; no full lead; another company's leads never returned.
  - **`getLeads`:** rows carry `repeatOf` + `laterCount`.
  - **The funnel:** `buyers` (hand-worked: 5 leads, 3 numbers + 1 without a mobile → 4 buyers).
  - **Duplicates:** an odd spelling now matched.
  - **Feature 49:** the repeat rule matches a "+91 98765-43210" earlier lead.
  - **Backfill:** dry run counts; a run sets keys / `repeatOf` oldest first; undo by batch clears them.
- **Regression:**
  - `f49-autoassign`, `f47-leads`, `f47-funnel` (the funnel return + duplicates), `f50-health` (the website door)
  - `phpimport` only if it reads `mobile` (it inserts with insertMany → no hook, so the backfill covers it)
  - Say what's skipped.
- **Checks:** syntax `node --input-type=module --check` per backend file; esbuild for the client files.
- **Backup before the dev backfill:** `D:\cs\db-backups\f51-repeat-2026-12-12\` (dev leads). Then the dry run + run on dev.
- **Browser roadmap (dev test-1):**
  - Add Lead with an existing mobile → warning → Add a new enquiry → the new lead shows "Repeat 1"; the old one shows "Came again 1".
  - Dialog lists; a salesperson sees a colleague's lead as text.
  - The funnel shows buyers.
