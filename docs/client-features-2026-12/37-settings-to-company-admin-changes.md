# Feature 37: Settings move to the Company Admin (what changed)

*Built 1 December 2026. Logic and decisions (A–I, decided as recommended): [37-settings-to-company-admin-logic.md](37-settings-to-company-admin-logic.md). Browser test: [37-settings-to-company-admin-test-roadmap.md](37-settings-to-company-admin-test-roadmap.md).*

## In one line
**Each company now has its own mailboxes and its own integrations,** set by its Company Admin in **Company Settings → Email / Integrations**. The Super Admin's Settings page keeps only **Platform Branding** and **Platform Backup**.

## Who sees what now
| Page | What's on it | Who |
|---|---|---|
| **Company Admin → Company Settings → Email** | one mailbox per department (Sales, Accounts, Purchase, HR, Info, Cash Access) | the Company Admin only |
| **Company Admin → Company Settings → Integrations** | Acefone, IndiaMART, website form, Google Ads, Facebook, WhatsApp | the Company Admin only |
| **Super Admin → Settings** | Platform Branding (the Super Admin's logo and name), Platform Backup (download / restore the whole database) | the Super Admin |

The other Company Settings tabs (packing checklist, employee documents, custom roles) are unchanged.

## Email (SMTP)
- **Each email goes from its own company's mailbox** for that department: a Biosciences PO from Biosciences' Purchase mailbox. Never another company's (decision B).
- **When a company has no mailbox for a department:** the message is now *"The Purchase email isn't set up yet. Ask your Company Admin to set it in Company Settings → Email."* The rest is as before: refused when you asked for the email, saved with a warning when it was a side effect, and a bell to the department head for automatic emails.
- **The 6 pm QC results to vendors:** each PO goes from its own company's Purchase mailbox. A company without one gets its bell, and its POs wait for the next run (the other companies' still go).
- **Passwords are never sent back to the page.** Editing with the password left blank keeps the saved one.
- **On the day it went live:** the old shared mailboxes were copied into **every company that existed** (on dev: Sales, Purchase and Accounts into all 8 companies). Companies made later start empty. The old shared record is kept, unread, in case it's ever needed.

## Integrations (API)
- **Leads from a company's sources come into that company only.** The "Companies receiving these leads" box is gone.
- **A key two companies both save** (the same website key, the same IndiaMART account) sends each lead to both (decision D), as "several companies" did before.
- **IndiaMART and Acefone pulls:** an account saved by several companies is pulled **once** (IndiaMART limits how often), and its leads go to each of them.
- **Facebook:** a lead finds its company by the **Page ID**, so the Page ID is now needed to switch Facebook on (it was optional). The lead is fetched once, with the first saved page token.
- **WhatsApp:** each company's own number. A company without one gets *"WhatsApp isn't set up for your company yet. Ask your Company Admin…"*, and the WhatsApp-app fallback as before.
- **Secrets are never sent back in full:** they show as ••••1234, and a box left blank keeps the saved one.
- **"Show URL":** the keys that go into a webhook URL (website, Google Ads, each IndiaMART account) and the Facebook verify token can be shown in full by the Company Admin, to give to the website / Google / IndiaMART / Meta.
- **On the day it went live:** the old shared setup was copied out.
  - **Lead sources:** each went to **the companies it sent leads to**.
  - **WhatsApp:** went to every company.
  - **A source with no companies chosen** (it sent no automatic leads, only the manual Sync button worked) went to **the company that first created the setup**.
  - **On dev that was Nexora**, so it now has IndiaMART, the website form and WhatsApp. **test-1** has the website form and WhatsApp. The other six have WhatsApp.
  - **The old record still carried Nexora's company id** from June, before the settings were shared. It's now marked as moved, with that id put aside, so it can't be mistaken for Nexora's own.

## Backup / Restore
- **It stays with the Super Admin** as **Platform Backup**, because it's the whole database: every company's data, and a restore replaces all of it (decision F).
- **Unchanged:** the download and restore themselves.

