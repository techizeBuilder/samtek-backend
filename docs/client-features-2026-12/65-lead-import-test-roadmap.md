# Feature 65: lead import, browser test steps (dev test-1)
Before you start, reload the app. Use a small file of 5–6 rows with made-up names and numbers.

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | The Sales Head | Leads → "Import leads" (top right) | The Import leads page |
| 2 | Same | "Download the template" | An .xlsx with Leads, How to fill, and Salespeople (your salespeople with their emails) |
| 3 | – | Fill 5 rows: one with "+91 98xxx-xxxxx", one with only an email, one with a salesperson's email in "Assigned to", one with no product, and one repeating an earlier row's mobile | – |
| 4 | The Sales Head | Choose the file, a source, a note, then "Check" | 3 to make, 2 skipped with reasons (no product; repeated in the file, row N); the preview with the clean mobile and the owner; nothing in Leads yet |
| 5 | Same | "Import 3 leads" | "Importing …", then Done: 3 made; the leads with their LD-numbers and owners |
| 6 | Same | "See in Leads" | Leads shows only those 3, with "Showing one import's leads" and "Show all leads" |
| 7 | Same | Open one lead → History | "Imported from <file> by <you> (<note>)" |
| 8 | The salesperson from step 3 | The bell | "1 imported lead was given to you (<file>, source …)"; it opens Leads filtered to the import |
| 9 | The Sales Head | Check the same file again | "A file with this name was imported on … by …" |
| 10 | The Marketing Head | Menu → "Import leads" | The page, with step 5's import in "Past imports" |
| 11 | The Company Admin | Menu → "Import leads", open step 5's import | Its report and its 3 leads |
| 12 | A salesperson | Open `/sales/lead-import` | Not allowed |
| 13 | The Sales Head | Mark step 5's test leads Lost (there is no undo) | – |

## Log
- (empty)
