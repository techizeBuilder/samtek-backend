# Feature 75: the Price List Format for every salesperson (changes)
18 Dec 2026.
- **Logic note:** [75-price-list-format-for-everyone-logic.md](75-price-list-format-for-everyone-logic.md) (as recommended). **Plan:** [75-price-list-format-for-everyone-plan.md](75-price-list-format-for-everyone-plan.md) (with feature 76).
- **Test steps:** [75-price-list-format-for-everyone-test-roadmap.md](75-price-list-format-for-everyone-test-roadmap.md).

## What changed, in plain words
- **Every salesperson now has the "Price List Format" button** on the Price List preview (before: only the Sales Head).
- **It works in three layers:**
  1. **Apply to this list:** the switches change only the price list on screen (and its PDF, print and email). Nothing is saved; the button says "(changed)". Leaving the quotation page forgets it.
  2. **Save as my default:** that person's price lists start with these fields from now on. Nobody else's changes.
  3. **The company format** (the Sales Head's "Save for everyone", as before): the starting point for everyone without their own default.
- **"Back to company format"** removes a person's own default.
- **The Sales Head** can keep their own default too; "Save for everyone" still changes only the company format.
- **The window says** what the list started from ("your own default" / "the company format") and what each button affects.

## Files
| Part | Files |
|---|---|
| Server | new `models/PriceListMyFormat.js` (one per person); `controllers/priceListFormatController.js` (GET gives `company`, `mine`, and the fields to start from; new `saveMyPriceListFormat`, `clearMyPriceListFormat`); `routes/salesRoutes.js` (`PUT` / `DELETE /api/sales/price-list-format/mine`, `sales.orders.view`) |
| Client | `components/sales/PriceListFormatModal.jsx` (the four buttons); `pages/sales/Quotation.jsx` (`listFormat` for this list, the button for everyone) |

- **Backups:** scratchpad `pre134/`, `pre134fe/`.
- **No production step** (a new collection, made on first save).

## Tests
- **f75-format-mine: 19 passed:** starting from the company format; own default saved (unknown keys and repeats dropped), kept after a reload, not seen by others; a motor-only save keeps the machine fields; the Sales Head's company save doesn't touch own defaults but reaches the rest; a salesperson's company save still 403; the Sales Head's own default; back to the company; another company untouched.
- **f73-format (regression): 11 passed.**
- **Full `vite build`:** OK.
