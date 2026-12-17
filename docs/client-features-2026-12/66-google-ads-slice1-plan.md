# Feature 66 slice 1: Google Ads reporting, the connection (plan)

## Context
- **Batch F logic note:** `docs/client-features-2026-12/66-67-batch-f-ads-api-logic.md`. **Decided 15 Dec (the user): A–O as recommended.**
- **Why now:** the user asked to build the ads API work before the client gives access. The settings are filled in when access comes.
- **Slice 1 = the connection:**
  - the ERP's Google key (Super Admin);
  - each company's account number (Company Admin), with Test connection;
  - the daily pull and its storage;
  - the health line.
- **Not in slice 1:**
  - **Slice 2:** linking to our campaigns, spend into the figures, the Campaigns page figures, reconciliation.
  - **Slice 3:** alerts and the dashboard line.
- **Google today (checked 15 Dec on Google's pages):**
  - **Credentials:** developer tokens were retired 9 Sep 2026 (a token in a request is ignored); access is a level on the Google Cloud project that owns the credentials.
  - **Access levels:** Test (test accounts only), Explorer (real accounts, 2,880 operations a day).
  - **API version:** v26 is the latest (until about Nov 2027).
  - **Read only:** nothing in Google is ever changed.

## How it works
1. **The ERP's key (Super Admin → Settings → a new "Ads reporting" tab):**
   - Paste or upload the service account's key file (JSON). It is checked (`type: service_account`, `client_email`, `private_key`, `token_uri`) and stored **encrypted** (AES-256-GCM, its own collection, never sent back).
   - The page shows only "saved", the service account's email, the project id and who saved it when. Remove button.
   - Short steps on the page: make a Cloud project, turn on the Google Ads API, apply for Explorer, make a service account, download its key.
2. **Each company (Company Admin → Company Settings → Integrations → a new "Google Ads reporting" tab):**
   - **On / Off;** the 10-digit **account number** (dashes allowed when typed, saved as digits); the **manager account number** (optional, when reached through an agency's / manager account).
   - **The email to add:** "Ask your Google Ads admin to add this email as a Read-only user: <service account email>". If the ERP's key isn't saved yet, the tab says "Not set up for the ERP yet (Super Admin)".
   - **Test connection** answers in plain words:
     - connected: the account's name, currency, time zone, and "test account" when it is one;
     - our email not added yet (or not through that manager account);
     - no account with that number;
     - this is a manager account (give the advertiser account's number);
     - the ERP's project not approved for real accounts yet (Explorer pending);
     - the ERP's key refused;
     - Google not reachable.
     - A currency other than INR is shown as a warning.
   - **Pull now:** runs the pull at once (at most every 10 minutes per company), for testing and after the first connection.
   - **Last pull:** when; the days covered; campaigns / ad groups / ads seen; yesterday's cost.
3. **The daily pull, 6:30 India time** (`guarded('adsPullGoogle', …)`, the cron lock), for every company with reporting on:
   - **Days:** yesterday plus the 7 days before it. **The first time** (no `backfilledAt`): the last 90 days.
   - **Reports (searchStream, v26),** each with `segments.date BETWEEN …`:
     - **campaign** level: id, name, status, serving status, channel type;
     - **ad group** level: ids, name, status;
     - **ad** level: ids, name, type, status, approval and review status.
     - Each with cost (micros → ₹), impressions, clicks, conversions, conversion value.
   - **Plus three status lists without dates** (campaigns / ad groups / ads not removed), so a paused campaign with no spend is still known.
   - **Operations:** about 7 per company per day.
   - **Saving:**
     - a daily row per object per day (upsert);
     - rows in the window that Google no longer returns are removed (a correction to zero), only for a level whose report succeeded;
     - the latest name / status per object.
   - **Never in the way:** one company's failure doesn't stop the others.
   - **Every run is recorded** through feature 50's `recordRun` (channel `googleAdsReporting`, saved 0, so it is never "quiet"). Failures follow the same "not working / working again" bells to the Company Admin, the Sales Head and the Marketing Head.
4. **Performance Max:** it has no ad groups, so its figures exist at the campaign level only. The campaign level is the truth for spend.

## Data
- **`AdDailyMetric`** (new):
  - fields: company, platform `google`, account, level (`campaign` / `adGroup` / `ad`), extId, campaignExtId, adGroupExtId, date `YYYY-MM-DD`, cost, impressions, clicks, conversions, conversionValue, currency, pulledAt, expireAt (date + 25 months, TTL; decision K);
  - unique `{company, platform, account, level, extId, date}`; index `{company, platform, level, date}`.
- **`AdObject`** (new):
  - fields: company, platform, account, level, extId, campaignExtId, adGroupExtId, name, status, servingStatus, channelType, adType, approval, reviewStatus, lastSeenAt;
  - unique `{company, platform, account, level, extId}`.
- **`AdsPlatformKey`** (new, one document per platform): platform, keyEnc, clientEmail, projectId, savedAt, savedByName.
- **`ApiSettings.googleAdsReporting`:** enabled, customerId, managerId, accountName, currency, timeZone, testAccount, lastTestAt, lastTestOk, lastPullAt, lastPullFrom, lastPullTo, lastPullCounts, backfilledAt, pullNowAt.
  - Kept **out of the lead-source `CHANNELS` list**: own service and routes, so the lead-source save / populate code is untouched.

## Files
| File | Change |
|---|---|
| `server/utils/secretBox.js` (new) | `seal` / `open`: AES-256-GCM, key from `INTEGRATION_SECRET` (else `JWT_SECRET`); a value that can't be opened → "paste the key again" |
| `server/models/AdsPlatformKey.js`, `AdDailyMetric.js`, `AdObject.js` (new); `server/models/ApiSettings.js` | as above |
| `server/services/ads/googleAdsClient.js` (new) | `API_VERSION = 'v26'`; the access token (service-account JWT signed with `jsonwebtoken` RS256 → `token_uri`, scope `adwords`, cached until 5 minutes before expiry); `searchStream(customerId, query, { managerId })` (POST `googleads.googleapis.com/v26/customers/{id}/googleAds:searchStream`, `login-customer-id` when a manager is set, 30 s timeout); `explain(err)` → the plain messages above. **`fetchImpl` can be passed** (the tests' sample replies) |
| `server/services/ads/googleAdsReporting.js` (new) | platform key: `savePlatformKey`, `platformKeyView`, `removePlatformKey`; company: `settingsView`, `saveSettings`, `testConnection`, `pullCompany(C, { from, to })`, `pullNow`, `runGooglePulls()` (the job); GAQL queries; parsing (micros, int64 strings); saving; `recordRun` |
| `server/routes/adsReporting.routes.js` (new), `server/index.js` | `/api/ads-reporting`: Super Admin `GET / PUT / DELETE /platform/google`; Company Admin `GET / PUT /google`, `POST /google/test`, `POST /google/pull`. The cron at `30 6 * * *` |
| `server/services/integrations/integrationHealth.js` | label `googleAdsReporting` → "Google Ads reporting"; listed when on; `kind: 'report'` on its row |
| `client/src/components/settings/AdsPlatformKey.jsx` (new), `client/src/pages/admin/AdminSettings.jsx` | Super Admin tab "Ads reporting" |
| `client/src/components/settings/GoogleAdsReporting.jsx` (new), `client/src/components/settings/IntegrationsSettings.jsx` | the Company Admin's tab |
| `client/src/components/settings/IntegrationHealthCard.jsx` | a report row shows "–" for leads |

**Reused:**
- `recordRun` / `healthView` (`services/integrations/integrationHealth.js`);
- `integrationsOf` (`services/integrations/companyIntegrations.js`);
- `guarded` + `withCronLock` (`index.js`);
- the masked-secret and tab patterns of `IntegrationsSettings.jsx`;
- `jsonwebtoken` (already a dependency).

## Verification
- **New suite `f66-google-connect`.** Made-up companies; Google answered by **sample replies** shaped as the documented REST replies, through `fetchImpl`. No call to Google.
  - **The key:**
    - a wrong file is refused (not JSON / not a service account / no private key);
    - saved encrypted (the stored text has no `PRIVATE KEY`);
    - opens back the same;
    - the routes never return it;
    - Super Admin only.
  - **Company settings:**
    - Company Admin only, own company;
    - the account number cleaned (`123-456-7890`) or refused (9 digits);
    - the manager number optional;
    - switching on without a number is refused;
    - the email to add is shown.
  - **Test connection:** each sample error → its plain message (permission denied, not found, manager account, project not approved, key refused, timeout); success saves the name, currency, time zone and test flag; a currency other than INR is flagged.
  - **The pull:**
    - the token is asked once and cached;
    - the three reports plus three status lists;
    - micros → ₹, strings → numbers;
    - rows saved per object per day;
    - a second pull doesn't double;
    - a row Google drops in the window is removed;
    - a failed level leaves its rows alone;
    - first pull 90 days, then 8;
    - `lastPull…` saved;
    - `recordRun` makes the health row (failure → "not working" after 2 runs, then "working again").
  - **The job:** two companies, one failing, the other still pulled.
  - **Pull now:** a second one within 10 minutes is refused.
  - **Health card:** the row is listed when on, with `kind: 'report'`.
- **Regression:** f50-health, f50-retry, the integrations suites (feature 37's settings move / sec suites that touch `/integrations`), sec-mkt-fixes.
- **Checks:** syntax checks; the full production build of the frontend.
- **Browser steps** (`66-google-ads-slice1-test-roadmap.md`):
  - **The screens:** the Super Admin tab, the Company Admin tab, Test connection with no key ("not set up"), the health card.
  - **With Google, when the user makes the Cloud project:** paste the real key, then a **Google Ads test account** → "connected (test account)"; Pull now → zero figures, no errors.
  - **The client's account,** when they add the email.

## Docs and deploy
- The plan copied to `docs/client-features-2026-12/66-google-ads-slice1-plan.md`. Then the changes doc, the README row, the daily report and memory.
- **At the deploy:** nothing to run. Until the Super Admin pastes a key and a company switches it on, nothing is called.
- **Optional:** `INTEGRATION_SECRET` in the server's `.env`, so the encryption key doesn't change if `JWT_SECRET` is ever changed. That is for the user / senior; nothing is added to `.env` by me.
