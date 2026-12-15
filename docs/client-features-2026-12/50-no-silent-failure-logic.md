# Feature 50: no silent failure (logic note)

*From the client's deck (slide 3 rule 5; slides 19, 20). Agreed 11 Dec ([marketing-deck-2-review.md](marketing-deck-2-review.md), rule 5): integration log, retry, bells, "gone quiet", health card. First item of batch A. Started 11 Dec, written 12 Dec. **Decided 12 Dec (the user): A–H as recommended, with IVR left out**. **Both parts BUILT 12 Dec** ([changes](50-no-silent-failure-changes.md)) (the IVR integration was only built, it isn't in use: the client uses a different calling platform).*

## What happens today (read from the code)

**Leads arrive by 6 automatic doors.** When something fails, almost always the only trace is a line in the server log, which nobody reads.

### The 10-minute background sync (`runBackgroundApiSync`, `controllers/leadController.js` ~2290; scheduled in `index.js` ~489)
- **No cron lock.** Other jobs use `withCronLock`; this one doesn't.
  - Two servers on one database both pull. On dev, `srv722021` (older code) shares the dev DB.
  - IndiaMART blocks a key for 15 minutes after more than 5 calls in a minute.
- **IndiaMART:** accounts are grouped by mobile + key and pulled once.
  - **A failed pull** (wrong / expired key, too soon, IndiaMART down) → `console.error`, `continue`. The account's `lastSyncedAt` stays as it was. **No record, no bell.**
  - Each pull asks for 3 days, so a short outage heals itself. **A broken key never does.** A key expires after 7 days unused.
- **IVR (Acefone):** `fetch` with **no timeout**; errors → `console.error`. `ivr.lastSyncedAt` is set on success.

### The webhooks (they push to us)
| Door | On a problem | Lost? |
|---|---|---|
| **Website** (`receiveWebsiteWebhook` ~1797) | 400 no key / 401 invalid key / 500 error | **The client's page** (pulverizer landing page, 4 Dec copy) tries its own PHP forwarder, then our address directly. If both fail, the visitor sees "Submission failed… call us / WhatsApp", and an **email copy** goes out separately. Nothing is kept on our side. |
| **IndiaMART push** (~1880) | 401 / 400 / 500 | The pull (3-day window) catches anything missed for the same account |
| **Google Ads** (~1952) | 401 key mismatch / 500 error | Depends on Google resending. A lead form without our webhook never reaches us. |
| **Facebook** (~2085) | **Answers 200 first, then processes.** Drops the lead with only a log line when: no page id; no company has the page on; **no page token**; **Graph API error (e.g. expired token)**; fetch failure | **Yes, silently.** Facebook won't resend (it got 200), and the `leadgen_id` isn't kept, so the lead can't be fetched again (Facebook keeps leads ~90 days). |
| **IVR call log** (`receiveIvrCallLog` ~1723) | 400 / 401 / 500 | Saves a call record, not a lead. Out of scope. |

### The Sync buttons
- IndiaMART and IVR **show the error** to the person who pressed them (502 with the reason). Fine as it is.

### What we can build on
- **`lastSyncedAt` is kept per channel** on the company's integration settings (`ApiSettings`): IndiaMART per account + overall, IVR, Google Ads, Facebook.
- **The Integrations page** (`components/settings/IntegrationsSettings.jsx`) shows it **only for IndiaMART accounts** ("Last synced …").

## The proposal

### 1. Integration log
- **One record per pull or webhook call, per company:** channel (IndiaMART account / Website / Google Ads / Facebook / IVR), how (pull / push / button), OK or failed, leads saved, skipped, the error (short), time.
- **Removed after 90 days automatically** (TTL), so it stays small.
  - About 150 records a day per IndiaMART account (one every 10 minutes) + one per webhook lead.
- **Indexed** by company + channel + time.
- A call with an unknown key (401) has no company to file under, so it's not logged.

### 2. Keep and retry a lead that failed to save
- **Facebook:** when the details fetch fails (token missing / expired, Graph error, timeout), keep the `leadgen_id`, page and form ids.
- **Website / Google Ads / IndiaMART push:** when **our own save** fails (a 500), keep the payload as received.
- **Retry:** every 15 minutes for 24 hours (a background job with a cron lock), through the same code that builds the lead today.
  - Rule 1's resend check (same provider id) still applies, so a retry never makes a second copy.
