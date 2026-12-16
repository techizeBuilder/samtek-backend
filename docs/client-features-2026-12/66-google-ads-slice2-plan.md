# Feature 66 slice 2: Google Ads reporting, the use (plan)

## Context
- **Logic note:** `docs/client-features-2026-12/66-67-batch-f-ads-api-logic.md`. Decisions A–O were decided on 15 Dec, as recommended (the user).
- **Slice 1 (built 15 Dec):** the ERP's key, each company's account number, Test connection, and the 6:30 pull into `AdDailyMetric` / `AdObject` (campaign, ad group and ad, per day). Nothing uses those figures yet.
- **Slice 2 puts them to use:**
  - link Google campaigns to ours;
  - Google's daily cost becomes the linked campaign's spend, so every report and bell that reads spend works unchanged;
  - refuse double hand "Ads Cost" entries;
  - Google figures on the Campaigns page;
  - a campaign's daily view;
  - the "Not linked" list;
  - the monthly reconciliation;
  - **the client guide's dashboard items** (cards, daily spend vs leads, Google vs Meta, campaign table, filters).
- **Not in slice 2:** the alerts and the Marketing Dashboard line (slice 3); Meta (feature 67).
- **Decided today (16 Dec, the user):**
  - **P. Count from:** linking counts **every day Google has**. Hand "Ads Cost" entries on those days show on the reconciliation as possible double entries.
  - **Q. Unlink:** **removes** that Google campaign's locked entries (its cost goes back to "Not linked"). Linking again rebuilds them from the stored figures (kept 25 months). Moving the link to another campaign moves them.
  - **R. Where:** a new **"Ads" tab on Campaigns** holds the guide's cards, charts and table, "Not linked" and the reconciliation.
  - **S. Finance:** Google's locked cost **counts** in the Financial Summary's Total Expenses and Net Profit, as hand "Ads Cost" does today. Nothing changes in `financeSummary.js`.
- **Rules I set (not asked):**
  - Only our campaigns with platform **Google Ads or YouTube** can be linked.
  - An account whose currency isn't INR gets figures but **no spend entries** (warned).
  - **One locked entry per Google campaign per day.** Two Google campaigns on one of ours make two entries, so each traces back to Google.

