# Feature 58: the monthly bell for low lead quality (changes)
14 Dec 2026. Logic note and decisions A–G: [58-low-quality-bell-logic.md](58-low-quality-bell-logic.md). Plan: [58-low-quality-bell-plan.md](58-low-quality-bell-plan.md).

## What it does
- **Once a month, at 9:32 on the first working day from the 8th,** it checks the month before. A source or campaign is named when it had at least 20 leads and its good leads were:
  - **below 15%,** or
  - **25% or more below its own usual** (the 3 months before together, with at least 20 leads).
- **Good leads % = qualified valid leads ÷ all the month's leads,** so junk, duplicates and wrong numbers count against the source. It isn't the same as "Lead quality" on the Sales Funnel, which leaves them out.
- **One bell per person,** the worst first, at most 5 and "And 2 more":
  - *Website: 18 of 54 leads were good (33%), usually 52%. 30 were junk, duplicates or wrong numbers.*
- **Who:** the Marketing Heads (the Company Admin when there is none) and the Sales Heads get everything; a campaign's owner gets only their own campaign.
- **Clicking it** opens the Sales Funnel on that month; for an owner, the Campaigns page.
- **Settings:** three fields under "Campaign bells" on the Company Admin's lead rules card.

## Rules worth knowing
- **When a campaign holds 90% or more of its source's leads** and both have a problem, only the campaign is named.
- **The numbers come from the Sales Funnel's own report,** so they match the page for that month.
- **Each month is checked once,** also when there is no problem. If the check fails, the next working day tries again.
- **A change of the settings** counts from the next month's check.
- **If the Sales Funnel is already open** when the bell is clicked, the page doesn't jump to the month; opening it from another page does.

## Files
| What | Where |
|---|---|
| `judge`, `lowQuality`, `runQualityBell` | `services/campaigns/qualityBell.js` (new) |
| Called in the morning run | `services/leads/leadReminders.js` |
| The defaults 15 / 25 / 20 | `services/leads/leadDiscipline.js` |
| The settings; `qualityBellMonth` (the last month checked) | `models/AdminSettings.js` |
| Saving the settings | `controllers/leadController.js` (`saveLeadDiscipline`) |
| **Client:** the three fields | `components/leads/leadDiscipline.jsx` |
| **Client:** opens on the month in the address | `pages/sales/SalesFunnel.jsx` |

**At the deploy:** nothing to run. If it goes live after the 8th, the next working morning checks the month before and rings if there is a problem.

## Tests
- **f58-quality-bell: 23 passed.** The limits, the logic note's July case by hand, the 8th, a Sunday, once a month, who gets what, the links, the settings.
- **Regression:** f47-control 48, f47-leads 55, f48-assign 37, f53-audit 20, f54-nurture-groups 17: all passed.
- **Real leads, test-1, January to November 2026** (only read): IndiaMART in January, May and June, YouTube in February, the Website in July. The other six months: nothing. January and February were also counted directly from the leads.
- Client files compile (esbuild). Not browser-tested yet.
