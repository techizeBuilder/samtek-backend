# Feature 67 slice 2: Meta ads in use (changes)
19 Dec 2026.
- **Logic note:** [66-67-batch-f-ads-api-logic.md](66-67-batch-f-ads-api-logic.md) (decision O: Meta by Google's rules). **Plan:** [67-meta-ads-slice2-plan.md](67-meta-ads-slice2-plan.md).
- **Test steps:** [67-meta-ads-slice2-test-roadmap.md](67-meta-ads-slice2-test-roadmap.md).
- **Built before the client gives access,** tested with sample figures. Nothing in Meta is ever changed. **No production step.**
- **With this, batch F (features 66 + 67) is complete.**

## What it does
- **Linking a Meta campaign to one of ours** (Campaigns → a campaign whose platform is **Meta** → the orange globe button "Meta campaigns"):
  - the same dialog as Google's: the ad account's campaigns with their last 30 days' cost, "suggested", "Linked to X / Move here", Unlink;
  - only our **Meta** campaigns can be linked to Meta (Google Ads / YouTube ones to Google, as before).
- **Meta's daily cost becomes the campaign's spend:**
  - locked "Ads Cost" entries, "Meta: <name> (before GST)", for every day the ERP holds;
  - each morning's 6:40 pull keeps them in step (a changed day rewritten, a dropped day removed);
  - unlinking deletes them;
  - an account in another currency gets figures but no entries.
- **A hand "Ads Cost"** on a day Meta covers is refused: "Meta brings this campaign's ad cost from …". Other categories are allowed.
- **Changing a campaign's platform** is refused while a platform that doesn't take the new one is linked ("This campaign has linked Meta campaigns: unlink them first …").
- **Campaigns tab:**
  - "Google: N linked" / "Meta: N linked" under the name;
  - the figures columns show when either platform is on; the last column is "Conv." (Google's conversions + Meta's leads);
  - the Spend list's badge says which platform.
- **Marketing Expenses:** "From Meta, before GST" / "Meta" on Meta's entries, locked like Google's.
- **The Ads tab:**
  - **Meta in the platform filter;** the words follow the filter ("Google's cost" / "Meta's cost" / "the platforms'"; "Google conversions" / "Meta leads" / "Platform conversions");
  - spend per day **stacked by platform** (Google blue, Meta orange) when both are shown;
  - the "off" and currency notices per platform;
  - the campaigns table's platform status;
  - **Not linked:** a Meta row links only to our Meta campaigns;
  - **the reconciliation:** a Google block and a Meta block (Meta's shown when it has cost or links).
- **The day-by-day view** says "Meta, day by day", "Meta leads", "Ad sets" for a Meta-linked campaign ("Ads, day by day" when both).
- **The three bells, in Meta's words:**
  - "Meta campaign out of step" (paused / deleted / archived in Meta while ours runs, or running while ours is paused / ended);
  - "Meta ad disapproved" / "Meta ad with issues";
  - "Meta delivery dropped".
  - The same thresholds as Google's (the lead rules card); "Pull now" checks statuses only.
- **The Marketing Dashboard:** "Yesterday (date) on Meta: ₹ · clicks · impressions · Meta leads · ERP leads" (an orange line under Google's), and Meta's open problems under "Needs attention".

## How (for the next developer)
- **`services/ads/adsSpend.js`:**
  - `PLATFORMS` (google / meta: label, linkable, settings);
  - `adsSettings`;
  - every function takes the platform: `syncSpend({ platform })`, `linkAds`, `unlinkAds`;
  - `linkGoogle` / `unlinkGoogle` kept as wrappers;
  - `linkedPlatforms` + `platformChangeRefusal`;
  - `coveredFrom` / the refusal over every platform.
- **`services/ads/adsAlerts.js`:** `isOn` / `stateWord` / the bad approvals per platform; titles `${label} …` (Google's word for word); `openProblems(…, platform)`.
- **`services/ads/adsReport.js`:**
  - `adsCampaignsFor(platform)` (`googleCampaignsFor` kept);
  - `adsByCampaign` → `onBy`, `linkedBy`;
  - `adsOverview` → `platformsOn`, `platform`, daily `google` / `meta`;
  - `reconciliation` → `google`, `meta`, `all`, each campaign's `platforms`.
- **`services/ads/metaAdsReporting.js`:** the pull calls `syncSpend` + `runAdsAlerts` (platform meta); failures go on the health card.
- **`routes/campaign.routes.js`:** `GET /:id/ad-campaigns?platform=`, `POST /:id/ad-links`, `DELETE /:id/ad-links/:platform/:extId` (the `/google-…` routes kept); the platform-change guard.
- **`services/marketing/dashboard.js`:** `adsYesterday(platform)` → `googleYesterday`, `metaYesterday`.
- **Client:**
  - `components/marketing/GoogleLinkDialog.jsx` (a `platform` prop), `AdsTab.jsx`, `CampaignAdsDialog.jsx`;
  - `pages/marketing/Campaigns.jsx`, `Expenses.jsx`, `Dashboard.jsx`.

- **Backups:** scratchpad `pre143/`, `pre143fe/`. Patches `kit/p143a.cjs`–`p143f.cjs`.

## Tests
- **f67-meta-use: 33 passed:**
  - **linking:** the dialog's list, refused onto a Google Ads campaign, 8 entries with Meta's note, move, a USD account with no entries;
  - **the refusal and the guard;**
  - **Google beside Meta:** the same route; each campaign's own platform and cost;
  - **the sync:** a changed day rewritten, a dropped day removed, Google's untouched;
  - **the Meta pull:** it rewrote the entry and rang "Meta campaign out of step";
  - **the alerts in Meta's words**, including CAMPAIGN_PAUSED;
  - **the Ads tab** (platform=meta, both) and **the reconciliation**'s Meta block;
  - **the dashboard's** Meta line and attention;
  - **unlink**, after which the platform may change.
- **Regression (Google unchanged):** f66-google-use 63, f66-alerts 36, f66-google-connect 51, f67-meta-connect 53, f59-marketing-dashboard 30, f47-control 48, all passed.
- **Client:** esbuild on each file; the full `vite build` OK.
