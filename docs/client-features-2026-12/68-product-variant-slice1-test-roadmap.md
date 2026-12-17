# Feature 68 slice 1: browser test steps
- **Reload the app first.**
- **On dev test-1:**
  - **Steps 1–3:** a few products that share one name, with different variants (make 3 in Product Master, or use existing ones; they must be Released to show in Sales);
  - **Steps 9–11:** two plants with the same name and different Production (the "Spice processing plant manual" pair is already there).

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | R&D Head | Product Master: add "TRAY DRYER" with Variants "TRAY DRYER 6 TRAY", "TRAY DRYER 12 TRAY", "TRAY DRYER 24 TRAY" (3 products), release them | The list's Product Name column: **TRAY DRYER** with each variant under it |
| 2 | Same | Product Master search: "12 TRAY" | Only the 12 TRAY product |
| 3 | Same | Manage Classifications: add a Variant typed with two spaces ("TRAY  DRYER 36 TRAY") | Saved as "TRAY DRYER 36 TRAY" |
| 4 | Sales Head | Add Lead → Product: search "TRAY" | 3 rows: TRAY DRYER with each variant under it, code, MRP |
| 5 | Same | Pick all 3 | 3 chips, each with name and variant; none disappears after the first is picked |
| 6 | Same | Switch to Plant, search "Spice" | Both plants, each with its Production under the name |
| 7 | Same | Pick the 50 kg/hr plant, save the lead | Saved. The lead's Product Required text: "TRAY DRYER 6 TRAY, TRAY DRYER 12 TRAY, TRAY DRYER 24 TRAY, Spice processing plant manual – 50kg/hr" |
| 8 | Same | Make the quotation from that lead | The 3 dryers and the **50 kg/hr** plant's machines filled, each line with its variant under the name |
| 9 | Same | Preview / print the quotation | Each line: the name, the variant under it, then "Product Code" |
| 10 | Same | An old lead whose Product Required says only "TRAY DRYER" → quotation | Notice: "TRAY DRYER: 3 variants have this name. Add the one you mean." Nothing added for it |
| 11 | Same | Edit Lead Title on that old lead | "TRAY DRYER" as a text chip. Remove it, pick "TRAY DRYER 12 TRAY", save. The quotation then fills it |
| 12 | R&D Head | Plant Master → a plant → Add Machine: search "TRAY" | Each row: code, name, variant under it |
| 13 | Same | The plant's details (eye) | Machines with their variant under the name |
| 14 | Same | Add Plant: the same Category / Sub Category / Name / Production as an existing active plant | "This plant already exists: … Edit that one instead." |
| 15 | Same | The same with another Production | Saved |

## Log
- 16 Dec: built; suite f68-variants 39 passed; regression in the changes doc.
