# Feature 66 slice 2: Google Ads reporting, the use (changes)
16 Dec 2026.
- **Logic note:** [66-67-batch-f-ads-api-logic.md](66-67-batch-f-ads-api-logic.md) (decisions A–O).
- **Plan:** [66-google-ads-slice2-plan.md](66-google-ads-slice2-plan.md).
- **Decided 16 Dec (the user):**
  - **P:** linking counts every day Google has;
  - **Q:** unlinking removes the entries;
  - **R:** a new "Ads" tab on Campaigns;
  - **S:** Google's cost counts in the Financial Summary.
- **Built before the client gives access.** It is tested with sample figures. Nothing in Google is ever changed.

## What it does
- **Linking a Google campaign to one of ours** (Campaigns → a Google Ads / YouTube campaign → the globe button "Google campaigns"):
  - **The dialog lists the account's Google campaigns:** name, status, the last 30 days' cost.
    - **"suggested":** the same name, or the Google campaign's number / name in our campaign's ad ids.
    - **"Linked to X, Move here":** one that is linked elsewhere.
  - **Link:** Google's cost becomes this campaign's spend for **every day the ERP holds** (up to 25 months). It is saved as **locked "Ads Cost" entries**, one per Google campaign per day, dated 12:00 India time, "Google Ads: <name> (before GST)", with no person.
  - **Move here:** the entries move too.
  - **Unlink:** the entries are deleted, and the cost goes back to "Not linked".
  - **Only Google Ads / YouTube campaigns can be linked.**
  - **Several Google campaigns may share one of ours.** A Google campaign belongs to one of ours at most.
  - **An account in a currency other than INR** gets its figures, but no spend entries.
- **Each morning's pull (6:30)** rewrites the linked campaigns' entries for its window (yesterday + the 7 days before):
  - a changed cost is updated;
  - a day Google no longer returns (or at ₹0) is removed;
  - then the "budget used up" bell is checked.
  - **If this step fails,** the health card shows the run as failed: "Google figures saved; campaign spend not updated: …".
- **Locked:** Marketing Expenses refuses to edit or delete a Google entry. Its row shows "From Google Ads, before GST", added by "Google Ads", with no Edit / Delete buttons.
- **No double hand entries:**
  - **What's refused:** a new hand **"Ads Cost"** on a linked campaign, dated on or after the day Google covers it from (its linked campaigns' earliest stored day, else the day it was linked).
  - **Where:**
    - Marketing Expenses: add, or a change of category / date / campaign;
    - Campaigns → Add spend: one date, or each month of a spread.
  - **The message:** "Google Ads brings this campaign's ad cost from <day>. Other costs (agency fee, design, video) go under their own category."
  - **Still allowed:** other categories, and note edits on old hand entries.
- **Campaigns tab** (only when Google reporting is on, or a campaign is linked):
  - **New columns:** Impr., Clicks, CTR, CPC, Google conv.;
  - **"Google: N linked"** under the campaign's name;
  - **the calendar button "Google Ads day by day":** the last 30 days (cost, impressions, clicks, CTR, CPC, Google conversions, ERP leads), its ad groups and its ads (status, approved / limited / disapproved).
  - **Spend, CPL and ROAS are unchanged.** Spend now includes the Google entries.
