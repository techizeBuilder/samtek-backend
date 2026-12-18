# Feature 75: browser test steps
- **Reload the app first. On dev test-1.** A salesperson: newtestsalesemployee@gmail.com; the Sales Head: testsalesadmin@gmail.com.

| # | Who | Do | You should see |
|---|---|---|---|
| 1 | Salesperson | Quotation → Price List → a machine sub-category | The **Price List Format** button (new for salespeople) |
| 2 | Salesperson | Open it | "Your price lists start from **the company format**"; the switches as the Sales Head set them; buttons Cancel / Apply to this list / Save as my default; **no** "Save for everyone" |
| 3 | Salesperson | Untick Brand → **Apply to this list** | The list redraws without Brand; the button says "(changed)"; Download / Print: no Brand |
| 4 | Salesperson | Leave the quotation, open a new price list | Brand is back (the change was for that list only) |
| 5 | Salesperson | Untick Production → **Save as my default** → reload the page | Still no Production; the window says "your own default"; **Back to company format** shows |
| 6 | Sales Head | Open a price list | Production still there (the salesperson's default is theirs only); **Save for everyone** shown |
| 7 | Sales Head | Untick Metallurgy → **Save for everyone** | Toast: the company format updated |
| 8 | Salesperson | Reload, open a price list | Still their own default (Metallurgy as they had it) |
| 9 | Salesperson | **Back to company format** | The Sales Head's company format (no Metallurgy) |

## Log
- 18 Dec: built. f75-format-mine 19, f73-format 11, full build OK. Browser test next.
