# Plan: Feature 47 slice 3 — Campaigns and spend

## Context
The client's deck (slides 12–14, 17–20) wants every rupee of marketing tied to the leads and orders it brought: a campaign register, spend, CPL / qualified CPL / cost per order / ROAS, and a platform comparison. Slice 2 (Sales Funnel) is built; this slice adds money spent to it.
- **Logic note**, decided 9 Dec, A–K as recommended: `server/docs/client-features-2026-12/47-marketing-slice3-campaigns-logic.md`
- **Hand-worked example:** 3 campaigns, 15 leads. C1 IndiaMART ₹10,000 / 6 leads → ₹1,667, 11.8×; C2 Meta ₹20,000 / 5 → ₹4,000, 2.95×; C3 Website ₹6,000 / 3 → ₹2,000, 0×; total ₹36,000 / 15 → ₹2,400, 4.92×
- **Client answers:** spend entered by hand; IndiaMART fee as a value; an agency with no login; website `source` = the landing page name

**Backups first:** `D:\cs\db-backups\f47-slice3-2026-12-09\`.

## Server

### Models
- **`models/Campaign.js`** (new):
  - fields: `companyId`, `name` (unique per company), `platform` (enum: Meta, Google Ads, YouTube, IndiaMART, TradeIndia, Website, SEO, Event, Other), `product` (a product group name or 'All products'), `region` (a state or 'All India'), `objective` (Leads / Awareness / Retargeting / Other), `startDate`, `endDate` (null = running), `monthlyBudget`, `paused`, `match: { source, adIds: [String] }`, `notes`, `createdBy`
  - indexes: `{companyId, name}` unique; `{companyId, startDate}`
- **`models/Lead.js`:**
  - new fields: `campaignId` (ref Campaign), `campaignBy` ('auto' | 'hand'), `campaignAt`, `adRef: { campaignId, campaignName, formId, adId }`
  - index `{companyId, campaignId}`
  - **The existing `pre('save')` hook** (isNew) becomes async and calls `pickCampaign(lead)`, so every creation path is covered. That's the 4 `new Lead().save()` in `controllers/leadController.js` (createLead, fanOutLeadToCompanies for the website / Google / Facebook webhooks, the IndiaMART / IVR paths) and `scripts/importPhpLeads.mjs`.
  - The hook skips a lead that already has a campaign.
- **`models/MarketingExpense.js`:** `campaignId` (optional), `spreadGroup` (string); index `{companyId, campaignId, date}`.

### `services/campaigns/` (new)
- **`naming.js`** (pure):
  - `campaignName({ platform, product, region, objective, startDate })` → `META_MASALA-SPICE_UP_LEADS_NOV-2026`
  - platform codes (META, GOOGLE, YOUTUBE, INDIAMART, TRADEINDIA, WEBSITE, SEO, EVENT, OTHER)
  - the product slug (upper case, non-letters → `-`)
  - region codes: a state → its common short form (UP, HR, DL, RJ, BR, UK, MP, PB, MH…, from `GST_STATES` in `services/gstStateService.js`); 'All India' → ALL-INDIA
  - a unique suffix `-2`, `-3`
- **`spread.js`** (pure): `spreadAmount(amount, fromMonth, toMonth)` → `[{ month, date (the 1st, India time), amount }]`, split in paise with the remainder in the last month; at most 24 months.
- **`match.js`:**
  - `fits(campaign, lead)`, pure:
    - the source is equal, ignoring case (`sourceKey` from `services/salesFunnel/clean.js`)
    - `createdAt` is within the dates
    - if the campaign has `adIds`, one of them equals the lead's `adRef.campaignId` / `campaignName` / `formId` / `adId`
  - `chooseCampaign(campaigns, lead)`, pure:
    - exactly one ad-id match → it; two or more → none
    - otherwise among source-only campaigns: exactly one → it, else none
  - `pickCampaign(lead)`: the company's campaigns from a 60-second in-process cache (cleared when a campaign is saved), then `chooseCampaign`; sets `campaignBy: 'auto'`
  - `linkPastLeads(campaign)`:
    1. clear this campaign's **auto** links
    2. read the candidate leads (the company, inside the campaign's dates, source in the raw spellings that match, no campaign), with only `_id, createdAt, source, adRef`
    3. `chooseCampaign` against all the company's campaigns
    4. one `updateMany` per chosen campaign
    - hand links are never touched
    - returns `{ linked, ambiguous }`
- **`spend.js`:** `spendByCampaign(cid, start, end)`: one grouped `MarketingExpense` aggregate → Map campaignId → ₹; plus general (no campaign) spend.

### Routes and controllers
**`routes/campaign.routes.js`** → `/api/campaigns`:

| Route | Who | What |
|---|---|---|
| `GET /options` | any logged-in user of the company | `{ id, name, platform }` (Leads page, Expenses form, funnel filter; names only) |
| `GET /` | campaign access | the register with status (Planned / Live / Paused / Ended, from dates + `paused`) |
| `GET /results?period…` | campaign access | per-campaign figures: the funnel's campaign rows + budget used |
| `POST /`, `PUT /:id` | campaign edit | validation: platform / objective enums, dates, budget ≥ 0, `match.source` required, ≤ 20 ad ids |
| `DELETE /:id` | campaign edit | only with no spend; unlinks its leads (else "End it instead") |
| `POST /:id/spend` | campaign edit | `{ amount, category = 'Ads Cost', date \| fromMonth + toMonth, notes }` → one or more `MarketingExpense` rows with `campaignId` (+ `spreadGroup`) |
| `GET /:id/spend` | campaign access | its expenses (paged) |
| `POST /:id/link` | campaign edit | `linkPastLeads` |

- **Campaign access:** Company Admin by role, or the `marketing.campaigns` tick (view / edit by action), via `userHasPermission`.
- **The tick** is given once by `grantModuleFeatureOnce('campaigns', 'campaignsGrantedAt', [{ roles: ['Marketing Head'], module: 'marketing', actions: all }])` in `services/startupUpdates.js`.

**Lead campaign by hand:** `PUT /api/leads/:id/campaign` `{ campaignId | null }` in `routes/leadRoutes.js` / `controllers/leadController.js`:
- allowed for the Company Admin, Sales Head, Marketing Head, Super Admin (decision H)
- the campaign must be the lead's company's
- sets `campaignBy: 'hand'`; null clears it
- writes a history line

**Marketing Expenses** (`controllers/marketingExpenseController.js`):
- create / update accept `campaignId` (must be the company's, or '' to clear)
- the list returns `campaignId` populated with name
- an optional `campaign` filter

**Webhooks** (`controllers/leadController.js`, decision I):
- the Google Ads `buildFields` adds `adRef: { campaignId: payload.campaign_id, campaignName: payload.campaign_name, formId: payload.form_id }`
- Facebook adds `adRef: { formId: changeValue.form_id, adId: changeValue.ad_id }`

### The Sales Funnel (`services/salesFunnel/funnel.js`)
- **New breakdowns** `campaign` (raw `$campaignId`, label = campaign name, 'No campaign') and `platform` (via the campaign map; no campaign → 'No campaign')
- **A `campaign` filter:** an id or 'none'
- **Spend per campaign** from `spendByCampaign(range)`; each campaign / platform row gets `spend, cpl, qualifiedCpl, costPerOrder, roas` (Billed ÷ spend, 2 decimals), with null when there's no spend
- **Totals:** `kpis.spend, cpl` (all spend ÷ all leads), `qualifiedCpl, costPerOrder, roas`
- The general (no-campaign) spend is reported separately, not in the KPIs
- **`budgetUsed`** for campaign rows: spend ÷ (monthlyBudget × the months the period touches)
- `routes/salesFunnel.routes.js` `readQuery` accepts `campaign`

## Client
- **`pages/marketing/Campaigns.jsx`** (new; routes `/marketing/campaigns` and `/hrms/CompanyAdmin/campaigns`):
  - period select (as the funnel)
  - the register table: name, platform, dates, status, budget, spend, budget used, leads, qualified, won, Billed, CPL, qualified CPL, cost per order, ROAS
  - "New campaign" dialog: the fields, the name shown live as it's built, source picked from the company's lead sources + "other", ad ids
  - per row: Edit, Add spend (a single date, or "spread over months"), Link past leads (shows "N linked, M left for picking by hand"), Spend list, End / Pause, Delete (only with no spend)
  - CSV
  - ⓘ EN / Hinglish (reusing `InfoTip` from `components/dashboard/DashboardKit.jsx`)
- **`pages/sales/SalesFunnel.jsx`:**
  - Campaign + Platform breakdown tabs with spend columns
  - spend KPI tiles (Spend, CPL, Cost per order, ROAS) when spend > 0
  - a Campaign filter (from `/api/campaigns/options`)
  - TEXT entries
- **`components/leads/leadDiscipline.jsx`:** `LeadCampaignLine` (name + "automatic / by hand"; a select for the heads), shown next to `LeadResultLine` in `pages/sales/Leads.jsx` (~line 2084).
- **`pages/marketing/Expenses.jsx`:** a Campaign select in the form (optional) + the campaign shown in the list.
- **Menus and ticks:**
  - `config/moduleRoutes.js`: Marketing "Campaigns" (feature `campaigns`) + the Company Admin's menu
  - `App.jsx` routes
  - `lib/roleModulesConfig.js`: `campaigns` in the marketing features, in the Marketing Head defaults (all actions), and in `HEAD_ONLY_FEATURES`

## Verification
- **Suite `f47-campaigns`** (scratchpad kit, through the real routes, made-up companies):
  - **naming:** the note's names, the suffix
  - **spread:** ₹1,20,000 over 12 → 12 × ₹10,000; ₹1,000 over 3 → 333.33 / 333.33 / 333.34
  - **the worked example:** all per-campaign and total figures, platform rows, budget used 100%
  - **links:** automatic (source, dates, form id), F5 unlinked, R1 by hand kept through "Link past leads", the ambiguous case → none, dates respected
  - **left out:** the Kachha bill, the general ₹3,000
  - "–" (null) when there's no spend
  - **the webhooks:** a Google Ads post with a made-up company's key keeps `adRef` and links; Facebook through `processFacebookLead` is not reachable without Graph, so `fits` covers it via `formId`
  - **who:** Company Admin / Marketing Head edit; Marketing Employee 403 on campaigns but may tag an expense; Sales Head may set a lead's campaign; Sales Employee may not; another company's campaign is refused for a lead or an expense
  - delete refused with spend
- **Regression:** `f47-funnel`, `f47-funneldash` (the funnel shape changed), `f47-leads` (the lead save hook), `phpimport` (the import goes through the hook), `hrperms` + `customroles` (the new tick).
- **ESM check** on every changed server file; edits batched so the dev server isn't restarted under a running suite.
- **Speed:** "Link past leads" for an IndiaMART campaign from 1 April on a copy of the logic: read-only timing of the candidate query on test-1 (about 9k leads); `/report` with the two new breakdowns stays under 2 s.
- **Docs:**
  - the plan copied to `47-marketing-slice3-plan.md`
  - `47-marketing-slice3-changes.md`
  - `47-marketing-slice3-test-roadmap.md` (an IndiaMART campaign with the yearly fee on test-1; a Meta campaign with a form id)
  - README row, daily report, memory
