# Batch F: features 66, 67: reading Google Ads and Meta ads results (logic note)

*From the client's deck, slides 10, 13, 20 and 21 (phase 3); agreed in the deck review on 11 Dec ([marketing-deck-2-review.md](marketing-deck-2-review.md), "Slide 10"). Written 15 Dec, at the user's call to build now, with settings to fill in when the client gives access. **Decisions below are waiting for the user.***

| Feature | What | Size |
|---|---|---|
| **66** | **Google Ads:** daily spend, clicks, impressions and conversions per campaign / ad group / ad; linking to our campaigns; spend into our figures; reconciliation; alerts | Large (3 slices) |
| **67** | **Meta (Facebook / Instagram ads):** the same, from the Meta Marketing API | Medium (1 slice, after 66) |

**Read only:** the ERP never changes a campaign, a budget or an ad in Google or Meta, and never spends.

---

## Today
- **Spend is typed in by hand:** a Marketing Expense with a campaign is that campaign's spend (feature 47).
  - Every figure reads it: the campaign's spend and cost per lead, the "budget used up" bell, the "cost per lead jumped" bell, the Sales Funnel's cost columns, and an agency's figures (feature 62).
- **The Google Ads and Facebook connections in Company Settings → Integrations bring leads only** (lead-form webhooks). They don't read spend or results.
- **A Google Ads lead-form lead already carries its Google campaign id** (`adRef.campaignId`). A website lead from a Google ad carries nothing (the landing page drops the click id; [deck review, 12 Dec](marketing-deck-2-review.md)).
- **No one sees** clicks, impressions, Google's own conversion count, a paused campaign or a rejected ad in the ERP.

## What changed at Google (checked on Google's pages today)
- **Developer tokens were retired on 9 Sep 2026.** Access is now a level on the **Google Cloud project** that owns the credentials. A token sent in a request is ignored.
- **The levels:**
  - **Test:** automatic when the API is turned on in the project; test accounts only.
  - **Explorer:** applied for on the project's Google Ads API page, "automated review and approval in most cases"; real accounts, **2,880 operations a day**. Read-only reports are not among the things Explorer can't do.
  - **Basic:** 15,000 a day, needs brand verification.
  - **Standard:** an audit; not needed.
- **API version:** **v26** is the latest (14 Oct 2026, works until about Nov 2027). Each major version lives about 12 months; Google asks for at most two upgrades a year.
- **No manager (MCC) account is needed** any more, unless one is used to reach several accounts.
- **What one company costs us:** a few operations a day (one report per level, with the last 8 days together). One Explorer project is enough for every company on the ERP.

## What we can build and test before access
- **Everything:** the settings, the daily pull, the storage, the linking, the spend, the reconciliation, the pages, the alerts and the health line.
- **How it is tested:**
  - with sample replies shaped as Google's documented replies (as the IndiaMART / Facebook pulls are tested);
  - against Google itself with our project's **Test** level and a Google Ads **test account**. Sign-in, every query and the error handling are real; test accounts serve no ads, so the figures are zero.
- **Left for the day access comes:** the client's real account (a short browser test), and Google's limits in practice.

## Who does what outside the code
- **Our side, once** (the user / the senior):
  1. Make a Google Cloud project and turn on the Google Ads API.
  2. Apply for Explorer.
  3. Make a service account and download its key file.
  4. The Super Admin pastes the key into the ERP once.
- **The client's side, per company:**
  - An admin of their Google Ads account adds our service account's email as a user with **Read only** access.
  - They give the 10-digit account number, and the manager account's number if they reach the account through one (e.g. the agency's). If the agency is the admin, the agency does it.
- **Meta (feature 67), the client's side:** a System User with view access to the ad account and a non-expiring token with `ads_read`; the ad account id (`act_…`).

---

