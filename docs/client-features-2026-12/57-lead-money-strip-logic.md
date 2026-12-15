# Feature 57: the Money strip on the lead card (logic note)

*From the client's deck, slide 7 (the lead's fields). Agreed in the deck review on 11 Dec ([marketing-deck-2-review.md](marketing-deck-2-review.md)): a small strip showing quotation → order → billed → collected. Batch B, fourth piece. Written 14 Dec. **Decided 14 Dec (the user): A–G as recommended.***

## What happens today
- **The lead card shows the Deal Value and a button for the quotation file.** It doesn't show the order number, whether it was billed, or what was paid.
- **Those figures exist only as totals in the Sales Funnel.** For one lead, a salesperson has to ask Accounts.

## The problem with the 11 Dec version
- **On 11 Dec we wrote "quotation value → order value → Billed → Collected".** The quotation amount and the order's total both include the cash part.
- **Your money rule (2 Dec)** is that money figures show the billed (Pakka) side only. The Sales Funnel follows it: no quotation amount, no deal value.
- **Side by side they give the cash away.** A real lead on dev (Nexora, LD-0030): quotation ₹59,000, billed ₹35,400.
- **There is a safe order value:** the Sales Order Form has Bill and GST separately from the cash. On test-1, Bill + GST matches the real bills for 18 of 19 order forms.

## The proposal
### 1. The strip
One line at the bottom of the lead card (the amounts are a real lead, the quotation date is made up):

> **Quotation** sent 3 Dec (2 sent) → **Order** ORD-0065 · ₹35,400 → **Billed** ₹35,400 → **Collected** ₹10,000 · ₹25,400 to collect

| Step | What it shows | Before it happens |
|---|---|---|
| **Quotation** | The date of the last one sent from the ERP, and how many were sent. **No amount.** An older one, sent before the ERP kept dates, shows "sent" without a date. | "Not sent" |
| **Order** | The order number, and **Bill + GST** from the Sales Order Form | "No order". With an order but no form yet: the number only |
| **Billed** | The real Pakka bills of the order | "Not billed" |
| **Collected** | Payments verified by Accounts, and what is left on the bill (never below 0) | ₹0 |

- **A payment still waiting for Accounts** shows as "+ ₹20,000 waiting for Accounts", not as collected.
- **Two orders on one lead:** the amounts are added up, and it shows the latest order number "+1 more".
- **Cancelled and rejected orders don't count.**
- **The same rules as the Sales Funnel** for billed, collected and still to collect, so the two always agree.
- **An ⓘ** in English / Hinglish: "Billed = Pakka bills (Bill + GST). Cash is never included."

### 2. When it shows
Only on leads with a quotation, an order or a payment. Most leads never get that far, and their cards stay as they are.

### 3. Who sees it
- **The people who see the lead on the Leads page today:** its salesperson, the Sales Head and the Company Admin.
- **Not the Marketing roles,** even if someone gives them the Leads page later. That waits for the client's answer about Marketing and money.

## Worked example (Nexora on dev, LD-0030)
- **Order form:** Bill ₹30,000 + GST ₹5,400 = **₹35,400**. The cash amount on the form is never sent to the screen.
- **Pakka bill:** ₹35,400. **Verified payments:** ₹10,000.
- **To collect:** 35,400 − 10,000 = **₹25,400**.

## Decisions for you (my recommendation first)
| | Question | Recommendation |
|---|---|---|
| **A** | The quotation | **Date and count only, no amount** (the money rule). Option 2: show the amount as written on 11 Dec; then the cash part can be worked out from the strip. |
| **B** | The order's value | **Bill + GST from the Sales Order Form,** not the order's total (it can include cash) |
| **C** | Who sees it | **Its salesperson, the Sales Head, the Company Admin. Never the Marketing roles.** |
| **D** | When it shows | **Only with a quotation, an order or a payment** |
| **E** | A payment waiting for Accounts | **Shown separately,** not in Collected |
| **F** | The Deal Value already on the card | **Leave it as it is.** It also includes the cash, but Sales types it there themselves |
| **G** | Build order | **One piece** |

## Not in this feature
- **Entering or verifying payments:** stays where it is.
- **Money on the Marketing pages:** on hold (the client).
