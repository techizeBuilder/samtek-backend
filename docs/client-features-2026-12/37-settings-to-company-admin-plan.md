# Feature 37: Settings move to the Company Admin (plan)

## Context
After reviewing feature 28, the client wants **General (SMTP mailboxes) and API (lead sources + WhatsApp)** to be **each company's own**, set by its Company Admin. **Platform Branding stays** with the Super Admin, and **Backup goes where it's meant to be**.
- **Decided 1 Dec, A–I as recommended:**
  - SMTP per company, with today's mailboxes copied into every company and no cross-company fallback
  - API per company, with each source copied to the companies it feeds today; a key saved by two companies goes to both
  - secrets masked
  - Backup stays with the Super Admin as "Platform Backup"
  - the Company Admin only
  - the Sales route `/api/leads/api-settings` (it leaks every integration secret to any Sales user) removed
  - the Super Admin page = Platform Branding + Platform Backup
- **Logic:** `server/docs/client-features-2026-12/37-settings-to-company-admin-logic.md`.

**Today:**
- **Mail:** `GlobalSmtpSettings` (one doc) is read by `getDeptMailer(department)` in `config/mailAccounts.js`, with no company; there are 28 call sites.
- **Integrations:** `ApiSettings` (one doc, `assignedCompanyIds` per source) is read by ~16 places in `controllers/leadController.js` (fan-out via `fanOutLeadToCompanies`) and by `services/whatsappService.js`.

## Slice 1: SMTP per company (server)
- **The model:** `models/AdminSettings.js` (already per company, `companyId` unique) gets back an `smtp: [...]` array with the same sub-schema as `GlobalSmtpSettings.smtp`. `GlobalSmtpSettings` gets `movedToCompaniesAt`.
- **The one-time copy:** `copySmtpToCompaniesOnce()` in `controllers/adminSettingsController.js`, called in `index.js` next to `copyPlatformListsOnce()`.
  - If `movedToCompaniesAt` isn't set, copy the platform mailboxes into **every existing Company** (upsert its AdminSettings), then set the marker.
  - Companies created later start empty. The global doc is kept, unread, for rollback.
- **`config/mailAccounts.js`:**
  - `getDeptMailer(department, companyId)` and `mailboxWarning(department, companyId)` read the company's AdminSettings. No company or no mailbox → `null` (decision B).
  - `mailboxMissingMessage` → "…Ask your Company Admin to set it in Company Settings → Email."
  - `reportMissingMailbox` unchanged.
- **Every call site passes its company.** Each already has it (`req.user.companyId`, the record's `company`/`companyId`, or the cron's company loop).
  - `services/emailService.js`: the 10 send functions get a `companyId` argument, which their callers pass (`cashAccessController`, `paymentReminderController`, `salesController`, `purchaseController`, `poCancellationService`, `quotationRequestController`, `quoteReminderService`, `purchaseQuoteController`, `rfqController`, `purchaseExchangeController`).
  - The rest: `services/qcVendorEmailService.js`, `utils/serviceEmail.js`, `utils/taskEmail.js`, `utils/trainingEmail.js`, `controllers/emailController.js`, `meetingController.js`, `ComplaintServiceController.js`, `hrmsTaskManagement.js`, `TrainingManagementController.js`, `rfqController.js`, `purchaseQuoteController.js`.
- **Routes** (`routes/adminSettingsRoutes.js`):
  - `/global-smtp*` is replaced by `GET/POST/PUT/DELETE /smtp`, guarded by `authorizeRoles('Company Admin')`, on the caller's own company only.
  - The existing one-per-department and known-department checks are kept.
  - **Masking:** `password` is never returned (`passwordSet: true`); a blank password on update keeps the saved one.

## Slice 2: API per company (server)
- **The model:** `ApiSettings` gets `companyId` (unique, sparse). Readers always filter `companyId: { $ne: null }`. The old singleton (no company) gets `movedToCompaniesAt` and is kept for rollback.
- **The one-time copy:** `copyApiSettingsToCompaniesOnce()`, at start.
  - **Per source:** copied to each company in that source's `assignedCompanyIds`, with `assignedUserIds` filtered to that company's users. `whatsapp` goes to every company.
  - Then the marker is set.
- **New `services/integrations/companyIntegrations.js`** (reused by every reader):
  - `integrationsOf(companyId)`
  - `companiesWithKey(path, value, extra)`: all company docs matching a key (decision D: a shared key fans out)
  - `maskIntegrations(doc)` / `mergeIntegrationSecrets(saved, incoming)` (decision E)
