# Feature 44: The Production Dashboard, rebuilt for today's Production (logic and decisions)

*5 December 2026, from you: "redesign this production dashboard like we did for company admin; it's built on old production and production has changed so much".*

## Today
**Page:** `/production/dashboard` (`pages/production/ProductionDashboard.jsx`), the first item in the Production menu. The Production Head and Production Employees both land on it.

**It reads the old batch flow, which nothing uses any more:**
- `/api/production/dashboard` → production **groups** (`ProductionGroup`) and **batches** (`ProductionBatch`)
- `/api/production/ungrouped-items` → items with no group, from daily summaries (`ProductDetailsDailySummary`)
- **On dev: 0 groups, 0 batches, 0 daily summaries.** So it always shows:
  - three tiles at 0 (Production Groups, Items in Production, Batches per Production)
  - "Product Sales Management - Production with Final Batches: No production groups found"
  - **"All items are assigned to production groups!"**, which is wrong: it means "nothing found"
- These two addresses are the last of the old routes. Security P3 (4 Dec) put a Production switch on them and removed the rest.

**What Production really works with now** (all live, all tested in November):
- **Production orders** of three kinds: Machine, Child Part, Sub Child Part. Each unit has its steps (in-house or outsourced, some are QC checkpoints). A QC rejection reopens the step on the same order.
- **Work Planning** (feature 11): every step of every open order is in one place: **running, planned, ready, waiting** (with the reason), **finished today**. The people strip: present / working / free / not in.
- **Crews** on steps, planned hours, standard hours, timing (Early / On time / Late), step flags to the Company Admin.
- **Material:** demands to Store, issued, in transit, received in Production, returns.
- **Outsourcing:** steps requested, at the vendor, back in QC.
- **Manpower:** teams, skills, performance scores, incentive requests, conduct notes.
- **Production expenses.**

