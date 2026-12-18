# Feature 73: browser test steps
- **Reload the app first. On dev test-1, as the Sales Head.**
- **For a real check,** pick sub-categories whose products have Product Master fields filled (dev's may be thin; production's Blower Pulverizers and motors are good examples after the deploy).

| # | Do | You should see |
|---|---|---|
| 1 | Quotation → Price List → pick a machine sub-category | Under the description: a line of what all its products share (e.g. METALLURGY: … · BRAND: …); the tick box with the applications (and a shared power); table columns only for what differs; the price header **PRICE (WITHOUT MOTOR)** if a machine needs a motor |
| 2 | Pick a motor sub-category (Motor) | Columns HP / KW / … that differ, the shared ones above; header **PRICE** only |
| 3 | A sub-category whose products have no picture | No picture (not a flour mill) |
| 4 | A machine whose Accessories list a motor | A yellow note above the document; Download / Print: the PDF has no note |
| 5 | Click **Price List Format**, untick Brand and Production, Save | The list redraws without them; reload: still gone |
| 6 | Sign in as a salesperson, open the same price list | The saved format; **no Price List Format button** |

## Log
- 17 Dec: built. f73-pricelist-table 22, f73-format 11, f68-variants 39, f68-slice2 14, full build OK.
- 17 Dec, browser test (the user):
  - steps 1–3: the new columns show (the motor list's "PRICE", the cleaning machine's "(WITHOUT MOTOR)"), the tick box with the applications, the Format button for the Sales Head;
  - first the shared values above the table emptied a one-product table → changed to every field a column;
  - then a wide table didn't fit A4. **CLOSED 18 Dec:** the client fits the width with the Format switches (now for everyone, feature 75); the picture rule stays. Steps 4–6 wait (5–6 are now covered by feature 75's roadmap).
