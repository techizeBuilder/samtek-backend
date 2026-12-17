# Feature 66 slice 1: Google Ads reporting, the connection (changes)
15 Dec 2026. Logic note: [66-67-batch-f-ads-api-logic.md](66-67-batch-f-ads-api-logic.md) (decisions A–O as recommended, the user). Plan: [66-google-ads-slice1-plan.md](66-google-ads-slice1-plan.md). **Built before the client gives access:** the settings are filled in when it comes. **Read only:** nothing in Google Ads is ever changed.

## What it does
- **The ERP's Google key (Super Admin → Settings → "Ads reporting"):**
  - **Upload or paste** the service account's key file (JSON). It is checked: a service account, with an email and a private key, and Google's token address.
  - **Stored encrypted** (AES-256-GCM, its own collection). It is never sent to a page again; the page shows the service account's email, the project and who saved it when.
  - **Remove** stops every company's pulls.
  - **The steps to get the key are on the page.** Developer tokens are not needed: Google retired them on 9 Sep 2026.
- **Each company (Company Admin → Company Settings → Integrations → "Google Ads reporting"):**
  - **On / Off;** the 10-digit account number (dashes allowed, saved as digits); the manager account number, optional, for an agency's / manager account.
  - **The email to add:** "Ask your Google Ads admin to add this email as a Read-only user", with a copy button. Before the Super Admin saves a key, the tab says it isn't set up for the ERP yet.
  - **Test connection** answers in plain words:
    - connected (name, currency, time zone, test account);
    - our email not added yet;
    - no account with that number;
    - a manager account (give the advertiser's number);
    - the ERP's project not approved for real accounts yet (Explorer pending);
    - account not active;
    - Google's daily limit;
    - the ERP's key refused;
    - Google not reachable.
    - A currency other than INR is a warning.
  - **Pull now:** at most once every 10 minutes.
  - **What the last pull did:** when, the days, campaigns / ad groups / ads seen, yesterday's spend (before GST) and clicks.
  - **A new account number** clears what was learned about the old one, and the new account is read 90 days back.
- **The daily pull, 6:30 India time** (the cron lock), for every company switched on:
  - **Days:** yesterday plus the 7 days before it; **90 days the first time.**
  - **Three reports** (campaign, ad group, ad; Google Ads API **v26**, `searchStream`): cost (micros → ₹), impressions, clicks, conversions, conversion value per day. Ads also carry their approval (approved / limited / disapproved).
  - **Three status lists** (everything not removed), so a paused campaign with no spend is still known.
  - **About 7 requests per company per day.**
  - **Saving:**
    - one row per object per day, rewritten, never doubled;
    - a day Google no longer returns (corrected to zero) is removed;
    - a report that fails leaves its rows as they were;
    - an ad is keyed "ad group~ad".
  - **Kept 25 months,** then removed by themselves.
  - **One company failing never stops the others.** After "our email not added" / "not found" / "key refused", the company's other reports aren't tried that morning.
  - **Performance Max** has figures at the campaign level only. The campaign level is the truth for spend (slice 2).
- **The Integration health card** gets a "Google Ads reporting" row (feature 50): failed once, "Not working" after the setting's number of failures in a row (bells to the Company Admin, the Sales Head and the Marketing Head), "working again".
  - It never shows "quiet", and its leads columns show "–": a figures pull brings no leads.

## Files
| What | Where |
|---|---|
| The box for secrets (AES-256-GCM; key from `INTEGRATION_SECRET`, else `JWT_SECRET`) | `utils/secretBox.js` (new) |
| The ERP's key; the daily figures; the objects | `models/AdsPlatformKey.js`, `models/AdDailyMetric.js`, `models/AdObject.js` (new) |
| The company's settings (`googleAdsReporting`, outside the lead-source list) | `models/ApiSettings.js` |
| Sign-in (service-account JWT, cached token), `searchStream`, the plain-word errors | `services/ads/googleAdsClient.js` (new) |
| Key, settings, Test connection, the pull, Pull now, the job | `services/ads/googleAdsReporting.js` (new) |
| `/api/ads-reporting`; the 6:30 job | `routes/adsReporting.routes.js` (new), `index.js` |
| The health row (label, listed when on, `kind: 'report'`); the log / health accept the channel | `services/integrations/integrationHealth.js`, `models/IntegrationLog.js`, `models/IntegrationHealth.js` |
| **Client:** the Super Admin's tab; the Company Admin's tab; the health card's "–" | `components/settings/AdsPlatformKey.jsx`, `GoogleAdsReporting.jsx` (new), `pages/admin/AdminSettings.jsx`, `components/settings/IntegrationsSettings.jsx`, `IntegrationHealthCard.jsx` |

**Backups before the change:** the scratchpad's `pre80/`, `pre82/` (server) and `pre81/` (client) folders.

## Tests
- **f66-google-connect: 51 passed.** Made-up companies, all removed. **Google was answered by sample replies** shaped as the documented REST replies (passed in as `fetchImpl`), so no call left the machine. A throwaway RSA key signed the sign-in. The ERP's key as it was (none on dev) was put back.
  - **The key:**
    - refused when not JSON / not a service account / no private key / a token address not Google's;
    - stored sealed (no key text in the database) and opens back the same;
    - the Super Admin's view never shows it;
    - the Company Admin and the Marketing Head are refused.
  - **Settings:**
    - shows the email to add;
    - 9 digits, "on" without a number, and the manager number equal to the account's are refused;
    - saved as digits;
    - a Marketing Head is refused;
    - another company sees its own;
    - with no number, Test and Pull now are refused before any call.
  - **Test connection:** connected (test account); kept on the settings; the token sent, with no manager header and no developer token; USD warned; a manager account; not added, not found, not approved, not active, the daily limit, no answer, the key refused (each with its message); the failure kept.
  - **First pull:**
    - 16 Sep – 14 Dec; 3 reports + 3 status lists with one sign-in;
    - micros → ₹1,500; Performance Max ₹250.50;
    - ad group and ad rows; 5 objects (a paused campaign, an ad's "approved limited");
    - kept to 14 Jan 2029;
    - the last pull's counts; yesterday ₹1,750.50 / 62 clicks.
  - **Next pulls:**
    - 7–14 Dec, the sign-in reused;
    - a dropped day removed, nothing doubled;
    - a failing report leaves its rows;
    - health: failed → "Not working" → "working again", never quiet.
  - **Pull now / the job:**
    - again within 10 minutes is refused;
    - two companies, one "not added": the other is still pulled;
    - the failing one stops after 1 call;
    - the manager account goes in `login-customer-id`;
    - a new account number clears what was learned;
    - no ERP key → "not set up" on the health card.
- **Regression:** f50-health 45, f50-retry 35, settingsmove 47, f52-sourcelock 22, sec-superadmin-fixes 8, sec-mkt-fixes 32.
- **The frontend:** the full production build is OK.
- **One bug found and fixed while testing:** the health log / health row didn't accept the new channel, so its runs weren't recorded. Both now take it (not the failed-leads list, which stays lead sources only).
- **At the deploy:** nothing to run. Until the Super Admin saves a key and a company switches it on, nothing is called. **Optional:** `INTEGRATION_SECRET` in the server's `.env` keeps the key readable if `JWT_SECRET` is ever changed (else the key is pasted again). That is for the user / senior.