- **After 24 hours** it waits in a **"Failed leads"** list: when, which door, the error, the buyer's name / mobile if we have them.
  - **Retry now**
  - **Dismiss** (a reason required)
  - Once saved, it links to the lead.
- Not kept: a call with a bad key, or a Facebook page no company has switched on (no company to give it to).

### 3. Bells (Company Admin + Sales Head + Marketing Head: slide 20)
| Bell | When | How often |
|---|---|---|
| **"IndiaMART account 1 not working"** (any connection) | **2 failures in a row** (e.g. "key rejected since 10:20") | At most once a day per connection |
| **"… working again"** | The first success after a "not working" bell | Once |
| **"No website leads since Monday"** (gone quiet) | A connection that **normally brings leads** (at least 5 in the last 30 days) has brought **none for 48 hours** | Once, until a lead comes again |
| **"Lead not saved"** | A kept lead is still failing after 24 hours (now in Failed leads) | One bell per lead |

- **Thresholds on the Company Admin's lead rules card:** 2 failures, 48 hours, 5 leads.
- Each connection keeps a small **health record** (last success, last failure + error, failures in a row, last lead time, bells sent) so the bells ring once.

### 4. Integration health card (top of the Integrations page)
- **One row per connection:**
  - status: **Working** / **Not working since …** / **Quiet since …** / **Off**
  - last success
  - last failure + its error
  - leads today
  - last lead at
- **Failed leads:** count + a link to the list.
- **Who sees what:** the Integrations page is the Company Admin's. The **Failed leads list** is also open to the **Sales Head**, so they can retry or add the lead by hand. The Marketing Head gets the bells.

### 5. Two fixes found while reading
- **A cron lock on the 10-minute sync** (`withCronLock`, as other jobs have): one server per run, so a second server can't double-pull and get IndiaMART keys blocked.
- ~~A 15-second timeout on the IVR pull~~: **dropped** (IVR not in use; its code stays as it is).

### Worked example
- **Tuesday 10:20:** Facebook's page token expires. A lead comes in at 10:25.
  - The Graph fetch fails, so the lead is kept as "retrying", and the log records Facebook failed (1).
- **10:40:** a second lead fails the same way, so it's 2 in a row → **bell to the CA, Sales Head and Marketing Head:** "Facebook not working since 10:25: token expired."
  - The health card shows Facebook **Not working since 10:25**.
- **The 15-minute retries keep failing.** The Company Admin pastes a new token at 12:00.
  - The next retry saves both leads (LD-…, LD-…), auto-assign runs as usual, and a **"Facebook working again"** bell is sent.
- **If nobody fixed it:** on Wednesday 10:25 both leads move to **Failed leads**, with a "Lead not saved" bell each. Facebook still has them, so **Retry now** works after the token is fixed.

## Decisions for you (my recommendation first)
| | Question | Recommendation |
|---|---|---|
| **A** | Log every pull / webhook call per company, kept 90 days? | **Yes**, as part 1 |
| **B** | Which failed leads are kept and retried? | **Facebook fetch failures + any webhook lead our own save failed on** (website, Google Ads, IndiaMART push). 15 minutes for 24 hours, then the Failed leads list. |
| **C** | Who gets the bells? | **Company Admin + Sales Head + Marketing Head** (slide 20) |
| **D** | "Not working" rule | **2 failures in a row; at most once a day per connection; a "working again" bell** |
| **E** | "Gone quiet" rule | **48 hours with no lead, only for connections with at least 5 leads in the last 30 days.** Calendar hours (leads come on Sundays too); settings on the lead rules card. |
| **F** | Who sees the health card and the Failed leads list? | **Card: Company Admin** (Integrations page). **Failed leads list: Company Admin + Sales Head** (retry, dismiss with a reason, open the lead). |
| **G** | Cron lock on the 10-minute sync + IVR timeout? | **Yes** (small; prevents blocked IndiaMART keys). **Decided: the cron lock only; IVR left out** |
| **H** | Build order | **Two parts:** (a) log + health records + bells + card + the two fixes; (b) keep / retry + Failed leads list |

## Not in this feature
- **The landing page's dropped fields** (source, form name, page URL, UTM, gclid). Found 12 Dec: the page collects them but doesn't send them. That's a correction for slides 4 / 11 / rule 2 (see the deck review), with its own small change on both sides.
- Google / Meta ad-account data (the API phase, slide 10).
- The IVR call log (records calls, not leads).
- **IVR as a whole** (the user, 12 Dec): built but not in use; the client uses a different platform. No log, bells or health row for it; its code is unchanged.
