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

## Log (browser test, 9 Dec 2026, dev test-1)
| Step | Result | Notes |
|---|---|---|
| 1 | Passed | The card shows the rules, Campaign bells and Sales Funnel report sections. Each setting explained to the user |
| 2 | Passed | Lost and Nurture tabs. The Team follow-ups panel hides itself while no salesperson has an open lead (all 717 unassigned) |
| 3 | Passed after a change | Assigning LD-13417 (an old lead with a past follow-up date) was refused: "The next follow-up date has passed". **Changed (the user):** handing a lead out no longer needs a follow-up date; the salesperson's stage or date change asks for it. Suite f47-leads 54/54. Panel shows testsales employee: 1 open, 1 not contacted |
| 4 | Passed | Moving LD-13417 to testsales employee2 asked for a reason and saved with it; moved back the same way |
| 5 | Passed | LD-13417: "Open · Not contacted yet" |
| 6 | Passed | The note counted as first contact after 14 min of office time (history "First Contact"); the card refreshes after the dialog |
| 7 | Refusal passed; **changed** | "Product Qualified" refused until capacity + timeline. **Asked (the user):** "Other" in the qualification dropdowns opens a box to type the real value (industry, machine material, automation, decision maker, readiness, plant; not unit, timeline, budget decided) |
| 7 (again) | Passed | "Other" opens a box; the typed industry is kept on reopening; after capacity + unit + timeline, Product Qualified saves |
| 8 | Passed | A past follow-up date is refused |
| 9 | Passed | Editing the buyer (name → "Ambuj Kumar das") kept the follow-up date 10/12/2026 |
| 10 | **Fixed** (look) | The "Other" explanation box sat inside the scrolling reasons list, so its border was clipped. Moved below the list (always in view). `LeadResultDialog` |
| 10 (again) | Passed, 2 fixes | The box sits under the list; the lead moved to Lost ("Lost: Other"). **Fixed:** marking Lost now clears the next follow-up date (the design: a lost lead has no open follow-up; the card still showed 10/12/2026). **Added:** the card shows the typed explanation ("Lost: Other · …"). Suite f47-leads 55 |
| 11 | Passed | No Reopen for the salesperson; the card shows "Lost: Other · client buy from another place" |
| 12 | **Changed** (search) | The Sales Head searched LD-13417: found, but the "All Active Leads" tab stayed selected. **Changed (the user, option 1):** while a search is typed no tab is selected, a line says "Searching all leads (every tab)" with Clear search, and the search is sent without a tab (it used to search only the tab on Lost / Won / Nurture …). Clicking a tab clears the search. `pages/sales/Leads.jsx` |
| 12 (again) | Passed | Search: no tab selected, the blue line, Clear search. The Sales Head reopened LD-13417 with a reason and date: Open again |
| 13 | Passed | Nurture with a date next month: in the Nurture tab, out of the follow-up tabs |
| 14 | Passed (10 Dec, run by hand) | The dev server started at ~9:37, so the 9:32 job never ran (no `leadMorning` lock on dev). The user assigned LD-13416 to testsales employee; the job was run by hand for test-1 (`runLeadMorning({ companyId })`). Salesperson got "Your leads today: Follow-ups: 1 open lead with no follow-up date." Sales Head got no lead bell: correct, nothing overdue, unassigned or late. **Dev-only gap:** "1 new lead not contacted yet" was missing because dev test-1 was never split (its old leads have no `result`), and the not-contacted / unassigned / stale checks in `leadReminders.js` count only `result: 'Open'`. Production is split and new leads get `result` on save, so prod is unaffected. The live Pusher push from the script returned 400 (bell still saved, shown after reload) |