## How it works
1. **Linking** (Campaigns tick "edit"; a new "Google campaigns" button on a Google Ads / YouTube campaign's row):
   - **The dialog lists the account's Google campaigns:** name, status, and the last 30 days' cost.
     - The one with the same name (case and spaces ignored, or one name containing the other) is marked "suggested".
     - One already linked elsewhere shows "Linked to X, move here".
   - **Saving a link:**
     - writes `linkedCampaign` on the Google campaign's `AdObject`;
     - then builds the locked entries for **every stored day** (decision P);
     - then runs the budget bell check for those days (`checkBudgetBell`).
   - **Moving a link:** the existing entries get the new campaign id.
   - **Unlinking:** deletes that Google campaign's locked entries (decision Q), after a confirm that says so.
2. **Locked spend entries** (`MarketingExpense`):
   - **The fields:** category "Ads Cost"; `ads: { platform, account, extId, date }`; dated 12:00 India time on Google's day; no `addedBy`.
   - **Notes:** "Google Ads: <Google campaign name> (before GST)".
   - **Unique per company + Google campaign + day.**
   - **Rewritten by each pull** for its window, from the campaign-level figures:
     - cost 0, or a day Google no longer returns → the entry is removed;
     - then the budget bell check runs for the touched campaigns.
   - **A spend-sync failure is never silent:** the run is recorded as failed on the health card, with the message "Google figures saved; campaign spend not updated: …" (feature 50).
   - **Locked:**
     - editing or deleting one on Marketing Expenses is refused: "From Google Ads: it changes with Google. Unlink on Campaigns to remove it." (same pattern as `isBill`);
     - the Marketing Expenses page hides Edit / Delete on it and shows a "From Google Ads, before GST" badge with "Google Ads" as the person who added it.
3. **Refusing double hand entries** (decision E):
   - **When:** a campaign with a Google link gets a new hand "Ads Cost" dated on or after its "covered from" day. That day is the earliest stored Google day of its linked campaigns, else the day it was linked.
   - **Checked in:**
     - `POST /campaigns/:id/spend`: one date, or each month of a spread;
     - `createMarketingExpense`;
     - `updateMarketingExpense`, only when the category, date or campaign changes, so old hand entries still allow note edits.
   - **The message:** "Google Ads brings this campaign's ad cost from <day>. Other costs (agency fee, design, video) go under their own category."
4. **The Campaigns tab (today's table):**
   - **`/results` also returns `ads`:** per linked campaign for the period, Google's cost, impressions, clicks and conversions (one bounded aggregate).
   - **New columns** (only when the company has Google reporting on): Impr., Clicks, CTR, CPC (Google cost ÷ clicks), Google conv. An unlinked campaign shows "–".
   - **Spend, CPL and ROAS stay as they are.** Spend now includes the locked entries.
   - **Row buttons:** "Google campaigns" (link dialog) and "Day by day" (when linked). The row shows "Google: N linked".
5. **A campaign's daily view** (dialog, `GET /campaigns/:id/ads?days=30`):
   - **The last 30 days, day by day:** cost, impressions, clicks, CTR, CPC, Google's conversions, and the ERP leads that day.
   - **Its ad groups and ads:** status, ads' approval (approved / limited / disapproved), and 30-day figures. At most 500 rows.
   - **Performance Max:** its figures show at the campaign level only.
6. **The Ads tab** (the guide's dashboard):
   - **Filters:** period (the Campaigns periods, `funnelRange`); platform (Google; Meta greyed "comes with Meta" until feature 67); campaign (linked ones).
   - **Cards:** Spend (Google, before GST), Impressions, Clicks, CTR, CPC, Leads (ERP leads of the linked campaigns), CPL, Google's conversions, ROAS.
     - ROAS = the Pakka billed of those leads ÷ Google cost, the same rule and the same viewers as the Campaigns tab's ROAS.
   - **Charts (recharts):**
     - daily Google spend vs ERP leads (line);
     - by platform (bar). It shows Google alone until Meta exists; the bar is built per platform, so Meta joins without changes.
   - **Campaign table:** platform, our campaign, its Google campaigns' status, spend, clicks, leads, CPL, Google conv. vs leads.
   - **"Not linked":** the account's Google campaigns with cost in the period and no link, with their cost and a "Link" button. Their total sits on the Spend card's sub-line, so no spend goes missing.
   - **Reconciliation (month picker, decisions G / H):**
     - Google's cost for the month: linked + not linked;
     - the locked entries' total (a difference says "fixed at the next pull");
     - hand "Ads Cost" on linked campaigns that month, listed as **possible double entries** (date, amount, campaign, who);
     - approved agency bills for the month, per agency, with the agencies that run linked campaigns marked;
     - per linked campaign, Google's conversions next to ERP leads.
     - "Before GST" is written on every figure (decision F).
   - **InfoTips in EN / Hinglish** (the `T` pattern of `Campaigns.jsx`).
7. **Edges:**
   - **Changing a campaign's platform** away from Google Ads / YouTube while it has links → refused ("unlink its Google campaigns first").
   - **Deleting a campaign** with links but no spend clears the links. With spend it stays refused (existing rule).
   - **A new account number:**
     - the old account's links and entries stay (real past spend), and they show in the link dialog under "Other account";
     - the new account's campaigns are linked afresh.

## Data
- **`AdObject`:** `linkedCampaign` (ObjectId, null), `linkedAt`, `linkedByName`; index `{ company, platform, linkedCampaign }`.
- **`MarketingExpense`:**
  - `ads: { platform, account, extId, date }` (default undefined);
  - `addedBy` required **unless** `ads` is set;
  - unique partial index `{ companyId, 'ads.platform', 'ads.account', 'ads.extId', 'ads.date' }` where `ads.extId` exists.
  - The index builds at start, as the other model indexes do.

## Files
| File | Change |
|---|---|
| `server/services/ads/adsSpend.js` (new) | `syncSpend(C, account, { extIds, from, to })` → touched campaign + dates; `linkGoogle(C, user, campaignId, extIds, { move })`; `unlinkGoogle(C, campaignId, extId)`; `coveredFrom(C, campaignId)`; `refuseHandAdsCost(C, campaignId, category, dates)` (throws a plain error) |
| `server/services/ads/adsReport.js` (new) | `adsByCampaign(C, start, end)`, `googleCampaignsForLinking(C, campaignId)`, `campaignDaily(C, campaignId, days)`, `notLinked(C, start, end)`, `adsOverview(C, { period, from, to, platform, campaign })`, `reconciliation(C, month)`. Every query is bounded by company + period / day window, on the existing indexes |
| `server/services/ads/googleAdsReporting.js` | after the campaign level saves in `pullCompany`: `syncSpend` for the window + `checkBudgetBell`; a sync failure → the run fails with its message |
| `server/models/AdObject.js`, `server/models/MarketingExpense.js` | as above |
| `server/routes/campaign.routes.js` | `GET /ads/google-campaigns?campaign=`, `GET /ads/overview`, `GET /ads/not-linked`, `GET /ads/reconciliation?month=` (view); `POST /:id/google-links`, `DELETE /:id/google-links/:extId` (edit); `GET /:id/ads` (view); `/results` + `ads`; `/:id/spend` refusal; PUT platform-change guard; DELETE clears links. The `/ads/*` routes are declared before the `/:id` ones |
| `server/controllers/marketingExpenseController.js` | refuse edit / delete of `ads` entries (before `canManage`); the refusal on create / update |
| `client/src/pages/marketing/Campaigns.jsx` | the two tabs; the new columns; the row buttons; `SpendList` badge |
| `client/src/components/marketing/GoogleLinkDialog.jsx`, `CampaignAdsDialog.jsx`, `AdsTab.jsx` (new) | the link dialog, the daily view, the Ads tab (cards, charts, table, Not linked, Reconciliation) |
| `client/src/pages/marketing/Expenses.jsx` | `canManage` false for `exp.ads`; badge; "Google Ads" as the person who added it |

**Reused:**
- `spendByCampaign` / `COUNTED` (`services/campaigns/spend.js`, `models/MarketingExpense.js`);
- `checkBudgetBell` (`services/campaigns/alerts.js`);
- `funnelReport` + `funnelRange` (`services/salesFunnel/`) for the leads / billed of linked campaigns;
- `indiaDay` / `addDays` (`googleAdsReporting.js`);
- `recordRun` (feature 50);
- `hasCampaignAccess` / `can()`;
- `Tile`, `InfoTip`, `ReportFooter`;
- `recharts`. I read the dataviz skill before writing the chart code.

## Verification
- **New suite `f66-google-use`** (scratchpad kit, resolve hook; made-up companies, removed after; Google answered by sample replies through `fetchImpl`, no outside call):
  - **Linking:**
    - only Google Ads / YouTube campaigns; the same-name suggestion;
    - a link builds entries for every stored day, cost 0 days skipped;
    - "move" moves the entries; unlink deletes them;
    - another company's campaign or Google id is refused;
    - Campaigns "view" can't link.
  - **The pull's sync:**
    - the window rewritten, a changed cost updated, a dropped day removed, nothing doubled;
    - an unlinked campaign makes no entry; a non-INR account makes none;
    - the budget bell rings once when the month's budget is reached;
    - a sync failure → the health run fails with the message.
  - **Refusals:**
    - hand "Ads Cost" on a covered day refused on all 3 routes (a spread month too);
    - before the covered day allowed; another category allowed;
    - the old hand entry's note edit allowed;
    - edit / delete of a locked entry refused.
  - **Figures:**
    - `/results.ads` sums per campaign;
    - the daily view's days, leads per day, ad groups / ads;
    - "Not linked" lists only unlinked campaigns with cost;
    - the overview cards (CTR, CPC, CPL, ROAS) worked by hand;
    - the reconciliation totals, the double entries, the agency bills, conversions vs leads.
  - **Spend everywhere:**
    - the funnel's campaign spend, an agency's figures and the Financial Summary's Marketing line include the locked entries;
    - waiting agency bills are still left out.
  - **Edges:** the platform change refused while linked; delete clears links; a new account number keeps the old entries.
- **Regression** (they read the same spend or routes):
  - f66-google-connect, f47-campaigns, f47-control (budget bells), f47-funnel;
  - f62-agencies, f62-bills, f59-marketing-dashboard;
  - sec-mkt-fixes (expense routes).
  - Skipped: older suites that don't touch campaigns, expenses or ads.
- **Checks:**
  - `node --input-type=module --check` on each server file;
  - esbuild on each client file;
  - the full frontend production build.
- **Browser steps** (`66-google-ads-slice2-test-roadmap.md`):
  - **Now:** on dev test-1, with seeded sample Google figures (a dev script, made-up account), link / unlink / move, the locked entries on Marketing Expenses, the refused hand entry, the new columns, the daily view, the Ads tab, Not linked, the reconciliation.
  - **Later:** with the client's real account.

## Docs and deploy
- **Docs:**
  - the plan copied to `docs/client-features-2026-12/66-google-ads-slice2-plan.md`;
  - then `66-google-ads-slice2-changes.md`, the test roadmap, the README row, the daily report and memory.
- **At the deploy:** nothing to run. The new indexes build at start. Without a Google account switched on, nothing changes.
- **For the client** (with the 2 Google steps): Google's figures are before GST, and they now count in Marketing Expenses and Net Profit. Accounts should not also book Google's invoice as a separate expense.
