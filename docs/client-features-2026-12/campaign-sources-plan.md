# Campaign sources: several per campaign, picked from a list (plan)

## Context
- **The problem:** in the marketing walkthrough (Part 3, 21 Dec) the user found that a campaign gets its leads by **one hand-typed source** (`match.source`).
  - **A typo** silently gives a campaign 0 leads.
  - **Website forms set their own source names in the website's code**, so Marketing must know them exactly.
  - **One effort can bring several sources** (Meta: "Facebook Ads" + "Instagram"; IndiaMART: "IndiaMART" + "Indiamart Direct Enquiries"). The second source's leads fall into "No campaign".
- **Logic note:** `docs/client-features-2026-12/campaign-sources-logic-2026-12-21.md`, decided 21 Dec:
  - **A:** several sources per campaign;
  - **B:** pick from a list with lead counts, plus type a new one with a warning;
  - **C:** old single source read as a list of one, no script;
  - **D:** counts = leads made in the last 12 months;
  - **E:** two campaigns sharing a source and dates (neither with ad ids) → warn, still save;
  - **F:** build now, then the walkthrough resumes at 3.1;
  - **G:** a note + a warning when a known source of another platform is picked, still saveable.
- **Money is unchanged:** spend belongs to the campaign; nothing is split by source.

## Backend (`Samtek-Backend/Samtek-Backend/server`)
1. **`models/Campaign.js`:** `match.sources: [String]` (new). `match.source` stays in the schema but isn't required (old documents keep it); new saves write `sources` only.
2. **`services/campaigns/match.js`:**
   - new exported `sourcesOf(campaign)`: `match.sources` when it has any, else `[match.source]`; trimmed, no empties, de-duplicated by `sourceKey` (from `services/salesFunnel/clean.js`).
   - `fits()`: the lead's `sourceKey` is in that set. The dates / ad ids rule is unchanged.
   - `linkPastLeads()`: the raw sources whose key is in the set (one `Lead.distinct` as now, filtered against the set).
   - the 60-second campaign cache selects `match` already, so it needs no change.
3. **`routes/campaign.routes.js`:**
   - **`readCampaign`** reads `match.sources` (an array). It also takes the old `match.source` string, so older tests / clients still work. Rules:
     - trimmed, 80 letters each, at most 10, de-duplicated by key;
     - none → 400 "Pick at least one lead source for this campaign.";
     - saves `match: { sources, adIds }`, and an update `$unset`s the old `match.source`.
   - **POST / PUT:** after the save, `overlapWarnings(companyId, campaign)` finds the company's **other** campaigns that:
     - share a source key,
     - have overlapping dates (a missing end date = open),
     - and where **neither** has ad ids.
     - It returns `warnings: ["<name> also takes source \"X\" over the same dates, so those leads would go to No campaign: give one an end date or ad ids."]`. The save itself is never refused.
   - **`GET /sources`:**
     - keeps `sources` (names);
     - adds `sourceCounts: [{ name, leads }]`: leads made in the last 12 months grouped by source and merged by `sourceKey` (the most-used spelling is shown), plus the company's own list (Lead & Quotation Settings) with 0;
     - one bounded aggregate (`companyId` + `createdAt` ≥ 12 months).
4. **`services/campaigns/editHistory.js`:** compares `sourcesOf(old)` with the new list: `Sources: IndiaMart → IndiaMart, Indiamart Direct Enquiries`.
5. **`services/campaigns/qualityBell.js`:** the "campaign already rang for this source" check uses `sourcesOf` (any of the campaign's sources).

## Frontend (`Samtek-Frontend/Samtek-Frontend/client/src/pages/marketing/Campaigns.jsx`)
- **The form's "Its leads come with source" becomes "Its leads come with source(s)":**
  - a scrolling list of checkboxes from `sourceCounts`, each `Name · 12,537 leads` (0 shown as "no leads in 12 months"); the ticked ones are kept at the top;
  - **"Add a source not in the list"** (input + Add) adds it ticked, with the line "No lead has come with this source yet: check it's exactly what the website / platform sends.";
  - **the note:** "Several sources = one effort on this platform. For another platform, make its own campaign.";
  - **the platform warning (G):** a small client map of known sources per platform:
    - IndiaMART: any source containing "indiamart";
    - Meta: facebook ads, facebook, instagram;
    - Google Ads / YouTube: google ads, youtube;
    - a ticked source known for **another** platform shows "Facebook Ads usually comes from Meta campaigns: is this the right source?";
    - TradeIndia / Event / Other never warn; unknown sources never warn.
  - edit loads `match.sources`, else `[match.source]`.
- **Save** sends `match: { sources, adIds }`. A response with `warnings` shows a second toast "Saved, but: …" (amber).
- **The campaign line:** `source "IndiaMart", "Indiamart Direct Enquiries"`. The **CSV** gets a "Sources" column.
- **The "No campaign yet" hint** text: "platform IndiaMART, source IndiaMART" stays as it is.

## Docs
- `campaign-sources-plan.md` (a copy of this), `campaign-sources-changes.md`, `campaign-sources-test-roadmap.md`
- the README row
- the walkthrough: Part 3 steps 3.2 / 3.8 use the new picker; the log
- the daily report, memory
- No production step.

## Verification
- **New suite `campaign-sources`** (scratchpad kit, `bash regress.sh`, made-up companies, real HTTP + DB):
  - `sourcesOf` on new / old (single `source`) / empty documents;
  - `fits` with two sources (either matches, case / spaces ignored, other sources don't);
  - **POST:**
    - `sources: ['IndiaMart', ' indiamart ', 'Indiamart Direct Enquiries']` → saved de-duplicated, no `match.source`;
    - none → 400; 11 → 400;
    - the old `match.source` string still accepted;
  - a new lead with the second source links automatically;
  - **Link past leads** links leads of both sources, and not a third;
  - an **old-style** campaign document (raw `match.source` only) still matches and links;
  - **overlap warning:**
    - given when another campaign shares a source with overlapping dates and neither has ad ids;
    - not given when one has ad ids, or the dates don't overlap, or the source differs;
  - **edit history** "Sources: … → …";
  - **`GET /sources`:** counts for the last 12 months merged by key, a company-list source with 0, an older lead not counted.
- **Regression** (campaign code only): `f47-campaigns`, `f47-control`, `f53-audit`, `f58-quality-bell`, `f66-google-use`, `f67-meta-use`.
- **Checks:** server files `node --input-type=module --check`; client esbuild + the full `vite build`; wait for `/api/leads/check` → 401 after backend edits.
- **Browser:** the walkthrough resumes at 3.1 / 3.2 with the new picker (ticking IndiaMart + Indiamart Direct Enquiries; trying Facebook Ads on IndiaMART for the warning).
