# Marketing Expenses: a new entry below older ones of the same day (22 December 2026)

*Fix list F10 of the [marketing walkthrough](marketing-browser-walkthrough-2026-12.md), found at step 3.13. The user chose "by expense day".*

## What was wrong
- The list is ordered by Expense Date, then by when the entry was added (newest first). But the two Add buttons saved the day at different times: **Add spend** (Campaigns) at 12:00 India time, **Add Expense** (Marketing Expenses) at 00:00 UTC (5:30 India). So entries of one day didn't count as one day, and a newer Add Expense entry showed below that day's Add spend entries.

## The fix
- **Day order** (`services/marketing/expenseOrder.js`, new): the India day, then newest added first, then id. Used by the Marketing Expenses list and the campaign's Spend list. Entries already saved at any time of day order right: no data changes (dev or production).
- **Add Expense saves 12:00 India** for a picked day ("YYYY-MM-DD"), on add and on edit (`controllers/marketingExpenseController.js`), the same as Add spend.
- Speed: the order is worked out on the company's expenses (matched on the indexed `companyId`, a few a day), then one page is read.

## Checked
- `f10-expense-order` 11/11: Add Expense saves 06:30 UTC (12:00 India); 22 Dec rows newest added first though saved at 00:00 UTC / 12:00 India, then 21 Dec; campaign and "added by" still on the rows; page 2; the category filter; the campaign's Spend list in the same order; editing the date → 12:00 India.
- Regression: f62-bills 36, f47-campaigns 62, f66-google-use 63, f67-meta-use 33. Files compile.
- Backups before the change: scratchpad `pre-f10/`.
