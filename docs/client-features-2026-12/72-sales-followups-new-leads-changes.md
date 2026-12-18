# Feature 72: Sales follow-ups by India days, the New leads rule, dashboard cards, follow-up date bugs (changes)
17 Dec 2026.
- **Logic note:** [72-sales-followups-new-leads-logic.md](72-sales-followups-new-leads-logic.md) (A–G, all as recommended; E needed no change). **Plan:** [72-sales-followups-new-leads-plan.md](72-sales-followups-new-leads-plan.md).
- **Test steps:** [72-sales-followups-new-leads-test-roadmap.md](72-sales-followups-new-leads-test-roadmap.md).

## What changed, in plain words
- **Today's / Pending / Upcoming Follow-up count by India days** (A): on the dashboard and on the Leads tabs.
  - **Before:** the server's clock (UTC on production) made "today" run 05:30–05:30 India time, so a lead due today showed as Pending, a lead due tomorrow as Today, and moving a lead to tomorrow left the Today number unchanged.
  - **Now:** moving it takes it off Today at once.
  - **The dashboard's cards refresh with any change on the Leads page** (they share its counts).
- **"Today's pending follow-up"** (B) is the Today's Follow-up card: the leads still due today.
- **The Sales Dashboard has 7 lead cards** (C): Active, **New**, Today's, **Pending**, **Upcoming**, Won, Lost. Each opens its Leads tab with the same number.
- **A new lead** (D) is one nobody has touched yet: its stage is still "N/A" **and** its status still "New", and it's open.
  - Changing either makes it an old lead.
  - The New Leads tab and the card use the same rule.
- **The New Leads tab** (E) was already on the Leads page (the user checked); no change.
- **The Leads list's follow-up calendar** (F) no longer pre-selects today on a lead with no date, so **today can be picked straight away**. Before, clicking it un-selected it and nothing was saved.
- **Add Lead's default follow-up date** (G) is India's today. Before 05:30 it used to be yesterday, which the server refuses.

## Files
| Part | Files |
|---|---|
| Server | `controllers/leadController.js`: `followUpDays()` (India today / tomorrow, from `dayStartIST` + `todayIndia`), `NEW_LEAD`; `getLeads` (the Today / Pending / Upcoming / New Leads tabs), `getLeadDashboardStats` |
| Client | `pages/SalesDashboard.jsx` (3 cards, the stats query on the key `['leads','tab-counts']`), `pages/sales/Leads.jsx` (the follow-up calendar's `selected`; Add Lead's 2 defaults via `todayIndia` from `components/leads/leadDiscipline.jsx`) |

## Tests
- **f72-utc: 5 passed**, with the controller called directly in a process on UTC, like production.
  - **Before the fix it failed exactly as the client saw:** Today listed today's daytime lead plus tomorrow's; today's midnight lead was under Pending; Upcoming was empty; New included a lead with a stage and a Lost one.
  - Run with `TZ=UTC`.
- **f72-followups: 11 passed** (the dev server):
  - the tab lists and the dashboard counts agree (today 2, pending 1, upcoming 1);
  - moving today's lead to tomorrow makes today 1 and upcoming 2, and the tab no longer lists it;
  - New: only the untouched open ones.
- **Regression, all passed:** f47-leads 58, f47-funnel 72, f47-funneldash 24, f49-autoassign 35, leadfilters 18, f55-first-label 36, f59-marketing-dashboard 30.
- **Client:** esbuild on both files; the full `vite build` is OK.

## Found while checking (not changed)
- **Add Lead's Enquiry Date default:** the same UTC date. **FIXED on the user's word** (both places, `todayIndia()`).
- **Same habit, checked and fixed on the user's word** (`Leads.jsx`, helper `indiaDay`):
  - **The Closure Date edit box:** production's 12 closure dates came from the old system (feature 45) at India midnight (18:30 UTC). The box read them by their UTC day, so it **opened a day early, and re-saving moved the date back a day**. Now it reads the India day, right for old and new dates.
  - **The meeting date edit box:** the same reading (production has no meetings yet).
  - **The Send-to-Accounts payment date default:** India's today.
  - Checked on the helper: 18:30 UTC → the next day, UTC midnight → the same day. The page compiles.
