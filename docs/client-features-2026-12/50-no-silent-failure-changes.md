# Feature 50: no silent failure (changes)
12 Dec 2026. Logic note and decisions A–H (IVR left out): [50-no-silent-failure-logic.md](50-no-silent-failure-logic.md). Plan: [50-no-silent-failure-plan.md](50-no-silent-failure-plan.md).

## Part (a): log, health, bells, card, cron lock (BUILT 12 Dec)

### What it does
- **Every pull and every webhook call** of IndiaMART (10-minute pull, Sync button, push), the website form, Google Ads and Facebook is **recorded per company**: OK / failed, leads saved, skipped, the error. Records are removed after 90 days.
- **"<connection> not working"** bell after **2 failures in a row** (setting).
  - Goes to the Company Admin, Sales Head and Marketing Head; the message carries the error and since when.
  - At most **once a day** per connection while it keeps failing.
  - The first success after it → **"<connection> working again"**.
- **"No <connection> leads since …"** bell (checked hourly) when a connection that **usually brings leads** (at least 5 in the last 30 days) has brought **none for 48 hours** (settings).
  - Once, until a lead comes again.
  - A switched-off connection is never "quiet".
- **Integration health card** at the top of Company Settings → Integrations (the Company Admin).
  - One row per connection: **Working / Not working since … / Quiet since … / No calls yet / Off**, last success, last failure + its error, leads today, last lead.
  - Refreshes every 5 minutes; an ⓘ in English / Hinglish.
- **The 10-minute IndiaMART / IVR sync now has a cron lock** (one server per run, 8-minute lease). Two servers on one database no longer both pull, which could get an IndiaMART key blocked (more than 5 calls a minute).
- **The settings** are on the Company Admin's lead rules card, under "Lead connections": "Not working" after 1–10 failures (2), "Quiet" after 12–168 hours (48), only if it brought at least 1–100 leads in 30 days (5).
- **Bell links:**
  - Company Admin → Company Settings → Integrations (the page now opens the tab named in `?tab=`).
  - Sales Head → Leads.
  - Marketing Head → Campaigns.

### Rules worth knowing
- **IndiaMART accounts are tracked by seller mobile** (one account may have a different name in each company). The bell shows the account name.
- **An IndiaMART push never resets the pull's failure count.** A working push can't hide a broken pull key. A push that saves leads still moves the account's "last lead" time (so it doesn't look quiet).
- **What's logged on each door:**
  - **Website:** a form sent with no mobile and no email counts as a **failure** (a broken form). A call with an unknown key (401) isn't logged: there's no company to file it under.
  - **Facebook:** each lost lead is logged as a failure with the reason (no Page Access Token / Facebook refused the fetch / Facebook unreachable / the save failed). A lead for a page no company has switched on isn't logged.
  - **Google Ads:** the one-time test call isn't logged.
- **Logging never stops a lead being saved:** any error inside it is only written to the server log.
- **IVR is left out** (not in use: the client uses a different platform). Its code is unchanged.

### Files
| What | Where |
|---|---|
| Log (90-day TTL) | `models/IntegrationLog.js` (new) |
| Health per company + connection + account | `models/IntegrationHealth.js` (new) |
| `recordRun`, `runQuietCheck`, `healthView`, recipients, settings | `services/integrations/integrationHealth.js` (new) |
| The doors call `recordRun`: background sync (IndiaMART), Sync button, IndiaMART push (`streak: false`), website, Google Ads, Facebook | `controllers/leadController.js` |
| The 3 settings (validated 1–10 / 12–168 / 1–100) | `controllers/leadController.js` (`saveLeadDiscipline`), `models/AdminSettings.js`, `services/leads/leadDiscipline.js` (`DEFAULT_DISCIPLINE`) |
| Cron lock on the 10-minute sync; hourly quiet check (`5 * * * *`, India time, locked) | `index.js` |
| `GET /api/admin-settings/integrations/health` (Company Admin) | `controllers/adminSettingsController.js`, `routes/adminSettingsRoutes.js` |
| **Client:** the Integration health card | `components/settings/IntegrationHealthCard.jsx` (new), `components/settings/IntegrationsSettings.jsx`, `api/adminSettingsApi.js` |
| **Client:** "Lead connections" settings | `components/leads/leadDiscipline.jsx` |
| **Client:** `?tab=` opens a tab | `pages/hrms/CompanyAdmin/CompanySettings.jsx` |

### Tests
- **f50-health: 42 passed.**
  - **Bells:** streaks (1 → none, 2 → one bell each to CA / Sales Head / Marketing Head, 3 → none, success → "working again" once); the daily repeat after 24 hours; a push leaves the pull streak alone.
  - **Log:** rows + 90-day expiry.
  - **Settings:** save + validation; a threshold of 3 honoured.
  - **Quiet:** 4 leads / 24 hours → one bell, no repeat, cleared by a new lead, never when switched off; under the minimum → none.
  - **Card:** statuses; GET allowed for the CA, refused for the Sales Head.
  - **Webhooks:** website success logged with saved 1; no mobile / email = a logged failure; unknown key = nothing logged; Facebook with no token = a logged failure with the reason.
