# Feature 67: Meta ads results (Facebook / Instagram), slice 1: the connection and the daily pull (plan)

## Context
- **The last marketing piece** (the user, 19 Dec: "next feature", after 66 slice 3).
- **Decided 15 Dec** (`server/docs/client-features-2026-12/66-67-batch-f-ads-api-logic.md`, "Feature 67"):
  - **N:** each company's own **System User token + ad account id**, kept encrypted (Meta has no read-only service account like Google's);
  - **O:** the rest by Google's rules C–M: the 6:40 daily pull of yesterday + the 7 days before (90 days the first time); campaign / ad set / ad; linking; spend as locked entries; reconciliation; alerts; 25 months kept; read only.
- **Checked on Meta's pages today:** the latest Graph / Marketing API is **v27.0** (4 Nov 2026); v25.0 works until 23 Feb 2027.
- **The plan below is slice 1 of two** (my recommendation: the logic note said "1 slice", but the use / alerts part needs Google's code made two-platform, so a separate step is safer):
  - **Slice 1 (this plan):** the Company Admin's Meta card, Test connection, the 6:40 pull into the same `AdDailyMetric` / `AdObject` tables (platform `meta`), and the health line.
  - **Slice 2 (its own plan after this):** linking Meta campaigns to our "Meta" campaigns, the spend entries, Meta in the Ads tab, the reconciliation and the dashboard line, and the three alerts. It reuses 66's services, made to take the platform (`services/ads/adsSpend.js`, `adsReport.js`, `adsAlerts.js` say `'google'` today).
- **Built and tested with sample replies before the client gives access,** as Google was. Nothing in Meta is ever changed.

## Server
### New `services/ads/metaAdsClient.js` (like `googleAdsClient.js`)
- **`API_VERSION = 'v27.0'`:** one setting; moving on is a yearly task (decision M).
- **`graphGet(path, params, token, { fetchImpl })`:**
  - GET `https://graph.facebook.com/v27.0/…` with the token as a Bearer header, never in the address, so it's never logged;
  - follows `paging.next` up to 50 pages;
  - 60-second timeout.
- **`explain(status, body)` → `MetaAdsError(code, plain message)`:**
  - **token** (190, or 102 / 463 / 467): "Meta refused the token: it's expired, wrong or was removed. Make a new System User token";
  - **permission** (10, 200–299, or the "does not have permission" texts): "The System User has no access to this ad account, or the token lacks ads_read";
  - **notFound** (100 naming the account / object): "No ad account with this id";
  - **limit** (4, 17, 32, 613, 80000–80014): "Meta's limit was reached: tried again at the next pull";
  - **meta:** "Meta said: …" (transient 1 / 2 included);
  - **unreachable:** a timeout or network failure.
- **`fetchImpl`** can be passed in, so the tests answer with sample replies.

### New `services/ads/metaAdsReporting.js` (like `googleAdsReporting.js`)
#### Settings
- **Where:** `ApiSettings.metaAdsReporting` (`models/ApiSettings.js`):
  - `enabled`, `adAccountId` (digits; "act_" removed when typed), `tokenEnc` (sealed with `utils/secretBox.js`), `tokenSavedAt`;
  - what Test connection learns: `accountName`, `currency`, `timeZone`, `accountStatus`;
  - the last test, the last pull, `backfilledAt`, `pullNowAt`.
- **`settingsView`:** never returns the token, only `tokenSaved: true` and when it was saved; plus yesterday's spend / clicks.
- **`saveSettings`:**
  - a blank token keeps the saved one; `removeToken: true` removes it;
  - switching it on needs both an id and a token;
  - another account id forgets what was learned and reads 90 days back (as Google).

#### Test connection
- **The call:** `GET /act_{id}?fields=name,currency,timezone_name,account_status`.
- **The answers in plain words:**
  - "Connected: <name>" (a warning when the currency isn't INR);
  - account status: disabled (2), unsettled payment (3), closed (101) → not ok, with the reason;
  - otherwise the `explain` messages.

#### The pull (`pullCompany`, `pullNow` once per 10 minutes, `runMetaPulls`)
- **Figures,** per level:
  - **The call:** `GET /act_{id}/insights?level=campaign|adset|ad&time_increment=1&time_range={since,until}&fields=…,spend,impressions,clicks,actions&limit=500`;
  - **stored as:** `cost` = spend, `conversions` = **Meta's leads** (the `lead` action, else `onsite_conversion.lead_grouped`), `date` = `date_start`;
  - **levels:** `adGroup` = ad set (the same columns as Google).
  - The window's rows that are no longer returned are removed, as Google.
- **Statuses:**
  - **the calls:** `GET /act_{id}/campaigns|adsets|ads?fields=id,name,status,effective_status,…&limit=500`;
  - **stored in AdObject:** `status` = Meta's status (ACTIVE / PAUSED / ARCHIVED / DELETED), `servingStatus` = `effective_status`, `channelType` = the campaign's objective;
  - **for ads:** `approval` = DISAPPROVED or WITH_ISSUES when that's the effective status (slice 2's alerts read it).
- **Every run** goes on the integration health card (feature 50).
  - New channel `metaAdsReporting`, "Meta ads reporting", kind `report`.
  - Added in `services/integrations/integrationHealth.js` (LABEL, the list, the report kind) and in the channel enums of `models/IntegrationHealth.js` / `IntegrationLog.js`.
- **The cron job:** 6:40 India time in `index.js`, lock `adsPullMeta`, next to 6:30 Google.

### Routes (`routes/adsReporting.routes.js`)
- `GET` / `PUT /meta`, `POST /meta/test`, `POST /meta/pull`: the Company Admin only (as `/google`).

## Client
- **New `components/settings/MetaAdsReporting.jsx`** (like `GoogleAdsReporting.jsx`), in `components/settings/IntegrationsSettings.jsx` next to the Google card:
  - **the fields:** ad account id, System User token (a password box: "saved on <date>", Replace / Remove), On / Off;
  - **the buttons:** Save, Test connection, Pull now;
  - **the last pull** and yesterday's spend;
  - **a short "What the client does in Meta" note:** in Business Settings, a System User gets the ad account (view), and its token is made with `ads_read` and no expiry.

## Docs
- `67-meta-ads-slice1-plan.md` (a copy), `-changes.md`, `-test-roadmap.md`; the logic note; README row 67; daily report; memory.

## Verification
- **`f67-meta-connect` (a server suite, dev, made-up companies; sample replies, so no call leaves the machine):**
  - **settings:**
    - the token is sealed and never returned;
    - a blank token keeps it; Remove removes it;
    - "act_123" is saved as 123;
    - on without an id or a token is refused;
    - another id forgets what was learned;
    - only the Company Admin (others 403);
  - **Test connection:** connected (name / currency / time zone saved), non-INR warning, disabled account, token expired (190), no permission (200), not found (100), limit (17), unreachable;
  - **the pull:**
    - 90 days the first time, 8 days after;
    - three levels stored with platform `meta`;
    - leads from `lead` / `onsite_conversion.lead_grouped`;
    - paging followed;
    - a row no longer returned removed;
    - statuses with effective status and approval;
    - the health row good / failed;
    - the token not in any address;
  - **`runMetaPulls`:** only enabled companies; one failing doesn't stop the next; "Pull now" once per 10 minutes.
- **Regression:** f66-google-connect 51, f66-google-use 63, f66-alerts 36 (the shared tables), f50-health 45 (the new channel).
- **Client:** esbuild, the full `vite build`.
- **Browser (dev test-1, the Company Admin):** the Meta card. Save an id + a made-up token, then Test connection: Meta refuses the made-up token, so the "token" message shows, which proves the real call and the error wording. The health card shows the line after a Pull now. Then switch it off.