## Security
- **`GET / POST /api/leads/api-settings` removed (decision G).**
  - **Before:** any Sales user of any company could read every integration secret on the platform, and anyone with leads edit could overwrite them for every company.
  - **No screen used it;** the unused client helper is gone too.
- **`/api/super-admin/api-settings` and `/api/admin-settings/global-smtp` removed (decision I).**
- **The mailboxes are hidden from the open `GET /api/admin-settings`** (any logged-in user reads that record): they're only loaded by the mail lookup and the Company Admin's own handlers.
- **`GET /api/leads/<not an id>`:** now "Lead not found" (404), not a 500.

## Files
- **Server:**
  - `models/AdminSettings.js` (`smtp`, hidden by default; `smtpCopiedAt`)
  - `models/GlobalSmtpSettings.js` (`movedToCompaniesAt`)
  - `models/ApiSettings.js` (`companyId`, `perCompany`, `legacyCompanyId`, `movedToCompaniesAt`; one per company)
  - `config/mailAccounts.js`: `getDeptMailer(department, companyId)`, `mailboxWarning(department, companyId)`, the new message
  - **new** `services/integrations/companyIntegrations.js`: `integrationsOf`, `companiesWithKey`, masking, `saveChannel`, `revealKey`, `copyApiSettingsToCompaniesOnce`
  - `controllers/adminSettingsController.js`: company SMTP handlers, `copySmtpToCompaniesOnce`, the integrations handlers
  - `routes/adminSettingsRoutes.js`: `/smtp`, `/integrations`, `/integrations/reveal`, `/integrations/:channel`, all Company Admin only
  - `controllers/leadController.js`: webhooks, manual syncs, click-to-call, the background pull, `getLeadById`
  - `services/whatsappService.js`, `services/qcVendorEmailService.js`, `services/emailService.js` (each send takes `companyId`)
  - **Their callers:** `cashAccessController`, `purchaseController`, `poCancellationService`, `quotationRequestController`, `quoteReminderService`, `purchaseQuoteController`, `rfqController`, `meetingController`, `emailController`, `ComplaintServiceController`, `hrmsTaskManagement`, `TrainingManagementController`, `utils/taskEmail.js`, `utils/trainingEmail.js`, `utils/serviceEmail.js`
  - `routes/leadRoutes.js`, `routes/superAdminRoutes.js` (routes removed)
  - `index.js` (the two one-time copies at start)
- **Screens:**
  - **new** `components/settings/EmailSettings.jsx`, `components/settings/IntegrationsSettings.jsx`
  - `pages/hrms/CompanyAdmin/CompanySettings.jsx` (the Email and Integrations tabs, Company Admin only)
  - `pages/admin/AdminSettings.jsx` (Platform Branding + Platform Backup only)
  - `api/adminSettingsApi.js`, `api/leadService.js`, `App.jsx`
  - `pages/super-admin/SuperAdminApiSettings.jsx` → `.removed-2026-12-01`

## Tested
- **`settingsmove` 47/47** (made-up companies, no email sent, 0 left):
  - only the Company Admin reaches Email / Integrations
  - passwords and secrets never come back; blank or masked keeps them
  - mail picks the company's own mailbox and never another's, with the new message
  - a website lead lands only in the company with that key; a shared key goes to both; switched off → one again; an object in place of the key is refused
  - Facebook's handshake by verify token, and the Page ID required
  - WhatsApp per company
  - the removed routes answer 404
  - both one-time copies are done
- **Regression, all green:**
  - `mailbox` 20/20: its fixture now uses per-company mailboxes (the made-up company has none, test-1 has its copied Purchase mailbox), and the new message
  - `sec-sales-fixes` 55, `superadmin` 31, `settingssplit` 32, `qcmail` 15 (fake mailer, 0 sent), `purchsep` 76
