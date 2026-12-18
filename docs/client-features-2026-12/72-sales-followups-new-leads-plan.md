# Feature 72: Sales follow-ups by India days, New leads rule, dashboard cards, follow-up date bugs (plan)

## Context
- **The client's points** (logic note `server/docs/client-features-2026-12/72-sales-followups-new-leads-logic.md`; all decided as recommended on 17 Dec):
  - "Today's Follow-up" doesn't drop after a salesperson moves those leads to another day;
  - the sales dashboard lacks New Leads / Pending / Upcoming Follow-up cards (the old CRM has them);
  - a lead is "new" until someone changes its stage;
  - on a new lead, today can't be picked as the follow-up date.
- **Causes found:**
  - **The follow-up day is off by one:** follow-up dates are saved as India midnight, but the Today / Pending / Upcoming tabs and dashboard counts take "today" from the server clock (`setHours(0,0,0,0)`). Production runs on UTC, so "today" is 05:30–05:30 India time, and a lead moved to tomorrow still counts as today. Production: today 8 vs 10, pending 407 vs 400, upcoming 70 vs 75.
  - **The picker blocks today:** the Leads list's follow-up picker pre-selects today when a lead has no date, and clicking a selected day un-selects it, so nothing is saved.
- **Outcome:** correct counts by India day, refreshed with any lead change; 3 more dashboard cards; New = stage and status both untouched; today pickable.

## Changes
### Server (`controllers/leadController.js`)
- **A: India days.**
  - **Where:** `getLeads` (the tab filters "Today's / Pending / Upcoming Follow-up", ~l. 387–401) and `getLeadDashboardStats` (~l. 640–661).
  - **The days:** start of today = `dayStartIST(todayIndia())`, tomorrow = +24 h. Reuse `dayStartIST` (same file, l. 276) and `todayIndia` (already imported from `services/kraTasks/kraCalendar.js`).
  - **Result:** independent of the server's time zone.
- **D: the New rule,** one shared filter `NEW_LEAD = { status: 'New', stage: { $in: ['N/A', '', null] } }`, open leads only (`resultFilter('Open', reasons)`):
  - used by the "New Leads" tab in `getLeads`;
  - and by `newLeads` in `getLeadDashboardStats`.
  - (Arriving leads are made with status New and stage N/A: `services/integrations/leadBuilders.js`, `indiamartLeads.js`.)

### Client
- **C: three cards** (`pages/SalesDashboard.jsx`):
  - **New Leads, Pending Follow-up, Upcoming Follow-up,** from the same stats (`newLeads`, `pendingFollowUp`, `upcomingFollowUp`), each opening its Leads tab through `handleLeadCardClick`, as the others do;
  - **order:** Active, New, Today's, Pending, Upcoming, Won, Lost (grid of 4 per row on wide screens).
- **A (refresh):**
  - the dashboard's stats query uses the Leads page's key `['leads', 'tab-counts']` (same API), so the Leads page's `invalidateQueries(['leads'])` after any change refreshes the cards too;
  - `staleTime` stays 30 s.
- **F: the picker** (`pages/sales/Leads.jsx`, the "Next Follow-up" `CalendarPicker`, ~l. 2575):
  - `selected` only when the lead has a date (no pre-selected today);
  - `onSelect(undefined)` (clicking the chosen day) stays a no-op, so the date is kept.
- **G: Add Lead's defaults** (`Leads.jsx` ~l. 509 and ~l. 1585): `new Date().toISOString().split('T')[0]` becomes `todayIndia()` (import from `components/leads/leadDiscipline.jsx`).

## Docs
- `72-…-plan.md` (a copy), `72-…-changes.md`, `72-…-test-roadmap.md`;
- a README row; the daily report; memory.

## Verification
- **New suite `f72-followups`** (kit, resolve hook), on a made-up company with leads at India midnight yesterday / today / tomorrow, plus one with a daytime timestamp:
  - **Through the API** (dev server): the tab lists and the dashboard counts give today 2, pending 1, upcoming 1; moving today's lead to tomorrow makes today 1 and upcoming 2.
  - **The same counts with the controller called directly in a `TZ=UTC` process** (mock req / res): proves the fix on a UTC server like production. Before the fix, this part fails the way the client saw.
  - **New rule:** status New + stage N/A counts; New + stage Contacted doesn't; Hot + stage N/A doesn't; a Lost lead doesn't; the tab list and the count agree.
- **Regression:** f47-leads, f47-funnel, f47-funneldash, f49-autoassign, leadfilters, f55-first-label, f59-marketing-dashboard (the suites touching lead lists / counts).
- **Client:** esbuild each changed file + the full `vite build`.
- **Browser (dev test-1):**
  - the 7 cards, each opening its tab with the same number;
  - move a Today lead to tomorrow, then back on the dashboard: the number drops;
  - a new lead with no date: pick today straight away; it saves;
  - Add Lead's default date is today.
