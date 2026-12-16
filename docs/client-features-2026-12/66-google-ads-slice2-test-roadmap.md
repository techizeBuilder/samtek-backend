# Feature 66 slice 2: Google Ads linked to campaigns, browser test steps
- **Reload the app before you start.**
- **Part A runs now on dev,** with sample Google figures seeded on test-1:
  - **Account:** a made-up account `9990001111`.
  - **Reporting stays OFF,** so the 6:30 job never calls Google.
  - **Seeded:** 3 Google campaigns ("Atta Chakki Search", "PMax All Products", "Brand Search", paused), 1 ad group, 2 ads (one disapproved), and 40 days of figures to yesterday.
  - **The commands** (from `server/`, kit = the scratchpad kit):
    - see first: `node --import file:///<kit>/run-hook.mjs <kit>/_f66s2-seed.mjs`
    - seed: `… _f66s2-seed.mjs go`
    - remove after: `… _f66s2-seed.mjs undo`. It removes the figures, the objects, the Google spend entries of that account, and puts test-1's Google settings back.
- **Part B needs the client's real account.**

## Part A: dev, with the seeded figures
| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | Marketing Head (or the Company Admin), test-1 | Campaigns → **New campaign**: platform Google Ads, source any, ad ids `880001`, budget 5,000 | Saved. The table has the new columns **Impr., Clicks, CTR, CPC, Google conv.** (ⓘ on Impr.) |
| 2 | Same | The campaign's **globe** button ("Google campaigns") | The 3 Google campaigns with status and last-30-days cost. **"Atta Chakki Search" is marked "suggested".** "Brand Search" is paused |
| 3 | Same | **Link** "Atta Chakki Search" | "Linked: N days of Google cost …". Under the campaign's name: "Google: 1 linked". Its Spend goes up |
| 4 | Same | The **receipt** button (Spend list) | Daily "Ads Cost" rows with the **"Google Ads, before GST"** badge, added by "Google Ads" |
| 5 | Same | Marketing Expenses | The same rows: the badge, "Google Ads", **no Edit / Delete** |
| 6 | Same | Marketing Expenses → Add: Ads Cost, yesterday, on this campaign | Refused: "Google Ads brings this campaign's ad cost from …" |
| 7 | Same | The same with category Graphics Cost | Saved |
| 8 | Same | Campaigns → **Add spend** on the campaign, Ads Cost, yesterday | Refused (same message) |
| 9 | Same | The **calendar** button ("Google Ads day by day") | 30 days with cost / clicks / CTR / CPC / conversions / ERP leads. **Ad groups (1)**; **Ads (2)**, one "Disapproved" |
| 10 | Same | Make a second campaign (platform YouTube). On its globe button, "Atta Chakki Search" shows "Linked to …". Press **Move here** and confirm | Moved. The first campaign's Google spend is gone; the second has it |
| 11 | Same | Move it back. Then on the first campaign, link **"PMax All Products"** too | "Google: 2 linked" |
| 12 | Same | The **Ads** tab | 9 cards (Spend with "+ ₹… not linked", Impressions, Clicks, CTR, CPC, Leads, Cost per lead, Google conversions, ROAS), each ⓘ. **Two charts** (spend per day; leads per day) and **spend by platform** (Google only). The **Linked campaigns** table |
| 13 | Same | Platform and campaign filters; then the page's period (Last month) | The figures follow. Meta is greyed "comes with the Meta connection" |
| 14 | Same | **Not linked** | "Brand Search" with its cost (if it spent in the period). "Link to…" → pick the YouTube campaign → **Link**: it leaves the list |
| 15 | Same | **Reconciliation**, this month | Google's cost = linked + not linked; the locked entries match; any hand "Ads Cost" on linked campaigns listed as possible doubles |
| 16 | Same | Campaigns → edit the first campaign, platform **Meta** | Refused: "unlink them first" |
| 17 | Same | Globe button → **Unlink** "PMax All Products" | Confirm message; its spend entries removed; it shows on **Not linked** again |
| 18 | The Company Admin | Dashboard / Financial Summary, this month | Marketing Expenses includes the Google entries (decision S) |
| 19 | A Marketing Employee with Campaigns **view** only | Campaigns: globe button and calendar button | The lists open; **no Link / Unlink / Move** buttons |
| 20 | – | Run the seed's **undo** | The figures and entries are gone; test-1's Google settings are as before |

## Part B: the client's real account (after slice 1's Part C)
| # | Who | Do | You should see |
|---|---|---|---|
| 1 | Marketing Head | After the first real pull: link each Google campaign to ours (globe button, or Ads → Not linked) | Spend per campaign = Google Ads' cost before GST, day by day |
| 2 | Same | The next morning after 6:30 | Yesterday's entries are there; a changed day is updated |
| 3 | Same + Accounts | Reconciliation for a whole month against Google's invoice | Google's cost × 1.18 ≈ the invoice. No double hand "Ads Cost". Accounts doesn't also book the invoice as an expense |

## Log
- 16 Dec: built; suite f66-google-use 63 passed; regression passed (see the changes doc).
