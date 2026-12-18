# Feature 76: "Update Quotation" on any computer (changes)
18 Dec 2026.
- **Logic note:** [76-quotation-saved-on-server-logic.md](76-quotation-saved-on-server-logic.md). **Plan:** [75-price-list-format-for-everyone-plan.md](75-price-list-format-for-everyone-plan.md) (both features).
- **Test steps:** [76-quotation-saved-on-server-test-roadmap.md](76-quotation-saved-on-server-test-roadmap.md).

## What changed, in plain words
- **A Customer / Dealer / PI quotation is saved on the server** when it is downloaded or sent (as well as in the browser, as before).
- **"Update Quotation" now fills it back anywhere:** another computer, another browser, or another person who may open the lead (the Sales Head, a Cruncher). Items, plant tags, type, terms, notes, charges and the own heading (feature 74) all come back.
- **A quotation saved before today** still comes back from the browser it was made in.
- **The Leads page is unchanged:** the saved quotation is kept apart from the lead, so the list and the lead load exactly the same data as before.
- **Quotation history** (every sent PDF) is unchanged.

## Files
| Part | Files |
|---|---|
| Server | new `models/QuotationDraft.js` (one per lead, unique index); new `controllers/quotationDraftController.js` (GET; PUT keeps the 6 keys, 2 MB limit); `routes/leadRoutes.js` (`GET` / `PUT /api/leads/:id/quotation-draft`, `leads.view` / `leads.edit`, guarded by `ownLeadParam`) |
| Client | `api/leadService.js` (`getQuotationDraft`, `saveQuotationDraft`); `pages/sales/Quotation.jsx` (the restore waits for the server copy, then the browser's; the lead's picks don't refill a restored quotation; `saveQuotationState()` on Download / Send) |

- **Backups:** scratchpad `pre134/`, `pre134fe/`.
- **No production step** (a new collection, made on first save). **To undo:** restore the files; the `quotationdrafts` collection can be dropped.

## Tests
- **f76-draft: 22 passed:** nothing saved → null; save + read back (only the 6 keys, plant tags and heading kept, who / when); the Sales Head reads and replaces it (one per lead); another salesperson / another company: 404 for read and save; unknown lead; no products / wrong types: 400; over 2 MB: 413; **the Lead document unchanged (not even `updatedAt`), the Leads list and the lead carry none of it**, the unique index on the lead.
- **Full `vite build`:** OK.
