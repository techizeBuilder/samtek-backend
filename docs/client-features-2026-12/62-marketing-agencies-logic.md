# Feature 62: Agencies (logic note)

*From the client's deck, slides 13 and 17; agreed in the deck review on 11 Dec ([marketing-deck-2-review.md](marketing-deck-2-review.md), slide 13). **Batch D**, after the library (batch C, built). Written 15 Dec. **Decisions A–K below are waiting for the user.***

## What happens today
- **An agency (ads, SEO, social media, website) has no place in the ERP.** It has no login (the client, 9 Dec).
  - Its jobs are KRA tasks of the Samtek person who handles it.
  - Its bill is a Marketing Expense like any other.
- **A Marketing Expense** has a category, an amount, a date and optionally a campaign. It has **no agency and no approval**: whoever enters it, it counts at once in campaign spend, cost per lead, the budget bells, the Marketing Dashboard and the Company Admin's money figures.
- **Nothing records what was handed to an agency** (page roles, ad-account access, website login, brand kit), so nothing reminds anyone to take it back when the agency leaves.
- **Nothing compares a bill with the work delivered** ("12 reels promised, 10 delivered").

### Found while reading the code
| Finding | Why it matters |
|---|---|
| **The Marketing Expenses addresses have no permission check** (security row 16, noted 11 Dec, not fixed: "fixes on the user's word") | Anyone signed in to the company can add, change or delete marketing spend |
| **Spend is added up in 5 places:** campaign spend, the budget and cost-per-lead bells, the expense summary, the Company Admin's finance figures | A bill waiting for approval must be left out of all five |

## The proposal
### 1. Agencies page (Marketing → Agencies)
- **Each agency:** name, contact person, phone, email, services (Ads / SEO / Social media / Website / Content / Other), start date, monthly fee, the Samtek person handling it, status Active / Exited.
- **Its campaigns:** the campaign form gets an **Agency** field. The agency's page shows the ERP's own figures for them, this month and last: leads, valid leads, lead quality, Hot %, spend, cost per lead. A check on the agency's own report.

### 2. Monthly scope and delivery
- **Scope lines per month:** what, how many, due by ("Reels 12 by the 30th", "Blog posts 4", "Google Ads management").
  - "Copy last month" fills a new month.
- **Delivered:**
  - **Counted from the library**, where the line is library content: a file approved that month, marked "made by" this agency and its line. That is "acceptance = approved in the library" (slide 12).
  - **Ticked by hand** for work that isn't a file ("Google Ads management"), with a note.
  - **Shown as "Reels: 10 of 12".**

### 3. Given to the agency, and the exit
- **A "Given to the agency" list:** item (Facebook page role, Google Ads access, website login, brand kit, domain access …), date, given by.
  - The checklist reminds: **ad accounts stay Samtek's**.
- **On exit:** each item is ticked **"Taken back / access removed"**, with the date and who.
  - The agency can be marked **Exited** only when all are ticked, or with a written reason.

### 4. Agency bills need the Company Admin's OK (agreed 11 Dec, light)
- **An agency bill** is a Marketing Expense with the agency and the month it pays for.
  - Entered by Marketing, it **waits for the Company Admin**: a bell, and a card in "Waiting for your approval" on their dashboard.
  - Entered by the Company Admin, it counts at once (as campaign budgets).
- **The Company Admin sees the month's scope vs delivered beside the bill.** Approving a short month needs a note; sending back needs a reason.
- **A waiting bill shows as "₹… waiting"** and counts in spend, cost per lead and the finance figures **only once approved**. Other marketing expenses work as today.
- **Payment doesn't change:** Accounts pays as today. The approval is the "OK to pay" record. *The client's payment answers (same bank? in the ERP books?) only matter if payment itself moves into the ERP later.*

### 5. Reviews
- **No new screens:** the Sales Funnel and Campaigns can be filtered by the agency's campaigns; a weekly review can be a KRA routine duty.
- **On the Marketing Dashboard:** "Agency X: 10 of 12 reels in November" when a past month was short, and a bill waiting.

## Decisions for you (my recommendation first)
| | Question | Recommendation |
|---|---|---|
| **A** | Who sees / edits the Agencies page | **The Marketing Head and the Company Admin edit; Marketing Employees see** (a new "Agencies" tick, View / Edit) |
| **B** | An agency's campaigns | **An Agency field on the campaign;** the agency page shows the ERP's figures for them |
| **C** | Scope | **Lines per month (what, how many, due), "copy last month"** |
| **D** | Delivered | **Counted from approved library files marked with the agency and line; ticked by hand for the rest** |
| **E** | Given-to list and exit | **As above; Exited only when all is taken back, or with a written reason** |
| **F** | Bill approval | **Only agency bills, the Company Admin's; waiting bills not counted until approved** |
| **G** | A short month | **Approving needs a note;** sending back needs a reason |
| **H** | Payment | **Unchanged;** the approval is the OK to pay |
| **I** | The open security finding on Marketing Expenses (no permission check) | **Fix it in this feature:** bills now go through those addresses. Marketing Expenses View / Add / Edit / Delete ticks, as the menu already has |
| **J** | Dashboard lines | **A short past month and a waiting bill on the Marketing Dashboard;** the bill also on the Company Admin's |
| **K** | Build | **Two slices:** 1 the page, campaigns, scope, delivery, given / exit; 2 the bills' approval (+ the security fix) |

## Not in this feature
- **An agency login:** the client said no (9 Dec).
- **Paying the agency from the ERP:** waits for the client's payment answers.
- **The platform's own figures** (impressions, clicks) next to ours: with the Google Ads API (batch F).

## To ask the client
- The payment questions (same bank? in the ERP books? how ad spend is paid?). Only needed if payment moves into the ERP.
- Which agencies they work with today, so we can enter them for the browser test.
