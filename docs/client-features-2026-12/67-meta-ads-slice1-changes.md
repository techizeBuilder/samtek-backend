# Feature 67 slice 1: Meta ads reporting, the connection and the daily pull (changes)
19 Dec 2026.
- **Logic note:** [66-67-batch-f-ads-api-logic.md](66-67-batch-f-ads-api-logic.md) (decisions N, O). **Plan:** [67-meta-ads-slice1-plan.md](67-meta-ads-slice1-plan.md).
- **Test steps:** [67-meta-ads-slice1-test-roadmap.md](67-meta-ads-slice1-test-roadmap.md).
- **Built before the client gives access,** tested with sample replies. Nothing in Meta is ever changed. **No production step.**
- **Meta's API:** v27.0, the latest (4 Nov 2026), checked on Meta's pages today; one setting (`API_VERSION` in `services/ads/metaAdsClient.js`).

## What it does
- **Company Settings → Integrations → "Meta ads reporting"** (the Company Admin):
  - **the fields:** the ad account id ("act_…" or the number) and the company's own **System User token** (decision N);
  - **the token:**
    - kept locked on the server;
    - never shown again, nor sent to the page;
    - a blank box keeps it; "Remove" takes it away;
  - **On / Off, Save, Test connection, Pull now** (at most once every 10 minutes);
  - **the last pull, and yesterday's** spend (before GST), clicks and Meta's leads;
  - **a short note on what the client does in Meta:** a System User with the ad account (view performance), its token with ads_read and no expiry.
- **Test connection answers in plain words:**
  - connected (the account's name, currency, time zone);
  - another currency or a payment due: connected, with a warning;
  - disabled / closed account: not connected;
  - token refused (expired / wrong);
  - no access to the account or no ads_read;
  - no such account;
  - Meta's limit;
  - Meta not reachable.
- **The 6:40 pull** (after Google's 6:30), yesterday + the 7 days before (the last 90 days the first time):
  - **daily figures** per campaign, ad set and ad: spend, impressions, clicks, and **Meta's leads** (Meta's "lead" count, else its lead-form count);
  - **each one's status:** Meta's status + its effective status; an ad that is **disapproved** or **with issues** is marked (for slice 2's alerts);
  - a day Meta no longer returns is removed, as with Google;
  - stored in the same tables as Google's (platform "meta"), kept 25 months.
- **Every run is on the integration health card** as "Meta ads reporting" (a report: no leads column). A failure (e.g. the token expired) shows there with the reason, and feature 50's bells follow.
- **Not yet (slice 2):** linking Meta campaigns to ours, the spend entries, Meta in the Ads tab and the reconciliation, the dashboard line, the alerts.

## Files
| What | Where |
|---|---|
| Meta's API: pages, plain-words errors, the token only in the header | `services/ads/metaAdsClient.js` (new) |
| Settings, Test connection, the pull, Pull now, the 6:40 run | `services/ads/metaAdsReporting.js` (new) |
| The settings' place | `models/ApiSettings.js` (`metaAdsReporting`) |
| The health channel | `services/integrations/integrationHealth.js`; `models/IntegrationHealth.js`, `IntegrationLog.js` (channel list) |
| `GET` / `PUT /api/ads-reporting/meta`, `POST /meta/test`, `/meta/pull` (the Company Admin) | `routes/adsReporting.routes.js` |
| The 6:40 job (lock `adsPullMeta`) | `index.js` |
| **Client:** the card; the tab | `components/settings/MetaAdsReporting.jsx` (new), `components/settings/IntegrationsSettings.jsx` |

- **Backups:** scratchpad `pre141/` (`svc-integrationHealth.js` = the service; `IntegrationHealth.js` = the model), `pre141fe/`. Patches `kit/p141a.cjs`, `p141b.cjs`.

## Tests
- **f67-meta-connect: 53 passed:**
  - **the settings:** sealed, never in an answer (nor in the Integrations page's settings), a blank keeps, Remove, "act_" stripped, the refusals, the Company Admin only, each company its own;
  - **Test connection:** connected, currency, payment due, disabled, and the 7 kinds of error;
  - **the pull:**
    - 90 days;
    - 4 insights calls (a 2nd page) + 3 status lists;
    - the token never in an address (Meta's next-page link has it removed);
    - the figures and Meta's leads;
    - ad sets and ads;
    - statuses and approvals;
    - the card's yesterday;
    - the health row and the card's line;
  - **the next pulls:** 8 days; a dropped day removed; a token failure stops at once and keeps the figures, with the health row's reason; Meta down;
  - **runMetaPulls:** only switched-on companies, one failing doesn't stop the next; **Pull now** once per 10 minutes;
  - **another account:** forgotten.
- **Regression:** f66-google-connect 51, f66-google-use 63, f66-alerts 36, f50-health 45, all passed.
- **Client:** esbuild on each file; the full `vite build` OK.
