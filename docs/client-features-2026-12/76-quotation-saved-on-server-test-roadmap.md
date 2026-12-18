# Feature 76: browser test steps
- **Reload the app first. On dev test-1.** Use a lead assigned to newtestsalesemployee@gmail.com.

| # | Who / where | Do | You should see |
|---|---|---|---|
| 1 | Salesperson, browser A | The lead → Quotation → Customer → 2 products, a charge, edit the heading (feature 74) → **Send Email** (or Download PDF) | Sent / downloaded as before |
| 2 | Salesperson, **browser B** (or a private window) | The same lead → Update Quotation | The same 2 products, charge, terms and heading; straight to product selection |
| 3 | **Sales Head** | The same lead → Update Quotation | The same quotation |
| 4 | Sales Head | Change a quantity → Send Email | Sent |
| 5 | Salesperson, browser A | Update Quotation | The Sales Head's version (the server copy wins) |
| 6 | Another salesperson | Try the lead | Not their lead: not shown (as before) |
| 7 | Leads page | Open it, search, page through | Loads as before |
| 8 | A lead never quoted | Quotation | Starts fresh with the lead's picks (as before) |
| 9 | Quotation history on the lead | Open it | Every sent PDF, as before |

## Log
- 18 Dec: built. f76-draft 22, full build OK. Browser test next.
