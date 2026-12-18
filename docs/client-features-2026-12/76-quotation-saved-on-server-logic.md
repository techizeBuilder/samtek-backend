# Feature 76: "Update Quotation" on any computer, for anyone on the lead (logic note)
18 Dec 2026.
- **Where it came from:** the talk on feature 75 (its logic note, G). The user asked whether the edited heading (feature 74) comes back on "Update Quotation".
- **Status:** **DECIDED 18 Dec (the user): save the quotation on the server, without slowing the Leads page. BUILT the same day** ([changes](76-quotation-saved-on-server-changes.md)). Planned with feature 75 ([plan](75-price-list-format-for-everyone-plan.md)).

## Today (code read 18 Dec)
- **"Update Quotation"** fills the quotation back (items, type, terms, notes, charges, the heading) **only from the browser** it was made in (`localStorage` `quotation_state_<leadId>`, written on Download PDF and Send Email).
  - Another computer, or another person (the Sales Head, a Cruncher), gets a fresh quotation (the lead's picks).
- **The lead keeps** `quotationItems` / `quotationCharges` (a copy for the Order Form, a `Mixed` field on the Lead); the quotation page never reads them back.
- **Quotation history** (`LeadQuotationHistory`): every send keeps the full PDF, whoever sent it from wherever. **Not affected** by this feature.

## Decided
| | Question | Decided |
|---|---|---|
| **A** | Where it is saved | **A separate collection, `QuotationDraft`, one per lead** (unique index on the lead). Not a field on the Lead: the Lead document and the Leads list carry nothing more (the user: the Leads page must not slow down) |
| **B** | What is saved | **The same as the browser copy:** items (with feature 74's plant tags), type, terms, notes, charges, the own heading. Only these 6 keys; at most 2 MB |
| **C** | When | **Where the browser copy is written today:** Download PDF and Send Email. Never blocks them (a failed save is only logged) |
| **D** | Who | **Who may open the lead** (the lead routes' `ownLeadParam`): the lead's company; a salesperson only their own / observed leads; the Sales Head, Crunchers, admins the whole company's |
| **E** | Which copy wins | **The server's;** the browser copy only when the server has none (quotations saved before this build) |
| **F** | The Price List quotation | **Not saved** (it has no saved state today either; feature 75's list-only switches are for one list) |
