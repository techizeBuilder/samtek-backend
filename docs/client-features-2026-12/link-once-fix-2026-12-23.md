# "Link past leads" ran twice at once (23 December 2026)

*Fix list F12 of the [marketing walkthrough](marketing-browser-walkthrough-2026-12.md), found at step 3.15.*

## What was wrong
- Link past leads on the IndiaMART campaign said **"4865 linked"**, but 7,454 leads were linked. The database showed **two runs 7 ms apart** (4,865 + 2,589): two requests for the same campaign at the same moment, each counting only the leads it set.
- The data came out right (each run re-checks the campaign's dates), but the message was wrong, and two runs at once shouldn't happen. The page had no guard while a Link ran; the server none for one campaign.

## The fix
- **Server** (`routes/campaign.routes.js`, `models/Campaign.js`): the campaign is marked (`linkingAt`) in the database while Link runs; a second Link for it gets **409 "Already linking this campaign: try again in a moment."** The mark works across server processes, is cleared when the run ends, and one older than 10 minutes (a crash) doesn't block.
- **Page** (`client/src/pages/marketing/Campaigns.jsx`): a second Link on the same campaign while one runs is ignored; the menu item reads "Linking…".

## Checked
- `f12-link-once` 9/9: two Links at the same moment → one 200 with the full 3,000, the other 409 with the message; 3,000 on the campaign; the mark cleared; a later Link runs; a stale mark (11 min) doesn't block; a fresh one → 409.
- Regression: f47-campaigns 62, campaign-sources 20. Files compile.
- The IndiaMART campaign on test-1 was put back (ends 31-03-2027, one Link: "8513 linked").
- Backups: scratchpad `pre-f12/`.
