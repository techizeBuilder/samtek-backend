# Plan: feature 75 (Price List Format for everyone) + feature 76 ("Update Quotation" from any computer)

## Context
- **The client's answer on the Price List (18 Dec):** the Format switches the Sales Head has should be given to every salesperson, so each one can choose what to show a customer.
  - Today there is one format for the whole company. If salespeople could save it, each would change everyone's price lists.
- **Decided (the user, 18 Dec): as recommended**, in three layers:
  - the switches for this list only, not saved;
  - "Save as my default", per person;
  - the Sales Head's company format as everyone's starting point.
  - Logic note: `server/docs/client-features-2026-12/75-price-list-format-for-everyone-logic.md`.
- **Also decided (the user):** save the quotation itself on the server, so "Update Quotation" fills it back in on any computer and for any salesperson. **It must not slow down the Leads page.**
  - Today the restore comes only from the browser (`quotation_state_<leadId>`).
  - Quotation history isn't affected: every sent PDF is already saved there.

## Feature 75: the Price List Format in layers
### Server (backend, `server/`)
- **New `models/PriceListMyFormat.js`:** `{ company, user (unique), machineFields, motorFields, updatedAt }`, one record per person.
- **`controllers/priceListFormatController.js`:**
  - **GET** returns:
    - `company` (the company's fields);
    - `mine` (the person's own, or null);
    - `machineFields` / `motorFields` = the person's own if they saved one, else the company's. Same key names as today, so the price list code keeps working;
    - `canEdit` as today.
  - **New `saveMyPriceListFormat` (PUT) and `clearMyPriceListFormat` (DELETE):** for anyone who passes the route's `sales.orders.view` check. They reuse `keep()` to drop unknown keys.
  - **The company PUT:** unchanged (still Sales Head / Company Admin / Super Admin only).
- **`routes/salesRoutes.js`:** add `PUT` / `DELETE /price-list-format/mine` (`salesOrdersView`).

### Client (frontend, `client/src/`)
- **`pages/sales/Quotation.jsx`:**
  - **New `listFormat` state** (null = no change on this list). The list is drawn with `buildPriceList(products, listFormat || format)`.
  - **The Price List Format button for everyone.**
  - `listFormat` lasts while the page is open, so the next quotation starts from the person's default.
  - It is cleared when the person saves a default or goes back to the company format.
- **`components/sales/PriceListFormatModal.jsx`:**
  - **It opens on the switches in use now.** A line says what the list started from: "your default" or "the company format".
  - **Buttons:**
    - **Apply to this list:** sets `listFormat`, saves nothing;
    - **Save as my default:** PUT mine;
    - **Save for everyone:** the company PUT, only when `canEdit`;
    - **Back to company format:** DELETE mine, shown only when the person has one.
  - **The wording** says plainly who each choice affects.

## Feature 76: the quotation saved on the server
### Server
- **New `models/QuotationDraft.js`:** `{ company, lead (unique index), state (Mixed), savedBy, timestamps }`.
  - `state` holds `selectedItems`, `quotationType`, `selectedTerms`, `selectedNotes`, `additionalCharges` and `customHeading` (feature 74).
  - **A separate collection.** Lead documents and the Leads list query aren't touched, so the Leads page does no extra work.
- **New `controllers/quotationDraftController.js`:**
  - **GET** returns the state, `savedAt` and the name of who saved it, or `null`.
  - **PUT** keeps only the 6 known keys and upserts by lead, with the company taken from the lead.
  - **A size limit:** a saved state over ~2 MB is refused (413). The lines are product records, but there are no images in them, only paths.
- **`routes/leadRoutes.js`:**
  - `GET /:id/quotation-draft` (`leadsView`) and `PUT /:id/quotation-draft` (`leadsEdit`);
  - **who can use them:** the existing `router.param('id', ownLeadParam)` already lets in only the lead's company and, for a salesperson, their own or observed leads. Crunchers and heads are let in as today.

### Client
- **`api/leadService.js`:** `getQuotationDraft(id)`, `saveQuotationDraft(id, state)`.
- **`Quotation.jsx`:**
  - **A query** `['quotation-draft', leadId]`, used only on the quotation page.
  - **The mount restore becomes one effect that runs once the query settles:**
    - the server copy first;
    - else the browser copy (for quotations saved before this build);
    - then it jumps to product selection, as today.
  - **The lead auto-fill effect also waits for that query.** It runs only when nothing was restored (a ref), so a late server copy can never be overwritten by the lead's picks.
  - **Saving:** where the browser copy is written today (Download PDF, Send Email), also PUT the server copy. It's fire-and-forget like `persistQuotationSnapshot`, so a failed save never blocks the send.
  - The browser copy stays as a fallback.

## Tests (run from the scratchpad kit through the resolve hook; never copied into `server/`)
- **New `kit/f75-format-mine-test.mjs`** (made-up companies, removed after):
  - a salesperson saves their own default (200) and their GET shows it;
  - another salesperson still sees the company format;
  - the Sales Head's company save doesn't change anyone's own default;
  - DELETE mine → back to the company format;
  - unknown keys are dropped;
  - a salesperson's company PUT is still refused (403);
  - another company is unaffected.
- **New `kit/f76-draft-test.mjs`:**
  - save, then read back, with the 6 keys only;
  - a second save replaces the first (one per lead);
  - another salesperson who isn't assigned to the lead, and another company: refused / not found;
  - oversize → 413;
  - the Lead document gets no new field;
  - the `GET /api/leads` list response is the same size and has no draft in it.
- **Regression:** `f73-format` (the format controller changed). Not re-run: the lead suites, because `ownLeadParam` and `getLeads` are unchanged (I'll say so in the report).
- **Checks:**
  - `node --input-type=module --check` on the server files;
  - esbuild on the client files;
  - a full `vite build`.
- **Server restarts:** after each backend file change, wait for `curl localhost:5000/api/leads/check` to answer 401 four times before running a suite.
- **Browser roadmaps** (dev test-1):
  - **75:** a salesperson sees the button; Apply to this list (PDF / email as shown, not saved); Save as my default (stays after a reload, the Sales Head unaffected); Back to company format; the Sales Head's Save for everyone.
  - **76:** make a quotation and send it; open "Update Quotation" in another browser, or as the Sales Head → the same items, terms, charges and heading; the Leads page loads as before.

## Docs after the build
- `75-…-plan.md` / `changes.md` / `test-roadmap.md`;
- a short `76-quotation-saved-on-server-logic.md` + changes / roadmap;
- README rows, the daily report, memory.
- **Backups:** `pre134/` (server), `pre134fe/` (client).
