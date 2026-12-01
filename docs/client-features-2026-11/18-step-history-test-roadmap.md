# Feature 18: Step history on Process Execution (browser test)

*On test-1, as the Production Head. What changed: [18-step-history-changes.md](18-step-history-changes.md). The suite `stephistory` (18) already checks the records; this is about the screen.*

**You'll need:** an order with an in-house step that hasn't started. Test-1 has no production orders since the delivery-estimate reset, so raise one first (for example from a customer order).

## 1. Planning and a plan change
1. Process Execution → the order → a step not started → **Add people** → put on 2 people.
   - Each name, hovered: *"Put on {today, time} by {you} · planned, starts with the step"*.
   - The line under the step says **"Not started yet · History"**.
2. Remove one of them (×).
3. Open **History**:
   - both put on, marked **planned**
   - the second one **removed from the plan** by you, marked **before the start**

## 2. Start, join, take off
1. Type planned hours, then **Start**. Choose **Started at** a time 2 hours ago.
   - The line says **"Started {date, time} (entered {now} by {you})"**.
2. **Add people** while it runs: someone with **Working since** 1 hour ago.
3. Take that person off (×) with **Left at** 30 minutes ago.
4. Open **History**:
   - **Step started**, with who starts working with it and "entered … by …"
   - **"{name} put on by {you}, working since …"** (one line; fixed 27 Nov, it was two)
   - **"{name} taken off by {you}"**, with the span on the step and "entered …"

## 3. Finish
1. **Complete** the step (Finished now, or at a time).
   - The line says **"Started … · Finished … (x h y min)"**. A finish on another day shows its date.
2. **History** ends with **"Step finished"** and each person's hours, the same as the card's "Actual" figures.

## 4. Others
1. **Unit 2** of a multi-unit order has its own history.
2. A **Production Employee** with view only: sees the times and History, but no Add or × buttons.

## Log
| Step | Result | Notes |
|---|---|---|
| Setup | ORD-2026-019 (IHT × 2) raised with the sweep's function; Fan stock 0 → 2; order made-time moved to 09:00; 6 people punched in 09:00 (device rows) | Undo list `D:\cs\db-backups\f18-browser-test-2026-11-27` |
| 1 | **Passed** (plus extra plan changes, all listed and tagged) | |
| 3 | **Passed**: 14:20 → 16:54 (2 h 34 min); test production employee 1.9 h (40 min of the 13:00–15:00 lunch asked and taken off), Rahul Pramanik 0.5 h; Actual 2.4 = History's "Step finished" | |
| 4 | **Passed**: unit 2's History holds only its own line (Test Worker Four planned); the Production Employee (Orders view + add, no edit) sees times and History, no Add / × / hours / Start | Add people etc. follow the **Production → Orders → Edit** switch (screen and server), not the role. One switch for the whole page |
| **Result** | **Feature 18 browser test COMPLETE, 27 Nov** | ORD-2026-019 kept for feature 19's test; clean-up after it |
| 2 | Passed after fixes | **Fixed:** (a) with a back-dated Start, people planned before Start was pressed lost "planned" and weren't named on "Step started": now compared with when Start was pressed; (b) a late joiner had two lines ("put on" + "working since"): now one; (c) "entered … by" showed the login name: `req.user` never had the full name (59 places read it), now it does. Check `stepevents` 7/7; `steptimes` 28 (its 2 checks expected the login name), `stephistory` 18, `companyaccess` 42 |
