# Feature 58: the monthly bell for low lead quality (plan)

## Context
- **Where it comes from:** the client's deck, slide 20. Batch B, fifth piece.
- **The problem today:** no bell says that a source or campaign is bringing bad leads. Somebody has to open the Sales Funnel and notice.
- **Logic note:** `server/docs/client-features-2026-12/58-low-quality-bell-logic.md`. **Decided 14 Dec: A–G as recommended.**
  - Good leads % = qualified valid leads ÷ all leads of the month.
  - Rings on the first working day from the 8th, for the month before: below 15%, or 25% or more under its own 3 months before; at least 20 leads.
  - Goes to the Marketing Heads and Sales Heads, and to a campaign's owner for their own campaign.
- **Nothing else changes:** the existing bells, the reports' figures and auto-assign are not touched.

## Files that will change (6) and 1 new
| File | Change |
|---|---|
| `server/services/campaigns/qualityBell.js` (new) | Finds the sources / campaigns with a problem, and rings |
| `server/services/leads/leadReminders.js` | The 9:32 morning run calls it (one line + import) |
| `server/services/leads/leadDiscipline.js` | Three default settings |
| `server/models/AdminSettings.js` | The three settings, and "which month already rang" |
| `server/controllers/leadController.js` | Saving the three settings, with limits |
| `client/src/components/leads/leadDiscipline.jsx` | Three fields under "Campaign bells" |
| `client/src/pages/sales/SalesFunnel.jsx` | Opens on the month the bell is about |

## Backend
1. **`qualityBell.js`:**
   - **`lowQuality(companyId, month, settings)`, only reads:** the Sales Funnel's own report (`funnelReport` in `services/salesFunnel/funnel.js`) for the month and for the 3 months before together. So the bell's numbers are always the page's numbers.
     - A source or campaign counts with at least 20 leads that month. Comparing with its usual needs at least 20 leads in the 3 months before.
     - "No campaign", removed campaigns and a blank source are skipped.
     - **Named once:** when a campaign holds 90% or more of its source's leads and both have a problem, only the campaign is named.
   - **`runQualityBell(companyId, settings, { now, heads, … })`:**
     - stops before the 8th, or when this month's check is already done
     - a company with fewer than 20 leads that month is skipped without running the report
     - notes the month as done, then rings; a problem-free month is noted too, so the report runs once a month
     - **one bell per person** with all the lines, the worst first, at most 5 and "and 2 more"
     - an owner who isn't a head gets only their own campaigns
     - reuses `bellTo`, `marketingHeads`, `ownerIds`, `addMonth` from `services/campaigns/alerts.js`
   - **The text:** "Website: 18 of 54 leads were good (33%), usually 52%. 30 were junk, duplicates or wrong numbers."
   - **The bell opens** the Sales Funnel on that month: the Marketing, Sales or Company Admin page by the person's role. A campaign's owner goes to Campaigns.
2. **`leadReminders.js`, `runLeadMorning`:** after the campaign bells. The run already skips holidays and Sundays, so "first working day from the 8th" needs nothing more. An error here is logged and never stops the other bells.
3. **Settings** (`leadDiscipline`): `qualityFloorPct` 15 (1–90), `qualityDropPct` 25 (5–90), `qualityMinLeads` 20 (1–1000). Left out of a save = unchanged, as with the other bell settings.
- **Speed:** once a month per company, two reports bounded to 1 and 3 months.

## Frontend
- **Lead rules card, under "Campaign bells":** "Low lead quality: good leads below (%)", "…or fallen by (%) against the 3 months before", "…only with at least (leads that month)".
- **Sales Funnel page:** reads `?period=custom&from=…&to=…` from the address when it opens. Without it, the page opens on This month, as today.

## Verification
- **New suite `f58-quality-bell`** (test kit, a made-up company, removed after; the date is given, nothing is really sent except in one step), worked out by hand:
  - **The July Website case:** 18 of 54, 73 of 140 before → rings: 33%, usually 52%, 30 junk
  - below 15% with no earlier months → rings without "usually"
  - exactly at the limits; 19 leads → silent; fewer than 20 leads before → no comparison
  - a source and its campaign with the same leads → named once
  - the 7th → nothing; the 8th → rings; the 9th → no second bell; the 8th on a Sunday → Monday
  - **who:** Marketing Head and Sales Head get all lines, an owner only their campaign, an owner who is the Marketing Head one bell; no Marketing Head → the Company Admin
  - a month without a problem → no bell, and the report isn't run again
  - the settings: saved, out of range → refused, a salesperson → refused
- **Regression (what this touches):** `f47-control`, `f47-leads`, `f48-assign`, `f53-audit`, `f54-nurture-groups`.
- **Real leads, read-only:** `lowQuality` on test-1 for January to November must name exactly the logic note's four cases.
- **Checks:** syntax check of the backend files, esbuild for the client files.
- **The test server:** if your dev server isn't running, a temporary one from the working folder (port 5001, timed jobs off), stopped afterwards.
- **Browser test steps** for you: the settings fields, and opening the bell's link.

## Docs and deploy
- `58-low-quality-bell-{plan,changes,test-roadmap}.md`, the README row, the daily report, memory.
- **At the deploy:** nothing to run. If it goes live after the 8th, the first morning rings for the month before, if there is a problem.
