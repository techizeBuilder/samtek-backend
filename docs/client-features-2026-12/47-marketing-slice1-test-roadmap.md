# Feature 47, slice 1: browser test steps
Restart the backend, reload the app, sign in again.

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | Company Admin | Lead Settings (Company Admin menu) | The **Lead follow-up rules** card: 4 h, 7 days, 9:30–18:30, Product Qualified, industries |
| 2 | Sales Head | Leads | **Team follow-ups** above the tabs; tabs **Lost** and **Nurture** |
| 3 | Sales Head | Assign an unassigned lead to a salesperson | Saved, no reason asked |
| 4 | Sales Head | Move the same lead to another salesperson | A reason is asked; saved with it |
| 5 | Salesperson | Open the lead's card | "Not contacted yet" |
| 6 | Salesperson | Add a note | "Contacted after … (office time)" |
| 7 | Salesperson | Change the stage to **Product Qualified** | Refused until capacity + timeline are filled (clipboard icon) |
| 8 | Salesperson | Pick a past follow-up date | Refused |
| 9 | Salesperson | Edit buyer details and save | The follow-up date stays as it was |
| 10 | Salesperson | Thumbs down → Mark as Lost → **Other** | A note is required; the lead moves to the Lost tab |
| 11 | Salesperson | On a lost lead, thumbs down | No Reopen for you |
| 12 | Sales Head | Same lead → Reopen with a reason and date | Back in the active tabs |
| 13 | Salesperson | Thumbs down → Nurture, a date next month | In the Nurture tab, out of the follow-up tabs |
| 14 | Next working morning | Bells | The salesperson's and the head's 9:32 summaries |
