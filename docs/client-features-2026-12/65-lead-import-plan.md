# Feature 65: lead import from Excel / CSV (plan)

## Context
- **Where it comes from:** the client's deck; batch E (logic note `docs/client-features-2026-12/63-65-batch-e-logic.md`).
- **Decided 15 Dec (the user): I–O as recommended.**
  - **I:** the Sales Head, the Marketing Head and the Company Admin import.
  - **J:** the Excel template, or a CSV with the same columns.
  - **K:** one source for the whole file.
  - **L:** the owner is the "Assigned to" column, else auto-assign when it is on.
  - **M:** the same number twice in a file → the second row is skipped.
  - **N:** no undo.
  - **O:** one summary bell per salesperson.
- **Today:**
  - Leads come only by the doors (IndiaMART, website, Google Ads, Facebook, IVR) or by hand, one at a time. An exhibition list of 300 enquiries has to be typed in.
  - The R&D / HR imports (`services/bulkImport/`) have a template, a check and an import, but they are all-or-nothing and R&D / HR only.
- **Found while planning:**
  - **The Marketing Head and the Company Admin have no Leads page,** only the Sales side has `/sales/leads`. So the import gets its own page, reachable by all three roles.
  - **Saving each lead normally (`new Lead().save()`) already runs every new-lead rule** in `models/Lead.js` hooks: mobile / email cleaning and the repeat-buyer link (feature 51), first label (55), Open result, auto-assign (49), campaign by source (47).
    - An import of up to 1,000 saves can take longer than a web request may wait. So **the import runs in the background and the page shows its progress.**

## How it works
1. **The page "Import leads"**, the same page at three addresses:
   - The Sales Head: an "Import leads" button on the Leads page → `/sales/lead-import`.
   - The Marketing Head: a menu item → `/marketing/lead-import`.
   - The Company Admin: a menu item → `/hrms/CompanyAdmin/lead-import`.
2. **Download the template:** an .xlsx with three sheets.
   - **"Leads":** Contact name \*, Mobile \*, Email, Company name, Product needed \*, Requirement, City, State, Lead date, Assigned to.
   - **"How to fill".**
   - **"Salespeople":** the company's active people with the Leads page, their name and email, to copy into "Assigned to".
   - **A CSV with the same headers works too.** Headers are read by title, as the other imports read them.
