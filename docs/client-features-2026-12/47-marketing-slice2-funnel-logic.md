# Feature 47, slice 2: Sales funnel report and management dashboard (logic)

*From the client's blueprint, slides 17–21 (reports, management dashboard, KPIs, lost reasons, response time). Research: [47-marketing-research.md](47-marketing-research.md). Slice 1 (built 8 Dec): [47-marketing-slice1-lead-discipline-logic.md](47-marketing-slice1-lead-discipline-logic.md). Written 9 Dec. **Decided 9 Dec (the user): A–P as recommended** (N–P added the same day: the Contact step, the capacity report and the duplicate report, from slides 17, 18 and 20). **Built 9 Dec** (parts A and B): [47-marketing-slice2-changes.md](47-marketing-slice2-changes.md), which lists the small differences from this note.*

## How it is today
- **Marketing → Reports → Leads** (`getLeadReports`):
  - leads, won and **"won value"** per stage and per source
  - **won value adds up the lead's deal value.** The deal value is the whole price, cash included. This breaks the money rule of 2 Dec (feature 42, decision K: money shows the billed Pakka side only). Feature 42 missed this page.
  - "won" = status Won only
  - **reads all history** every time (no period), so it slows down as leads grow
  - nothing per product, region, industry or salesperson, and nothing after "won" (bill, payment)
- **The Company Admin's dashboard** (feature 42) shows new leads, leads converted to orders, Billed and Received for the month. It has no funnel.
- **Slice 1** added the team follow-ups panel for the Sales Head: per salesperson, open, overdue, no date, not contacted, and response time.

## What the dev data shows (9 Dec, read-only)
| | test-1 (13,417 leads, all from the old system) | Nexora (43 test leads) |
|---|---|---|
| Product | free text, **3,357 different spellings** ("Flour Mill", "aata plant", "AATA PLANT" …) | free text |
| State | mostly clean; also "Delhi (NCT)", "Uttarkhand", "33", blank (644) | 21 blank, "Utttakhand", "33" |
| Industry | empty everywhere (the field is new in slice 1) | empty |
| Stage **"Deal Won"** | 59 leads, but **only 1 of them is Won**: 17 Hot, 7 Junk-type, 7 not responding … The old system's stage is not a reliable "won" | |
| Status Won | 5 | 1 + 28 with an order |
| Orders made from a lead | 29, but they point to **leads that no longer exist** (deleted before the import) | 28, with 5 Pakka bills (₹13.8 lakh) and ₹3.7 lakh paid |

**So:**
- Product needs **grouping**, or the report is 3,000 rows long (decision D).
- State needs a light **clean-up** of spellings (decision E).
- "Won" must come from the result / an order, **never from the stage name** (decision B).
- **On test-1 the funnel will end at "Won 5" with no money.** The browser test of the money steps uses Nexora, where leads, orders, bills and payments are linked.

## The design

### 1. The funnel: which leads, and the steps
**Which leads (decision A):** the leads **created in the chosen period**, and how far each has got **by today**.
- Example: "November" = the 10 leads that came in during November. If one of them is won on 5 December, November's funnel shows it as won.
- **Why:** each step is then a share of the step before it, and the percentages are true conversion rates. The other way (counting what *happened* in the period: quotations sent in November, orders in November) mixes leads from different months, so "orders ÷ leads" can exceed 100%.
- **The catch:** a recent month looks weaker, because its leads haven't had time to close. The ⓘ says so.

**The steps.** A lead counts at a step when:

| Step | A lead counts when … | Read from |
|---|---|---|
| **1. Leads** | it was created in the period (and matches the filters) | the lead |
| **2. Contacted** (decision N) | its owner made **first contact** (slice 1: a note, stage change, call, meeting or result change), **or** its stage is the **contact stage** (new setting, default: the stage named "Contacted") or a later one, **or** it reached step 3, 4 or 5 | first contact; the stage |
| **3. Qualified** | its stage is the **qualified stage** (slice 1 setting, default "Product Qualified") or a later one, **or** it reached step 4 or 5 | the stage, in the company's stage order |
| **4. Quotation** | its stage is the **quotation stage** (new setting, default: the stage whose name has "quotation", on dev "Quatation Sent") or a later one, **or** a quotation was sent to it from the ERP, **or** it reached step 5 | the stage; the quotation history |
| **5. Won** | its result is **Won**, **or** an order was made from it (not cancelled or rejected) | the result (old leads: read from their status, as slice 1 does); orders |
| **6. Billed (₹)** | the **real Pakka bills** (Bill + GST) on the orders made from these leads, whatever the bill date | Sales: Pakka, not a placeholder, as the Financial Summary |
| **7. Collected (₹)** | the **verified payments** of the won leads, whatever the payment date | lead payments, Verified |

- **Steps 1–5 are counts of leads**; steps 6–7 are money (decision C).
- **"Call Not Picked" is not contact:** it comes before the contact stage. Old leads have no first-contact time, so for them the stage decides (on test-1, all leads: 5,607 of 13,417, 42%, are at "Contacted" or later).
- **A lead can't skip back:** one that is won is also counted as quoted, qualified and contacted, even if nobody moved its stage. One with a quotation sent is counted as qualified and contacted.
- **A lost lead keeps the furthest step it reached** (its stage stays when it is marked lost), so the funnel shows where leads drop out.
- **Nurture** leads count like open ones.
- **Each step shows:** the number, the share of the step before (▸ 70%), and the share of all leads.

### 2. Money (the 2 Dec rule)
- **No deal value and no quotation amount anywhere.** Both hold the cash part.
- **Billed** = real Pakka bills only, the same match as the Financial Summary (`PAKKA_REAL`). A Kachha bill or a Store placeholder is never counted.
- **Collected** = verified payments only. A payment still Pending, or Rejected, is not counted.
- **"Still to collect on bills"** = Billed − the verified payments on the billed orders.
- **No double-click for cash on this page** (decision C). The cash stays with Accounts' gestures, Cash Access and the Company Admin's own dashboard.

### 3. Filters and breakdowns
**Filters** (all optional, together): period, source, product group, state, industry, salesperson, and "leave out leads from the old system" (decision L).

**One breakdown table**, switched by a tab, **By source / By product / By capacity / By region / By industry / By salesperson**. Each row:
Leads · Contacted · Qualified · Quotation · Won · Lead-to-order % · Billed ₹ · Collected ₹ · Lost (top reason).
Rows sorted by leads, a **Total** row at the bottom (equal to the funnel), and **Download CSV**.

| Breakdown | How a lead is placed |
|---|---|
| **Source** | its source, ignoring case and spaces ("IndiaMart" = "IndiaMART"). Blank → "Not given" |
| **Product** | the first **product group** whose keywords appear in the product text (decision D). None → "Other" |
| **Capacity** (decision O) | the capacity in **kg/hr**, put in a range (below) |
| **Region** | the **state**, cleaned: known misspellings and GST state codes ("33" → Tamil Nadu) mapped to the state's name; blank → "Not given". Clicking a state shows its **cities** (top 20 + "others") |
| **Industry** | the qualification industry (slice 1). Empty → "Not given" (all old leads today) |
| **Salesperson** | the lead's **current owner** (decision F). None → "Not assigned" |

**Product groups (decision D):** a Company Admin setting, a name and keywords each, in order. The first match wins. Defaults from the dev data:

| # | Group | Keywords (any one, case ignored) | test-1 leads |
|---|---|---|---|
| 1 | Besan | besan | 454 |
| 2 | Flour mill / Atta | flour, atta, aata, chakki, wheat | 5,360 |
| 3 | Masala / Spice | masala, spice, haldi, mirch, chilli, turmeric | 3,285 |
| 4 | Pulverizer / Grinder | pulveri, grinder | ~1,595 |
| 5 | Seed cleaning | seed clean, seed grad, cleaning machine, winnower | ~505 |
| 6 | Dryer | dryer, drier | 210 |
| 7 | Oil | oil, expeller | 410 |
| 8 | Rice / Dal | rice, dal, pulse | 216 |
| 9 | General enquiry | general enquiry | 417 |
| | *Other* | anything else: "Inbound IVR Call" (60), "Click-to-Call Interaction" (35), roasters, blenders, conveyors … | ~965 (7%) |