- **Regression:** f49-autoassign 35, f47-control 48.
- **Skipped (not touched):** f47-leads, f47-campaigns, f47-funnel, phpimport (the IndiaMART lead builder is unchanged).

## Part (b): keep, retry, Failed leads (BUILT 12 Dec)

### What it does
- **A lead that reached us but couldn't be saved is kept, per company,** instead of being lost:
  - a **Facebook** lead whose details fetch failed (no / expired page token, Facebook refused, unreachable)
  - a **website / Google Ads / IndiaMART push** lead our own save failed on
- **Retried by itself every 15 minutes for 24 hours,** through the same code that builds the lead on arrival.
  - The provider's id (Facebook leadgen id, Google lead id, IndiaMART query id) is the resend check, so a retry or a resend **never makes a second copy**.
  - A Facebook retry uses the company's current token, so **fixing the token is enough**.
  - Facebook / Google sending the same lead again updates the open row, not a new one.
- **After 24 hours** the row becomes **failed**, and a **"<connection> lead not saved"** bell goes to the Company Admin, Sales Head and Marketing Head (buyer name / mobile and the error).
- **The Failed leads list** (Open / Saved / Dismissed tabs, server-side pages):
  - shows when it came, tries, last try, until when it retries, the error
  - **Retry now**
  - **Dismiss** (a reason required)
  - a saved row shows the lead code and whether the automatic retry or a person saved it
  - **Company Admin:** the Integration health card's "Failed leads (N)".
  - **Sales Head:** a red **"Failed leads (N)"** button on the Leads page, shown only when something is waiting.
  - Others get 403; another company sees none.
- **Multi-company keys:** when one company's save fails, the others still get their lead (`fanOutLeadToCompanies` onError); only the failed company's lead is kept.
- **Website form:** a lead kept on our side answers **"Received; it will be saved shortly"** (success), so the landing page doesn't send it a second time through its fallback.
- **Retries never ring "not working":** they're logged with how = retry and don't add to the failure count. A retry that saves a lead moves the connection's "last lead" time.

### Rules worth knowing
- **The website key is never kept** (only the form's own fields).
- **The list doesn't send the stored payload** to the browser.
- **A retried lead gets no integration "people list" pick.** Auto-assign (feature 49) applies as usual when it's on; otherwise the lead arrives unassigned for the Sales Head.
- **Rows are claimed one server at a time** (two servers on one DB can't retry the same row twice). The job itself has a cron lock.

### Files
| What | Where |
|---|---|
| Kept leads | `models/FailedLead.js` (new) |
| keepFailed, runRetries, retryNow, dismiss, listFailed | `services/integrations/failedLeads.js` (new) |
| Each door's "payload → lead fields" moved out unchanged (+ the Facebook fetch) | `services/integrations/leadBuilders.js` (new) |
| `fanOutLeadToCompanies` exported + `onError`; the doors keep failed leads (`keepOnError`); website / Google / Facebook use the builders; the Failed leads handlers | `controllers/leadController.js` |
| `GET /api/leads/failed`, `POST /api/leads/failed/:fid/retry`, `POST /api/leads/failed/:fid/dismiss` | `routes/leadRoutes.js` |
| The 15-minute retry job (cron lock `failedLeadRetry`) | `index.js` |
| The open count on the card | `services/integrations/integrationHealth.js` (`failedOpen`) |
| **Client:** the list, its count, the Sales Head's button | `components/leads/FailedLeads.jsx` (new), `components/settings/IntegrationHealthCard.jsx`, `pages/sales/Leads.jsx` |

### Tests
- **f50-retry: 35 passed.**
  - **onError:** one company fails, the other still saves; without onError it still throws.
  - **Facebook:** without a token, kept via the real webhook, one row even when resent.
  - **The retry job:** tries once, not again before it's due; after 24 h failed + one bell each.
  - **Saved by the retry:** a kept website lead (its source kept, the key never stored), once; Google and IndiaMART saved by the retry with the webhook's fields, with no second copy.
  - **Claims:** two runs at once → tried once.
  - **The list:** CA / Sales Head allowed, salesperson 403, another company sees none; saved tab; Retry now "Still failing"; dismiss needs a reason; a dismissed one can't be retried; the card count.
- **Regression:** f50-health 42, f49-autoassign 35, f47-campaigns 62.

## Change from the browser test (15 Dec 2026)
- **Found by the user, step 4:** after one failed Sync with a wrong CRM key, the card said **Working** for an account that had never worked, and hid the error. Below the "Not working" limit every connection counted as Working.
- **Fixed on the user's word:** a connection whose last call failed, below the limit, now shows **Failed once** (amber; "Failed N times" if the limit is above 2) with the error under it. It turns back to **Working** at the next success. The bells, the limit and the Marketing Dashboard (it looks only at Not working) are unchanged.
- **Where:** `services/integrations/integrationHealth.js` (`healthView`, status `failed`), client `components/settings/IntegrationHealthCard.jsx` (the chip, the error, a line in the ⓘ in both languages).
- **Tests:** f50-health **45** (3 new checks: one failure → Failed once with its error; two under a limit of 3 → still Failed; a success → Working), f59-marketing-dashboard 30.
