# Feature 59: the Marketing Dashboard, browser test steps (dev test-1)
Start the backend and frontend, reload the app, sign in again.
- **Marketing Head:** testmarketinghead@gmail.com
- **Company Admin:** rahulpramanik007007@gmail.com
- **Marketing Employee:** there is none on dev. Make one first: Company Admin or HR → add a user with the role Marketing Employee.

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | Marketing Head | Sign in | The Marketing Dashboard: This month, Needs attention, Leads by source, Complaints by machine, My work. No file counts |
| 2 | Marketing Head | Compare Leads and Lead quality with Sales Funnel → This month | The same figures |
| 3 | Marketing Head | Look for Billed, Collected, ROAS on the dashboard | Not there |
| 4 | Marketing Head | Campaigns → add spend dated today, back to the Dashboard, Refresh | Spend and cost per lead follow |
| 5 | Marketing Head | Set a campaign's budget below its spend (the Company Admin approves it) | "… has used …% of its … budget" in Needs attention; clicking opens Campaigns |
| 6 | Marketing Head | An ⓘ, then Hinglish | Both languages |
| 7 | Marketing Employee | Sign in | "My dashboard" with My work only; "Dashboard" is in the menu |
| 8 | Marketing Head | Give the employee a task due today and make them a campaign's owner | Both show in the employee's My work |
| 9 | Company Admin | Give the employee the Sales Funnel tick; they sign in again | The figures show too |
| 10 | Company Admin | Dashboard, then another period | The "Marketing" card under the tiles follows the period; "Open the Sales Funnel" works |
| 11 | Sales Head | Open /marketing/dashboard by hand | Not allowed |

## Log
- **15 Dec, by script on the user's word** (`_f59_steps.mjs` in the kit), through the running server on test-1. **15 checks, all passed.** Step 6 (ⓘ), the menu items and the card's click are in the page: browser test later.
  - **Used:** the ZZ Marketing Employee (made by the feature 53 script); a test campaign (source "ZZ No Such Source") with ₹12,000 spend today, and a test task: both removed at the end, the employee's ticks put back.
  - **1:** the Marketing Head: leads, quality, hot, sources, spend, cost per lead, complaints by machine, My work; Needs attention; no file counts.
  - **2:** leads 171 and lead quality 38.3% = Sales Funnel this month. **3:** no billed / collected / ROAS in what the server sends.
  - **4:** spend 0 → 12,000, cost per lead – → 70.18.
  - **5:** budget ₹10,000 asked by the Marketing Head, approved by the CA → "… has used 120% of its ₹10,000 budget this month."
  - **7:** the employee without ticks: My work only. **8:** the task due today and the owned campaign in My work. **9:** with the Sales Funnel tick: the figures too, no money.
  - **10:** the CA's card: this month 12,000 of 10,000 (120%), 171 leads; 3 months 2,595 leads = the Sales Funnel.
  - **11:** the Sales Head → 403 "Only Marketing and the Company Admin have this dashboard."
