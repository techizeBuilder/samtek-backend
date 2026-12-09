# Feature 47, slice 1: lead discipline (what changed, 8 Dec 2026)

*Design: [the logic note](47-marketing-slice1-lead-discipline-logic.md) (decisions A–G). Steps to try: [the test roadmap](47-marketing-slice1-test-roadmap.md).*

## What a salesperson sees
- Each lead card shows its **result**: Open, Won, Lost (with the reason) or Nurture (with its date), and **"Contacted after 1 h 20 min"** or **"Not contacted yet"**.
- The thumbs-down button now opens **Mark as Lost / Nurture**: the reason list plus **Other** (needs a short note), or Nurture with a come-back date. On a Lost lead, the Sales Head gets **Reopen** (reason + next follow-up date).
- A new **Qualification** button (clipboard icon): industry, capacity + unit, material, output, machine material, automation, budget, timeline, decision maker, readiness, new plant or expansion.
- Tabs: **Disqualified** is now **Lost**; a new **Nurture** tab.

## The rules (the server checks them)
- An open lead with an owner needs a **next follow-up date**, today or later, when its stage, owner or follow-up date changes. Editing buyer details or adding a note alone needs nothing more.
- Moving a lead from one person to another needs a **reason** (the first assignment doesn't). Each move is kept on the lead.
- The stage set as "Qualified" (default **Product Qualified**) or a later one needs **capacity and timeline** (Deal Won is left to its own flow).
- **First contact** = the owner's first note, stage change, result change, meeting, or click-to-call to the lead's number. **Response time** counts office hours on working days only.

## Bells
- **9:32 each working day:** every salesperson (due today, overdue, no date, not contacted yet); the Sales Head (overdue per person, unassigned too long, not contacted in time). Nobody on approved leave that day.
- **Every 30 minutes in office hours:**
  - a lead not contacted within the limit → the Sales Head, once
  - an open lead with nothing done for the set days → its owner and the Sales Head, once
  - a Nurture lead whose date has come → Open again, the owner told
- Leads untouched since before this change don't raise the "no activity" bell.

## For the Sales Head and the Company Admin
- **Team follow-ups** panel above the tabs (Sales Head): per salesperson open, overdue, no date, not contacted, and this month's average first response.
- **Lead follow-up rules** card on the Company Admin's Lead Settings page: first-contact limit (4 office hours), no activity (7 days), office hours (9:30–18:30), the "Qualified" stage, the industry list.

## Visible changes to know
- **"All Active Leads" no longer lists won leads.** Active now means open; won leads are under Won.
- **Fixed:** saving "Edit buyer details" reset the lead's next follow-up date to today (the form sent the whole add-lead form). It now sends only the buyer fields.
- **Fixed (found while reading):** saving a lead copied the whole request onto it, so a request could also change its company, code, payment check or history. Only the editable fields are taken now.

## The old leads (waiting for the client)
`scripts/splitLeadResults.mjs` gives every lead without a result its result: a reject reason → Lost + that reason, Won → Won, the rest → Open. With `--dry-run` it only counts; `--undo <batch>` puts them back.
- **Not run anywhere.** Dry run on dev test-1: **Lost 12,695, Won 5, Open 717**.
- Until it runs, the screens and bells already read old leads the same way (from their status), so nothing waits on it.
- Production: `node scripts/splitLeadResults.mjs --company <id> --db prod --yes`, only after the client's yes.

## Files
- **Server:** `models/Lead.js`, `models/AdminSettings.js`, new `services/leads/leadDiscipline.js` and `services/leads/leadReminders.js`, `controllers/leadController.js`, `controllers/meetingController.js`, `routes/leadRoutes.js`, `index.js` (the two schedules), new `scripts/splitLeadResults.mjs`
- **Screens:** new `components/leads/leadDiscipline.jsx`, `pages/sales/Leads.jsx`, `pages/hrms/CompanyAdmin/LeadSettingRequests.jsx`
- Copies from before: `D:\cs\db-backups\f47-slice1-2026-12-08\`
- **Deploy: backend and frontend together.**

## Tests
- New suite `f47-leads` **52/52**: the worked response times, every rule, Lost / Nurture / Reopen, tabs and counts, the editable-field list, another company, meetings as contact, all the bells (each once), the team panel and settings, and the old-lead script's dry run, run and undo.
- Regression green: estimate 22, warranty 39, ordertrack 70, sec-sales-fixes 55, sec-s9 35, settingsmove 47, cadash2 23, headapprove 34, phpimport 32 (three of its checks updated: won leads are no longer "active").
- Screens compile. **Not yet tried in a browser.**
