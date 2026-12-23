# The budget decision bell said ₹0 (22 December 2026)

*Fix list F8 of the [marketing walkthrough](marketing-browser-walkthrough-2026-12.md), found at step 3.9.*

## What was wrong
- When the Company Admin approved or rejected a campaign budget, the asker's bell said **"₹0 a month approved"** (or "₹0 … not approved").
- The budget itself and the budget history were right; only the bell's text.
- **Why:** `decide` in `routes/campaign.routes.js` kept a handle on the waiting request, cleared the request, and then wrote the bell from that handle. Clearing reuses the same object, so its amount was already empty.
- Live since feature 47 slice 4 (9 Dec): any budget decision on production so far sent "₹0".

## The fix
- `decide` copies the request's amount, asker, asker's name and time into a plain object before clearing it. One place, server only.

## Checked
- **f8-budget-bell 11/11:** approve → budget ₹20,000, bell "₹20,000 a month approved by …", history 20000 from 0; a second ask of ₹50,000 rejected with a reason → budget stays ₹20,000, bell "₹50,000 a month not approved (Too much for December) by …", history 50000 from 20000 rejected; a withdrawal → history "withdrawn", no decision bell.
- Regression f47-control 48/48.
- Browser: walkthrough step 3.10 (withdraw, reject).
