# Feature 68 slice 2: browser test steps
- **Reload the app first.**
- **On dev test-1:**
  - use one of the three "TRAY DRYER" variants made in slice 1's roadmap (step 1), released, with a BOM;
  - **records made before this change show one row (no variant).** That is expected.

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | Production / Store | New Stock Order for "TRAY DRYER 12 TRAY" x1 | Order Management: **TRAY DRYER** with **TRAY DRYER 12 TRAY** under it |
| 2 | Production | Process Execution: pick the order | The picker line "PRO-… — TRAY DRYER 12 TRAY"; the heading in two rows |
| 3 | Production | Finish it, send to QC | QC Jobs list: the name with the variant under it; QC Inspection heading "TRAY DRYER 12 TRAY · …" |
| 4 | QC → Packing | Pass QC; Packaging Queue → create the packing job | Queue: two rows. Packaging Jobs: "TRAY DRYER 12 TRAY — code" |
| 5 | Store | Label Carriers (if the machine went to stock) | The group shows the name with the variant under it |
| 6 | Accounts | Packed Orders | Two rows in the list and the details. "Send WhatsApp / Email": "your order … for *TRAY DRYER 12 TRAY*" |
| 7 | Dispatch | Dispatch Planning → Execution → History | "TRAY DRYER 12 TRAY · SN …" at each step |
| 8 | Service | Installation Schedule, Feedback Ratings | Two rows. The feedback email and page say "TRAY DRYER 12 TRAY" |
| 9 | Sales | A lead with "TRAY DRYER 6 TRAY" → quotation → order → Order Form | The Order Form's line: "TRAY DRYER" in the box, "TRAY DRYER 6 TRAY" under it; saved and reopened, still there |
| 10 | Accounts | The invoice PDF of that order | The line reads "TRAY DRYER 6 TRAY" |
| 11 | Accounts | Sales Order Tracking, Sales Invoices | The product with its variant under it |
| 12 | Company Admin | Pricing Value | Each TRAY DRYER row with its variant under the name |
| 13 | Store | Inventory → Product Master tab; Store Orders | Two rows |
| 14 | Store / Purchase | Make two materials with the same name (different codes); raise a purchase request typing only the name | Refused: "More than one item is named …: pick it from the list (by its code)". Picking it from the list works |

## Log
- 16 Dec: built; suite f68-slice2 14 passed; regression in the changes doc.
