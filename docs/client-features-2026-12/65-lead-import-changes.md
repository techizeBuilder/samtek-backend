# Feature 65: lead import from Excel / CSV (changes)
15 Dec 2026. Logic note: [63-65-batch-e-logic.md](63-65-batch-e-logic.md) (decisions I–O as recommended, the user). Plan: [65-lead-import-plan.md](65-lead-import-plan.md). From the client's deck; batch E.

## What it does
- **"Import leads"**, one page at three addresses:
  - **The Sales Head:** an "Import leads" button on the Leads page (`/sales/lead-import`).
  - **The Marketing Head:** a menu item (`/marketing/lead-import`).
  - **The Company Admin:** a menu item (`/hrms/CompanyAdmin/lead-import`).
  - Other roles are refused.
- **The template** (.xlsx) has three sheets:
  - **Leads:** Contact name \*, Mobile \*, Email, Company name, Product needed \*, Requirement, City, State, Lead date, Assigned to.
  - **How to fill.**
  - **Salespeople:** the company's active people with the Leads page, to copy into "Assigned to".
  - **A .csv with the same headers works too.** Its texts are read as written, so "05-12-2026" is 5 Dec and never read as May.
- **For the whole file:** the source (Add Lead's list) and an optional note.
- **Check** reads every row and saves nothing. It shows:
  - how many leads will be made, and how many are repeat buyers;
  - the owners: from the file, by auto-assign, or none when auto-assign is off;
  - every skipped row with its reason;
  - the first 50 rows as they will be saved;
  - a warning when a file with the same name was imported before.
- **Rows that are skipped:**
  - no contact name;
  - no mobile and no email;
  - a mobile that isn't 10 digits (+91, 0, spaces and dashes are removed first);
  - a wrong email;
  - no product;
  - "Assigned to" that isn't an active salesperson of this company with the Leads page (by email or login name, any case);
  - a lead date that is unreadable or in the future;
  - **the same mobile (or email) twice in the file:** the second row, "Repeated in the file (row N)".
- **Import** saves the good rows only.
  - It runs in the background, and the page shows "Importing N of M".
  - **Each row is a normal save,** so every new-lead rule runs as for a typed-in lead:
    - the clean mobile and email;
    - the repeat-buyer link ("Came again");
    - the first label, the Open result;
    - auto-assign when there is no owner;
    - the campaign by source.
  - **An email-only row** gets the doors' `0000000000`, which is never matched as a buyer.
  - **The company name** is the contact's name when empty.
  - **The lead date:** that day at noon, India time; today when empty.
  - **The history line:** "Imported from <file> by <name> (<note>)".
  - **Lead numbers:** LD-numbers in file order after the company's highest. A clash takes the next free one.
- **Limits:**
  - 1,000 rows and 5 MB a file; .xlsx, .xls or .csv.
  - **One import at a time per company.** The database holds it: a second one is refused with "already running".
- **Bells (decision O):**
  - No per-lead bells during an import.
  - **At the end:** one bell per owner ("N imported leads were given to you …", opening the Leads list filtered to the import).
  - **One summary to the Sales Head(s)** ("<name> imported N leads …; M have no owner yet"), or to the Company Admin when there is no Sales Head. The one who imported gets none.
- **The report:** made, skipped (row and reason), repeat buyers, without an owner; the leads it made, 50 a page; the past imports, 20 a page.
  - **The Sales Head** also gets "See in Leads": the Leads list with `?import=<id>`, all of that import's leads, with a "Show all leads" bar.
- **A restart mid-import:** an import with no progress for 2 minutes is marked "Stopped", at start and before a new import.
  - Its report says the last row handled.
  - The leads already made stay: there is no undo (decision N).

## Files
| What | Where |
|---|---|
| The import record (one "Running" per company: a partial unique index) | `models/LeadImport.js` (new) |
| `leadImport` on the lead + index; the per-lead bells held back for an import's saves (`$locals.quietBells`) | `models/Lead.js` |
| Template, check, the background import, the bells, the lists, `stopStale` | `services/leads/leadImport.js` (new) |
| `/api/lead-imports` | `routes/leadImport.routes.js` (new), `index.js` |
| `stopStale` at start | `services/startupUpdates.js` |
| The Leads list's `leadImport` filter | `controllers/leadController.js` (`getLeads`) |
| **Client:** the page; the routes and menu items; the Leads button, `?import=` and its bar | `pages/leads/LeadImport.jsx` (new), `App.jsx`, `config/moduleRoutes.js`, `pages/sales/Leads.jsx` |

**Backups before the change:** the scratchpad's `pre77/` (server) and `pre78/` (client) folders.

## Tests
- **f65-lead-import: 57 passed.** It used made-up companies and people, removed afterwards, and worked through the running server.
  - **The template:** three sheets, the headers. Salespeople lists this company's active Leads-page people only.
  - **The check:**
    - 16 rows: 4 to make, 12 skipped; 1 repeat buyer.
    - Each skipped reason by row: no name, no mobile/email, wrong mobile, wrong email, no product, unknown / other-company / no-Leads-page / inactive salesperson, a future date, an impossible date (31-02), repeated in the file.
    - "+91 98765-43210" cleaned; 05-12-2026 = 5 Dec; the email in lower case; the company from the contact.
    - The owner by email and by login name in capitals.
    - Nothing saved.
    - The same rows as a CSV: the same result.
    - Refused: a source not in the list, no file, 1,001 rows, a sheet that isn't the template, a .pdf, a Sales Employee.
  - **The import:**
    - Done: 4 made, 1 repeat, 2 without an owner, 12 skipped.
    - LD-0008…0011 in file order.
    - The source, the clean mobile, the owner, the lead date, Open, the history line.
    - Sita linked to LD-0007.
    - The email-only placeholder; the campaign on every lead.
    - Amit and Divya one bell each; no summary to the Sales Head who imported.
  - **Auto-assign on, the Marketing Head imports:**
    - Owners in turn, each with "Auto-assigned" in its history.
    - No per-lead "New Lead Assigned" bells.
    - One bell per owner with their count.
    - The Sales Head's summary.
  - **Seeing:**
    - The same-name warning.
    - The Company Admin sees both imports, newest first, with the note and counts.
    - Another company: none, and 404 by id.
    - The import's leads (owner, came again, no placeholder shown).
    - A Sales Employee is refused.
    - The Leads list filtered to the import: 4.
  - **One at a time:** a second import while one runs → 409. A fresh one is left alone; no progress for 2 minutes → Stopped.
- **Regression:** f47-leads 58, f49-autoassign 35, f49-doors 19, f51-repeat 35, f52-sourcelock 22, f47-campaigns 62, f55-first-label 36, sec-sales-fixes 55.
- **The frontend:** the full production build is OK.
- **At the deploy:** nothing to run. The collection and its indexes are made at start.
- **For the client:** a source such as "Exhibition" that isn't in the source list is added by the Super Admin in Lead Settings, as today.