## The idea
**One page that answers, in this order** (the same four questions as the Company Admin's):
1. **What needs my action now?**
2. **What's happening on the floor today?**
3. **How is the month going?**
4. **What's going wrong?**

**Rules** (as on the Company Admin's dashboard):
- **Every number** belongs to **the person's own company** only.
- **Every number has an ⓘ** saying how it's worked out, in English / Hinglish (the toggle is remembered).
- **The same numbers as the pages they come from.** "Running", "waiting", "people present" are worked out by the same code as Work Planning, so the dashboard and Work Planning never disagree.
- **A card opens the page where the work is done,** if the person has that page's switch. Without it, the card shows the count but isn't a link.

## What's on it (proposed)

### 1. Needs your action (top, always first)
**A banner:** "**N things need you**" or "All clear ✓". Under it one small card per queue; a queue with 0 is grey. **The oldest item's age** shows on each card (e.g. "oldest 3 days"), red after 3 days.

| Card | Counts | Opens |
|---|---|---|
| **New orders to start** | open orders where no step has started yet | Orders |
| **Sent back by QC** | steps QC rejected that are open again for Production to fix and resubmit (any unit) | Process & QC |
| **Material arrived** | material Store has sent that Production hasn't marked received yet | Process & QC |
| **Ready to start** | steps that can start now (Work Planning's "Ready") | Work Planning |
| **Flags with the Company Admin** | your flagged steps still undecided (shown for information; nothing for you to do) | Process & QC |

### 2. Today on the floor
| Tile | How it's worked out |
|---|---|
| **People** | Production's people today: **present / working / free / not in**, out of **N** (Work Planning's people strip) |
| **Steps** | **running / planned / ready / waiting**, and **finished today** (Work Planning's sections) |
| **Why work is waiting** | the waiting steps by reason: material not in Production, BOM not verified, held at Store, in QC, at the vendor, outsourced step not sent, previous step not done (a short bar list, biggest first) |

### 3. This month (with a period choice: This month / Last month / Last 3 months / This year)
Each figure shows the change against the same length of time just before (▲ 12% / ▼ 5%).

| Figure | How it's worked out |
|---|---|
| **Orders completed** | orders completed in the period, split Machine / Child Part / Sub Child Part, and **units** completed |
| **On time** | of the orders completed in the period, the share finished **on or before their delivery date** |
| **Step timing** | of the steps finished in the period that had planned hours: **Early / On time / Late** (the same rule as the performance score: under 90% of planned = Early, over 110% = Late) |
| **QC rejections** | steps QC rejected in the period (each rejection that reopened a step counts once) |
| **Production expenses** (₹) | Production's own expenses in the period (the Expenses page's total). **No sales or customer money** on this dashboard |
| **Top teams** | the 3 best team scores for the period (the Manpower page's scores) |

**One chart:** orders completed per month, the last 6 months, split by kind (stacked bars).

### 4. Needs attention (short lists, 5 each)
- **Late orders:** open orders past their delivery date: order no., product, delivery date, days late, steps done / total
- **Due in the next 7 days:** open orders due soon, with steps done / total
- **Waiting longest:** steps waiting the longest, with the reason and since when
- **Running over time:** running steps past their planned hours (hours so far vs planned)
- **At the vendor longest:** outsourced steps with the vendor, oldest first

### 5. Header
- **"Welcome, name"**, the company name
- **a Refresh button and "updated 2 min ago"**
- **shortcuts:** Orders, Work Planning, Process & QC, Manpower (only those the person can open)

### 6. A Production Employee (decision C)
The same page, with **"My work today"** at the top: the steps they're on the crew of (running / planned), with order, step and planned hours. The cards in section 1 show only for pages they have the switch for (on test-1 an employee has Orders view + add, not edit).

## QC rejections and Repair Production (you, 5 Dec: "rework and QC reject are handled in Process Execution")
**Checked in the code:**
- **A full QC rejection** reopens the **same order's** step (since 2 Sep 2026, `reopenFinalTestingForRejection`). Production sees the failed checklist rows on Process & QC, fixes them and resubmits. No new order, no decision.
- **The old "QC rejected order → Production decides Rework or Repair" flow has no screen:** the Rework / Repair buttons are defined in `ProductionContext` but no page shows them.
- **Repair Production** (`/production/repair`) lists only orders sent to Repair through that decision, so it's always empty. **Dev has 0 QC-rejected orders.**
- **One leftover:** a **partial** QC reject (some pieces of a job rejected, not all) still creates a separate QC-rejected order (`createRejectedProductionOrder`), which waits for a decision nobody can make. Not seen on dev; not yet proven whether today's QC screen can reach it.

**So:** the dashboard has no "decide Rework / Repair" or "Repairs" card; it has **"Sent back by QC"** instead. The leftover flow (decision L) is a separate small clean-up.

## A fact found while checking (dev, read-only)
- **An order doesn't record when it was completed.** The order has a `completedAt` field, but the Production completion code never sets it: all 7 completed orders on dev have none. Each **step** does record its own `completedAt`.
- **So, for "completed in the period" (decision G):** set the order's `completedAt` when its last step completes (going forward), and for orders already completed take their **last step's** completion date (a one-time fill). Production's database is checked read-only before the build, to see whether it has any completed orders to fill.
- **Dev has little Production data:** 16 orders, mostly from mid-2026, 9 open ones already past their delivery date. The browser test will need a few fresh orders on test-1.

## Decisions for you (my recommendation first)
| # | Question | Recommendation |
|---|---|---|
| **A** | The sections | **All four:** Needs your action, Today on the floor, This month, Needs attention |
| **B** | The action cards | **The 5 above,** all shown, zeros grey, oldest age on each |
| **C** | Production Employees | **The same page + "My work today"** at the top; cards only for pages they can open |
| **D** | The period | **This month by default,** with Last month / Last 3 months / This year, and the change against the period before |
| **E** | Money | **Production expenses only.** No order values, sales or customer money (that's the Company Admin's and Accounts') |
| **F** | The chart | **One:** orders completed per month, last 6 months, by kind |
| **G** | Completion date | **Record it on the order from now on;** old completed orders take their last step's date (one-time fill) |
| **H** | Refreshing | **When the page opens + a Refresh button** (no automatic polling) |
| **I** | "How it's worked out" | **An ⓘ on every figure,** English / Hinglish, remembered (the same component as the Company Admin's) |
| **J** | The old page | **Replaced.** The two old addresses (`/api/production/dashboard`, `/ungrouped-items`) and their old controller code are removed once the new page is in |
| **K** | Build order | **Two slices:** (1) Needs your action + Today on the floor + My work today + the header; (2) This month + the chart + Needs attention. The first is usable on its own |
| **L** | The old Rework / Repair flow | **A separate clean-up after this feature:** first check whether a partial QC reject of a production job can still happen from today's QC screen. If it can, make it reopen the same order like a full reject. Then remove Repair Production from the menu, and its routes and the decide routes |

**Decided 5 Dec (you): A–L all as recommended.**

## Speed (growing data)
- **Open work only** for sections 1, 2 and 4: open orders, waiting / running steps, today's people. These don't grow with history. Work Planning already reads them this way.
- **The period figures** read only orders / steps completed in the chosen period, by date, with an index on (company, completedAt). Expenses and scores use their pages' own period queries.
- **No reading all history, and no one-query-per-row.** The whole dashboard is **one request** that runs its parts together.

## How it will be tested
- **A suite on a made-up company with hand-worked totals**, for example:
  - 3 open orders: one 4 days late, one due in 3 days, one due in 20 days → Late 1, Due in 7 days 1
  - 2 orders completed this month: one on its delivery date, one 2 days after → On time **50%**
  - 3 steps finished this month with planned 2 h: took 1.5 h (Early), 2.1 h (On time), 3 h (Late) → **1 / 1 / 1**
  - expenses ₹1,200 + ₹800 this month and ₹500 last month → **₹2,000**, ▲ 300%
  - one order of another company → counted nowhere
  - each action card's count on made-up records; "Today" equals Work Planning's own numbers for the same data
- **Then your browser test** on test-1 (a few fresh orders first).