3. **Choose the file**, the **source** (the same list as Add Lead: Lead Settings' sources) and an optional **note** ("Pune Agri Expo Dec 2026").
4. **Check** reads every row and saves nothing. It shows:
   - how many leads will be made;
   - how many are repeat buyers (their number is already on a lead);
   - how many get an owner from the file, how many go to auto-assign, and how many will be unassigned (auto-assign off);
   - every skipped row with its reason;
   - the first 50 rows as they will be saved;
   - a warning when a file with the same name was imported before ("on 12 Dec by …").
5. **"Import N leads"** saves the good rows only.
   - It runs in the background and the page shows "Importing 120 of 300".
   - **Only one import runs at a time per company** (a second one is refused until the first ends).
   - **When it is done:** the report (made, skipped with row and reason, repeat buyers, unassigned) and the list of the leads made (code, contact, company, mobile, owner), 50 a page.
6. **Past imports:** a table of who, when, the file, the source, the note, made / skipped and the status. Each one opens its report and its leads.
   - **The Sales Head** also gets a "See in Leads" link: the Leads list filtered to that import.

## The rows
- **Required:**
  - a contact name;
  - a mobile or an email;
  - a product needed.
- **Mobile:** cleaned like a hand-entered lead (+91, 0, spaces, dashes removed). It must then be 10 digits.
  - **A row with only an email** saves the mobile as `0000000000`, as the doors do. That placeholder is never matched as a buyer.
- **Email:** in lower case; it must look like an email.
- **Company name:** when empty, the contact name, as the doors do.
- **Lead date:** an Excel date, or 15-12-2026 / 2026-12-15 (read like the people import's dates). Empty means today. **A future date is refused.**
- **Assigned to:** a salesperson's email or login name.
  - The person must be in this company, active, and have the Leads page. Anyone else is refused.
- **Repeated in the file:** the second row with the same mobile (or the same email, when there is no mobile) is skipped: "repeated in the file (row 12)".
- **Limits:** at most 1,000 rows and 5 MB a file; .xlsx, .xls or .csv. Texts are cut to sane lengths.
- **Each lead is saved as a hand-entered one would be:**
  - **The source and the lead date:** the source chosen; the lead date from the row. Both are locked after creation, as now (feature 52).
  - **The owner:** "Assigned to", else auto-assign when it is on (in "by source" mode an import falls in the "everything else" row), else unassigned (decision L).
  - **The repeat-buyer link, the campaign by source and the labels:** from the save rules, as for any new lead.
  - **A history line:** "Imported from <file> by <name> (<note>)".
  - **The import's id on the lead** (`leadImport`).
- **Lead numbers:** LD-numbers taken in order from the company's highest. A clash with a lead saved meanwhile takes the next free number.

## Bells (decision O)
- **No per-lead bells** during an import: the usual "New Lead Assigned" and "could not be auto-assigned" bells are held back for import saves.
- **At the end:**
  - each owner gets one bell: "12 imported leads were given to you (file …)";
  - the Sales Head(s) get one summary bell (made, unassigned), unless the Sales Head did the import. With no Sales Head, the Company Admin gets it, as auto-assign does.

## If the server restarts mid-import
- At start, an import still marked "Running" becomes **"Stopped"**.
  - Its report says the last row done, and that the rest can be imported from a file of the remaining rows.
  - The leads already made stay (no undo, decision N).

## Files that will change
| File | Change |
|---|---|
| `server/models/LeadImport.js` (new) | who, when, file name, source, note, status Running / Done / Stopped, counts, skipped rows `[{row, reason}]`, last row done; index `{company, createdAt}` |
| `server/models/Lead.js` | `leadImport` (ObjectId) + index `{companyId, leadImport}`; the post-save bell hook skips a save marked `$locals.quietBells` |
| `server/services/leads/leadImport.js` (new) | `buildTemplate`, `check` (reuses `readSheet`/`workbook`/`text` from `services/bulkImport/common.js`, `parseDay` from `peopleImport.js`, `cleanMobile`/`keyOf`/`cleanEmail` from `services/leads/buyerKey.js`, `hasLeadsPage` from `autoAssign.js`), `startImport` (background), the lead numbers, the summary bells, `listImports`, `importView`, `importLeads`, `stopRunningOnce` |
| `server/routes/leadImport.routes.js` (new), `server/index.js` | `/api/lead-imports`: `GET /template`, `POST /check`, `POST /` (start), `GET /` (past imports), `GET /:id`, `GET /:id/leads`. Roles: Sales Head, Marketing Head, Company Admin (own company). multer: memory, 5 MB, .xlsx / .xls / .csv |
| `server/services/startupUpdates.js` | `stopRunningOnce` at start |
| `server/controllers/leadController.js` | `getLeads`: an optional `leadImport` filter (a valid id, own company) |
| `client/src/pages/leads/LeadImport.jsx` (new) | the page: template, file / source / note, Check, Import with progress, report, its leads, past imports |
| `client/src/pages/sales/Leads.jsx` | "Import leads" button (Sales Head); reads `?import=<id>` → the filter, with a chip to clear it |
| `client/src/App.jsx`, `client/src/config/moduleRoutes.js` | the three routes (each with its role); menu items for the Marketing Head and the Company Admin |

**Speed:**
- **The check:** one read of the users by email / login name, and one `distinct` of `mobileKey` with `$in` (≤ 1,000 keys) on `{companyId, mobileKey}`.
- **The import:** one save per row, in turn. Progress is written every 25 rows.
- **The lists:** past imports and an import's leads, 50 a page, read by `{company, createdAt}` / `{companyId, leadImport}`.

## Verification
- **New suite `f65-lead-import`.** It uses made-up companies and people (.invalid emails), builds .xlsx and .csv files in the test and works through the running server.
  - **The template:** the sheets and headers; the Salespeople sheet lists only Leads-page people of this company.
  - **The check:**
    - The counts, and nothing saved.
    - Each refused reason: no name; no mobile and no email; a wrong mobile; a wrong email; no product; an unknown / other-company / no-Leads-page salesperson; a future date.
    - A repeat in the file → the second row skipped.
    - A repeat buyer counted.
    - "+91 98765-43210" cleaned.
    - A CSV read like the .xlsx.
    - 1,001 rows refused.
    - The same file name warned.
  - **The import:**
    - The good rows made, with the source, lead date, owner from the column, history line, `leadImport` and the LD-numbers in order.
    - The repeat buyer linked.
    - Auto-assign on → the owner by turn; off → unassigned.
    - The campaign picked by source.
    - The status ends "Done" with the report.
    - A second import while one runs → refused.
  - **Bells:**
    - One bell per owner with the count.
    - One summary to the Sales Head.
    - No per-lead "New Lead Assigned" bells.
  - **The roles:**
    - The Sales Head, the Marketing Head and the Company Admin see their own company's imports only.
    - A Sales Employee is refused.
    - The Leads list filter `leadImport` works.
  - **A restart mid-import:** a "Running" record → "Stopped" by `stopRunningOnce`.
- **Regression:** f47-leads, f49-autoassign, f51-repeat, f52-sourcelock, f47-campaigns, f55-first-label, sec-sales-fixes.
- **Checks:** syntax checks, a full production build of the frontend.
- **Browser steps:** `65-lead-import-test-roadmap.md` (new).

## Docs and deploy
- The plan copied to `docs/client-features-2026-12/65-lead-import-plan.md`. Then the changes doc, the README row, the daily report and memory.
- **At the deploy:** nothing to run.
- **For the client:** if "Exhibition" (or another source) isn't in the source list, the Super Admin adds it in Lead Settings, as today.
