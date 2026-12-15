# Feature 59: the Marketing Dashboard, "My work", and the Company Admin's Marketing card (logic note)

*From the client's deck, slide 16 (dashboards). Agreed in the deck review on 11 Dec ([marketing-deck-2-review.md](marketing-deck-2-review.md)). Batch B, last piece. Written 14 Dec. **Decided 14 Dec (the user): A–H as recommended.***

## What happens today
- **The Marketing Dashboard shows only file counts from the old library.** Nothing uploads to that library, so on test-1 and Nexora every figure is 0.
- **The Marketing Head's real figures are spread over five pages:** Sales Funnel, Campaigns, Marketing Expenses, My Task, Task Management.
- **The Marketing Employee has no dashboard.** They land on Marketing Expenses after login.
- **The Company Admin's dashboard** shows new leads and conversion, and nothing about marketing spend or results.
- **Found while reading:** the dashboard's server address checks only that somebody is logged in, not their role. It shows harmless counts today. With real figures it must be limited.

## The proposal
### 1. The Marketing Dashboard (Marketing Head)
**This month** (each figure against the same days of last month):

| Tile | What it is |
|---|---|
| Leads | New leads, with how many are qualified |
| Lead quality | As on the Sales Funnel (valid leads only) |
| Hot % | First label Hot ÷ leads |
| Spend and budget | Campaign spend, of the approved monthly budgets of the live campaigns |
| Cost per lead | Spend ÷ leads |
| Cost per qualified lead | Spend ÷ qualified leads |

**Needs attention** (a line appears only when there is something; each opens its page):
- a lead connection that isn't working or has gone quiet
- a campaign over its budget, or with no new lead for 7 days
- last month's campaigns with a jump in cost per lead, and sources with low lead quality (feature 58)
- budgets waiting for the Company Admin
- the team's overdue and blocked tasks

**Leads by source, this month:** leads, qualified, lead quality; opens the Sales Funnel.

**Complaints by machine, last 90 days:** the five machines with the most complaints, so Marketing thinks twice before promoting one. From the service tickets.

**No Billed, Collected or ROAS here.** That waits for the client's answer about Marketing and money. Spend and cost per lead are Marketing's own figures and already on their pages.

### 2. "My work" (Marketing Head and Marketing Employee)
On the same page:
- **My tasks:** overdue, due today, due in the next 7 days
- **My campaigns:** the ones I own, with leads this month, spend of budget, and status

**A Marketing Employee sees only "My work",** unless the Company Admin gave them the Sales Funnel or Campaigns page; then they also see the figures of that page. They get "Dashboard" in their menu, and it opens after login instead of Marketing Expenses.

### 3. The Company Admin's "Marketing" card
On the Company Admin's dashboard, for the period picked there:
- spend of budget · qualified leads · orders from those leads · Billed (Pakka) · Collected · ROAS
- It opens the Sales Funnel. The money rule applies: Pakka only, no cash.

### 4. What goes
- **The old file counts, "Recent uploads" and "Most shared" leave the dashboard.** They come back on the library page when the library is redesigned (batch C).

## The numbers
- **All from the Sales Funnel's own report,** so a figure is the same on every page.
- **On test-1 today (1–14 Dec):** 141 leads, 53 qualified, lead quality 47.7%, Hot 0%, no spend entered yet, so cost per lead shows "–".
- **By hand, an example:** budgets ₹50,000 + ₹30,000 = ₹80,000; spend ₹60,000 → 75% used; 200 leads → ₹300 a lead; 80 qualified → ₹750 a qualified lead.

## Decisions for you (my recommendation first)
| | Question | Recommendation |
|---|---|---|
| **A** | What the Marketing Head sees | **This month, Needs attention, Leads by source, Complaints by machine, My work** |
| **B** | Money on it | **Spend and cost per lead only.** No Billed, Collected or ROAS until the client answers |
| **C** | The Marketing Employee | **"My work";** the figures only with the Sales Funnel or Campaigns page ticked |
| **D** | The employee's first page after login | **The Dashboard,** instead of Marketing Expenses |
| **E** | The Company Admin's Marketing card | **As above,** with Billed, Collected and ROAS |
| **F** | The old file counts | **Remove from the dashboard** |
| **G** | Who can open the figures | **Marketing roles and the Company Admin, by their ticks;** checked on the server too |
| **H** | Build order | **One piece** |

## Not in this feature
- **Agency progress:** with the Agencies page (batch D).
- **Library files waiting for approval, and my drafts sent back:** with the library redesign (batch C).
- **A Sales Manager dashboard:** not now (11 Dec).