*(Counted on test-1's 13,417 leads, 9 Dec. Besan comes first so that "besan atta plant" lands in Besan.)* A change to the groups applies at once, to old leads too: nothing is stored on the lead.

**Capacity (decision O):**
- **Where it comes from:** the lead's qualification **capacity + unit** (slice 1). If that is empty, a capacity **written in the product text** with a time unit ("100 Kg/hr Flour Mill Plant", "2 ton/day"). No such text → "Not given".
- **A weight without a time** ("100 Kg Ribbon Blender") is a batch size, not a capacity: "Not given".
- **Turned into kg/hr:** ton/hr or TPH × 1,000; ton/day or TPD × 1,000 ÷ 24; kg/day ÷ 24. **pcs/hr** has its own row.
- **Ranges:** Under 100 · 100–249 · 250–499 · 500–999 · 1,000 and over (kg/hr) · pcs/hr · Not given.
- **On test-1:** none of the old leads has the qualification capacity (the field is new), but **3,231 of this year's 12,260 (26%)** have a capacity in the product text, almost all in kg/hr.

### 3a. Duplicate leads (decision P, slide 20)
**The same customer enquiring again.** Two leads are the same customer when their **mobile numbers end in the same 10 digits** ("+91 98765 43210" = "9876543210").
- **Repeat in the period:** a lead whose mobile was already on an **earlier lead of the same period**. The first one is the original and is not counted.
- **Repeat of an older lead:** a lead whose mobile is on a lead created **before** the period.
- **The report:**
  - per source: leads, repeats in the period, repeats of an older lead, and the **repeat %**
  - the 20 numbers with the most leads in the period (company names, count, sources, owners)
  - separately, the leads salespeople **marked lost as "Duplicate Leads"**
- **Nothing is merged or changed.** The report only shows them.
- **On test-1:** this year, **1,834 of 12,260 leads (15%)** repeat a mobile already seen this year; 1,381 numbers came more than once, one of them 17 times.

### 4. The KPIs (from slide 19, those that need no ad spend)
| KPI | How it's worked out |
|---|---|
| **Contact rate %** | Contacted ÷ Leads |
| **Lead quality %** | Qualified ÷ Leads |
| **Repeat %** | (repeats in the period + repeats of an older lead) ÷ Leads (part 3a) |
| **Quotation rate %** | Quotation ÷ Qualified |
| **Quotation-to-order %** | Won ÷ Quotation |
| **Lead-to-order %** | Won ÷ Leads |
| **Win rate of closed leads %** | Won ÷ (Won + Lost) |
| **Days to win** | the middle (median) number of days from a lead's creation to its order, for the won leads |
| **Response time** | the **middle (median)** office time to first contact, and the **% contacted within the limit** (slice 1, default 4 office hours), for leads assigned in the period. Old leads have no response time; they are left out (decision G) |
| **Follow-ups overdue** | open leads with a next follow-up date before today. **Today's figure**, not the period's |
| **Lost reasons** | the period's lost leads per reason, with the share of all lost. Old leads: the reason is their status |

**Why the median, not the average:** one lead answered after two days turns an average of 1 hour into 6. The median says what a normal lead gets.

### 5. The management dashboard (slides 18, 21)
One page, **Today** and **This month**, every number with an ⓘ. A tile opens the matching list in Leads (when the person can open Leads) or the funnel with that filter.

**Today**
| Tile | How it's worked out |
|---|---|
| **New leads** | created today |
| **Waiting for first contact** | open leads with an owner and no first contact yet; red = past the first-contact limit |
| **Not assigned** | open leads with no owner |
| **Follow-ups today / overdue** | open leads whose next follow-up date is today / before today |
| **Quotations sent** | quotations sent from the ERP today (different leads) |
| **Orders won** | orders made from a lead today |
| **Collected** | payments verified today (₹) |

**This month** (each with ▲ / ▼ against last month, same days)
| Tile | How it's worked out |
|---|---|
| **New leads**, **Qualified %** | leads created this month, and the share already qualified (the funnel's step 2) |
| **Quotations sent** | ERP quotations sent this month (different leads). Stage moves have no date, so they are not counted here |
| **Orders won** | orders made from a lead this month (the Company Admin dashboard's "converted") |
| **Billed** | **the same figure as the Company Admin's dashboard** (Pakka bills by bill date − approved returns), so one month has one "Billed" |
| **Collected** | payments verified this month, the same as the Company Admin's "Received" |
| **Lost this month by reason** | leads marked lost this month (only those marked since slice 1 carry the date) |

**Team** (from slice 1's panel, with this month added): per salesperson, open leads, overdue, no date, not yet contacted, median response time, quotations sent, orders won.

**One chart:** the last 6 months, new leads per month (bars) and orders won per month (a number on each bar). Counts only, no money.

### 6. Who sees it, and where (decisions H, I)
- **A new "Sales Funnel" page** with two tabs, **Dashboard** and **Funnel report**, in the Sales menu, the Marketing menu and the Company Admin's menu.
- **Seen by:** the Company Admin, the Sales Head and the Marketing Head, for their whole company. A tick on Roles & Permissions, as every page.
- **Marketing → Reports → Leads goes,** replaced by this page (it adds up the deal value, and reads all history).

### 7. "How it's worked out" in the app
An ⓘ on every step, KPI and tile, **English / Hinglish**, the choice remembered (as features 42 and 44). Two examples:

> **Qualified** — EN: Leads from this period whose stage is "Product Qualified" or later (or that got a quotation or an order). Shown as a share of all leads.
> Hinglish: Is period ki woh leads jinki stage "Product Qualified" ya usse aage hai (ya jinko quotation / order mil gaya). Sab leads ka kitna hissa.

> **Billed** — EN: Pakka bills (Bill + GST) on the orders made from these leads. Cash is never included.
> Hinglish: In leads se bane orders ke Pakka bill (Bill + GST). Cash kabhi nahi juda.

## Worked example (hand-worked; the test suite checks these exact numbers)
**Settings:** the stages of test-1 (Call Not Picked → Contacted → … → Deal Won); contact stage "Contacted"; qualified stage "Product Qualified"; quotation stage "Quatation Sent". **Period: November 2026.**

**The 10 leads created in November** (in this order):
| Lead | Source | Product text → group | State text → region | Owner | Stage | Result | Other |
|---|---|---|---|---|---|---|---|
| L1 | IndiaMART | Flour Mill Plant → Flour mill | Uttar Pradesh | Asha | Call Not Picked | Lost: Client Is Not Responding | first contact after 30 min (a note) |
| L2 | IndiaMART | Haldi Grinding Machine → Masala | Uttarkhand → Uttarakhand | Asha | Contacted | Open | mobile 9876543210 |
| L3 | IndiaMart | General Enquiry → General enquiry | Delhi (NCT) → Delhi | Ravi | N/A | Lost: Junk Enquiry | never contacted |
| L4 | Website | 100 Kg/hr Flour Mill Plant → Flour mill | Uttar Pradesh | Ravi | Product Qualified | Open | |
| L5 | IndiaMART | Masala Making Machine → Masala | Haryana | Asha | Budget Qualified | Lost: Purchased From Local Vendor | mobile **+91 98765 43210** (= L2's) |
| L6 | YouTube | Besan Plant → Besan | Uttar Pradesh | Ravi | **Deal Won** | Open (status Hot) | **no order** |
| L7 | IndiaMART | Atta Chakki → Flour mill | Bihar | Asha | Contacted | Lost: Client Dropped His Purchase Requirement | **quotation sent from the ERP**; mobile 9811122233, **also on a lead of 15 August** |
| L8 | Website | Flour Mill Plant 500 kg/hr → Flour mill | Uttar Pradesh | Ravi | Deal Won | Won | order O8 (approved): Pakka ₹1,18,000; paid ₹50,000 verified + ₹20,000 **pending** |
| L9 | IndiaMART | Spice Mill → Masala | Haryana | Asha | Deal Closing | Won | qualification capacity **2 ton/day**; order O9 (completed): Pakka ₹2,36,000, **also a Kachha bill ₹3,00,000 and a placeholder**; paid ₹2,36,000 verified |
| L10 | Reference | Pulverizer 100 kg/hr → Pulverizer | Uttar Pradesh | Ravi | Visit Scheduled | Won | order O10 (pending), **no bill yet**; advance ₹30,000 verified |

**Left out:** a lead created on 31 October with an order; a lead of another company created in November; the 15 August lead (it only marks L7 as a repeat).

**The funnel:**
| Step | Leads | Which | ▸ of step before | of all |
|---|---|---|---|---|
| Leads | **10** | L1–L10 | | 100% |
| Contacted | **9** | all but L3. L1 counts by its first contact although its stage is Call Not Picked | 90% | 90% |
| Qualified | **7** | L4, L5, L6, L7 (quotation), L8, L9, L10 | 77.8% | 70% |
| Quotation | **5** | L6 (stage Deal Won is after Quatation Sent), L7 (ERP quotation), L8, L9 (Deal Closing), L10 (won) | 71.4% | 50% |
| Won | **3** | L8, L9, L10. **Not L6:** its stage says Deal Won, but it has no order and its result is Open | 60% | 30% |
| Billed | **₹3,54,000** (2 orders) | O8 ₹1,18,000 + O9 ₹2,36,000. Not the Kachha ₹3,00,000, not the placeholder; O10 has no bill | | |
| Collected | **₹3,16,000** | ₹50,000 + ₹2,36,000 + ₹30,000. Not the pending ₹20,000 | | |

- **Still to collect on bills** = ₹3,54,000 − (₹50,000 + ₹2,36,000) = **₹68,000**
- **Contact rate** 90% · **lead quality** 70% · **quotation rate** 71.4% · **quotation-to-order** 60% · **lead-to-order** 30%
- **Win rate of closed leads** = 3 ÷ (3 + 4) = **42.9%**
- **Lost reasons:** 4 lost, one each of the four reasons, 25% each
- **Repeat %** = 2 ÷ 10 = **20%** (part "Duplicates" below)

**By source** (IndiaMART and IndiaMart are one row):
| Source | Leads | Contacted | Qualified | Quotation | Won | Billed | Collected |
|---|---|---|---|---|---|---|---|
| IndiaMART | 6 (L1, L2, L3, L5, L7, L9) | 5 | 3 | 2 | 1 | ₹2,36,000 | ₹2,36,000 |
| Website | 2 (L4, L8) | 2 | 2 | 1 | 1 | ₹1,18,000 | ₹50,000 |
| YouTube | 1 (L6) | 1 | 1 | 1 | 0 | – | – |
| Reference | 1 (L10) | 1 | 1 | 1 | 1 | – | ₹30,000 |
| **Total** | **10** | **9** | **7** | **5** | **3** | **₹3,54,000** | **₹3,16,000** |

**By product group:**
| Group | Leads | Contacted | Qualified | Quotation | Won | Billed | Collected |
|---|---|---|---|---|---|---|---|
| Flour mill | 4 (L1, L4, L7, L8) | 4 | 3 | 2 | 1 | ₹1,18,000 | ₹50,000 |
| Masala / Spice | 3 (L2, L5, L9) | 3 | 2 | 1 | 1 | ₹2,36,000 | ₹2,36,000 |
| General enquiry | 1 (L3) | 0 | 0 | 0 | 0 | – | – |
| Besan | 1 (L6) | 1 | 1 | 1 | 0 | – | – |
| Pulverizer | 1 (L10) | 1 | 1 | 1 | 1 | – | ₹30,000 |

**By capacity** (kg/hr):
| Range | Leads | Contacted | Qualified | Quotation | Won | Billed | Collected |
|---|---|---|---|---|---|---|---|
| Under 100 | 1 (L9: 2 ton/day = 2,000 ÷ 24 = 83 kg/hr, from its qualification) | 1 | 1 | 1 | 1 | ₹2,36,000 | ₹2,36,000 |
| 100–249 | 2 (L4, L10: "100 Kg/hr" in the product text) | 2 | 2 | 1 | 1 | – | ₹30,000 |
| 500–999 | 1 (L8: "500 kg/hr" in the product text) | 1 | 1 | 1 | 1 | ₹1,18,000 | ₹50,000 |
| Not given | 6 (L1, L2, L3, L5, L6, L7) | 5 | 3 | 2 | 0 | – | – |
| **Total** | **10** | **9** | **7** | **5** | **3** | **₹3,54,000** | **₹3,16,000** |

**By region:**
| State | Leads | Contacted | Qualified | Quotation | Won | Billed | Collected |
|---|---|---|---|---|---|---|---|
| Uttar Pradesh | 5 (L1, L4, L6, L8, L10) | 5 | 4 | 3 | 2 | ₹1,18,000 | ₹80,000 |
| Haryana | 2 (L5, L9) | 2 | 2 | 1 | 1 | ₹2,36,000 | ₹2,36,000 |
| Uttarakhand | 1 (L2, written "Uttarkhand") | 1 | 0 | 0 | 0 | – | – |
| Delhi | 1 (L3, written "Delhi (NCT)") | 0 | 0 | 0 | 0 | – | – |
| Bihar | 1 (L7) | 1 | 1 | 1 | 0 | – | – |

**By salesperson:**
| Owner | Leads | Contacted | Qualified | Quotation | Won | Billed | Collected |
|---|---|---|---|---|---|---|---|
| Asha | 5 (L1, L2, L5, L7, L9) | 5 | 3 | 2 | 1 | ₹2,36,000 | ₹2,36,000 |
| Ravi | 5 (L3, L4, L6, L8, L10) | 4 | 4 | 3 | 2 | ₹1,18,000 | ₹80,000 |

**Duplicates:**
| Source | Leads | Repeats in the period | Repeats of an older lead | Repeat % |
|---|---|---|---|---|
| IndiaMART | 6 | 1 (L5, same number as L2) | 1 (L7, same number as the 15 August lead) | 33.3% |
| Website, YouTube, Reference | 4 | 0 | 0 | 0% |
| **Total** | **10** | **1** | **1** | **20%** |

- **The repeated numbers:** 9876543210, 2 leads this period (L2, L5); 9811122233, 1 lead this period + 1 older (L7).
- L2 is the original, so it is not a repeat. "+91 98765 43210" matches "9876543210" by its last 10 digits.

**Response time** (office minutes to first contact, slice 1): L1 30, L2 50, L4 105, L5 600; the others have none.
- **Company:** median of 30, 50, 105, 600 = (50 + 105) ÷ 2 = **78 min (1 h 18 min)**; within 4 office hours: **3 of 4 = 75%**. *(The average would be 196 min, pulled up by L5 alone.)*
- **Asha:** 30, 50, 600 → **50 min**, 2 of 3 = **67%**. **Ravi:** 105 → **1 h 45 min**, 1 of 1 = **100%**.

## What dev would show today (this year, read-only, 9 Dec)
- **test-1:** 12,260 leads → 3,671 qualified (30%) → 1,197 quotation → **5 won**, no money (its orders point to deleted leads). 11,539 lost. The old system rarely set Won, so the 2026 funnel of old leads is very thin at the end; leads won in the ERP will fill it from now on.
- **Nexora:** 43 → 37 → 37 → 29 won (28 orders), Billed ₹13.8 lakh (5 Pakka bills), Collected ₹3.7 lakh. **The browser test of the money steps runs here.**

## Speed (growing data)
- **Every query is bounded by the period.** No "all time" option; the longest period is 12 months.
  - **leads:** the company's leads created in the period, all breakdowns in **one grouped query**
  - **orders:** the company's orders created since the period began (an order can't come before its lead)
  - **ERP quotations:** those sent since the period began
  - **bills and payments:** only those of the orders / won leads found above (a short list)
  - **repeats of an older lead:** one query for the period's mobile numbers on leads created before it (the existing mobile index), not one query per lead
- **The dashboard is one request**, its parts run together. Today's tiles read open work only.
- **New indexes:**
  - leads by company + created date
  - quotation history by company + sent date
  - bills by order
- **Nothing is stored on the lead for the report** (product group, capacity, cleaned state): worked out in the query, so a settings change needs no backfill.

## How it will be tested
- **A suite on a made-up company with the worked example above:** every number in the funnel, the KPIs, the five breakdowns, the duplicates and the response time, checked against these hand-worked figures (not against the code's own function).
- **Each "left out" case on its own:** the 31 October lead, the other company's lead, the Kachha bill, the placeholder, the pending payment, the cancelled order, the stage "Deal Won" without an order, a weight without a time ("100 Kg Ribbon Blender" = Not given), a mobile with another company's lead (not a repeat).
- **The dashboard tiles** on made-up records for today and this month, and that its Billed equals the Company Admin dashboard's for the same month.
- **Who can open it:** the three roles yes; a Sales Employee, a Marketing Employee and another company's head no.
- **The old Lead Reports route is gone** (404).
- **Then your browser test:** test-1 for volume and speed, Nexora for the money steps.

## Decisions (decided 9 Dec, the user: all as recommended)
| # | Question | Decided |
|---|---|---|
| **A** | Which leads the funnel counts | **The leads created in the period, and how far they've got by today** (true conversion rates). The dashboard's "This month" counts what happened in the month |
| **B** | When a lead counts at each step | **As the table in part 1:** qualified / quotation by stage (two settings) or a later step; **won = result Won or an order**, never the stage name alone; a lost lead keeps the furthest step |
| **C** | Money on the page | **Billed (Pakka) and Collected (verified) only;** no deal value, no quotation amount, **no cash gesture here** |
| **D** | Product | **Product groups by keyword,** a Company Admin setting, defaults from the data (the table in part 3); first match wins; "Other" for the rest |
| **E** | Region | **State, cleaned** (spellings, GST codes, blank = "Not given"), cities inside a state |
| **F** | Salesperson | **The current owner** (a reassigned lead counts for the new owner) |
| **G** | Response time | **Median + % within the limit,** for leads assigned in the period; old leads left out |
| **H** | Who sees it | **The Company Admin, the Sales Head and the Marketing Head,** whole company, by a permission tick. Not the employees (they have their own Leads lists) |
| **I** | Where | **A new "Sales Funnel" page** (Dashboard + Funnel report tabs) in Sales, Marketing and the Company Admin's menu; **Marketing → Reports → Leads is removed** |
| **J** | Periods | **This month, last month, last 3 months, this financial year (April–March), or from–to up to 12 months;** no "all time" |
| **K** | Export | **Download CSV** of the breakdown table |
| **L** | Old-system leads | **Counted** (their result read from the status, as slice 1), with a switch **"leave out old-system leads"** |
| **M** | Build order | **Two parts:** (a) the funnel report with the Contact step, capacity and duplicates + the three settings (contact stage, quotation stage, product groups) + removing the old report; (b) the dashboard. Each is usable on its own |
| **N** | The "Contact" step (slide 18) | **Added** between Leads and Qualified: first contact (slice 1) or the contact stage or later; old leads by their stage |
| **O** | Capacity-wise report (slides 17, 20) | **Added** as a breakdown in kg/hr ranges: the qualification capacity, else a capacity in the product text |
| **P** | Duplicate lead report (slide 20) | **Added:** same last 10 digits of the mobile; repeats in the period and of an older lead, per source; the top repeated numbers; nothing merged |

## Not in this slice
- Spend, CPL, cost per order, ROAS, campaigns (slice 3). The funnel gets a **Campaign** breakdown and the spend KPIs then.
- **Target vs achievement** (slide 18) and team deliverables: slice 4, through KRA tasks (the ERP has no sales targets today).
- Gross margin per product (needs product costing from Finance).
