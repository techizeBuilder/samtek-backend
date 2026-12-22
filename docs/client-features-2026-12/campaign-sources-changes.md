# A campaign's lead sources: several, picked from a list (changes)
21 Dec 2026. From the marketing walkthrough, Part 3.
- **Logic note:** [campaign-sources-logic-2026-12-21.md](campaign-sources-logic-2026-12-21.md) (A–G decided 21 Dec). **Plan:** [campaign-sources-plan.md](campaign-sources-plan.md).
- **Test steps:** [campaign-sources-test-roadmap.md](campaign-sources-test-roadmap.md).
- **No production step:** a campaign saved before keeps its one source and is read as a list of one; its next save writes the list.

## What changed, in plain words
- **A campaign takes one or more lead sources.** A lead belongs to it when its source is **any** of them, within the dates (and an ad id, if the campaign has ad ids). Everything else about the rule is as before.
  - For example, an IndiaMART campaign with "IndiaMart" + "Indiamart Direct Enquiries", or a Meta campaign with "Facebook Ads" + "Instagram".
- **Picking them** (New / Edit campaign → "Its leads come with source(s)"):
  - a list of the sources leads really came with in the **last 12 months, each with its count** ("IndiaMart · 12,537 leads"), plus the company's own source list ("no leads in 12 months"). The ticked ones show first.
  - **"Add a source not in the list"**, for a landing page that isn't live yet. It says "No lead has come with "…" in the last 12 months: check it's exactly what the website / platform sends."
  - **The note:** "Several sources = one effort on this platform. For another platform, make its own campaign."
  - **A wrong platform warns** (saving is still allowed):
    - "Facebook Ads usually comes from Meta campaigns: is this the right source?";
    - the known ones: IndiaMART (any "indiamart" source), Meta (Facebook Ads, Facebook, Instagram), Google Ads / YouTube (Google Ads, YouTube);
    - TradeIndia, Event and Other accept anything, and website / landing page names never warn.
  - At least one source is needed; at most 10.
- **After saving,** when another campaign takes a same source over overlapping dates (neither with ad ids), an amber message says "Saved, but: <name> also takes source "…" over the same dates, so those leads would go to No campaign: give one an end date or ad ids."
- **The campaign line** shows all its sources; **the CSV** has a "Sources" column; **the edit history** says "Sources: IndiaMart → IndiaMart, Indiamart Direct Enquiries".
- **"Link past leads"** and the **low-quality bell** (feature 58) use all of a campaign's sources.
- **Money is unchanged:** spend belongs to the campaign; nothing is split by source.

## Files
| Part | Files |
|---|---|
| Server | **new** `services/campaigns/sources.js` (`cleanSources`, `sourcesOf`, `sourceKeysOf`, `MAX_SOURCES`; pure); `models/Campaign.js` (`match.sources`; `match.source` no longer required); `services/campaigns/match.js` (`fits`, `linkPastLeads`); `services/campaigns/editHistory.js` ("Sources:" line); `services/campaigns/qualityBell.js`; `routes/campaign.routes.js` (`readCampaign`, `overlapWarnings` on create / update, the old single source dropped on save, `GET /sources` with `sourceCounts`) |
| Client | `pages/marketing/Campaigns.jsx` (`SourcePicker`, the platform warning, the save's warning toast, the campaign line, the CSV) |

- **Backups:** scratchpad `pre160/`. Patches `kit/p160.cjs`–`p162.cjs`.

## Tests
- **campaign-sources: 20 passed:**
  - the pure parts (cleaning, an old single source as a list of one, `fits` with two sources);
  - saving (a list of one per spelling with no old field; none / 11 refused; an older client's single source taken);
  - a new lead of either source links automatically; Link past leads takes both sources and not a third;
  - an old-style campaign in the database still links;
  - the overlap warning (given; not with ad ids, not with another source, not when the dates don't meet);
  - the edit history; an old campaign's first save writes the list;
  - `GET /sources` counts (last 12 months, spellings merged, the company's list with 0, an older lead not counted).
- **Regression:** f47-campaigns 62, f47-control 48, f58-quality-bell 23, f66-google-use 63, f67-meta-use 33, f53-audit 20 passed; full build OK.
