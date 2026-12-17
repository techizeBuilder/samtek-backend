# Feature 50: no silent failure, browser test steps (dev test-1)
Restart the backend, reload the app, sign in again.
- **test-1 people:**
  - Company Admin rahulpramanik007007@gmail.com
  - Sales Head testsalesadmin@gmail.com
- **Note:** test-1's dev database is shared with another server (`srv722021`, older code) that also runs the 10-minute pull. With the new cron lock, only one server pulls per run once both run this code. Until then the older one may still pull.
- **Bells sent from scripts on this PC** don't push live (Pusher 400). They appear after a reload.

## Part (a)
| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | Company Admin | Company Settings → **Integrations** | The **Integration health** card on top: IndiaMART account(s), Website, Google Ads, Facebook, each with a status ("No calls yet" / "Off" / "Working") |
| 2 | Company Admin | The card's ⓘ → Hinglish | The explanation switches; stays after a reload |
| 3 | Company Admin | Lead rules card (Lead & Quotation Settings) | A **"Lead connections"** block: 2 / 48 / 5; save 3 / 24 / 4, then reload → kept; put back 2 / 48 / 5 |
| 4 | Company Admin | IndiaMART tab → **Sync** | The card's IndiaMART row: last success now, leads today counted (or the error, if the key is wrong) |
| 5 | Company Admin | Save a **wrong CRM key** on a test IndiaMART account (note the real one first), wait for 2 pulls (~20 min) or press Sync twice | Bell **"IndiaMART (…) not working"** to the CA, Sales Head (and Marketing Head if any), with the error; card row **Not working since …** + the error |
| 6 | Sales Head | The bell | Opens Leads |
| 7 | Company Admin | The bell | Opens Company Settings on the **Integrations** tab |
| 8 | Company Admin | Put the real key back; wait for a pull or press Sync | Bell **"… working again"**; card row back to **Working** |
| 9 | – | Send a website form with test-1's key (I can send it) | Card: Website **Working**, leads today +1 |
| 10 | – | A website form with no mobile and no email | Card: Website last failure now, "A form was sent with no mobile and no email" |
| 11 | – | (I run the quiet check for test-1 with a back-dated last lead) | Bell **"No Website leads since …"**, once; a new website lead clears it |

## Part (b)
| # | Sign in as | Do | You should see |
|---|---|---|---|
| 12 | Company Admin | Integrations → Facebook: note the page token, then **clear it** and save (or I send a test lead for test-1's page with no token) | A Facebook lead that arrives is **kept**: the card's **"Failed leads (1)"**, Facebook **Not working** after 2 |
| 13 | Company Admin | "Failed leads" | The row: Facebook, came at …, tried 0, "Retrying by itself until …", the error "No Page Access Token…" |
| 14 | Sales Head | Leads | A red **"Failed leads (1)"** button; it opens the same list |
| 15 | Salesperson | Leads | No such button |
| 16 | Company Admin | Put the token back, then **Retry now** | "Saved as LD-…" (only with a real Facebook lead; with a test id Facebook refuses: "Still failing") |
| 17 | Sales Head | **Dismiss** a row without a reason, then with "added by hand" | Refused, then moved to the Dismissed tab with your name and reason |
| 18 | – | (I back-date a kept row past 24 h and run the retry job) | Bell **"Facebook lead not saved"**; the row shows "Stopped retrying" |

## Log
- **15 Dec, part (a), the user on test-1:**
  - **Step 1: passed.** The card, IndiaMART Off (test-1 has no IndiaMART account or Facebook page: right).
  - **Step 2: passed** (English / Hinglish, stays after a reload).
  - **Step 3: passed.** 3 / 24 / 4 saved on the server (11:18 am), then 2 / 48 / 5 put back.
  - **Step 4:** a made-up account (Test IM, 9999999999, a wrong key; never the client's real key on dev). Sync: the 401 error message and the last failure time right, but the card said **Working**. Fixed the same day: **Failed once** with the error (see the changes doc). To look at again.
  - **Step 8 (working again)** can't happen without a real key: covered by f50-health only.
- **15 Dec, steps 5–18 run by script on the user's word** (`_f50_parta.mjs`, `_f50_partb.mjs` in the kit), through the running server, on test-1. **All passed:**
  - **5–7:** the 11:50 pull was the 2nd failure: Test IM **Not working since 11:20 am** with the 401 error; one bell each to the CA, Sales Head and Marketing Head; links Integrations tab / Leads / Campaigns.
  - **8:** covered by f50-health only (needs a real key).
  - **9:** website form → LD-13442, Website Working, leads today 1.
  - **10:** no mobile and no email → 400 "Mobile or Email required"; card **Failed once**, "A form was sent with no mobile and no email".
  - **11:** 5 website leads in 30 days; last lead back-dated 49 h → "No Website leads since 13 Dec, 10:54 am" to the three, once (second run 0); a new website lead cleared it.
  - **12:** a made-up page, no token: the lead kept, Facebook sent again → still one row; **Failed once**, then **Not working** + "Facebook not working" bell to the three.
  - **13–15:** the row (Facebook, tried 0, next try in 15 min, until 24 h, "No Page Access Token saved…"); Sales Head 200; salesperson 403 "Only the Company Admin or the Sales Head can see failed leads."
  - **16:** Retry now → "Still failing: No Page Access Token saved…".
  - **17:** no reason → 400 "Say why it is dismissed."; "added by hand" → Dismissed tab, by rahul.
  - **18:** a second lead back-dated past 24 h, the retry job → **failed**, "Facebook lead not saved" to the three.
  - **Put back:** test-1's Facebook settings exactly as before; Test IM removed, IndiaMART off.
  - **Left on test-1 on purpose:** 2 ZZ AutoTest website leads; one Facebook row in Failed leads (stopped retrying), so the card shows "Failed leads (1)" and the Sales Head's red button; dismiss it from the list when done looking.
- **Feature 50 browser test: COMPLETE** (steps 1–4 in the browser, 5–18 by script, 8 by f50-health only).
