# Feature 66 slice 3: browser test steps
- **Reload the app first. On dev test-1.** The Company Admin: rahulpramanik007007@gmail.com; a Marketing Head of test-1.
- **Sample data first** (Claude runs it when you're ready; made-up account 9990002222, two "ZZ F66S3" campaigns):
  `node --import file:///<kit>/run-hook.mjs <kit>/_f66s3-seed.mjs go` from `server/`. It also rings the sample bells.
  - **Run `… undo` the same day:** reporting is switched on for the dashboard line, so the 6:30 job would otherwise try the made-up account.

| # | Who | Do | You should see |
|---|---|---|---|
| 1 | Company Admin | Lead rules card → Campaign bells | Two new fields: "Google Ads delivery dropped below (%)…" (50) and "…averaging at least (impressions a day)" (100). Change to 60 / 150 → Save → reload: kept. Put back 50 / 100 |
| 2 | Company Admin | Type 95 in the first → Save | Refused: "Google Ads delivery dropped: below 10–90%…" |
| 3 | Marketing Head | The bell | 4 bells: "Google Ads campaign out of step" ×2 (Sample Search paused in Google while ZZ F66S3 Live runs; Sample Display still running while ZZ F66S3 Paused is paused), "Google Ads ad disapproved" (Sample ad), "Google Ads delivery dropped" (Sample PMax: 100 impressions, 20% of the 500 a day) |
| 4 | Marketing Head | Marketing Dashboard | Under the tiles: "Yesterday (<date>) on Google Ads: ₹500 · 12 clicks · 310 impressions · 0 leads" with ⓘ and **Open Ads** |
| 5 | Marketing Head | "Needs attention" | The 2 out-of-step lines, "1 ad in ZZ F66S3 Live is disapproved by Google", "Sample PMax … delivery dropped on <date>" |
| 6 | Marketing Head | Click **Open Ads** | Campaigns opens on the **Ads** tab |
| 7 | Company Admin | Marketing Dashboard (if the Company Admin opens it) | The same line |
| 8 | — | Claude runs `undo` | The line and the Google lines gone; the sample bells removed |

## Log
- 19 Dec: built. f66-alerts 36, full build OK. Regression: f66-google-connect 51, f66-google-use 63, f59-marketing-dashboard 30, f47-control 48, f50-health 45, all passed. Browser test next (sample data: kit/_f66s3-seed.mjs).