## Feature 66: Google Ads
### Proposal
1. **Settings:**
   - **The Super Admin:** the service account key, for the whole ERP.
   - **The Company Admin:** Company Settings → Integrations → a new **"Google Ads reporting"** card: the account number, the manager account number (optional), On / Off, and a **"Test connection"** button.
   - **"Test connection" answers in plain words:** connected (the account's name, currency and time zone), our email not added yet, wrong number, project not approved for real accounts yet, Google not reachable.
   - **The key is stored encrypted.** It is never sent back to the page; the card shows only "saved".
2. **The daily pull, 6:30 (India time):**
   - **What it reads:** yesterday, plus the 7 days before it again (Google adds late conversions and corrects spend), for each campaign, ad group and ad: cost, impressions, clicks, conversions and conversion value, and each one's status. For ads it also reads the approval (approved / limited / disapproved).
   - **The first time it is switched on:** the last 90 days.
   - **Runs** under the cron lock, as every job.
   - **Every run is recorded on the integration health card** (feature 50): a failure is never silent, and the bells follow feature 50's rules.
3. **Linking:** a Google campaign belongs to one of our campaigns (several Google campaigns may share one of ours).
   - Linked on the campaign's page, from a list of the account's campaigns; one with the same name is suggested.
   - **"Not linked":** Google campaigns with spend that belong to none of ours are listed with their spend, so no spend goes missing.
4. **Spend:**
   - Google's daily cost becomes the linked campaign's spend, as **one locked expense per campaign per day** (category "Ads Cost", marked "from Google Ads"), rewritten by each pull.
   - So every report and bell that reads spend works unchanged.
5. **What people see:**
   - **The Campaigns page:** spend, impressions, clicks, CTR, cost per click, Google's conversions, our leads, cost per lead.
   - **A campaign's page:** the last 30 days day by day, and its ad groups and ads with their status.
   - **The Marketing Dashboard:** a line, "Yesterday on Google Ads: ₹ … · clicks … · leads …".
6. **Reconciliation, per month:**
   - Google's cost.
   - Ad spend typed in by hand on linked campaigns (a possible double entry).
   - The agency's approved bills for that month.
   - Unlinked Google spend.
   - Google's conversions against the leads the ERP received for the linked campaigns. A big gap points to lost leads or broken tracking.
7. **Alerts** (deck slide 20), to the campaign's owner and the Marketing Head, once per campaign per change / day:
   - **Status out of step:** a linked campaign paused or removed in Google while it runs in the ERP, or running in Google while paused / ended in the ERP.
   - **An ad disapproved or limited** by Google's policy.
   - **Delivery dropped:** yesterday's impressions under half of its 7-day average (only campaigns averaging at least 100 a day).
   - **The thresholds** sit on the Company Admin's lead rules card, as the other bells' do.

### Decisions
| | Question | Recommendation |
|---|---|---|
| **A** | Order | **Google first** (feature 66, 3 slices), then **Meta** (feature 67) using the same storage, pages and alerts |
| **B** | Credentials | **One service account for the ERP** (the Super Admin pastes its key once, kept encrypted); **each company enters only its account number(s)** in Company Settings. A company's own Google sign-in is not built now |
| **C** | What and how often | **Daily at 6:30:** yesterday plus the 7 days before it again; campaign, ad group and ad; cost, impressions, clicks, conversions, value, statuses; **90 days back** the first time |
| **D** | Linking | **A Google campaign → one of our campaigns,** picked on the campaign's page (same name suggested); a "Not linked" list with spend. **Lead matching stays as it is** (source + optional ad ids) |
| **E** | Spend | **Google's cost is the linked campaign's spend** (a locked expense per day, rewritten by each pull). For a linked campaign, **new hand "Ads Cost" entries for days Google covers are refused**; older ones are shown in the reconciliation as possible double entries. Other costs (agency fee, design, video …) are typed in as today |
| **F** | GST | **Google's figure as it is (before GST),** labelled so. Google's invoice adds GST; adding it in the ERP can be a setting later if the client wants all-in figures |
| **G** | Reconciliation | **A monthly view only,** no bell |
| **H** | Google's conversions against our leads | **Shown side by side** (campaign row and the reconciliation); no bell at first |
| **I** | Alerts | **Status out of step, ad disapproved / limited, delivery dropped** (under 50% of the 7-day average, at least 100 a day), to the owner + the Marketing Head; thresholds on the lead rules card. **Pull failures:** feature 50's health card and bells (the Marketing Head added to them, as agreed on 11 Dec) |
| **J** | Who sees it | **The same people as Campaigns** (the Campaigns tick; the Company Admin). Settings: the Company Admin; the platform key: the Super Admin |
| **K** | How long kept | **25 months** of daily rows (a year compared with the year before), then they go by themselves. The locked spend expenses stay, as all expenses do |
| **L** | Testing before access | **Sample replies + a Google test account** under our Test-level project; the client's real account later, in a short browser test |
| **M** | API version | **v26** (the latest), one setting in the code; moving to the next version is a yearly maintenance task |

### Slices
1. **Connection:** the settings (Super Admin key, Company Admin card, Test connection), the daily pull and its storage, the health line.
2. **Use:** linking, spend into the figures, the refusal of double hand entries, the Campaigns page figures, a campaign's daily view, the reconciliation.
3. **Alerts:** the three bells, their settings, the Marketing Dashboard line. **BUILT 19 Dec** ([plan](66-google-ads-slice3-plan.md) · [changes](66-google-ads-slice3-changes.md) · [test](66-google-ads-slice3-test-roadmap.md)).

---

## Feature 67: Meta (after 66)
### Proposal
- **Settings:** the Company Admin's card in Company Settings: the ad account id and the System User token (kept encrypted, never sent back), On / Off, Test connection.
  - **One check first:** if the company's Facebook lead connection already uses a Meta app, that app only needs `ads_read` added.
- **The daily pull, 6:40:** the same days and levels (campaign, ad set, ad): spend, impressions, clicks, and leads as Meta counts them, plus each ad's status (including "disapproved").
- **The rest as Google:** linking, spend, reconciliation, pages, alerts.

### Decisions
| | Question | Recommendation |
|---|---|---|
| **N** | Meta's credentials | **Each company's own System User token + ad account id** (Meta has no read-only service account like Google's); kept encrypted |
| **O** | The rest | **The same rules as Google** (C–M), with Meta's names (ad set for ad group) |

---

## OPEN again (the user, 19 Dec): whose Google key
- **Decision B** (one service account for the ERP, the Super Admin pastes its key; each company only its account number) is **re-opened**: the user will ask the client. The user's view: an API used at company level is set by the Company Admin (as IndiaMART); most likely the client wants **each company its own key**.
- **What each choice means** (explained to the user 19 Dec): with the ERP key, a company only enters its account number and its Google Ads admin adds the ERP's email as Read-only (Google approves the API for the software's Cloud project once). With each company's own key, every company makes its own Google Cloud project, gets Google's API approval (Explorer) and uploads its service account key on its card. A middle way: the ERP key, and a company may paste its own instead.
- **Built today:** the ERP key. The browser test of the Google card (walkthrough 1.12–1.18) waits for the answer.

## Feature 67 build (19 Dec)
- **Two slices** (the logic said one): slice 1 = connection + pull ([plan](67-meta-ads-slice1-plan.md) · [changes](67-meta-ads-slice1-changes.md) · [test](67-meta-ads-slice1-test-roadmap.md)), **BUILT 19 Dec**; slice 2 = use + alerts, reusing 66's services made two-platform: **BUILT 19 Dec** ([plan](67-meta-ads-slice2-plan.md) · [changes](67-meta-ads-slice2-changes.md) · [test](67-meta-ads-slice2-test-roadmap.md)). **Batch F is complete.**
- **Meta's API v27.0** (the latest, 4 Nov 2026). **Meta's leads** = the "lead" action, else the lead-form count.

## Build order
- **66 slice 1, then 2, then 3, then 67.** Each slice gets its own plan, tests and browser steps.
- **The client's real accounts** are tested whenever access comes. Until then, Campaigns keep working with hand-entered spend, as today.
- **To send the client now:**
  - the "client's side" steps above;
  - the questions already waiting: who is admin of the Google Ads and Meta accounts (the client or the agency), and whether view-only access is fine.
