# Feature 62: Agencies, browser test steps (dev test-1)
Reload the app and sign in again (the Agencies tick was given at the server's restart).
- **Marketing Head:** testmarketinghead@gmail.com
- **Company Admin:** rahulpramanik007007@gmail.com

## Slice 1
| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | Marketing Head | Marketing → **Agencies** → New agency (name, services, fee, handled by) | It opens on its page; the list shows it |
| 2 | Marketing Head | Campaigns → a campaign → **Agency**: the new agency → Save | The list: "Agency: …"; the agency's page lists the campaign with this and last month's leads, valid leads, lead quality, Hot %, spend, cost per lead (as the Sales Funnel's row) |
| 3 | Marketing Head | The agency → Scope: Add a line "Reels × 3, from the library", one "Google Ads management × 1, by hand", Save | Reels 0 of 3; Google Ads: type 1 delivered and a note, Save |
| 4 | Marketing Head | Library → Add files → a photo, **Made by agency** = it, **Delivers** = Reels | The card: "By <agency>"; the scope: Reels 1 of 3 |
| 5 | Marketing Head | The next month → **Copy last month** | The same lines, nothing delivered |
| 6 | Marketing Head | Given to the agency: "Facebook page Editor role" → Add; then **Exit** | Exit asks why (it still holds the item); "Taken back" on the item → Exit works without a reason; Reopen |
| 7 | Company Admin | Company Admin → **Agencies** | The same page; can edit |
| 8 | Marketing Head | (I add a short line to last month by script) → Dashboard | "<agency>: 1 of 4 … in <last month>." under Needs attention; a click opens Agencies |

## Slice 2: bills
| # | Sign in as | Do | You should see |
|---|---|---|---|
| 9 | Marketing Head | The agency → Bills → Add a bill (₹, this month, a campaign) | Waiting; "₹… waiting" on the agency and in the list; the Dashboard: "1 agency bill waiting for the Company Admin"; the campaign's spend unchanged |
| 10 | Company Admin | The bell / Dashboard → "Agency bills" → the agency → Decide | The month's delivery beside it; Approve on a short month asks for a note |
| 11 | Company Admin | Approve with a note | The Head's bell; now in the campaign's spend and Marketing Expenses |
| 12 | Marketing Head | Another bill → the Company Admin sends it back with a reason → change the amount → Send again | Back to Waiting |
| 13 | Marketing Head | Marketing Expenses | The bills with the agency's name and status; no edit / delete on them |
| 14 | A Marketing user without the Expenses tick | Marketing Expenses | Not allowed (Nexora's Marketing Head got the tick at the restart) |

## Log
- (empty)
