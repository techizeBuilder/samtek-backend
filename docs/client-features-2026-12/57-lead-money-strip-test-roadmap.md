# Feature 57: the Money strip, browser test steps (dev Nexora)
Start the backend and frontend and reload the app. Nexora is used because test-1 has no leads with a quotation.
- **Company Admin:** deepankarjoshi22@gmail.com
- **Sales Head:** salesadmin@gmail.com

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | Sales Head | Leads → search LD-0030 | At the bottom of the card: Quotation sent → Order ORD-0065 · ₹35,400 → Billed ₹35,400 → Collected ₹10,000 · ₹25,400 to collect |
| 2 | Sales Head | Search LD-0031 | The order number without an amount, and "Not billed" |
| 3 | Sales Head | The strip's ⓘ, then Hinglish | What each figure is; cash is never included |
| 4 | Sales Head | A new lead with no quotation | No strip |
| 5 | Sales Head | Send a quotation from a lead, reload Leads | "Quotation sent" with today's date, no amount |
| 6 | Sales Head | Make the window narrow, like a phone | The line wraps; nothing is cut off |
| 7 | A salesperson | Leads | The strip on their own leads |
| 8 | Company Admin | Sales Funnel | Billed and Collected follow the same rules as the strip |

## Log
- **15 Dec, by script on the user's word** (`_f57_steps.mjs` in the kit), through the running server on Nexora, read-only. **9 checks, all passed.** Steps 3 and 6 (ⓘ, narrow window) are screen-only; step 5 (send a quotation) left to the browser because sending one emails the buyer.
  - **1:** LD-0030: quotation 1 · ORD-0065 ₹35,400 · billed ₹35,400 · collected ₹10,000 · ₹25,400 to collect; no cash field.
  - **2:** LD-0031: ORD-0066 without an amount, not billed (it shows collected ₹10,000: a payment taken before any bill).
  - **4:** LD-0043 (no quotation, no order): no strip.
  - **7:** the owner (Deepankar Sales) sees it on LD-0030; another salesperson gets the lead without the strip.
  - **8:** the funnel's figures (billed, ordersBilled, collected, stillToCollect) carry no cash.
