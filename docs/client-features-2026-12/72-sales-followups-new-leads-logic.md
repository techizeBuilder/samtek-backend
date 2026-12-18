# Feature 72: Sales dashboard follow-ups, New leads, and two follow-up bugs (logic note)
17 Dec 2026.
- **The request (the client, through the user):**
  - **Dashboard cards:** the old CRM's sales dashboard has New Leads, Pending Follow-up and Upcoming Follow-up cards; ours doesn't.
  - **Today's pending follow-up:** the client wants it. The user says the "Today's Follow-up" card can be that, **but** check a bug: after a salesperson moves today's follow-ups to another day, the number doesn't change.
  - **New leads:** the client "can't see new leads on the Leads page, only Active leads". Their rule: a lead stops being new once someone changes its stage.
  - **Follow-up date bug:** on a new lead the follow-up date can't be set to today; they must pick a later day first, then come back to today.
- **Decisions:** ALL as recommended (the user, 17 Dec). E: the user checked: the New Leads tab is there (no change).

## What I found (code + production, read only)
### 1. The Today / Pending / Upcoming counts are a day off on production (the bug)
- **The two sides use different days:**
  - a follow-up date is saved as **midnight India time** (`services/leads/leadDiscipline.js`): 1,374 of production's dates are stored at 18:30 UTC;
  - the dashboard cards and the Leads tabs (`controllers/leadController.js` `getLeadDashboardStats` and `getLeads`) take "today" from the **server's clock** (`setHours(0,0,0,0)`).
- **The production server runs on UTC** (seen in yesterday's Leads-filter fix), so its "today" runs 05:30–05:30 India time. A lead due **today** counts as *Pending*, and a lead due **tomorrow** counts as *Today*.
- **That's the client's bug:** moving a lead to tomorrow saves today 18:30 UTC, which is still inside the server's "today", so **the Today number doesn't move**.
- **Production now, server's way vs India days:** today 8 vs 10, pending 407 vs 400, upcoming 70 vs 75.
- **Not affected:** the lead reminders and the funnel dashboard already use India days.
- **Also:** the dashboard keeps its counts for 30 seconds under its own cache key, so a change made on the Leads page shows on the dashboard only on its next load.

### 2. The dashboard cards
- **Today:** Active Leads, Leads Won, Lost, Today's Follow-up (+ order cards).
- **The server already counts** New, Pending and Upcoming (the Leads tabs show them); the dashboard just doesn't show them.

### 3. New leads
- **The tab exists:** the Leads page has a **"New Leads"** tab (with Unassigned, Today's / Pending / Upcoming Follow-up, Won, Lost …), each with its count. It shows leads whose **status** is still "New".
- **Production:** 457 New leads, almost all from the last 30 days (IndiaMART / website arrivals), all still open.
- **The rule differs from the client's:**
  - **4 leads have a stage** (Contacted 2, Call Not Picked 1, Product Qualified 1) **but still count as New**, because only the status is checked;
  - a lead given Hot / Warm / Cold or Pending leaves New even if its stage is still "N/A".
- **"Only Active leads" can't be explained from the code:** the tabs are there for every role. The client may be looking at another screen, or on a narrow screen.

### 4. "Can't set today's follow-up on a new lead"
- **The cause:** the Leads list's follow-up date picker (`client/src/pages/sales/Leads.jsx`, the "Next Follow-up" calendar):
  - when a lead has no date yet, it opens with **today already selected**;
  - clicking the selected day **un-selects** it, and the page saves nothing;
  - picking another day first makes today clickable. Exactly what the client sees.
- **The server allows today:** only a past day is refused.
- **A second, smaller bug:** the Add Lead form's default follow-up date is the **UTC** date (`new Date().toISOString()`). Before 05:30 India time it's yesterday, which the server refuses.

## Decisions
| | Question | Decided (17 Dec) |
|---|---|---|
| **A** | Today / Pending / Upcoming | **Count by India days** everywhere (dashboard cards and Leads tabs), the same days the dates are saved in. The dashboard refreshes with any lead change |
| **B** | "Today's pending follow-up" | **"Today's Follow-up" = leads still due today** (after A, moving one to another day takes it off at once). No separate card |
| **C** | Dashboard cards | **Add New Leads, Pending Follow-up, Upcoming Follow-up** next to Today's Follow-up, each opening its Leads tab (as the others do). Same role rules as today (a salesperson: their own leads) |
| **D** | What a "new" lead is | **New until someone changes its stage OR its status** (stage still "N/A" and status still "New"), and still open. Either change means someone worked it. (The client's words, stage only, would keep a lead marked Hot as "new") |
| **E** | "Can't see new leads" | **No change:** the user checked, the New Leads tab is there (with its count) |
| **F** | The date picker | **No day pre-selected when the lead has none;** clicking the day already chosen keeps it (no un-select). Today can be picked straight away |
| **G** | Add Lead's default follow-up date | **Today in India time** (not UTC) |
