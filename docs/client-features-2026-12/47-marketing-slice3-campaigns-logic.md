# Feature 47, slice 3: Campaigns and spend (logic)

*From the client's blueprint, slides 12, 13, 14, 17–20 (campaign register, spend, CPL / cost per order / ROAS, platform comparison). Research: [47-marketing-research.md](47-marketing-research.md). Slice 2 (the Sales Funnel) is built; this slice adds the money spent to it. Written 9 Dec. **Decided 9 Dec (the user): A–K as recommended.** **Built 9 Dec:** [47-marketing-slice3-changes.md](47-marketing-slice3-changes.md) (its "Differences" lists what changed while building).*

## The client's answers this builds on (9 Dec)
- **Spend is entered by hand** by the Company Admin or the Marketing Head (no ad-account API; Meta / Google APIs later).
- **IndiaMART's cost** is entered as a value, like any spend.
- **There is an agency, with no login:** its work is entered by the Marketing Head (slice 4 handles its deliverables).
- **Website leads:** the landing page sends its **page name as the lead's source** ("Landing Page 1"). Meta / Google leads come through their own lead forms.

## How it is today
- **Marketing Expenses** (Marketing → Marketing Expenses): category (15 fixed ones: Ads Cost, SEO Cost, Marketing Platform Cost …), amount, date, notes. **Not tied to anything**; dev has 1 entry.
- **Google Ads lead form:** the campaign name and id arrive, but only go into the lead's history note.
- **Facebook lead form:** only the form id arrives (into the note too).
- **No campaign anywhere,** so no cost per lead or return on spend.

## The design

### 1. A campaign
A **campaign** is one thing money is spent on to get leads. On the new **Marketing → Campaigns** page:

| Field | What | Example |
|---|---|---|
| **Platform** | Meta (Facebook / Instagram), Google Ads, YouTube, IndiaMART, TradeIndia, Website (landing page), SEO, Event / Exhibition, Other | Meta |
| **Product** | a product group from the Sales Funnel settings, or "All products" | Masala / Spice |
| **Region** | a state, or "All India" | Uttar Pradesh |
| **Objective** | Leads, Awareness, Retargeting, Other | Leads |
| **Dates** | starts on; ends on (empty = still running) | 1 Nov 2026 → |
| **Monthly budget** | optional, ₹ | ₹20,000 |
| **How its leads are found** | part 3 | source "Facebook Ads" + form id 1234 |
| **Status** | Planned / Live / Paused / Ended (from the dates, Paused by hand) | Live |

**The name is built for you** in the deck's format (slide 12): `PLATFORM_PRODUCT_REGION_OBJECTIVE_MON-YYYY`
→ `META_MASALA-SPICE_UP_LEADS_NOV-2026`. Unique per company (a second one the same month gets `-2`).

### 2. Spend
**Spend is a marketing expense tied to a campaign** (decision A). One place to enter money, so it is never counted twice:
- The **Marketing Expenses** form gets a **Campaign** field (optional). An expense with a campaign is that campaign's spend; one without is general marketing cost (shown, not in any campaign's figures).
- The **Campaigns page** has **"Add spend"** on each campaign: it saves the same kind of expense (category "Ads Cost" by default, changeable). So the Company Admin, who has no Marketing Expenses page, can enter spend too.
- **Spread over months** (for a yearly fee, e.g. IndiaMART's subscription): enter the amount and the months it covers; it is saved as **one expense per month**, the amount split evenly (paise rounded into the last month). ₹1,20,000 for April 2026 – March 2027 → ₹10,000 each month.
- **Which months count:** an expense counts in the month of its date. A period's spend = the expenses dated inside it.

### 3. Which campaign a lead belongs to (decision C)
A lead carries **at most one campaign**. It gets it in one of three ways:

| How | When | Example |
|---|---|---|
| **Automatically, when the lead comes in** | the lead's **source** is the campaign's source, the lead's date is within the campaign's dates, and, if the campaign has an **ad id** (Google campaign id or name, Facebook form id), the lead carries that id | every IndiaMART lead from 1 Apr → the IndiaMART campaign; Facebook form 1234 → the Meta Nov campaign; source "Landing Page 1" → the landing page campaign |
| **"Link past leads"** on a campaign | the same rule, for leads already in the ERP within the campaign's dates that have no campaign | an IndiaMART campaign created today, starting 1 April, picks up this year's IndiaMART leads |
| **By hand on the lead** | a head picks it (decision H) | a phone enquiry that mentions the Facebook ad |

- **If two live campaigns fit a lead equally,** the lead gets **none** and shows in "No campaign" (to pick by hand). Example: two Meta campaigns with the same source and no form ids.
- **A campaign picked by hand is never changed** by the automatic rule or by "Link past leads".
- **Unlinking:** a head can clear a lead's campaign (by hand).
- **New on the lead forms' leads** (decision I): the Google Ads webhook keeps the **campaign id and name**, the Facebook webhook the **form id**, on the lead itself (today only in the note), so the rule can use them.

### 4. The figures (slide 19)
For a period, with the Sales Funnel's rule for leads (the leads **created** in the period, how far they've got by today):

