# A campaign's lead sources: browser test steps
- **Reload the app first. On dev test-1, as the Company Admin.**
- **Done inside the marketing walkthrough's Part 3** (3.2 and 3.8), plus these checks.

| # | Do | You should see |
|---|---|---|
| 1 | Campaigns → New campaign → "Its leads come with source(s)" | A ticking list: IndiaMart · about 12,500 leads, Website · 480, YouTube · 263 … and the company's own sources with "no leads in 12 months"; the note under it |
| 2 | Platform IndiaMART; tick **IndiaMart** and **Indiamart Direct Enquiries** | Both ticked and moved to the top; "No lead has come with "Indiamart Direct Enquiries" in the last 12 months…" (it has none) |
| 3 | Tick **Facebook Ads** too (if listed; else type it in "Add a source not in the list") | ""Facebook Ads" usually comes from Meta campaigns: is this the right source?" Untick it |
| 4 | Add a source not in the list: "Landing Page 2" → Add | Ticked, with the "No lead has come with…" line. Untick it |
| 5 | Save (start 2026-04-01) | The campaign line: source "IndiaMart", "Indiamart Direct Enquiries" |
| 6 | Edit it → the list | The two ticked; save → its edit history has no "Sources" line (nothing changed) |
| 7 | A second campaign, platform IndiaMART, source IndiaMart, from 2026-10-01, no ad ids | Saved, then the amber "Saved, but: … also takes source "IndiaMart" over the same dates…". Delete it (no spend) |

## Log
- 21 Dec: built. campaign-sources 20 passed. Regression: f47-campaigns 62, f47-control 48, f58-quality-bell 23, f66-google-use 63, f67-meta-use 33, f53-audit 20 (after the F2 fix below); full `vite build` OK.
- **f53-audit first failed 2** on a lead edit with "+91 91234-56780": this morning's F2 Edit rule checked for 10 digits **before** the feature 51 cleaning. Fixed in `updateLead` (clean, then check; noted in the F2 changes); f53-audit 20, f2-nonumber 51 passed.
