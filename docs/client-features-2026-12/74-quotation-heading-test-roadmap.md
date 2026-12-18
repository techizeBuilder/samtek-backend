# Feature 74: browser test steps
- **Reload the app first. On dev test-1, as the Sales Head.**
- **For "Update Quotation" steps,** the saved state is per lead in this browser.

| # | Do | You should see |
|---|---|---|
| 1 | A lead with **one machine** picked → Quotation → Customer → builder → Preview | Under QUOTATION: the machine's **Product Name** (e.g. AATA MACHINE), not the Sub Category (CHAKKI); the variant still under the name in the table |
| 2 | Back, add a second, different product → Preview | Both names: "AATA MACHINE, PULVERIZER" |
| 3 | A quotation with **two variants of one product** (e.g. TRAY DRYER 6 TRAY + 12 TRAY) | The name once: "TRAY DRYER" |
| 4 | A lead with a **plant** picked → Quotation | "PLANT NAME – PRODUCTION" (e.g. SPICE PROCESSING PLANT MANUAL – 100 KG/HR) |
| 5 | Add one more machine (not in the plant) | Still the plant only |
| 6 | Remove all of the plant's lines | The remaining products' names |
| 7 | A new quotation: the picker's **Plant** filter → add its items (one by one, and with select-all) | The plant's name |
| 8 | Preview → the **pencil** → type "CHAKKI WITH MOTOR" → Save | That heading; **Reset to automatic** shows |
| 9 | Back, add a product → Preview | Still "CHAKKI WITH MOTOR" |
| 10 | Reset to automatic | The product / plant name again |
| 11 | With an own heading: **Download PDF**, **Print**, **Send Email** | The same heading in all three |
| 12 | Make a long heading (4–5 products) → Download PDF | It wraps onto two lines, centred and underlined, nothing cut |
| 13 | After sending with an own heading: the lead → **Update Quotation** | The own heading comes back |
| 14 | The **Price List** quotation | Unchanged: each list's Sub Category header |

## Log
- 18 Dec: built. f74-heading 19, jsPDF dash / wrap check, full build OK. Browser test next.
