# Feature 66 slice 3: Google Ads alerts + the Marketing Dashboard line (plan)

## Context
- **Marketing resumes (the user, 19 Dec: "complete the marketing work").** What's left of batch F is 66 slice 3 (this plan), then feature 67 (Meta, its own plans).
- **Decided 15 Dec:** `server/docs/client-features-2026-12/66-67-batch-f-ads-api-logic.md`.
  - **Decision I:** three bells, to the campaign's owner and the Marketing Head, once per campaign per change / day:
    - **status out of step** between Google and the ERP;
    - **an ad disapproved / limited**;
    - **delivery dropped:** yesterday's impressions under 50% of the 7-day average, only campaigns averaging at least 100 a day.
    - The thresholds sit on the lead rules card. Pull failures are already feature 50's.
  - **Decision J:** who sees it = the Campaigns people.
  - **Proposal 5:** a Marketing Dashboard line, "Yesterday on Google Ads: ₹ … · clicks … · leads …".
- **Slices 1–2 (15–16 Dec) are built:**
  - the 6:30 pull saves `AdDailyMetric` (daily figures) and `AdObject` (status / approval);
  - linking (`AdObject.linkedCampaign`);
  - the campaign bells in `services/campaigns/alerts.js` (`bellTo`, `marketingHeads`, `ownerIds`).
- **Built and tested with sample data, before the client gives access.** Nothing in Google is ever changed.

## Server
### New `services/ads/adsAlerts.js`: `runAdsAlerts(C, { account, day, now, send, out })`
- **Called by `pullCompany`** (`services/ads/googleAdsReporting.js`):
  - after the status objects are saved, so a new flag `statusSaved` is needed for the campaign and ad levels;
  - **only for the current account**;
  - `day` = the window's last day (yesterday).
- **A failure here never stops the pull.** It's logged and recorded on the health card as "Google figures saved; alerts not checked: …", like slice 2's spend step.
- **Scope:** only Google campaigns **linked** to one of ours, and the ads under them.
- **Who gets a bell:** `bellTo([...marketingHeads(C), ...ownerIds(campaign)], …)` (type marketing, `data.campaignId`).

#### 1. Status out of step
- **The ERP's state** is `statusOf(campaign)` from `routes/campaign.routes.js`: Live / Paused / Ended / Planned.
- **Google's state:** "on" = `status === 'ENABLED'` and the serving status isn't ENDED / SUSPENDED.
- **Out of step:**
  - **ERP Live and Google not on:** "<Google campaign> is <paused / removed / ended> in Google Ads while <our campaign> runs in the ERP";
  - **ERP Paused or Ended and Google on:** "…is still running in Google Ads (spending) while <our campaign> is <paused / ended> in the ERP".
  - A Planned campaign is never out of step.
- **Once per change:** the state pair is kept on the AdObject (`alerts.stepKey`, e.g. `Live|PAUSED`). The bell rings when the pair is out of step and differs from the kept one; back in step clears it.

#### 2. An ad disapproved / limited
- **Which ads:** ad-level AdObjects under the linked campaigns, with `approval` DISAPPROVED or APPROVED_LIMITED and a status that isn't REMOVED.
- **The message:** "An ad in <campaign> was disapproved / is limited by Google (<ad name or id>)".
- **Once per change:** `alerts.approvalBelled` keeps the approval that rang. It's cleared when the ad is approved, so a later disapproval rings again.

#### 3. Delivery dropped
- **The rule:** a linked Google campaign that's on in Google, with impressions on `day` under `adsDropPct`% of the average of the 7 days before. Only when that average is ≥ `adsDropMinImpressions`.
  - The figures come from `AdDailyMetric`, campaign level, current account; a missing day counts as 0.
- **The message:** "<campaign>: 120 impressions on 18 Dec, 25% of the 480 a day of the week before".
- **Once per campaign per day:** `alerts.dropDay` on the AdObject.
- **Only on the 6:30 run:** "Pull now" passes `alertsOnlyStatus` so the drop isn't checked on a part-day. Statuses are checked on both.