| KPI | How it's worked out |
|---|---|
| **Spend** | the campaign's expenses dated in the period |
| **CPL** (cost per lead) | Spend ÷ the campaign's leads |
| **Qualified CPL** | Spend ÷ its qualified leads |
| **Cost per order** | Spend ÷ its won leads |
| **ROAS** (return on ad spend) | **Billed (Pakka)** of its leads' orders ÷ Spend, shown as "3.0×" |
| **Budget used** | Spend ÷ (monthly budget × months in the period) |

- **Money rule (2 Dec):** ROAS uses the **Pakka bills only**, never the deal value or the cash (decision D). A deal with a cash part therefore shows a lower ROAS than the real one; the ⓘ says so.
- **No spend in the period** → CPL, cost per order and ROAS show "–", not 0.
- **A whole month's spend counts** even early in the month (decision E): on 9 December, December's ₹20,000 is set against 9 days of leads, so this month's CPL looks high until the month ends. The ⓘ says so.
- **Total CPL** = all campaign spend ÷ **all** the period's leads (also those with no campaign); "No campaign" rows show leads but no money.

### 5. Where it shows
- **Marketing → Campaigns** (new page; also in the Company Admin's menu):
  - the register: name, platform, dates, status, budget; add / edit / pause / end
  - per campaign for the chosen period: spend, budget used, leads, qualified, won, Billed, CPL, qualified CPL, cost per order, ROAS
  - "Add spend", "Link past leads", the campaign's spend list
  - Download CSV
- **The Sales Funnel** (slice 2):
  - two new breakdown tabs: **Campaign** and **Platform** (Meta vs Google vs YouTube vs IndiaMART vs Website …, slide 20's "platform comparison"), each with Spend, CPL, cost per order, ROAS
  - new KPI tiles when the period has spend: **Spend, CPL, Cost per order, ROAS**
  - a **Campaign** filter
- **The lead:** a "Campaign" line (name, how it was linked: automatic / by hand), changeable by the heads.
- **Every figure has an ⓘ**, English / Hinglish.

## Worked example (hand-worked; the test suite checks these exact numbers)
**Period: November 2026.** Three campaigns:

| Campaign | Platform | How its leads are found | November spend |
|---|---|---|---|
| **C1** `INDIAMART_ALL-PRODUCTS_ALL-INDIA_LEADS_APR-2026` | IndiaMART | source IndiaMART, from 1 Apr 2026 | yearly fee ₹1,20,000 spread Apr 2026 – Mar 2027 → **₹10,000** |
| **C2** `META_MASALA-SPICE_UP_LEADS_NOV-2026` | Meta | source Facebook Ads + form id 1234, 1–30 Nov | Ads Cost ₹15,000 + Graphics Cost ₹5,000 = **₹20,000** |
| **C3** `WEBSITE_FLOUR-MILL-ATTA_ALL-INDIA_LEADS_NOV-2026` | Website | source Landing Page 1, from 1 Nov | **₹6,000** |

Also: a ₹3,000 "Video Shooting Cost" with no campaign (general cost, not in any campaign's figures).

**The 15 leads created in November:**
| Leads | Source | Linked to | Qualified | Won | Billed (Pakka) |
|---|---|---|---|---|---|
| I1–I6 | IndiaMART | C1 (automatic) | I2, I3 | I3 | ₹1,18,000 |
| F1–F4 | Facebook Ads, form 1234 | C2 (automatic) | F1, F2 | F2 | ₹59,000 (its order also has a Kachha bill, not counted) |
| W1–W3 | Landing Page 1 | C3 (automatic) | W1 | – | – |
| F5 | Facebook Ads, form 9999 | none (no campaign has that form) | – | – | – |
| R1 | Reference | C2 **by hand** (the caller saw the ad) | R1 | – | – |

**Per campaign:**
| | Spend | Leads | Qualified | Won | Billed | CPL | Qualified CPL | Cost per order | ROAS |
|---|---|---|---|---|---|---|---|---|---|
| C1 IndiaMART | ₹10,000 | 6 | 2 | 1 | ₹1,18,000 | ₹1,667 | ₹5,000 | ₹10,000 | **11.8×** |
| C2 Meta | ₹20,000 | 5 (F1–F4, R1) | 3 | 1 | ₹59,000 | ₹4,000 | ₹6,667 | ₹20,000 | **2.95×** |
| C3 Website | ₹6,000 | 3 | 1 | 0 | – | ₹2,000 | ₹6,000 | – | **0×** |
| No campaign | – | 1 (F5) | 0 | 0 | – | – | – | – | – |
| **Total** | **₹36,000** | **15** | **6** | **2** | **₹1,77,000** | **₹2,400** | ₹6,000 | ₹18,000 | **4.92×** |

- CPL C1 = 10,000 ÷ 6 = 1,666.67 → **₹1,667**. C2 = 20,000 ÷ 5 = **₹4,000**. Total = 36,000 ÷ 15 = **₹2,400**.
- ROAS C1 = 1,18,000 ÷ 10,000 = **11.8×**; C2 = 59,000 ÷ 20,000 = **2.95×**; total = 1,77,000 ÷ 36,000 = 4.916… → **4.92×**.
- The ₹3,000 video cost is not in any figure above. The Marketing Expenses page still shows it.
- **Budget used:** C2 with a ₹20,000 monthly budget → 20,000 ÷ 20,000 = **100%**.

**By platform** (the same numbers, as C1–C3 are one per platform): IndiaMART ₹10,000 / 6 / 11.8×; Meta ₹20,000 / 5 / 2.95×; Website ₹6,000 / 3 / 0×.

**"Link past leads" on C1, created on 9 Dec with start 1 April:** every IndiaMART lead from 1 April with no campaign gets C1; a lead linked to C2 by hand is left alone; leads before 1 April are left alone.

## What dev / production would show
- **test-1 / production:** 93% of leads are IndiaMART. One IndiaMART campaign from 1 April + its yearly fee gives IndiaMART's **cost per lead and cost per order straight away**; this is the most useful figure of the slice.
- **Meta / Google:** no lead from their forms on dev yet; their campaigns fill as leads arrive.

## Speed (growing data)
- **Linking a lead** when it comes in: one read of the company's live campaigns (a handful), no per-lead query loop.
- **"Link past leads":** one update over the campaign's date range and source, using the lead index (company + created date).
- **The figures:** spend = one grouped query over the period's expenses (index company + date, exists); the leads part reuses the Sales Funnel's one grouped query with the campaign as one more breakdown.
- **New indexes:** lead by company + campaign; expense by company + campaign + date.

## How it will be tested
- **A suite with the worked example:** every number in the tables, the spread (12 × ₹10,000, the rounding into the last month), the automatic links, the hand link kept, the ambiguous lead left without, "Link past leads" (dates respected, hand links kept), the Kachha bill and the general cost left out, "–" when there's no spend.
- **The webhooks:** a Google Ads lead keeps its campaign id / name and is linked; a Facebook lead keeps its form id and is linked.
- **Who:** the Company Admin and Marketing Head add / edit campaigns and spend; a Marketing Employee adds an expense with a campaign (if decision G allows); a Sales Employee can't; another company's campaign is never linked.
- **Then your browser test:** an IndiaMART campaign with the yearly fee on test-1.

## Decisions (decided 9 Dec, the user: all as recommended)
| # | Question | Decided |
|---|---|---|
| **A** | Where spend is entered | **As a marketing expense with a campaign** (one place, never counted twice); "Add spend" on the Campaigns page saves the same thing; yearly fees **spread** into monthly expenses |
| **B** | Campaign fields and name | **As part 1;** the name built automatically in the deck's format, unique per company |
| **C** | How a lead gets its campaign | **Automatically by source + dates (+ ad id when the campaign has one); "Link past leads" for older ones; by hand overrides and is never overwritten; two equal matches → none** |
| **D** | ROAS | **Pakka billed ÷ spend** (the money rule); no cash, no gesture on these pages |
| **E** | A month's spend in "this month" | **Counted whole** (as entered); the ⓘ explains early-month CPL |
| **F** | Where it shows | **Marketing → Campaigns** (and the Company Admin's menu) + **Campaign / Platform tabs, spend tiles and a Campaign filter in the Sales Funnel** + a Campaign line on the lead |
| **G** | Who enters campaigns and spend | **Campaigns (add / edit / link): the Company Admin and the Marketing Head** (a "Campaigns" tick, on for the Marketing Head). **Spend:** the same two on the Campaigns page; on Marketing Expenses, whoever logs an expense may pick a campaign (Marketing Employees too). Spend figures are seen by everyone who sees the Sales Funnel |
| **H** | Who picks a lead's campaign by hand | **The Company Admin, the Marketing Head and the Sales Head** (not the salespeople) |
| **I** | Lead form data | **Keep the Google campaign id / name and the Facebook form id on the lead** (today only in a note) |
| **J** | Budget | **A monthly budget per campaign, shown as "budget used %"**. The over-budget bell and the approval of budget changes come in slice 4 |
| **K** | Ad sets / single ads (slide 13), CSV import of ad-account spend, live API spend | **Not now:** campaign level only, spend by hand (the client's answer); CSV / API later |

## Not in this slice
- Alerts (over budget, no leads for N days, CPL jump), budget-change approval, agency deliverables through KRA tasks: **slice 4**.
- Meta / Google ad-account APIs (spend, ad sets): later, as the client said.
