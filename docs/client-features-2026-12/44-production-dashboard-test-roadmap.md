# Feature 44: The Production Dashboard: browser test

*On test-1. The server tests passed (`proddash1` 27, `proddash2` 19); this checks the page itself. Tick each step and note anything odd in the log at the end.*

## Before you start
- **Dev has very little production data** (16 orders, mostly mid-2026), so first make a few fresh orders on test-1, as Production normally gets them:
  - one order nobody has started (for "New orders to start")
  - one order with a step running, with you on its crew (for "My work today")
  - if you can: a step QC rejects (for "Sent back by QC") and material Store sends to Production (for "Material arrived")
- Two logins: the **Production Head** and **test production employee**.

## Steps
1. [ ] **Open the page as the Production Head** (Production → Dashboard).
   - The old tiles (Production Groups / Batches) and "All items are assigned to production groups!" are gone.
   - "Welcome, name", the company, Refresh and "updated …" show; the four shortcuts open their pages.
2. [ ] **Needs your action:**
   - the banner counts match the cards (flags aren't in the banner)
   - each card's number matches what you see on its page (Orders / Process & QC / Work Planning)
   - "oldest …" turns red after 3 days
   - a card with 0 is grey
3. [ ] **Today on the floor:** compare with **Work Planning** at the same time: people present / working / free / not in, and running / planned / ready / waiting must be the same. "Why work is waiting" adds up to Waiting.
4. [ ] **My work today:** as the employee on a running step's crew: the step shows as Running with its planned hours and hours so far. The Head (not on a crew) doesn't see this section.
5. [ ] **This month:**
   - Orders completed: complete one order → Refresh → it counts (by its kind)
   - On time: the order's delivery date decides it
   - Production expenses: matches the Expenses page for the month
   - change the period (Last month / Last 3 months / This year): the figures and the heading change; the chart stays 6 months
6. [ ] **Needs attention:** late orders and due in 7 days match the orders' delivery dates; "+ N more" shows when there are over 5.
7. [ ] **The ⓘ:** opens its explanation in place (a card doesn't open its page); English / Hinglish switch, and the choice is remembered on the Company Admin's dashboard too.
8. [ ] **As the employee** (Orders view + add only on test-1): cards for pages they can't open show the count but aren't links; the shortcuts show only Orders (and the pages they have).
9. [ ] **The Company Admin's dashboard** still looks and works the same (it now uses the shared parts).
10. [ ] **Decision L:** the Production menu has no "Repair Production"; typing `/production/repair` opens the Dashboard. On a QC job Production built with 2 or more pieces (a machine on the legacy steps), choose **Fail**: there is no Reject Quantity box, the note says all go back to Production; submit → the order reopens on Process & QC with QC's reason. A Purchase or Store job still shows its reject breakdown / quantity as before.

## Log
| Step | Result | Notes |
|---|---|---|
| | | |