#### Storage and settings
- **Storage:** `models/AdObject.js` gets `alerts: { stepKey, approvalBelled, dropDay }`.
  - The pull's `$set` never touches it (it sets named fields only, already true for `linkedCampaign`).
- **The thresholds (the lead rules card):**
  - `models/AdminSettings.js` `leadDiscipline.adsDropPct` (50) + `adsDropMinImpressions` (100);
  - the `DEFAULT_DISCIPLINE` defaults in `services/leads/leadDiscipline.js`;
  - checked in `controllers/leadController.js`'s save: 10–90% and 1–100,000, the same pattern as `cplJumpPct`.

### The Marketing Dashboard line (`services/marketing/dashboard.js`)
- **Who:** `parts.campaigns` (decision J), only when the company's Google reporting is on and a pull has run.
- **The figures:** `googleYesterday: { day, cost, clicks, impressions, leads, currency }`.
  - Cost, clicks and impressions: `AdDailyMetric`, campaign level, current account, the last pulled day.
  - Leads: ERP leads created that India day on the linked campaigns.
- **The attention list also gets the open Google problems** (**my addition, not in decision I:** drop it if you'd rather keep only the bells), so they don't vanish after the bell:
  - linked campaigns out of step now;
  - ads disapproved / limited now;
  - a drop on that day.
  - Each line links to Campaigns.

## Client
- **`components/leads/leadDiscipline.jsx`:** under "Campaign bells", two fields:
  - "Google Ads delivery dropped below (%) of the week before";
  - "…only campaigns averaging at least (impressions a day)".
- **`pages/marketing/Dashboard.jsx`:** a line under the tiles, "Yesterday (18 Dec) on Google Ads: ₹2,340 · 410 clicks · 18,200 impressions · 6 leads", with an ⓘ (EN / Hinglish, the page's way) and a link to Campaigns → Ads. A non-INR account shows its currency code.

## Docs
- `66-google-ads-slice3-plan.md` (a copy), `-changes.md`, `-test-roadmap.md`;
- the logic note's slices list marked;
- README row 66 status; daily report; memory.

## Verification
- **`f66-alerts` (a server suite, dev, run from the scratchpad kit; made-up company):** AdObjects / AdDailyMetrics written directly, `runAdsAlerts` called with `send: false` and `out` read.
  - **Status:**
    - Live + PAUSED rings once (a second run doesn't);
    - back in step clears; out again rings;
    - Paused ERP + ENABLED rings;
    - Planned never;
    - an unlinked campaign never.
  - **Approval:**
    - DISAPPROVED rings once;
    - APPROVED_LIMITED after it rings again;
    - APPROVED clears;
    - a REMOVED ad never;
    - an ad under an unlinked campaign never.
  - **Drop (hand-worked):**
    - average 480, yesterday 120 → rings (25% < 50%);
    - yesterday 300 (62%) → no;
    - average 80 → no (under 100);
    - once per day;
    - a paused Google campaign → no;
    - the thresholds from the settings (60% makes 300 ring);
    - `alertsOnlyStatus` skips the drop.
  - **Who:** the owner + the Marketing Head (the Company Admin when there's no Marketing Head).
  - **Through the pull** (`pullCompany` with sample replies, `fetchImpl`, as f66-google-connect): the alerts run after the statuses, and a throw inside them shows on the health record without losing the figures.
  - **Settings:** PUT the lead rules with the two fields (saved; out of range → 400).
  - **Dashboard:** `googleYesterday` figures and leads; a Marketing Employee without the Campaigns tick doesn't get them; the attention lines.
- **Regression:** f66-google-connect 51, f66-google-use 63, f59-marketing-dashboard 30, f47-control 48 (campaign bells), f50-health 42.
- **Client:** esbuild on each file, the full `vite build`.
- **Browser (dev):** the lead rules card fields; the dashboard line + attention lines from sample data (a small script writes sample rows for test-1 and removes them after).
