# Feature 47, slice 4: Marketing control: bells, budget approval, agency work, targets (logic)

*From the client's blueprint, slides 14, 16, 18 and 21 (agency work, approvals, target vs achievement, alerts). Research: [47-marketing-research.md](47-marketing-research.md). Slice 3 (campaigns and spend) is built. Written 9 Dec. **Decided 9 Dec (the user): A–H as recommended.** **Built 9 Dec:** [47-marketing-slice4-changes.md](47-marketing-slice4-changes.md).*

## The client's answers this builds on
- **There is an agency, with no login** (9 Dec): it doesn't use the ERP; someone in the company handles it.
- **Spend is entered by hand** (slice 3): the bells can only use what is entered.

## How it is today (after slice 3)
- Campaigns have a monthly budget, and the page shows **budget used %**. **No one is told** when it goes over.
- Anyone with the Campaigns tick can **change a budget at once**; there is no approval.
- **Nothing warns** when a running campaign stops bringing leads, or when its cost per lead jumps.
- **No targets:** the Sales Funnel dashboard shows this month against last month, never against a goal.
- **KRA tasks exist** (features 25, 46): one-time tasks with due dates, review, and score; routine duties.

## The design

### 1. Bells (slide 21)
| Bell | When | To | How often |
|---|---|---|---|
| **Budget used up** | a campaign's spend this month reaches **100%** of its monthly budget | Marketing Head + Company Admin | once per campaign per month, **when the spend is saved** |
| **No leads lately** | a live campaign (not paused, started at least N days ago) has had **no new lead for N days** (setting, default **7**) | Marketing Head | once, then again only after a lead has come in |
| **Cost per lead jumped** | on the **1st working day of a month**: last month's CPL is **50% or more above** the average CPL of the 3 months before (setting), and last month had **at least 5 leads** | Marketing Head + Company Admin | once a month per campaign |

- **"No leads" and "CPL jump"** run in the existing 9:32 morning run (working days), next to the lead bells of slice 1.
- **CPL jump uses whole months only:** a month's spend counts in full (slice 3), so a part month would look high every time.
- **Not built:** "daily spend over a limit" (spend is entered monthly); "API / form / tracking broken" (no API yet).

### 2. Budget changes need the Company Admin (slide 14, decision B)
- **When the Marketing Head** sets or changes a campaign's monthly budget (also on a new campaign), the change **waits** for the Company Admin.
- **Until it is decided,** the campaign keeps its **approved** budget (₹0 for a new one), and shows "₹30,000 waiting".
- **The Company Admin approves or rejects** (with a reason) on the Campaigns page, and on their dashboard's **"Waiting for you"** (a new "Campaign budgets" card).
- **Bells:** to the Company Admin when one waits; to the Marketing Head when decided.
- **The Company Admin's own budget changes apply at once.**
- **Only the budget waits;** the other fields change at once as now.
- **The Marketing Head can withdraw** a change that is waiting.
- **History** on the campaign: who asked, who decided, when, the amounts.

### 3. The agency's work (slides 14, 16, decision C)
**Through KRA tasks, no new module:** the agency has no login, so its deliverables are tasks of the person who handles the agency.
- **The Marketing Head** gives that person (or keeps themselves) one-time tasks, e.g. "Agency: 12 reels for the Spice campaign, due 20 Dec", with the agency's file attached when done. The review and the score work as for any task (feature 46).
- **Recurring agency reports** ("weekly ads report from the agency") are a **routine duty** with "needs review".
- **For this to work:** the person needs a KRA with an item such as "Agency and campaigns". HR sets it, as for any KRA.
- **Nothing is built for this,** except a line in the Campaigns page's ⓘ pointing to Task Management.

### 4. Target vs achievement (slide 18, decision D)
**Monthly targets**, set before or during the month:

| Target | Set by | Achieved = |
|---|---|---|
| **New leads**, **Qualified leads**, **Orders won**, **Billed (Pakka)**, **Collected** | the **Company Admin** (company, per month) | the Sales Funnel dashboard's own figures for the month: new leads; qualified among this month's leads; orders made from leads; Pakka billed − returns; verified payments |
| **Orders won**, **Billed** per salesperson | the **Sales Head** (per salesperson, per month) | orders from their leads; Pakka bills of those orders (by bill date) |

**Where it shows** (the Sales Funnel → Dashboard, "This month"):
- each tile gets **"of target (%)"** and a **pace mark**: ahead / behind of where the month should be by today
  - **pace** = target × days passed ÷ days in the month
- **the Team table** gets "Orders / target" and "Billed / target" when set

**Copy last month's targets:** a button that copies them into the next month.

**No target set** → nothing extra shows.

### 5. Settings (the Company Admin's lead rules card)
"No leads for (days)" **7**, "CPL jump (%)" **50**, "CPL jump: at least (leads)" **5**.

## Worked examples (hand-worked; the suite checks these)

