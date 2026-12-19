# Feature 66 slice 3: Google Ads alerts and the Marketing Dashboard line (changes)
19 Dec 2026.
- **Logic note:** [66-67-batch-f-ads-api-logic.md](66-67-batch-f-ads-api-logic.md) (decisions I, J; proposal 5). **Plan:** [66-google-ads-slice3-plan.md](66-google-ads-slice3-plan.md).
- **Test steps:** [66-google-ads-slice3-test-roadmap.md](66-google-ads-slice3-test-roadmap.md).
- **Built before the client gives access,** tested with sample figures. Nothing in Google is ever changed. **No production step.**

## What it does
- **Three bells after each morning pull,** for Google campaigns **linked** to one of ours (and their ads):
  1. **Out of step:**
     - our campaign is Live while Google's is paused / removed / ended: "Sample Search is paused in Google Ads while ZZ Live runs in the ERP";
     - or ours is Paused / Ended while Google's still runs: "…is still running in Google Ads (spending) while … is paused in the ERP".
     - A Planned campaign is never out of step.
  2. **An ad disapproved or limited** by Google: "An ad in ZZ Live was disapproved by Google (Sample ad, Google campaign …)".
  3. **Delivery dropped:** yesterday's impressions under 50% of the 7 days before's average, only for campaigns averaging at least 100 a day, and only while Google's campaign is running: "…: 100 impressions on 18 Dec, 20% of the 500 a day of the week before".
- **Once per change:**
  - out of step rings again only after it was back in step;
  - an ad rings again only after it was approved, or when it moves between limited and disapproved;
  - the drop rings once per campaign per day.
- **"Pull now"** (a part of the day) checks statuses and ads, not the drop.
- **Who:** the Marketing Head(s) (the Company Admins when there is none) and the campaign's owner (else its creator, feature 53's rule).
- **The thresholds:** the Company Admin's lead rules card, under Campaign bells:
  - "Google Ads delivery dropped below (%) of the week before" (10–90, default 50);
  - "…only campaigns averaging at least (impressions a day)" (1–100,000, default 100).
- **If the checks fail,** the figures are still saved. The health card shows the run as failed: "Google figures saved; alerts not checked: …".
- **The Marketing Dashboard:**
  - **a line under the tiles:** "Yesterday (18 Dec) on Google Ads: ₹2,340 · 410 clicks · 18,200 impressions · 6 leads", with an ⓘ and "Open Ads" (Campaigns opens on its Ads tab).
    - The figures are the account's for the last pulled day; the leads are the ERP leads that day on the linked campaigns.
    - Shown to the Campaigns people (decision J) when Google reporting is on and has pulled.
  - **"Needs attention"** lists the Google problems still open (out of step, ads disapproved / limited, yesterday's drop), so they don't disappear after the bell.

## Files
| What | Where |
|---|---|
| The checks, the open problems | `services/ads/adsAlerts.js` (new: `runAdsAlerts`, `openProblems`, `stepProblem`, `googleOn`) |
| Run after the statuses; "Pull now" skips the drop | `services/ads/googleAdsReporting.js` (`pullCompany` `onlyStatusAlerts`, `pullNow`) |
| What already rang | `models/AdObject.js` (`alerts.stepKey`, `approvalBelled`, `dropDay`) |
| The thresholds | `models/AdminSettings.js`, `services/leads/leadDiscipline.js` (defaults), `controllers/leadController.js` (the save's check) |
| The dashboard line + attention | `services/marketing/dashboard.js` (`googleYesterday`) |
| **Client** | `components/leads/leadDiscipline.jsx` (two fields), `pages/marketing/Dashboard.jsx` (the line), `pages/marketing/Campaigns.jsx` (`?tab=ads`) |

- **Backups:** scratchpad `pre140/`, `pre140fe/`. Patches `kit/p140a.cjs`, `p140b.cjs`.

## Tests
- **f66-alerts: 36 passed:**
  - the rules;
  - the first check (who, which messages, what never rings);
  - once per change / day (back in step, removed, limited, approved, disapproved again);
  - the thresholds (out of range refused, 70% saved and read back, used by the check);
  - "Pull now" skips the drop;
  - no Marketing Head → the Company Admin; another account → nothing;
  - **through the pull** (sample replies): out of step and the disapproved ad rang as real bells, and the link and the marks were kept;
  - **the dashboard** (hand-worked: 430 impressions, ₹2,001, 40 clicks, 2 leads; the attention lines; nothing for someone without the Campaigns tick; the Company Admin gets it).
- **Not covered by a test:** the alerts throwing inside a pull (it can't be caused from outside). By reading: the same try / catch as slice 2's spend step.
- **Regression:** f66-google-connect 51, f66-google-use 63, f59-marketing-dashboard 30, f47-control 48, f50-health 45, all passed.
- **Client:** esbuild on each file; the full `vite build` OK.
