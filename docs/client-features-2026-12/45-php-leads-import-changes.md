# Feature 45: The old PHP leads import: what was built (5 December 2026)

*Logic: [45-php-leads-import-logic.md](45-php-leads-import-logic.md) (decided 5 Dec). Plan: [45-php-leads-import-plan.md](45-php-leads-import-plan.md).*

## Built
| What | Where |
|---|---|
| **The import**, re-usable for production: dry run, real run, undo, `--db prod` writes only with `--yes` | `scripts/importPhpLeads.mjs` |
| Reads the dump **as text**, only the lead tables (nothing in it runs; passwords / keys never read) | `scripts/lib/phpDumpParse.mjs` |
| One old lead → one new lead (pure, unit-tested) | `scripts/lib/phpLeadMap.mjs` |
| The lead keeps its **old number** (`legacyLeadId`) and the **import run** (`importBatch`) | `models/Lead.js` (+ index company + old number) |
| **Leads tabs:** All Active, Unassigned, Today's / Pending / Upcoming Follow-up **don't show disqualified leads**; a search still finds any lead, also **by its old number**. The Disqualified tab and the tabs now also know the company's own reject reasons | `controllers/leadController.js` (`getLeads`, `getDisqualifyReasons`) |
| **Sales Dashboard cards** follow the tabs: "Total Leads" is now **"Active Leads"** (no disqualified), and the follow-up cards leave disqualified leads out | `getLeadDashboardStats`; client `pages/SalesDashboard.jsx` |

## How an old lead comes in
- **Number:** a new LD number after the company's highest, in the old date order (dev: LD-0001 → LD-13417).
- **Status:** regretted → its regret reason (Disqualified tab); won and not regretted → Won; else the old status.
  - **One old lead** was regretted with the "reason" **"New"** (a slip in the old system): it comes in as disqualified, **"Not Potential"**, and its history says "regretted: New".
- **Stage:** the last stage in its old history (REGRETTED ignored), else N/A.
- **Source:** every IndiaMART kind → IndiaMart (+ its IndiaMART query number, so the IndiaMART sync never pulls it again); the kind (Buy-Lead, Direct Enquiry, PNS Call, Catalog view) in the history line. Others: Website, YouTube, IVR, Reference, Direct Visit, Instagram, WhatsApp.
- **Unassigned** (decision C); the old assignee and observer are named in the first history line.
- **Dates** as they were (India time): lead date, created, follow-up (kept on disqualified leads too, your call), closure.
- **Notes** = the old comments, "by <name> (old system)". **History** = "Imported from the old system (old lead #, source, assigned to, observer, old status)" + every old history line ("by <name>", the old IP addresses left out) + any regret not already in it.
- **Gaps filled:** no product → its subject, else "General Enquiry" (515); no company name → the person's name (7,855); no mobile → 0000000000 (5); no buyer at all → "Unknown (old system)" (3).
- **Already there (decision B):** an old IndiaMART lead whose query number is already on a lead: no second lead; its notes and history are added to that lead.

