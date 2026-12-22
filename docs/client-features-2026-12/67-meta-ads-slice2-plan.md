# Feature 67 slice 2: Meta ads in use: linking, spend, Ads tab, reconciliation, dashboard, alerts (plan)

## Context
- **The last marketing piece** (the user, 19 Dec: "back to marketing work").
- **Slice 1 (built and pushed 19 Dec):** Meta's figures and statuses come in each morning (`AdDailyMetric` / `AdObject`, platform `meta`), but nothing uses them yet.
- **Decision O (15 Dec):** the rest is Google's rules C–M with Meta's names.
  - **Linking:** a Meta campaign → one of our campaigns whose platform is **"Meta"**; several may share one of ours.
  - **Spend:** Meta's daily cost (before GST) as **locked "Ads Cost" entries**, rewritten by each pull; unlinking deletes them; a hand "Ads Cost" on the days Meta covers is refused.
  - **Pages:** the Ads tab with Meta, the reconciliation per platform, the dashboard line.
  - **The three bells.**
  - **Meta's "conversions" are Meta's lead count** (slice 1).
- **Today Google's slice 2 / 3 code says "google" throughout:**
  - `services/ads/adsSpend.js` (linking, entries, the refusal);
  - parts of `services/ads/adsReport.js` (the link dialog's list, the "on" flag, the reconciliation's labels);
  - `services/ads/adsAlerts.js` (Google's status words);
  - the dashboard's Google line;
  - the client's dialog, labels and badges.
- **The approach:** make those take a **platform**. Google keeps working exactly as today; its tests are the check.

## Server
### `services/ads/adsSpend.js`: platform-aware
- **`PLATFORMS`:**
  - `google`: label "Google Ads"; linkable `['Google Ads', 'YouTube']`; settings `googleAdsReporting.customerId`; ids are digits;
  - `meta`: label "Meta"; linkable `['Meta']`; settings `metaAdsReporting.adAccountId`; ids are digits.
- **`adsSettings(C, platform)` → `{ enabled, account, currency, accountName }`.** `googleSettings` stays.
- **The functions get a platform:**
  - **`syncSpend(C, { platform = 'google', … })`:** the note is "Meta: <name> (before GST)";
  - **`linkAds(C, user, campaignId, platform, extIds, { move })`:** "Only a Meta campaign can be linked to Meta (this one is …)";
  - **`unlinkAds(C, campaignId, platform, extId)`.**
  - `linkGoogle` / `unlinkGoogle` stay as thin wrappers.
- **`linksOf(C, campaignId)`:** every platform. **`linkedPlatforms(C, campaignId)`** replaces `hasLinks` in the platform-change guard: changing the platform is refused when a linked platform doesn't allow the new one.
- **`coveredFrom`:** across the campaign's links of any platform.
- **`refuseHandAdsCost`'s message names the platform(s):** "Meta brings this campaign's ad cost from …".

### `services/ads/metaAdsReporting.js` (slice 1's pull)
- **After the figures:** `syncSpend({ platform: 'meta', account, from, to })`.
- **After the statuses:** `runAdsAlerts({ platform: 'meta', … })` ("Pull now" = statuses only).
- **Never silent:** as Google's, a failure here shows on the health card ("Meta figures saved; campaign spend not updated / alerts not checked: …").

### `services/ads/adsAlerts.js`: platform-aware
- **`isOn(platform, o)`:**
  - Google as today;
  - Meta: status ACTIVE, and the effective status not PAUSED / CAMPAIGN_PAUSED / DELETED / ARCHIVED.
- **The words:** Meta's are paused / deleted / archived.
- **Bad approvals:**
  - Google: DISAPPROVED / APPROVED_LIMITED ("limited");
  - Meta: DISAPPROVED / WITH_ISSUES ("has issues").
- **Titles carry the label:** "Meta campaign out of step", "Meta ad disapproved", "Meta ad with issues", "Meta delivery dropped". Google's stay word for word.
- **`openProblems(C, platform, account, day)`.**
- **The same thresholds:** the lead rules card's `adsDropPct` / `adsDropMinImpressions`, one setting for both.

### `services/ads/adsReport.js`
- **`adsCampaignsFor(C, campaignId, platform)`** (the link dialog's list, Google's code with the platform). `googleCampaignsFor` stays as a wrapper.
- **`adsByCampaign`:**
  - `on` = Google or Meta switched on;
  - each campaign gets `linkedBy: { google, meta }`;
  - the columns' "conversions" are the sum of both platforms (Google's conversions + Meta's leads), as today's Google-only figure.
- **`adsOverview`:** `platforms: { google: { on, currency }, meta: { on, currency } }`, beside today's `on` / `currency` (Google's, kept for older pages).
- **`reconciliation`:** each platform its own block: `google: { total, linked, notLinked }` (as today) and `meta: { … }`, from the links and Not linked rows of that platform. The locked entries' total is compared with both together.
- **`campaignDaily`:** each linked platform campaign carries its `platform` ("Ad groups" are Meta's ad sets).

### Routes (`routes/campaign.routes.js`)
- **New, platform in the address:**
  - `GET /:id/ad-campaigns?platform=google|meta`;
  - `POST /:id/ad-links { platform, extIds, move }`;
  - `DELETE /:id/ad-links/:platform/:extId`.
- **The `/google-…` routes stay** (the same functions), so nothing breaks during a deploy.
- **The platform-change guard** uses `linkedPlatforms`.

### `services/marketing/dashboard.js`
- **`metaYesterday`,** next to `googleYesterday` (the same rule): the line for the Campaigns people when Meta reporting is on and has pulled.
- **Meta's open problems** go into "Needs attention".

## Client
- **`components/marketing/GoogleLinkDialog.jsx`** → a `platform` prop:
  - the title, "Google campaigns" / "Meta campaigns", the new routes, the wording;
  - the file keeps its name and default (google), so its import doesn't change.
- **`pages/marketing/Campaigns.jsx`:**
  - a **Meta** campaign gets the link button when Meta reporting is on or it has links ("Meta campaigns (link Meta ads)");
  - "Google: N linked" / "Meta: N linked";
  - the columns show when either is on; the column ⓘ says "the platform's";
  - the Spend list's badge by platform ("Meta, before GST").
- **`components/marketing/AdsTab.jsx`:**
  - Meta in the platform filter (no longer greyed);
  - the "off" / currency notices per platform;
  - labels by the filter:
    - Google only: "Google's cost …", as today;
    - Meta only: "Meta's cost", "Meta leads";
    - both: "Ad cost", "Platform conversions";
  - "Spend per day" coloured by platform (Google blue, Meta orange, the existing colours);
  - the campaigns table's "Platform status" column;
  - **Not linked:** a Meta row's "Link to…" lists only Meta campaigns;
  - **the reconciliation:** a block per platform.
- **`components/marketing/CampaignAdsDialog.jsx`:** the platform on each linked campaign; "Ad groups / ad sets".
- **`pages/marketing/Expenses.jsx`:** the badge and "added by" by platform ("From Meta, before GST", "Meta").
- **`pages/marketing/Dashboard.jsx`:** the "Yesterday on Meta: ₹ · clicks · impressions · Meta leads · ERP leads" line under Google's.

## Docs
- `67-meta-ads-slice2-plan.md` (a copy), `-changes.md`, `-test-roadmap.md`; README row 67; logic note; daily report; memory.

## Verification
- **`f67-meta-use` (a server suite, dev, made-up company, Meta's figures seeded + the pull on sample replies):**
  - **linking:**
    - a Meta campaign to our "Meta" campaign builds an entry per day with cost;
    - a Google Ads campaign of ours refused;
    - move, and unlink (entries gone);
  - **spend:**
    - the pull rewrites the window (changed, removed);
    - a non-INR account makes none;
  - **the refusal:** a hand Ads Cost on a Meta-covered day ("Meta brings …"); other categories allowed;
  - **the platform-change guard;**
  - **the Ads tab:** `platform=meta` (cards, platforms, Not linked); **the reconciliation:** the Meta block;
  - **the alerts:**
    - out of step (Meta PAUSED vs ours Live);
    - an ad DISAPPROVED / WITH_ISSUES;
    - a drop;
    - the titles carry "Meta";
  - **the dashboard:** `metaYesterday` and Meta's attention lines;
  - **Google untouched:** a Google link next to a Meta one, each counted under its own platform.
- **Regression:** f66-google-use 63, f66-alerts 36, f66-google-connect 51, f67-meta-connect 53, f59-marketing-dashboard 30, f47-control 48.
- **Client:** esbuild on each file, the full `vite build`.
- **Browser (dev test-1, sample Meta data by a seed script, undone the same day, like slice 3's):**
  - the link dialog on a Meta campaign;
  - Campaigns columns;
  - the Ads tab with Meta;
  - the reconciliation;
  - Expenses badge;
  - the bells;
  - the dashboard line.
