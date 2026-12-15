# Feature 50: no silent failure (plan)

## Context
- **Where it comes from:** the client's marketing deck (rule 5: "API, form या integration fail हो तो alert और retry हो").
- **The problem today:** when a lead connection fails, the only trace is a server log line.
  - A **Facebook** lead whose details fetch fails (missing / expired page token, Graph error) is **dropped for good**: we already answered 200, and the `leadgen_id` isn't kept.
  - A broken **IndiaMART** key fails every 10 minutes and nobody is told.
  - The 10-minute sync has **no cron lock**, so two servers on one DB double-pull, and IndiaMART blocks keys after more than 5 calls a minute.
- **Logic note:** `server/docs/client-features-2026-12/50-no-silent-failure-logic.md`. **Decided 12 Dec: A–H as recommended, IVR left out** (not in use).
- **Built in two parts:** (a) log + health + bells + card + cron lock; (b) keep / retry + Failed leads list.

## Part (a): log, health, bells, card, cron lock

### Backend
1. **New model `models/IntegrationLog.js`:**
   - Fields: `{ companyId, channel ('indiamart'|'website'|'googleAds'|'facebook'), account (IndiaMART apiName/mobile, else ''), how ('pull'|'push'|'button'|'retry'), ok, saved, skipped, error (≤300 chars), at, expireAt }`.
   - **TTL** index on `expireAt` (at + 90 days); index `{companyId, channel, at:-1}`.
2. **New model `models/IntegrationHealth.js`**, one per company + channel + account:
   - Fields: `{ lastOkAt, lastFailAt, lastError, failStreak, lastLeadAt, alertedFailAt, alertedQuietAt, down (bool) }`.
   - Unique index `{companyId, channel, account}`.
