# Ads reporting cards: no "undefined" counts, no counts on a failed pull, no "Yesterday ₹0" before a pull (fix, 19 Dec 2026)
- **Found in the marketing browser walkthrough, steps 1.19–1.26** (the Meta card, screenshots); the Google card has the same code.
- **What showed:**
  1. "Seen: undefined campaigns · undefined ad sets · undefined ads" before any pull;
  2. a failed Pull now still said "20 Sept – 18 Dec: 0 campaigns, 0 ad sets, 0 ads (0 daily rows)" under the red message;
  3. "Yesterday: ₹0 spent · 0 clicks · 0 Meta leads" before anything was pulled.
- **Cause:** the saved settings hold an empty count record before the first pull, and the page read it as counts; "yesterday" was worked out as soon as an account was saved; the result box showed counts for any pull.
- **Fixed:**
  - the server sends the counts and "yesterday" only once a pull has worked (`pulled` in `settingsView`), so the card shows "–" until then;
  - both cards show the counts only for a pull that worked.
- **Files:** server `services/ads/googleAdsReporting.js`, `services/ads/metaAdsReporting.js`; client `components/settings/GoogleAdsReporting.jsx`, `MetaAdsReporting.jsx`. Backups: scratchpad `pre145/`, `pre145fe/`.
- **Checked:** f66-google-connect 51, f67-meta-connect 53 (both read the counts and "yesterday" after a good pull); esbuild on both cards.
- **Browser check:** the Meta card before any pull: "Seen: –", "Yesterday: –"; Pull now with a made-up token: only the red reason, no "0 campaigns" line.
