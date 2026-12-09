# Feature 47, slice 3: Campaigns and spend: what was built (9 December 2026)

*Logic: [47-marketing-slice3-campaigns-logic.md](47-marketing-slice3-campaigns-logic.md) (decided A–K as recommended). Plan: [47-marketing-slice3-plan.md](47-marketing-slice3-plan.md).*

## What people see now
**Marketing → Campaigns** (new; also in the Company Admin's menu, `/hrms/CompanyAdmin/campaigns`):
- **Period:** this month / last month / last 3 months / this financial year / from–to.
- **Tiles:** Spend, Cost per lead, Cost per order, ROAS, and "Other marketing cost" (expenses with no campaign).
- **The register,** one row per campaign:
  - its name (built for you, e.g. `META_MASALA-SPICE_UP_LEADS_NOV-2026`), status (Live / Planned / Paused / Ended), platform, source, ad ids, dates
  - monthly budget, Spend, Budget used %, Leads, Qualified, Won, Billed (Pakka), CPL, Qualified CPL, Cost per order, ROAS
  - a "No campaign" row
- **Actions per row:**
  - **Add spend:** one date, or spread over months for a yearly fee
  - **Spend list**
  - **Link past leads**
  - **Edit**
  - **Delete:** only with no spend
- **New campaign:** platform, objective, product (a Sales Funnel product group), region (a state or All India), start / end, monthly budget, the source its leads come with (the company's sources + those on leads, or typed), optional ad ids, notes, Paused.
- **CSV.**

**The Sales Funnel:**
- **Campaign** and **Platform** breakdown tabs, with Spend, CPL, Cost / order and ROAS columns.
- **Spend tiles** (Campaign spend, Cost per lead, Cost per order, ROAS) when the period has spend.
- **A Campaign filter.**
- **With any other filter**, the spend figures are left out with a note (decision below).

**Each lead card:** a "Campaign: … (automatic / by hand)" line. The Company Admin, Sales Head and Marketing Head can **change** it.

**Marketing Expenses:** a **Campaign** field (optional) on the form; the campaign shown in the list.

**Who:**
- **The Company Admin:** by role.
- **The Marketing Head:** the new **"Campaigns"** tick, given once with all actions.
- **New employees** don't get the tick by default.
- **Everyone in the company** can read the campaign *names* (for the lead and expense forms).

## Server
| What | Where |
|---|---|
| **Campaign** (platform, product, region, objective, dates, monthly budget, paused, how its leads are found: source + ad ids) | `models/Campaign.js` (new) |
| **The name** in the deck's format, state short forms (UP, HR, DL …), `-2` when taken | `services/campaigns/naming.js` |
| **Spread** of a fee over months (paise, the rounding in the last month, at most 24) | `services/campaigns/spread.js` |
| **Which campaign a lead belongs to:** `fits`, `chooseCampaign` (an ad-id match beats source-only; two equal → none), `pickCampaign` for a new lead (60-second cache of the company's campaigns), `linkPastLeads` (its automatic links redone; hand links and hand-cleared leads never touched) | `services/campaigns/match.js` |
| **Spend** per campaign in a period (one grouped query); general spend separate; months a period touches (budget used) | `services/campaigns/spend.js` |
| **A new lead gets its campaign** in the Lead save hook (every creation path: the form, the website / Google / Facebook / IndiaMART / IVR webhooks and pulls, the old-leads import) | `models/Lead.js` (+ `campaignId`, `campaignBy`, `campaignAt`, `adRef`; index company + campaign) |
| **The lead forms keep their ad ids:** Google Ads campaign id / name / form id; Facebook form id / ad id | `controllers/leadController.js` (webhooks) |
| **"Add lead" ignores** a campaign / ad ids sent in the form | `controllers/leadController.js` `createLead` |
| **A head picks a lead's campaign:** `PUT /api/leads/:id/campaign` (Company Admin, Sales Head, Marketing Head; the company's campaigns only; history line) | `controllers/leadController.js` `setLeadCampaign`, `routes/leadRoutes.js` |
| **Campaign routes:** `/api/campaigns` options, sources, list, results, create, edit, delete, spend (add, list), link | `routes/campaign.routes.js` (new), mounted in `index.js` |
| **Expenses with a campaign:** create / edit accept it (the company's only); the list shows it and filters by it | `models/MarketingExpense.js` (+ `campaignId`, `spreadGroup`; index), `controllers/marketingExpenseController.js` |
| **The funnel:** campaign / platform breakdowns with spend figures; spend KPIs; general spend; Campaign filter; spend left out under other filters | `services/salesFunnel/funnel.js`, `routes/salesFunnel.routes.js` |
| **The one-time grant** (stamp `campaignsGrantedAt`) | `services/hrPermissionBackfill.js` (`CAMPAIGNS_GRANTS`), `services/startupUpdates.js` |

## Client
| What | Where |
|---|---|
| The Campaigns page (register, figures, new / edit, add spend, spend list, link, delete, CSV) | `pages/marketing/Campaigns.jsx` (new) |
| Sales Funnel: Campaign / Platform tabs, spend tiles, Campaign filter, the note | `pages/sales/SalesFunnel.jsx` |
| The lead's Campaign line (+ change for the heads) | `components/leads/leadDiscipline.jsx` (`LeadCampaignLine`), `pages/sales/Leads.jsx` |
| Expenses: Campaign field + shown in the list | `pages/marketing/Expenses.jsx` |
| Menus, routes, the tick (+ kept off employees' defaults) | `config/moduleRoutes.js`, `App.jsx`, `lib/roleModulesConfig.js` |

## Changed later
- **9 Dec, slice 4:** a monthly budget set or changed by anyone but the Company Admin now waits for the Company Admin's approval ([slice 4](47-marketing-slice4-changes.md)).

## Differences from the logic note
- **Spend and filters:** with a **Campaign** filter, only that campaign's spend counts. With **any other** filter (source, product, state, industry, salesperson, old leads), the spend figures are left out with a note. A campaign's spend can't be split by product or salesperson, and setting all of it against part of the leads would give a wrong cost per lead. Found while testing.
- **A head clearing a lead's campaign** is kept as a hand decision: "Link past leads" won't give that lead a campaign again.
- **A paused campaign still gets its leads automatically** (its dates decide). "Paused" is a label for the team; leads that arrive late from a paused ad still land in it.
- **Editing a campaign** doesn't move leads by itself; press "Link past leads" to redo its automatic links.

## Tests
- **`f47-campaigns` 61/61** (the worked example, through the real routes):
  - **names:** the three names, the `-2`
  - **spread:** 12 × ₹10,000; 333.33 / 333.33 / 333.34
  - **choosing:** ad id beats source; two equal → none
  - **who:** no login 401; employees and the Sales Head 403 on the register; names open to all; the grant
  - **validation**
  - **spend:** spread, single, a general cost; delete refused with spend
  - **automatic links:** "IndiaMart" spelled differently, form 1234, Landing Page 1; F5 and R1 none
  - **by hand:** a salesperson refused; another company's head / campaign refused; the Sales Head links R1, with history
  - **figures:** C1 ₹10,000 / 6 → 1,666.67 / 5,000 / 10,000 / 11.8×; C2 ₹20,000 / 5 → 4,000 / 6,666.67 / 20,000 / 2.95× (not the Kachha); C3 ₹6,000 / 3 → 2,000 / 6,000 / – / 0×; No campaign 1; budget used 100%; totals ₹36,000 → 2,400 / 6,000 / 18,000 / 4.92×; general ₹3,000; platforms
  - **filters:** the Campaign filter uses only its spend; a source filter leaves spend out; October with spend and no lead → "–"
  - **Link past leads:** 7 (the March lead before the start not linked); R1's hand link kept; a hand-cleared lead stays clear; employees refused
  - **a real Google Ads webhook lead:** adRef kept and linked; a campaign sent in "add lead" ignored
  - **expenses:** an employee tags one with a campaign; the list filters; C3's spend follows
- **Regression:** f47-funnel 72, f47-funneldash 24, f47-leads 52 (the save hook), phpimport 32 (the import through the hook), hrperms 36, customroles 48: all pass.
- **Speed on test-1** (this financial year): report 1.4–1.7 s, Campaigns results 1.2 s; "Link past leads" read part for an IndiaMART campaign from 1 April: 8,496 leads in 0.8 s. The Platform rows reuse the Campaign groups (first version did both: 2.2 s).

## Before deploying
- **Backend and frontend together.**
- **On start:** the server gives the Marketing Head the Campaigns tick (once) and builds the new indexes. No data change otherwise.
- **After deploying:** create the IndiaMART campaign (from 1 April, source IndiaMART), add its yearly fee spread over the months, press "Link past leads".
- **Backups:** `D:\cs\db-backups\f47-slice3-2026-12-09\`.
