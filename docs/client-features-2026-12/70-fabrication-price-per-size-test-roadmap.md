# Feature 70: browser test steps
- **Reload the app first.**
- **On dev test-1.** The copy already ran on dev, so every size of the 6 dev fabrication items with an old price shows "Manual (from the item's old price)".

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | Purchase / Accounts | Purchase → Inventory, the raw materials tab; find "Angle" (ANG-001) | The price cell: "₹161.19/kg" and "5 sizes" (no pending) |
| 2 | Same | Click the price | One row per size: size, stock (pcs · kg), ₹161.19 /kg, "Manual (from the item's old price)" |
| 3 | Same | Change one size to 170, Save | "Saved". That size: "Manual · today · your name". The item cell becomes "₹161.19–170/kg" |
| 4 | Same | An item with no price (if any): its cell | "Price pending · N pending"; its sizes empty, "Price pending" |
| 5 | R&D | BOM Management: a Machine / Child Part BOM with a line on the size changed in step 3 | The line re-priced at kg × ₹170 (the price refreshes when the BOM is refreshed or the line edited) |
| 6 | R&D | Add a line on a size with no price | The line shows ₹0 with **"Price pending"** |
| 7 | Store → Purchase → Store | Raise a purchase request for one size of a fabrication item, make the PO at a ₹/kg different from today's, receive it | Purchase → Inventory: that size shows the new ₹/kg, "Last purchase · date · PO-…"; the other sizes are unchanged |
| 7a | R&D | BOM Management → add a line on a fabrication item, pick each size in turn | Each size shows its ₹/kg (or "Price pending"); the preview "₹X/kg → ₹Y/piece" uses the chosen size's price, and after saving the line has the same price |
| 7b | Store / MIS | Store → Inventory summary; MIS inventory report | The stock value counts each fabrication size at its own ₹/kg (pending sizes count 0) |
| 8 | Same | The page's stock value (top) | Changes by that size's stock × its kg per piece × its new price |

## Log
- 16 Dec: built; f70-size-price 18 passed; dev copy run (6 items, 17 sizes); regression in the changes doc.
