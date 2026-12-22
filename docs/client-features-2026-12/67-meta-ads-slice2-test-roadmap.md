# Feature 67 slice 2: browser test steps
- **Reload the app first. On dev test-1.** The Company Admin: rahulpramanik007007@gmail.com; a Marketing Head of test-1.
- **Sample data first** (Claude runs it when you're ready):
  - **what it adds:** a made-up Meta ad account 9990003333; two "ZZ F67S2" Meta campaigns of ours; Meta campaigns "Sample FB Leads" (linked), "Sample Retargeting" (not linked), "Sample Reels" (linked, paused in Meta); two problem ads; 8 days of figures;
  - **run:** `node --import file:///<kit>/run-hook.mjs <kit>/_f67s2-seed.mjs go` from `server/`;
  - **then `… undo` the same day:** Meta reporting is switched on for the test, so the 6:40 job would otherwise try the made-up account.

| # | Who | Do | You should see |
|---|---|---|---|
| 1 | Marketing Head | The bell | "Meta campaign out of step" (Sample Reels paused in Meta while ZZ F67S2 Insta Reels runs), "Meta ad disapproved", "Meta ad with issues", "Meta delivery dropped" (Sample FB Leads: 800 impressions, 20% of the 4,000 a day) |
| 2 | Marketing Head | Campaigns → ZZ F67S2 FB Leads | "Meta: 1 linked"; Spend includes Meta's cost; the orange globe button "Meta campaigns" |
| 3 | Marketing Head | The orange globe button | The Meta campaigns of the account with their last 30 days' cost; Sample FB Leads "Linked here"; Sample Retargeting with **Link** |
| 4 | Marketing Head | Link Sample Retargeting here | "8 days of Meta cost now count as this campaign's spend"; "Meta: 2 linked" |
| 5 | Marketing Head | The Spend list (receipt button) | Entries badged "Meta, before GST", added by "Meta" |
| 6 | Marketing Head | Add spend → Ads Cost, yesterday | Refused: "Meta brings this campaign's ad cost from …" |
| 7 | Marketing Head | Campaigns → **Ads** tab, platform **Meta** | Cards in Meta's words ("Meta leads"), spend per day in orange, Meta status rows |
| 8 | Marketing Head | Platform **Google + Meta** | Spend per day stacked by platform; "Platform conversions" |
| 9 | Marketing Head | Reconciliation (this month) | A **Meta** block (Meta's cost, linked, not linked) beside Google's |
| 10 | Marketing Head | Marketing Expenses | Meta's entries: "From Meta, before GST", no Edit / Delete |
| 11 | Marketing Head | Marketing Dashboard | The orange line "Yesterday (…) on Meta: ₹710 · 28 clicks · 2,400 impressions · 3 Meta leads · 0 ERP leads"; under "Needs attention", Meta's problems |
| 12 | Marketing Head | The calendar button on ZZ F67S2 FB Leads | "Meta, day by day", "Meta leads", "Ad sets" |
| 13 | Marketing Head | Unlink Sample Retargeting (globe button) | Its entries gone; back under "Not linked" on the Ads tab |
| 14 | — | Claude runs `undo` | All sample data, entries and bells gone; Meta settings back as before |

## Log
- 19 Dec: built. f67-meta-use 33; regression f66-google-use 63, f66-alerts 36, f66-google-connect 51, f67-meta-connect 53, f59-marketing-dashboard 30, f47-control 48; full build OK. Browser test next (sample data: kit/_f67s2-seed.mjs).