3. **New service `services/integrations/integrationHealth.js`:**
   - **`recordRun({ companyIds, channel, account, how, ok, saved, skipped, error })`:**
     - Writes one log row per company and updates health (`$inc failStreak` / reset, `lastOkAt`/`lastFailAt`, `lastLeadAt` when saved > 0).
     - Fires bells: **"not working"** when failStreak reaches the setting (default 2) and `alertedFailAt` is older than 24 h; **"working again"** on the first OK while `down`.
     - **Never throws:** wrapped so a log failure can't stop a lead being saved.
   - **`runQuietCheck({ companyId, now, send })`:** for each health row whose channel has ≥ N leads (default 5) in the last 30 days (counted from IntegrationLog `saved`, bounded by company + channel + 30 days, indexed) and `lastLeadAt` older than the setting (default 48 h) → **"No <channel> leads since <day>"**. Sent once (`alertedQuietAt`), cleared when a lead arrives.
   - **`healthView(companyId)`:** for the card: per connection status (Working / Not working since / Quiet since / Off from `ApiSettings` enabled flags), last OK, last failure + error, leads today (log sum for today), last lead.
   - **Recipients:** Company Admins + Sales Heads + Marketing Heads of the company (active; reuse `marketingHeads()` pattern from `services/campaigns/alerts.js` and its `bellTo()`), type `'lead'`, link `/hrms/CompanyAdmin/company-settings?tab=integrations`. `pages/hrms/CompanyAdmin/CompanySettings.jsx` reads `?tab=` for its first tab (today it always starts on 'checklist'). The Sales Head's / Marketing Head's bells link to `/sales/leads` (they can't open Company Settings).
4. **Hook the doors** in `controllers/leadController.js` (the only behaviour change: a call to `recordRun`):
   - **`runBackgroundApiSync`, IndiaMART part:** per account, ok / fail with the pull's message and created count. The IVR part is untouched.
   - **`syncIndiamartLeads` (Sync button):** per account, `how: 'button'`.
   - **`receiveIndiamartWebhook`, `receiveWebsiteWebhook`, `receiveGoogleAdsWebhook`:**
     - Success → ok with `saved`.
     - The catch block → fail with the error, for the companies already found. Unknown-key 401s aren't logged.
   - **`processFacebookLead`:** each early return (no token, Graph error, fetch failure) → fail with the reason; success → ok. No company / no page id → not logged (no company to file under).
5. **Cron lock** on the 10-minute sync in `index.js` (~line 489): `withCronLock('leadApiSync', 8 * 60 * 1000, runBackgroundApiSync)` from `services/cronLockService.js`.
6. **Quiet check schedule:** hourly in `index.js` (`'5 * * * *'`, Asia/Kolkata, `withCronLock('integrationQuiet', …)`).
7. **Settings** on the Company Admin's lead rules card. In `saveLeadDiscipline` (`controllers/leadController.js` ~828), add `integrationFailRuns` 1–10 (2), `integrationQuietHours` 12–168 (48), `integrationQuietMinLeads` 1–100 (5). Add defaults in `DEFAULT_DISCIPLINE` (`services/leads/leadDiscipline.js`) and fields in `AdminSettings.leadDiscipline`.
8. **Route:** `GET /api/admin-settings/integrations/health` (`companyAdminOwn`, `routes/adminSettingsRoutes.js`) → `healthView`.

### Frontend
- **`components/settings/IntegrationsSettings.jsx`:** an **"Integration health"** card at the top.
  - One row per connection: status chip, last success, last failure + error, leads today, last lead.
  - An ⓘ with English / Hinglish (as features 42 / 44).
- **`components/leads/leadDiscipline.jsx`:** 3 fields under a "Lead connections" heading.
- **`pages/hrms/CompanyAdmin/CompanySettings.jsx`:** start on the tab named in `?tab=` (for the bell link).

## Part (b): keep, retry, Failed leads
1. **New model `models/FailedLead.js`:**
   - Fields: `{ companyIds, channel, externalId (leadgen_id / Google lead_id / IndiaMART query id / ''), payload (as received, for website / Google / IndiaMART push; for Facebook: pageId + changeValue), buyer {name, mobile} when known, firstError, lastError, attempts, nextTryAt, until (first + 24 h), status ('retrying'|'failed'|'saved'|'dismissed'), savedLeadIds, dismissedBy/Reason/At }`.
   - Indexes: `{status, nextTryAt}` and `{companyIds, status, createdAt:-1}`.
2. **Refactor, no behaviour change:** move each door's "payload → lead fields" into pure builders (`websiteLeadFields`, `googleAdsLeadFields`, `facebookLeadFields`; IndiaMART already has `indiamartLeadFields`), so a retry uses the same code.
3. **On failure, keep it:** Facebook's three failure returns, and the catch blocks of the website / Google / IndiaMART push webhooks → `keepFailed(...)`.
4. **Retry job** (every 15 min, cron lock): due `retrying` rows (bounded `limit(50)`).
   - Re-run the builder → `fanOutLeadToCompanies` (same dedupe query, so never a second copy). Success → `saved` + log `how: 'retry'`.
   - Past `until` → `failed` + a **"Lead not saved"** bell (same recipients).
5. **Routes:**
   - `GET /api/leads/failed` (Company Admin + Sales Head; server-side pages; status filter)
   - `POST /api/leads/failed/:id/retry`
   - `POST /api/leads/failed/:id/dismiss` (reason required)
6. **Screens:** a shared `components/leads/FailedLeads.jsx` (a list with Retry now / Dismiss / open the lead).
   - On the Integrations health card (count + open), for the Company Admin.
   - A **"Failed leads (N)"** button on the Leads page for the Sales Head (shown only when N > 0).

## Docs (each part)
- `50-no-silent-failure-changes.md` and `50-...-test-roadmap.md`.
- A README row, the daily report, and the memory (`project_client_features_2026_12`).
- A plain-language change report.

## Verification
- **Suites from the scratchpad kit** (never copied into `server/`; `bash regress.sh f50 f50-health-test`), a made-up company with a `companies` doc, removed after. Fake domains only.
- **`f50-health` (part a):**
  - `recordRun` streaks: 1 fail → no bell; 2 → one bell to CA + Sales Head + Marketing Head; 3rd fail the same day → no second bell; OK → "working again" once.
  - Log rows + TTL field; quiet check with the hand-worked threshold (5 leads in 30 days, 48 h); health view statuses.
  - Settings save / validation; the cron-lock wrapper.
  - The website webhook OK path logs `saved: 1`; a bad key isn't logged.
  - Facebook with no token logs a failure.
- **`f50-retry` (part b):**
  - A Facebook lead with a bad token is kept, then the token is fixed → the retry saves it exactly once (dedupe).
  - A website payload kept on a forced save error → retry saves it.
  - Past 24 h → failed + one bell; Retry now; Dismiss needs a reason; Sales Head allowed, a salesperson refused.
- **Regression only where touched:** `f49-autoassign` (webhook doors), `f47-leads`, `f47-campaigns` (lead rules settings), `phpimport` only if the IndiaMART builder changes. Say what's skipped.
- **Syntax:** `node --input-type=module --check < file` for each changed backend file before the dev server restarts.
- **Browser test roadmap** on dev test-1 (Company Admin):
  - Save a wrong IndiaMART key → after 2 pulls the bell + card show "Not working".
  - Fix the key → "working again".
  - The Facebook / website steps for part (b).
