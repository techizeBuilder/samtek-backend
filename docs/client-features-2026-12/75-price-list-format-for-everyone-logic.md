# Feature 75: the Price List Format for every salesperson (logic note)
18 Dec 2026.
- **The request (the client's answer on feature 73, through the user):** the Format switches the Sales Head has should be given to the salespeople too, so each can choose what to show a customer.
- **Why the format must change:** today it is **one format for the whole company**; if every salesperson saved it, each would change everyone's price lists.
- **Status:** **DECIDED 18 Dec (the user): as recommended** (the switches for this list + "Save as my default", starting from the Sales Head's format). **BUILT 18 Dec** ([changes](75-price-list-format-for-everyone-changes.md)); browser test next.

## Today (code read 18 Dec)
- **The format:** `models/PriceListFormat.js`, **one per company** (`company` unique): `machineFields`, `motorFields` (defaults: every field except HSN).
- **Server:** `GET / PUT /api/sales/price-list-format` (`controllers/priceListFormatController.js`), behind `sales.orders.view`.
  - **Saving** is refused unless the role is Sales Head / Company Admin / Super Admin (`EDITORS`); the GET tells the page `canEdit`.
- **Client:** the Price List preview (`Quotation.jsx` `renderPriceListPreview`) draws with `buildPriceList(products, format)`; the **Price List Format** button shows only when `canEdit`; `components/sales/PriceListFormatModal.jsx` saves "for everyone".
- **"Update Quotation"** restores a quotation only from the **browser** (`quotation_state_<leadId>`: items, type, terms, notes, charges, and feature 74's own heading). The lead's `quotationItems` / `quotationCharges` are a copy for the Order Form; the quotation page doesn't read them back. So on another computer, or for another person, "Update Quotation" starts fresh.

## The two options the user named, and the recommendation
| | Option | Good | Weak |
|---|---|---|---|
| 1 | Fresh switches every time | Fits each customer | Someone who always hides a field unticks it every time |
| 2 | A saved setting per person | Set once | A change made for one customer quietly carries over to the next |
| **Chosen** | **Both, in layers** | | |

## Decisions (18 Dec, the user: as recommended)
| | Question | Decided |
|---|---|---|
| **A** | Who gets the switches | **Everyone who can make a price list** (the Format button for all) |
| **B** | A change for one list | **"Apply to this list":** it changes the list on screen, the PDF, the print and the email; **not saved.** It lasts until the salesperson leaves the quotation page; the next quotation starts from their default |
| **C** | A person's own default | **"Save as my default":** saved for that person only; from then on their price lists start from it. **"Back to company format"** removes it |
| **D** | The starting point | **The Sales Head's company format** (as today), unless the person saved their own |
| **E** | The company format | **Unchanged:** the Sales Head / Company Admin / Super Admin still "Save for everyone". It doesn't touch anyone's own default |
| **F** | F73 part 2 (the line detail text on Customer / Dealer / PI) | **Will use the same layers** (the person's default, else the company's); each line's text stays editable. Built with part 2, not here |

## The rule (after the build)
1. **This list's switches,** when the salesperson changed them on this page;
2. **else their own default,** when they saved one;
3. **else the company format** (the Sales Head's);
4. **else the built-in default** (everything except HSN).

## G: "Update Quotation" on another computer / for another person (the user's question 3)
- **Found:** the whole quotation (items, terms, charges, the heading) comes back only from the browser, so saving the heading alone on the lead wouldn't bring it back.
- **Quotation history isn't affected either way:** every send saves the full PDF (`LeadQuotationHistory`), whoever sends it from wherever.
- **DECIDED (the user, 18 Dec): save the quotation on the server, without slowing the Leads page.** Built as **feature 76** in the same plan: a separate `QuotationDraft` collection (one per lead), not a field on the lead.