**Budget bell (C2 Meta, approved budget ₹20,000, November):**
| Date | Spend saved | Month so far | Used | Bell |
|---|---|---|---|---|
| 10 Nov | ₹15,000 | ₹15,000 | 75% | – |
| 12 Nov | ₹5,000 | ₹20,000 | **100%** | **"META_MASALA-SPICE_UP_LEADS_NOV-2026 has used 100% of its ₹20,000 November budget"** → Marketing Head + Company Admin |
| 20 Nov | ₹1,000 | ₹21,000 | 105% | – (already told this month) |
| 3 Dec | ₹20,000 (December) | ₹20,000 | 100% | the December bell |

**No leads (C3 Website, setting 7 days):**
- last lead 23 Nov; **the morning of 30 Nov** (7 days without) → bell
- 1 Dec → nothing (already told)
- a lead on 2 Dec → the count starts again; if none until 9 Dec → a new bell

**CPL jump (C1 IndiaMART, checked the morning of 1 December):**
| Month | Spend | Leads | CPL |
|---|---|---|---|
| August | ₹10,000 | 20 | ₹500 |
| September | ₹10,000 | 25 | ₹400 |
| October | ₹10,000 | 25 | ₹400 |
| **November** | ₹10,000 | **12** | **₹833** |

- Average of Aug–Oct = (500 + 400 + 400) ÷ 3 = **₹433.33**
- November is ₹833.33 ÷ ₹433.33 = **1.92 → +92%**, over 50%, with 12 leads (≥ 5) → **bell**
- With only **4** leads in November → **no bell** (too few to judge)

**Budget approval:**
- On 18 Nov the Marketing Head raises C2 from ₹20,000 to ₹30,000 → "₹30,000 waiting"; budget used stays **105%** (of ₹20,000)
- The Company Admin **approves** on 19 Nov → budget ₹30,000, used ₹21,000 ÷ ₹30,000 = **70%**
- **Rejected** instead → stays ₹20,000; the Marketing Head's bell carries the reason

**Targets (November, checked on 15 Nov: 15 of 30 days = 50% of the month):**
| | Target | Achieved | Of target | Pace (by today) | Mark |
|---|---|---|---|---|---|
| New leads | 100 | 52 | **52%** | 50 | ahead |
| Qualified | 40 | 18 | **45%** | 20 | behind |
| Orders won | 6 | 2 | **33.3%** | 3 | behind |
| Billed | ₹10,00,000 | ₹3,54,000 | **35.4%** | ₹5,00,000 | behind |
| Collected | ₹8,00,000 | ₹3,16,000 | **39.5%** | ₹4,00,000 | behind |

## Speed (growing data)
- **Budget bell:** checked on the one campaign whose spend was saved (one grouped query over its month).
- **No leads:** one grouped query of the company's live campaigns' latest lead (index company + campaign).
- **CPL jump:** once a month; spend and leads of 4 months for the company's campaigns, two grouped queries.
- **Targets:** one document per company per month; the achieved figures are the dashboard's own (already computed).

## How it will be tested
- **A suite with the worked examples:** the budget bell at 100% once a month, not at 75%, again next month; no-leads after 7 days, once, again after a new lead and 7 quiet days; the CPL jump at +92%, not with 4 leads, not at +40%.
- **Approval:** waits, old budget kept, approve / reject / withdraw, the Company Admin's own change at once, the dashboard card count, bells.
- **Targets:** the table above exactly; per-salesperson targets in the Team rows; copy last month; who may set them (Company Admin / Sales Head yes; others no).
- **Then your browser test.**

## Decisions (decided 9 Dec, the user: all as recommended)
| # | Question | Decided |
|---|---|---|
| **A** | The three bells, who gets them, how often | **As part 1:** budget at 100% (when spend is saved, once a month); no leads for 7 days (morning run, once until a lead comes); CPL jump +50% with ≥ 5 leads (1st working day, whole months) |
| **B** | Budget approval | **Marketing Head's new or changed budget waits for the Company Admin;** approved budget applies meanwhile; the Company Admin's own changes apply at once; a "Campaign budgets" card on their dashboard |
| **C** | The agency's work | **KRA tasks and routine duties for the person who handles the agency;** nothing new built |
| **D** | Targets | **Company targets (5 figures) by the Company Admin; per-salesperson targets (orders, billed) by the Sales Head;** shown on the Sales Funnel dashboard with % and pace; copy last month |
| **E** | A warning before the budget is used up (e.g. at 80%) | **No:** one bell at 100%; the page already shows budget used % |
| **F** | Marketing targets (spend cap, cost per lead goal) | **Not now:** the monthly budgets already cap spend; can be added later as a sixth target |
| **G** | The settings | **On the Company Admin's lead rules card:** 7 days, 50%, 5 leads |
| **H** | Build order | **Two parts:** (a) bells + budget approval; (b) targets |

## Not in this slice
- An agency login (the client: no).
- Live ad-account data (later, with the Meta / Google APIs).
- Security row 16 (Marketing) comes **after** this slice, as decided.