## Dev (test-1), 5 Dec
1. **test-1's 177 leads deleted** with their 24 lead quotation histories, 4 meetings, 2 item requests (orders, order forms, lead payments kept). Backup + undo: `D:\cs\db-backups\dev-f45-test1-leads-2026-12-05\` (kit `f45-delete-test1-leads.mjs --undo`).
2. **Dry run = the old data exactly:** 13,417 leads → 12,695 disqualified + 722 (Pending 510, Cold 155, Hot 24, Warm 24, Won 5, New 4); IndiaMart 12,520, Website 480, YouTube 263, IVR 112, Reference 23, Direct Visit 10, Instagram 5, WhatsApp 4; 22,106 notes; 70,928 history lines.
3. **Imported**, batch `php-20261205-160046`. Checked in the database: 13,417 leads, 722 active, all unassigned, all with their old number, 22,106 notes, 70,928 history lines, no duplicate numbers. **A second dry run: 0 to import, 13,417 already brought.**
   - Undo: `node scripts/importPhpLeads.mjs --undo php-20261205-160046 --company 6a2111880239bcb8cfedf6a7 --db dev` (backup `D:\cs\db-backups\dev-f45-php-20261205-160046\`).

## Tests
- **Suite `phpimport` 32/32** (a hand-written dump of 7 old leads into a made-up company that has LD-0007 and an IndiaMART lead the dump repeats): every field; numbers LD-0008 → LD-0013 in the old date order; the repeated IndiaMART lead merged, not doubled; the old IP left out; the regret not doubled; "New" as a regret reason → Not Potential; the password table never read; run again → nothing doubled; **the tabs** (All Active / Unassigned hide disqualified, Disqualified tab exact, search by mobile and by old number finds them); **the dashboard cards** (Active 6 = the tab, Disqualified 2, Won 1); undo → the 6 gone, the merged lead back as it was. Cleanup 0.
- **Regression:** sec-sales-fixes 55, sec-s9 35 (the lead routes), green.

## Production (next, after your dev check)
```
node scripts/importPhpLeads.mjs --sql "<the dump>" --company 6ad1afb2fdfd5bf04bc5a982 --db prod --dry-run
node scripts/importPhpLeads.mjs --sql "<the dump>" --company 6ad1afb2fdfd5bf04bc5a982 --db prod --yes
```
Expected: about 13,335 new leads (LD-0117 onward) and **82 merged** into the IndiaMART leads production already has. The run writes a backup of the company's leads first. **Deploy the server (and client) first**, so the tabs hide disqualified leads before 12,695 of them arrive.

## Added the same day (you): counts on the Leads tabs
- Every tab shows its number (All Active 722, Unassigned 722, New 4, Today's 87, Pending 20, Upcoming 386, Won 5, Disqualified 12,695, Lead Observer, Customer, Dealer 30 on test-1).
- Server: `getLeadDashboardStats` also returns unassigned / new / observer / customer / dealer, each with its tab's own rule, and now applies the Accounts visibility rule too (payment-related leads only), as the list does. Client: `pages/sales/Leads.jsx` (a count pill after each tab; refreshed with every change on the page).
- **Checked:** each of the 11 counts = its list's total through the real routes, as the Sales Head and a Cruncher (22 / 22).

## Lead History window: who, and no made-up IP (5 Dec, from your check)
- **The "IP" on every history line was a fixed made-up number** (157.49.28.56) written into the window, on every lead, old or new. No IP is recorded anywhere, so the line is removed (client `pages/sales/Leads.jsx`).
- **"Updated By"** now shows a name when there's no user to point at: a history line can carry `byName` (`models/Lead.js`). The import fills it: "Divya Maurya (old system)", "Import from the old system". The comment no longer repeats "— by …".
- **Dev re-imported** so the old lines carry it: nothing had been changed on the imported leads (checked), the first batch was undone and the import run again → batch **`php-20261205-160046`**, the same 13,417 leads / 22,106 notes / 70,928 history lines. Suite `phpimport` 32/32 with the name checks.

## Production, 5 Dec (done)
- **Your rule for the same enquiry under another IndiaMART number:** merge when **same mobile + same product (ignoring case) + within 2 days**, one old lead per production lead (in date order); a different product stays its own lead. Script: `importPhpLeads.mjs` (`sameEnquiry`); suite `phpimport` **34/34** (TRAY DRYER merges into "Tray Dryer", Atta Plant from the same mobile doesn't, undo restores both merged leads).
- **Dry run → run**, batch **`php-20261205-181117`** on SAMTEK MACHINERY: **13,325 new leads (LD-0162 → LD-13486)** + **92 merged** (79 by IndiaMART query, 13 same buyer + product + day: LD-0039, 0044, 0047, 0049, 0050, 0051, 0070, 0083, 0089, 0093, 0103, 0104, 0107). Kept separate (other product): "TRAY DRYER - 6", 2 × "AATA PLANT", "Buyer Call" (LD-0092).
- **Checked on production:** 13,486 leads (161 + 13,325), all 13,417 old leads with their old number, 12,652 disqualified, 834 active, 21,992 notes, 70,546 history lines, **no duplicate lead numbers**.
- **Backup:** `D:\cs\db-backups\prod-f45-php-20261205-181117\` (the company's leads before + the 92 merged leads' notes / history before). **Undo:** `node scripts/importPhpLeads.mjs --undo php-20261205-181117 --company 6ad1afb2fdfd5bf04bc5a982 --db prod --yes`.
- **Left for the client:** the old open leads are **unassigned**: the Cruncher / Sales Head assigns them from the Unassigned tab.
