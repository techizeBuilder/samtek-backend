# Feature 62, slice 1: Agencies — the page, campaigns, scope and delivery, given-to list and exit (plan)

## Context
- **Where it comes from:** the client's deck, slides 13 and 17; batch D. Agreed 11 Dec.
- **Decided 15 Dec (the user): A–K as recommended** in `docs/client-features-2026-12/62-marketing-agencies-logic.md`.
- **Slice 2** (agency bills approved by the Company Admin + the Marketing Expenses permission fix) gets its own plan after this one.
- **The problem today:** an agency has no place in the ERP. Nothing compares its work with what was agreed, and nothing records what was handed to it, so nothing makes sure it's taken back when the agency leaves.

## How it works
1. **Marketing → Agencies** (Company Admin: Company Admin → Agencies):
   - **A list:** name, services, the Samtek person handling it, monthly fee, status, and this month's delivery ("18 of 20 delivered").
   - **One agency's page:** details (contact, phone, email, services Ads / SEO / Social media / Website / Content / Other, start date, monthly fee, handled by), its campaigns, scope and delivery, the given-to list.
2. **Its campaigns:**
   - **The campaign form gets an "Agency" field** (Active agencies).
   - **The agency page shows the ERP's own figures** for those campaigns, this month and last: leads, valid leads, lead quality, Hot %, spend, cost per lead.
3. **Scope, month by month:**
   - **Lines:** what, how many, due by ("Reels 12 by the 30th").
   - **"Copy last month"** fills a new month.
   - **Each line is either:**
     - **Counted from the library:** a file marked with this agency and line counts once approved; or
     - **Ticked by hand:** a number delivered and a note.
   - **Shown as "Reels: 10 of 12"**, red when the month is over and it's short.
4. **The Library's Add files window gets "Made by agency"** (optional) and the line it delivers. The card shows "By <agency>".
5. **Given to the agency:**
   - **Each item:** what, date given, by whom. A hint reminds that ad accounts stay Samtek's.
   - **"Taken back / access removed":** date and by whom.
   - **Exited:** only when everything is taken back, or with a written reason (10+ letters). Reopening is possible.
6. **Marketing Dashboard (Needs attention):** "Agency X: 10 of 12 reels in November" for last month's short lines (Head and Company Admin).

## Rules
- **Who:**
  - The Company Admin, and the new **"Agencies" tick** (View / Add / Edit / Delete) in Marketing.
  - **Granted once at start** (the Campaigns pattern, stamp `agenciesGrantedAt`): Marketing Head all, Marketing Employee View.
- **The pickers** (the Library window, the campaign form) need the lists: `GET /api/marketing/agencies/options`, for Marketing roles and the Company Admin.
- **Everything checked within the company:** an agency, a line, a campaign of another company → not found.
- **Delivery checks:** a library line can't be ticked by hand, and a hand line can't take files. Deleting a line that has files moves the files off it.

## Files that will change
| File | Change |
|---|---|
| `server/models/MarketingAgency.js` (new) | The agency + `given[]` (item, givenAt / by, takenBack at / by); `{company, status, name}` index |
| `server/models/AgencyMonth.js` (new) | `{company, agency, month 'YYYY-MM', lines[{what, qty, due, fromLibrary, delivered, note}]}`, unique `{agency, month}` |
| `server/services/marketing/agencies.js` (new) | List / create / edit, month scope + delivery, copy, given / taken back, exit / reopen, the ERP figures, options, the dashboard's short lines |
| `server/routes/agencies.routes.js` (new) + `server/index.js` | `/api/marketing/agencies…` (the Campaigns router pattern: Company Admin by role, else the tick) |
| `server/models/Campaign.js`, `server/routes/campaign.routes.js` | `agency` on a campaign; saved / validated; the list shows its name |
| `server/models/MarketingAsset.js`, `server/services/marketing/library.js` | `agency` + `agencyLine` on a file (add / edit, checked); `view()` adds the agency's name |
| `server/services/marketing/dashboard.js` | The short-month lines |
| `server/services/hrPermissionBackfill.js`, `server/services/startupUpdates.js`, `server/models/User.js` | `AGENCIES_GRANTS`, the one-time grant, the stamp |
| `client/src/pages/marketing/Agencies.jsx` (new) | The list and the agency page (details, campaigns' figures, scope / delivery, given / exit) |
| `client/src/App.jsx`, `client/src/config/moduleRoutes.js`, `client/src/lib/roleModulesConfig.js` | Routes (Marketing + Company Admin), menu items (Head, Employee, Company Admin), the tick and its defaults |
| `client/src/pages/marketing/Campaigns.jsx` | The Agency field; the agency's name in the list |
| `client/src/pages/marketing/Library.jsx` | "Made by agency" + line in Add / Edit; "By <agency>" on the card |
| `client/src/pages/marketing/Dashboard.jsx` | The new line's link (`agencies`) |

**Reused:**
- `funnelReport`'s campaign breakdown (`services/salesFunnel/funnel.js`) and `spendByCampaign` (`services/campaigns/spend.js`), for the agency's figures
- `grantModuleFeatureOnce` (`services/hrPermissionBackfill.js`)
- `userHasPermission` (`middleware/permissions.js`)
- `APPROVED` (`services/marketing/approval.js`)
- The Campaigns router's access pattern (`routes/campaign.routes.js`)

**Speed:**
- **The list:** a page of agencies with this month's lines (one query) and the library counts (one aggregate on `{company, agencyLine}`).
- **The agency page's figures:** two bounded `funnelReport` periods (this month, last) and their spend, reduced to the agency's campaigns.

## Verification
- **New suite `f62-agencies`** (made-up companies, removed after):
  - **Access:** the Company Admin, the Head, the Employee (view, can't edit), a salesperson refused, another company not found; the one-time grant (stamp, idempotent).
  - **Agencies:** create / edit / list; a campaign tagged (another company's agency refused); the agency's figures equal the Sales Funnel's for its campaigns.
  - **Scope:** lines saved, copy last month, a hand line delivered with a note, a library line counted only from approved files of that line (a waiting file not counted, another agency's not), deleting a line frees its files, "x of y".
  - **Library:** a file marked with agency + line (a line of another agency refused); the card's agency.
  - **Given / exit:** items, taken back; Exited refused while something is held, allowed with a reason, or when all is back; reopen.
  - **Dashboard:** last month's short line for the Head and the Company Admin; not for a full month.
- **Regression:** f47-campaigns, f53-audit, f60-library, f60-approval, f59-marketing-dashboard, cadash1.
- **Checks:** syntax checks, a full production build of the frontend.
- **Browser test steps:** `62-marketing-agencies-test-roadmap.md` (new).

## Docs and deploy
- The plan copied to `docs/client-features-2026-12/62-marketing-agencies-plan.md`, the changes doc, the README row, the daily report, memory.
- **At the deploy:** nothing to run. The tick is granted by itself at start, once.
