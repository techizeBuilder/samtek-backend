# Client changes, December 2026

*From the client meeting on 1 December 2026 onward. One change at a time, as in November ([client-features-2026-11](../client-features-2026-11/README.md)). The numbers carry on from November's 36.*

**Each change gets three docs, in this order:**
1. **logic:** what's there now, what changes, and the decisions
2. **changes:** what was built, in plain words
3. **test roadmap:** the browser test

**The way of working:** decisions first → a plan → build → tests → browser test.

| # | What | Logic | Changes | Test roadmap | Status |
|---|---|---|---|---|---|
| 37 | **Settings move to the Company Admin:** General (SMTP mailboxes) and API (lead sources, WhatsApp) become each company's own; Platform Branding stays with the Super Admin; Backup / Restore goes "where it's meant to be" | [logic](37-settings-to-company-admin-logic.md) | [changes](37-settings-to-company-admin-changes.md) | [roadmap](37-settings-to-company-admin-test-roadmap.md) | Decided 1 Dec (A–I as recommended). **Built 1 Dec** (suite settingsmove 47). **Browser test DONE 3 Dec** (marked by the user) |
| 38 | **The login screen shows the Platform Branding logo,** adapting to a rectangular or a circular logo | [logic](38-login-logo-logic.md) | [changes](38-login-logo-changes.md) | [roadmap](38-login-logo-test-roadmap.md) | Decided 1 Dec (the Super Admin chooses Rectangle / Circle). **Built 1 Dec** (suite loginlogo 8). **Browser test PASSED 1 Dec** (circle + rectangle) |
| 39 | **The Company Admin has Roles & Permissions only:** Employee Management goes from their menu (it's HR's work); Roles & Permissions gets the extra filters | [logic](39-company-admin-one-people-page-logic.md) | [changes](39-company-admin-one-people-page-changes.md) | [roadmap](39-company-admin-one-people-page-test-roadmap.md) | Decided 1 Dec (A–D as recommended). **Built 1 Dec** (suite capeoplepage 11). **Browser test PASSED 4 Dec** (all 5 steps) |
| 40 | **Platform Backup that works:** Download Backup and Restore Backup never worked (no server address; Restore was a placeholder). The whole database, Super Admin only, with a safe restore and nightly backups | [logic](40-platform-backup-logic.md) | [changes](40-platform-backup-changes.md) | [roadmap](40-platform-backup-test-roadmap.md) | Decided 2 Dec (A–K as recommended). **Built 2 Dec** (suites platformbackup 58, platformbackup-http 40, platformbackup-delete 16). **Browser test 2 Dec: backup, download, delete and a real restore from the downloaded file PASSED**; **steps 3, 4, 8 PASSED 3 Dec: browser test DONE** |
| 41 | **A bigger notification bell** (the client) **and a sidebar of icons that opens on hover** (you) | [logic](41-bell-and-icon-sidebar-logic.md) | [changes](41-bell-and-icon-sidebar-changes.md) | [roadmap](41-bell-and-icon-sidebar-test-roadmap.md) | Decided 2 Dec (A–I as recommended). **Built 2 Dec** (screen only). **Browser test DONE 3 Dec** (first look 2 Dec, two fixes; rest marked done by the user) |
| 42 | **The Company Admin's dashboard, as a dashboard should be:** what's waiting for them, today, the month's business, what needs attention | [logic](42-company-admin-dashboard-logic.md) | [changes](42-company-admin-dashboard-changes.md) | [roadmap](42-company-admin-dashboard-test-roadmap.md) | Decided 2 Dec (A–J; K–P the money rule, P = the Company Admin's double-click). **Built 2 Dec:** slice 0 money fixes (Accounts dashboard, MIS finance report; suite moneyrule 16), slices 1–2 the dashboard (cadash1 19, cadash2 23). **Browser test DONE 3 Dec** (reported by the user, who viewed the page on test-1) |
| 43 | **The Company Admin sets each product's warranty** (on Pricing Value); Sales, Deal Verifications, Dispatch and Support use it | [logic](43-product-warranty-logic.md) | [changes](43-product-warranty-changes.md) | [roadmap](43-product-warranty-test-roadmap.md) | Decided 2 Dec (A–J as recommended). **Built 2 Dec** (suite warranty 37). **Browser test DONE 3 Dec**: all 6 parts passed; 1 bug fixed (R&D's Product Master didn't show the warranty; suite now 39) |

| 44 | **The Production Dashboard, rebuilt for today's Production** (you, 5 Dec): it read the old batch flow (groups / batches), which has no data, so it always showed zeros | [logic](44-production-dashboard-logic.md) · [plan](44-production-dashboard-plan.md) | [changes](44-production-dashboard-changes.md) | [roadmap](44-production-dashboard-test-roadmap.md) | Decided 5 Dec (A–L as recommended). **Built 5 Dec, both slices** (suites proddash1 27, proddash2 19). **Decision L done 5 Dec** (built jobs rejected whole; Repair Production + the Rework / Repair decision removed; suite decisionL 14). Browser test next |

| 45 | **The old PHP system's leads into the new server** (the client, 5 Dec): 13,417 leads with their comments and history from the old ERP's dump; dev first, then production | [logic](45-php-leads-import-logic.md) · [plan](45-php-leads-import-plan.md) | [changes](45-php-leads-import-changes.md) | [roadmap](45-php-leads-import-test-roadmap.md) | Decided 5 Dec. **Built + imported on dev (test-1) 5 Dec** (suite phpimport 32; 13,417 leads, 722 active). Your browser check next, then production |

**On hold until the whole project is finalised (the client, 2 Dec):**
- **Units under a company** (several plants per company, each with its own department heads, employees and manpower).
- **Today:** one company = one unit. The Operating Units page only shows the company's own unit name; nothing creates units.
- **Two ways, discussed 2 Dec:**
  - (a) each unit as its own company + a "group" layer for the owner: small, uses what's built
  - (b) true multi-unit inside a company: weeks of work, touches nearly every feature
- **The client's answers that decide it:** one GSTIN or one per unit; shared customers / products / BOMs; stock moving between units; one set of accounts; who sees what.
- **Small bug seen there:** the page's delete sends a company id to the branch delete, so it can't work. Not fixed.

**Paused for these changes:** the delivery-estimate deep test, at round 3 (`delivery-estimate/06-deep-test-log.md`, "PAUSED at round 3").
