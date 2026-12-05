# Feature 45: The old PHP leads import (plan, approved 5 Dec 2026)

## Context
The client wants their leads from the old PHP ERP in the new server. They sent a phpMyAdmin dump (`C:\Users\rahul\Downloads\srv1_samtekerp (5).sql`, 26 MB, whole old ERP). Logic doc: `server/docs/client-features-2026-12/45-php-leads-import-logic.md`.

**Decided 5 Dec:** A, B, D, E, F, G, I as recommended, plus:
- **C:** every imported lead is unassigned; old assignee / observer names stay in its history.
- **H:** no extra company. On dev, **delete test-1's 177 leads + their lead-only records** (24 quotation histories, 4 meetings, 2 item requests). Orders, order forms and lead payments stay; backup first. Then import into test-1.
- **Tabs:** All Active / Unassigned / Today's, Pending, Upcoming Follow-up stop showing disqualified leads (they stay in the Disqualified tab and in search).
- **Follow-ups:** old data isn't changed: disqualified leads keep their old follow-up dates (hidden by the tab change).
- **Production:** after the dev test (the client agreed).

Facts (read-only): 13,417 old leads (722 open, 12,695 regretted, 12 won), 22,106 comments, 57,511 history lines. The new app's statuses, stages and disqualify reasons are the old ones word for word. Production: 121 leads, **82 old leads already there** (same IndiaMART query), no old salespeople as users. Old times are India time.

## 1. Lead model
`models/Lead.js`: `legacyLeadId` (Number, the old lead number) and `importBatch` (String) + a sparse index `(companyId, legacyLeadId)`. On the schema so a later save keeps them; searchable by the old number.

## 2. The import (new `scripts/importPhpLeads.mjs`, re-usable for production)
- `node scripts/importPhpLeads.mjs --sql <dump> --company <id> [--db dev|prod] [--dry-run] [--yes]` and `--undo <batch> --company <id> [--db prod]`.
- **Reads the dump as text** (parser moved from the scratchpad into `scripts/lib/phpDumpParse.mjs`): only `leads`, `buyers`, `lead_comments`, `lead_history`, `regret_history`. Nothing in the dump runs; passwords / keys never read.
- **Mapping** (pure, `scripts/lib/phpLeadMap.mjs`, unit-tested), per the logic doc's table:
  - buyer by `query_id`; contact fields; company name = buyer's company or the person's name; product = `product_name` → subject → "General Enquiry"; requirement = `message`
  - source: all IndiaMART kinds → `IndiaMart` (+ `indiamartQueryId` = `query_id`), others as they are; the IndiaMART kind into the first history line
  - status: regretted (`status` 0) → the regret reason; won and not regretted → `Won`; else the old status (`pending` → `Pending`)
  - stage: the last "Lead stage changed … to 'X'" in its history (REGRETTED ignored), else `N/A`
  - follow-up / closure dates as they are; `assignedTo` / `observer` empty
  - notes = comments (who + when, India time); history = "Imported from the old system (lead #id, IndiaMART Buy-Lead, assigned to Amit Yadav, observer …)" + each old history line + each regret, with who + when; `performedBy` empty
  - `leadDate` and `createdAt` = the old `created_at` (India time); `legacyLeadId`, `importBatch`
- **Lead numbers:** the company's highest `LD-` number once, then sequential in old date order (no per-lead query).
- **Already there (decision B):** an old IndiaMART lead whose query number is already on a lead of the company → no new lead; its comments and history are added to that lead (marked "from the old system") and it gets `legacyLeadId`. The lead as it was is saved in the batch's backup file for undo.
- **Re-run safe:** old lead numbers already imported are skipped, so a newer export adds only new leads.
- **Writes:** raw `insertMany` in batches of 500 (dates kept as given); MongoDB is standalone, so no transactions: the batch mark + backup file make the undo.
- **Production guard:** `--db prod` connects with `Production_DB`, prints the database and company name and the counts, and writes only with `--yes`. A backup of the company's leads is written first (`D:\cs\db-backups\prod-f45-leads-<date>\`).
- **Dry run** prints: to import (by status / source / stage), merged into existing, skipped as already imported, gaps filled (no product, no company name, no mobile).

## 3. Leads list tabs (`controllers/leadController.js` getLeads)
For **All Active Leads, Unassigned Leads, Today's / Pending / Upcoming Follow-up**: add `status ∉ disqualify reasons` (`getDisqualifyReasons()`, the company's own list). **Not when a search term is given** (searching a mobile finds any lead). Other tabs unchanged.

## 4. Dev run (test-1)
- **Delete:** a scratchpad script backs up (EJSON) then deletes test-1's 177 leads + their lead quotation histories, meetings, sales item requests → `D:\cs\db-backups\dev-f45-test1-leads-2026-12-05\` with an undo (re-insert).
- **Import:** dry run → real run into test-1 (6a2111880239bcb8cfedf6a7) → check counts against the dry run.

## 5. Production (after your dev check)
The same script with `--db prod` on SAMTEK MACHINERY (6ad1afb2fdfd5bf04bc5a982), on this file or a fresher export the client gives: dry run first, then `--yes`. The 82 known duplicates merge (decision B).

## Docs
`45-php-leads-import-plan.md` (this), `45-…-changes.md`, `45-…-test-roadmap.md`; README row; daily report; memory.

## Verification
- **Suite `phpimport`** on a tiny hand-written dump (6 old leads: open with comments + stage history, regretted, won, won-then-regretted, no product / no company name, an IndiaMART one whose query is already on a lead) into a made-up company:
  - each field as in the table (status, stage, source, dates in India time, notes, history count, LD numbers in date order after the existing highest)
  - the existing IndiaMART lead gets the notes and history, no second lead
  - run again → nothing doubled; undo → the made-up leads gone and the merged lead back as it was
- **Suite `leadtabs`:** All Active / Unassigned / 3 follow-up tabs hide a disqualified lead; Disqualified tab shows it; a search finds it; another company's reasons don't leak.
- **Regression:** sec-sales-fixes and sec-s9 (they call the leads list and lead routes). Nothing else reads the list.
- **Dev:** dry-run counts = profile (13,417 → 722 + 12,695 open/disqualified, 12 won); after the run test-1 has 13,417 leads; the Leads page: All Active ≈ 722 open, Disqualified ≈ 12,695, an old lead's notes and history, search by mobile and by old number.
- **Production:** dry run, backup, run, the same counts minus the 82 merged.