- **The Ads tab** (the client guide's dashboard):
  - **Filters:** platform (Meta greyed until feature 67); campaign; the page's period.
  - **9 cards:** Spend (before GST, + not linked), Impressions, Clicks, CTR, CPC, Leads, Cost per lead (Google's cost ÷ leads), Google conversions, ROAS (Pakka billed ÷ Google's cost).
  - **Charts:**
    - Google spend per day and ERP leads per day: two charts on the same days, never one chart with two axes;
    - spend by platform: Google blue, Meta orange.
  - **Linked campaigns table.**
  - **"Not linked":** Google campaigns that spent in the period with no link, with a "Link to…" picker.
  - **Reconciliation, one month:**
    - Google's cost (linked + not linked);
    - the locked entries' total;
    - **possible double entries** (hand "Ads Cost" on linked campaigns);
    - approved agency bills (marked when the agency runs a linked campaign);
    - Google's conversions next to ERP leads per campaign.
- **Edges:**
  - **Changing a linked campaign's platform** to anything but Google Ads / YouTube is refused.
  - **Deleting a campaign** with no spend clears its links.
  - **A new account number:** the old account's links and entries stay. They show under "Other account" and can still be unlinked.
- **Who:**
  - **See:** the Campaigns tick (view), and the Company Admin;
  - **Link / unlink:** Campaigns edit.
- **Every figure counts the Google entries** as before for hand spend:
  - the funnel's campaign spend, CPL and ROAS;
  - the budget and CPL bells;
  - an agency's figures;
  - **the Financial Summary's Marketing Expenses line**, so Total Expenses and Net Profit too (decision S).

## Files
| What | Where |
|---|---|
| Linking, the locked entries, the refusal | `services/ads/adsSpend.js` (new) |
| The Campaigns columns, the link list, the daily view, Not linked, the Ads tab, the reconciliation | `services/ads/adsReport.js` (new) |
| The pull writes the entries after the campaign level | `services/ads/googleAdsReporting.js` |
| The link on a Google campaign (`linkedCampaign`, `linkedAt`, `linkedByName`) | `models/AdObject.js` |
| The entry's `ads: { platform, account, extId, date }` (unique per company + campaign + day); no person needed | `models/MarketingExpense.js` |
| `/ads/overview`, `/ads/not-linked`, `/ads/reconciliation`, `/:id/google-campaigns`, `/:id/google-links` (POST, DELETE), `/:id/ads`; `/results` + `ads`; the refusal on Add spend; the platform guard; delete clears links | `routes/campaign.routes.js` |
| Locked entries refused; the refusal on add / change | `controllers/marketingExpenseController.js` |
| **Client:** the two tabs, the columns, the buttons, the Spend list badge | `pages/marketing/Campaigns.jsx` |
| The Ads tab; the link dialog; the daily view | `components/marketing/AdsTab.jsx`, `GoogleLinkDialog.jsx`, `CampaignAdsDialog.jsx` (new) |
| The badge, "Google Ads", no Edit / Delete | `pages/marketing/Expenses.jsx` |

**Backups before the change:** the scratchpad's `pre83/` (server) and `pre85/` (client).

## Tests
- **f66-google-use: 63 passed.**
  - **Setup:** made-up companies, all removed after; the Google figures seeded into the dev DB.
  - **The pull:** answered by sample replies (`fetchImpl`), so no call left the machine; the ERP's key as it was (none on dev) put back.
- **What it covers:**
  - **The link dialog:**
    - 3 campaigns, the removed one left out;
    - the suggestion from the ad ids;
    - the 30-day cost;
    - another company: not found.
  - **Linking:**
    - a Meta campaign refused;
    - Campaigns view → 403;
    - another company → 404;
    - unknown / bad numbers refused;
    - 4 entries for every stored day, with the ₹0 day skipped (Ads Cost, no person, "before GST", 12:00 India time);
    - linking again doubles nothing;
    - another campaign's link → 409 until "Move here", then the entries move;
    - Performance Max linked too.
  - **Locks and refusals:**
    - edit / delete of a Google entry refused;
    - hand Ads Cost on a covered day refused ("from 20 Nov 2026");
    - before the covered day allowed;
    - another category allowed;
    - an unlinked campaign allowed;
    - Add spend refused for one date and for a spread into a covered month;
    - a spread before it allowed;
    - a note edit on the old hand entry allowed;
    - Graphics → Ads Cost refused.
  - **Figures, each worked by hand:**
    - the Campaigns columns: ₹3,250.50, 3,500 impressions, 85 clicks, CTR 2.43%, CPC ₹38.24, 7 conversions;
    - the campaign's spend: 3,250.50 + 999 + 300 = 4,549.50, CPL 2,274.75;
    - the daily view: 30 days, d1 ₹1,000 + 2 leads, yesterday ₹1,250.50, the ad group and the disapproved ad;
    - Not linked: ₹400;
    - the Ads tab cards: CPL 1,625.25 (Google cost ÷ leads), ROAS 0, filters, a bad period → 400;
    - the reconciliation: Google 3,650.50 = 3,250.50 + 400, the locked entries matching, the ₹999 possible double with who typed it, the ₹5,000 agency bill marked, 7 conversions next to 2 leads, a bad month → 400.
  - **Spend everywhere:**
    - the agency's spend this month: 4,549.50;
    - the Financial Summary's Marketing line: 9,549.50.
  - **The pull:**
    - a changed day updated, a dropped day removed, outside the window kept;
    - nothing doubled; no entry for the unlinked campaign;
    - the link kept;
    - the budget bell ran;
    - the health row good;
    - a non-INR figure: linked, no entry.
  - **Edges:**
    - unlink: view-only 403, entries removed, back on Not linked, again → 404;
    - platform change refused;
    - deleting a campaign clears its link;
    - a new account number keeps the old entries ("Other account"), which can still be unlinked.
  - **Not covered by a test:** the health card's "spend not updated" failure. It can't be forced without changing the code; it was checked by reading the code.
- **Regression, all passed:**
  - f66-google-connect 51;
  - f47-campaigns 62, f47-control 48, f47-funnel 72;
  - f62-agencies 43, f62-bills 36;
  - f59-marketing-dashboard 30;
  - sec-mkt-fixes 32.
  - **f62-bills first failed 1 check: a test problem, not the app.**
    - The test asked the Financial Summary up to "now". A bill dated today 12:00 India time was left out when the suite ran before noon (11:24).
    - The page itself counts to the end of the day (`financeController`), so users are not affected.
    - The test now asks to the end of today, as the page does; 36 passed.
- **The frontend:** esbuild on the 5 files; the full production build is OK.

## At the deploy
- **Nothing to run.** The new indexes build at start.
- **Until a company links a Google campaign,** nothing changes in any figure.
