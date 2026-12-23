# AI Bot leads all showed 12:00 AM (23 December 2026)

*F18. The client saw about 50 AI Bot leads "at the same time, 12:00 AM" and asked whether it was the AI Bot or our webhook.*

## What production showed (read only, 23 Dec)
- **60 AI Bot leads; every one stored at India midnight → "12:00 AM".** The bot sends `leadDate` as a day (`YYYY-MM-DD`, as our guide asked) and **our webhook stored a day as midnight**. So: ours.
- **45 arrived in one call** (22 Dec, 1:44 PM), dated 15–22 Dec: the bot's **"Send leads qualified from"** set to an earlier date, a one-time catch-up of older qualified leads. Intended; not a fault.
- Since then, one lead per call as each is qualified (15 calls, all saved, no errors).
- **The AI Bot needs no fix.**

## The fix
**The webhook** (`services/integrations/aiBotLeads.js` `aiBotLead`):
- **Part 1, a time is accepted:** `leadDate` may be a date and time, `2026-12-23T14:35:00+05:30` (seconds, the zone and a space instead of `T` optional; no zone = India time) → that exact moment. Up to 10 minutes ahead is allowed (clocks); later → `failed` "in the future"; an impossible day (30 Feb) → `failed` (not rolled to March).
- **Part 2, a day only:** the day it arrived → **the moment it arrived**; an earlier day → **12:00 noon** that day (the time isn't known; F1's rule for Add Lead). No `leadDate` → the moment it's saved (unchanged).
- **A retried lead** (feature 50, `services/integrations/failedLeads.js`) uses the time it **first** arrived.
- **The guide** (`77-ai-bot-webhook-guide.html`): `leadDate` "Best: the date and time", the example with a time. Version 1.1 (23 Dec). The 18 Dec page was not reachable from this account; **the new page: https://claude.ai/artifact/XoCbKtPavNGRemUGb7SdB9** (private until the user shares it).

**The leads already saved** (`scripts/fixAiBotLeadTimes.mjs`, new): AI Bot leads whose `leadDate` is still exactly India midnight (a date edited by hand since is left): its day = the day it arrived → the arrival time; an earlier day → 12:00 noon. Backup, a `leadTimeBatch` mark, a history line "Lead Date Corrected … (correction <batch>)", and `--undo`.

## Production step (with the deploy, after the new code is live)
1. `node scripts/fixAiBotLeadTimes.mjs --company 6ad1afb2fdfd5bf04bc5a982 --db prod --dry-run` and read the list.
   - The dry run on 23 Dec: **61 leads**: 13 same day (→ arrival time, e.g. LD-13866 → 22 Dec 1:39 PM), 48 earlier day (→ 12:00 noon). More than the 45 of the catch-up: single leads too come with an older day (the enquiry day; the bot qualifies later).
2. Then the same with `--yes`. It prints the batch and the undo command; the backup goes to `D:/cs/db-backups/f18-aibottimes-<batch>/`.
- Run it **after** the deploy: until then new AI Bot leads still arrive at midnight, and the run picks them up too.

## Checked
- `f18-unit` 14/14 (the rules on `aiBotLead` directly, incl. UTC / India / no zone, the future, 30 Feb, a retry).
- `f18-script` 10/10 (made-up dev leads: dry run, run, the edited and non-bot leads untouched, history line, a second run finds none, undo).
- Regression: `f77-aibot` 42/42 (its midnight check updated to noon for an earlier day), `f50-retry` 35/35.
- Backups before the change: scratchpad `pre-f18/`.

## Production run (23 Dec 2026, after the deploy)
- Dry run, then the run: **63 leads** corrected (15 → their arrival time, 48 → 12:00 noon). Batch **`f18-20261223-164022`**; backup `D:/cs/db-backups/f18-aibottimes-f18-20261223-164022/leads.ejson`; undo `node scripts/fixAiBotLeadTimes.mjs --undo f18-20261223-164022 --db prod --yes`. A second dry run finds 0.
- The two newest AI Bot leads (23 Dec 3:42 / 3:50 PM) had arrived at midnight: before the deploy, or the deploy lacks backend `94add77`. Check the next AI Bot lead shows its real time; if more arrive at midnight, run the script again (it picks up only midnight leads).
