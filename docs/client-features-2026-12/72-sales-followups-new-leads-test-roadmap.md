# Feature 72: browser test steps
- **Reload the app first. On dev test-1,** as the Sales Head (and once as a salesperson for step 6).
- **Dev runs on India time,** so the day-off bug never showed on dev. The proof for a UTC server is the f72-utc suite. On production, check step 2 after the deploy.

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | Sales Head | Sales Dashboard → Leads Overview | 7 cards: Active Leads, **New Leads**, Today's Follow-up, **Pending Follow-up**, **Upcoming Follow-up**, Leads Won, Lost |
| 2 | Same | Click each of New / Today's / Pending / Upcoming | The Leads page opens on that tab, and the tab's count equals the card's |
| 3 | Same | On Today's Follow-up, change one lead's Next Follow-up (the calendar in its row) to tomorrow; go back to the dashboard | Today's Follow-up is 1 lower, Upcoming 1 higher (no waiting) |
| 4 | Same | A lead with no follow-up date (e.g. a fresh one on New Leads): open its Next Follow-up calendar | No day highlighted; click **today**: "Next follow-up date updated", the row shows today |
| 5 | Same | Open its calendar again and click the same day | Nothing changes (the date stays) |
| 6 | Salesperson | Sales Dashboard | The 7 cards count only their own leads, and each matches its tab |
| 7 | Sales Head | A New lead: change its Stage (e.g. Contacted); back to New Leads | It's gone from New Leads; the New count is 1 lower |
| 8 | Same | Add Lead | Next Follow-up Date is filled with today |

## Log
- 17 Dec: built. f72-utc 5 (failed 4 of 5 before the fix, as on production), f72-followups 11, full build OK; regression all passed (7 lead suites).
- 17 Dec: **browser test steps 1–8 PASSED** (the user, dev test-1):
  - the 7 cards (New 31: the lead with a stage no longer counts);
  - each card = its tab;
  - moving a lead to tomorrow updates Today / Upcoming at once;
  - today picked straight away on a lead with no date, and a second click keeps it;
  - a stage change takes a lead off New;
  - the salesperson's cards count only their leads (13 active);
  - Add Lead defaults both dates to today.
  - Also fixed the same day (the user): the Closure Date / meeting date edit boxes read the India day; the payment date default.
