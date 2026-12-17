# Feature 49: auto-assign new leads

## Context
The client (10 Dec meeting) wants new leads assigned automatically, set by the Sales Head: equally, through a cruncher, by source, by product. Today no new lead gets an owner (IndiaMART is left for a Cruncher by hand; Integrations has random per-source lists, all empty on production). Production: ~20–25 leads/day, 82% IndiaMART, 18% Website, ~15% at night, no Cruncher yet.
Logic note + decisions A–L (user, 10 Dec): `server/docs/client-features-2026-12/49-auto-assign-leads-logic.md`:
- one way at a time (Off / Equally / By source / By product)
- each row → a team (in turn) or the crunchers (in turn)
- "By product" = the product group read from the buyer's text (the Sales Funnel's keyword groups)
- unmatched / empty → "Everyone else" row → else unassigned + bell to the Sales Head
- skip inactive / on leave today
- assign at night too
- a repeat enquiry (same mobile, open lead ≤ 60 days) → that lead's owner
- already-waiting leads untouched
- old Integrations random lists retired
- usual "New Lead Assigned" bell + history line
- Sales Head + Company Admin edit, with change history

## Where it plugs in: one place for every door
- **`models/Lead.js` pre-save hook** (`setResultOnCreate`, already runs `pickCampaign`): when `isNew && !assignedTo`, call `autoAssign(this)` before `assignedAt` is stamped.
- `insertMany` / `collection` writes (imports, feature 45/48 scripts) skip hooks, so they're untouched.
- Manual "Add Lead" defaults the owner to the creator (`createLead`: `assignedTo || req.user._id`), so it is never auto-assigned. That's correct.
- **The door** (By source can't use `lead.source`: website leads carry the landing-page name): `autoAssign` reads `this.$locals.door` when the caller sets it, else derives it:
  - `indiamartQueryId` → IndiaMART
  - `googleAdsLeadId` → Google Ads
  - `facebookLeadId` → Facebook
  - `source === 'IVR'` → IVR
  - else → Website when set by the website webhook, otherwise "other"
- `controllers/leadController.js`:
  - `fanOutLeadToCompanies` gets a `door` arg and sets `newLead.$locals.door`
  - the website, IndiaMART push, Google, Facebook and background-sync calls pass it
  - `syncIndiamartLeads` sets `$locals.door = 'indiamart'`
- **Old random lists (J):** in `fanOutLeadToCompanies` and `syncIvrLeads`, when the company's auto-assign is **on**, the random / round-robin pick and the IVR `req.user` fallback are skipped (owner null → the hook decides). With auto-assign off, today's behaviour is unchanged (dev/test companies that use the lists keep working).

## New service `services/leads/autoAssign.js`
- `autoAssignSettings(companyId)`: from `AdminSettings.leadAutoAssign`, 60 s cache like `pickCampaign`, cleared on save.
- `autoAssign(lead)`, in this order:
  1. mode off → nothing
  2. **Repeat enquiry (H):** the last 10 digits of the mobile, checked against `mobile ∈ {m10, +91m10, 91m10, 0m10, +91 m10}` (uses the existing `{mobile:1}` index). Match = the same company, an open result (`resultFilter('Open')`), created in the last 60 days, an owner who is active → that owner, reason "same customer as LD-xxxx".
  3. **The row:**
     - Equally → `all`
     - By source → door key
     - By product → `productGroupOf(lead.productRequired, ctx.settings.productGroups)` from `services/salesFunnel/clean.js` (settings via `disciplineContext`)
     - no row or no one available → `else`
  4. **People:** the row's `to` = 'team' (user ids in order) or 'crunchers' (active Sales Employees with designation Cruncher: `designationId.name` or the `designation` string, as `getAssignableUsers` does). Minus inactive and `onLeave(ids, today)` (`services/kraTasks/kraCalendar.js`).
  5. **In turn (fair with skips):** next = the first available person after `turns[rowKey]` (last given user) in team order. Written with compare-and-set (`findOneAndUpdate` on `leadAutoAssign.turns.<key>` = the old value), retried 3×. Under load the worst case is two leads to one person, never a lost lead.
  6. Nobody in the row or in `else` → stays unassigned, `$locals.autoAssignNone = true` (bell to the head after save).
- On a pick: set `assignedTo`, `assignedAt` = now, push `assignments` {from null, to, byName 'Auto-assign', at, reason} and `history` {action 'Lead Assigned', notes "Auto-assigned (by source: IndiaMART team)" / "(crunchers)" / "(same customer as LD-0123)", byName 'Auto-assign'}; `$locals.autoAssigned = true`.
- **Post-save hook** (fire-and-forget, errors logged): auto-assigned → the usual `triggerSalesNotification({ action: 'lead_assigned' })` bell; none available → one bell to the Sales Head(s) (Company Admin when none): "LD-xxxx could not be auto-assigned: nobody available in <row>".

## Setting: `models/AdminSettings.js` → `leadAutoAssign`
```
mode: 'off'|'equal'|'source'|'product' (default 'off')
rows: [{ key, to: 'team'|'crunchers', team: [UserId] }]   // keys: 'all' | door keys | group names | 'else'
turns: Mixed { key: lastUserId }
history: [{ at, by, byName, from, to }]                    // last 50 kept
```
- **API** (`routes/leadRoutes.js` → `controllers/leadController.js`):
  - `GET /api/leads/auto-assign` (Sales Head, Company Admin, Super Admin): the setting + people (active Sales Employees, cruncher flag, on leave today) + doors + product groups + the last 10 changes
  - `PUT /api/leads/auto-assign`: same roles; checks that team ids belong to the company and are Sales Employees; mode 'off' keeps the rows; stamps history; clears the cache
  - Others get 403

## Screen
- New `client/src/components/leads/AutoAssignSettings.jsx`:
  - mode buttons (Off / Equally / By source / By product)
  - a row per door (IndiaMART, Website, Google Ads, Facebook, IVR) or per product group (+ "Everyone else"; Equally = one row)
  - each row: "Team" (tick people) / "Crunchers" (disabled with "no Cruncher yet" when there are none)
  - who is on leave today, shown
  - the change history
  - Save
  - ⓘ EN/Hinglish explanation with the worked example (as the other lead cards)
- Shown on:
  - (1) the Company Admin's Lead Settings page (`pages/hrms/CompanyAdmin/LeadSettingRequests.jsx`, under the rules card)
  - (2) the Sales Head's Leads page: an "Auto-assign: By source" button next to Team follow-ups, opening it in a dialog (`pages/sales/Leads.jsx`)
- Company Admin → Integrations: the per-source "people" pickers get a note "Auto-assign (Sales Head) decides when it's on".

## Tests: suite `f49-autoassign` (kit, run-hook; made-up company; cleanup 0)
- **Setting:** Sales Head / CA can save; a Sales Employee gets 403; a foreign user id is refused; history stamped
- **Off:** a new lead stays unassigned
- **Equally:** 6 leads / 3 people → 2 each in order A,B,C,A,B,C
- **By source:**
  - the worked example from the logic note (Divya on leave skipped, comes back next day; Google Ads → else)
  - website lead with a landing-page source name → Website row
- **By product:**
  - "haldi grinding machine" → Masala team
  - "buyer call" → else
- **Crunchers:** row → crunchers in turn; no crunchers → else
- **Nobody anywhere:** unassigned + one head bell
- **Repeat enquiry:** same mobile in another format → the earlier owner, outside the turn
- **Bells and history:** a "New Lead Assigned" bell per auto-assigned lead; history / assignments lines
- **Doors:** the hook runs through `new Lead().save()`, `fanOutLeadToCompanies` (via the website webhook HTTP route with a test API key) and an `insertMany` (untouched)
- **Old lists:** an integration random list + auto-assign on → the list is ignored; auto-assign off → the list still used
- **Turn race:** two leads saved in parallel → 2 different people
- **Regression:** `f47-leads`, `f47-funnel`, `f47-campaigns` (shared Lead hook), `phpimport`, `f48-assign`

## Docs
- `49-auto-assign-leads-{plan,changes,test-roadmap}.md`
- README row, daily report, memory
- Code backups first: `D:\cs\db-backups\f49-autoassign-2026-12-10\`

## Verification
- `f49-autoassign` green and cleanup 0; the regression suites above green
- Browser test on dev test-1 from the roadmap:
  - Sales Head sets By source
  - IndiaMART → two salespeople; a website test lead via the webhook
  - leave skip
  - bells
- Production: deploy (the user / senior), then the client's Sales Head sets it. Nothing runs until mode ≠ off.