- **`controllers/leadController.js`:**
  - **Webhooks** (website, IndiaMART, Google Ads, Acefone call log, Facebook verify + `processFacebookLead` by `pageId`): find companies by key with `companiesWithKey`, then fan out with **each company's own assignees**. `fanOutLeadToCompanies` takes a per-company assignee list. `textKey` stays.
  - **Manual Sync (IndiaMART / IVR) and `clickToCall`:** use `integrationsOf(req.user.companyId)`.
  - **`runBackgroundApiSync`:** loops the companies with a source enabled, **grouping by auth key / API key** so a shared account is pulled once (IndiaMART rate limit) and the result fans out to every company with that key. `lastSyncedAt` is saved per company.
  - `getApiSettings` / `saveApiSettings` become company-scoped (masked) handlers.
- **`services/whatsappService.js`:** `integrationsOf(companyId)` (its functions already take `companyId`).
- **Routes:**
  - new `GET/PUT /api/admin-settings/integrations` (Company Admin, own company, masked)
  - `GET /api/admin-settings/integrations/reveal?key=website|googleAds|facebookVerify`, for the three keys **we generate and hand out** (they go into the webhook URL); Company Admin only
  - **removed:** `/api/leads/api-settings` (G) and `/super-admin/api-settings` (I)

## Slice 3: Screens (client)
- **`pages/hrms/CompanyAdmin/CompanySettings.jsx`:** two new tabs, shown to the Company Admin only.
  - **Email:** the SMTP form moved out of `pages/admin/AdminSettings.jsx` into `components/companySettings/EmailSettings.jsx`. The password box is empty with "saved, leave blank to keep".
  - **Integrations:** the API forms moved from `AdminSettings.jsx` / `pages/super-admin/SuperAdminApiSettings.jsx` into `components/companySettings/IntegrationsSettings.jsx`. The "companies" picker is dropped; the assignees are the company's own Sales users; secrets are masked; the webhook URLs come with Show / Copy via `reveal`.
- **`pages/admin/AdminSettings.jsx`:** only **Platform Branding** and **Platform Backup** (the backup / restore block, unchanged, promoted from General → Other). SMTP and API are removed.
- **Removed:**
  - `SuperAdminApiSettings.jsx` and its route in `App.jsx`
  - `getApiSettings`/`saveApiSettings` in `api/leadService.js`
  - `adminSettingsApi.js` `/global-smtp` → `/smtp`
- **Screens that tell people where to set things up** ("Admin Settings → WhatsApp / API Settings"): reworded to "Company Settings → Integrations / Email".

## Slice 4: Tests and docs
- **New kit suite `settingsmove`** (made-up companies, `.invalid` email, clean-up):
  - only the Company Admin reads / writes `/smtp` and `/integrations`; HR, Sales, another company and the Super Admin are refused
  - passwords and tokens never come back; blank keeps the saved value
  - `getDeptMailer` gives company A's mailbox to A and `null` to B, with the new message
  - the one-time copies (fake marker reset on a test doc)
  - a website webhook key reaches only its company; a key shared by two companies makes one lead in each
  - `/api/leads/api-settings` and `/super-admin/api-settings` are gone (404)
  - Facebook is matched by `pageId`
- **Regression** (they touch these settings): `mailbox`, `sec-sales-fixes` (webhook key checks), `superadmin`, `settingssplit`, `qcmail`, `purchsep`. Their fixtures switch from the global docs to per-company ones where needed.
- **Checks:** ESM syntax check (`node --input-type=module --check`) on every changed server file, and an esbuild of the changed client files.
- **Docs:** `37-settings-to-company-admin-changes.md` + `37-…-test-roadmap.md` (browser test), the README row, the daily report, memory.

## Verification
1. **Server:** start the dev server; at start the log shows both one-time copies.
   - **test-1:** has today's mailboxes and integrations.
   - **The other dev companies:** have mailboxes, and each lead source only where it was assigned.
2. **The `settingsmove` suite + the 6 regression suites** pass.
3. **Browser roadmap (you):**
   - **The Company Admin:** Company Settings → Email (masked password, edit a mailbox, send a real test email, e.g. a quotation) and Integrations (keys masked, Show works, save keeps secrets).
   - **The Super Admin:** Settings shows only Platform Branding + Platform Backup, and the backup download still works.
   - **A Sales user:** `/api/leads/api-settings` is gone.
