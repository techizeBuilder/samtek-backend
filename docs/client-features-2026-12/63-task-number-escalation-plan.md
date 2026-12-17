# Feature 63: task number and management escalation (plan)

## Context
- **Where it comes from:** the client's deck, slide 14 (owner → giver → management); batch E.
- **Decided 15 Dec (the user): A–D as recommended** in `docs/client-features-2026-12/63-65-batch-e-logic.md`.
- **The problem today:**
  - KRA tasks have no number: two tasks with the same title can't be told apart on a call.
  - A task that stays overdue is told only to the person and the giver (the 9:30 bells); nobody above them hears of it.
- **Scope:** KRA tasks are shared by every department, so both changes apply everywhere.

## How it works
1. **A number per company:** T-0001, T-0002 … on **given tasks** (one-time and surprise), not routine items (decision A).
   - **A shared task has one number** for all its members (their records share it, also a member added later).
   - **Shown:** on the task in My tasks, the task board and the task's window.
   - **Found by the search:** "T-42", "t-0042" or "42".
   - **Existing given tasks are numbered once at start,** oldest first (dev has none; production: whatever exists).
2. **Management escalation (decisions B, C, D):**
   - **When:** a given task still open (Assigned / In progress / Rework) whose due day was **N working days ago or more**.
     - **N:** a new setting on the task settings card, default 3.
     - **Counting:** the days between the due day and today; weekly offs, holidays and the person's approved leave don't count. At most 60 days are looked at (older ones escalate at once).
     - **Example:** due Monday, N = 3 → Tuesday, Wednesday, Thursday → at 9:35 on Friday.
   - **To whom:**
     - The person's department head(s), never the person or the giver.
     - The Company Admin.
     - When the giver is the department head (or there is none), the Company Admin only.
   - **How:** one bell per recipient per run, listing the tasks ("Overdue 3+ working days: T-0042 Reels for Diwali (Ravi), …"). A click opens the task board's Overdue tab.
   - **Once per task:** marked `escalatedAt`, and the task's window says "Told management on …".
     - **A new due date resets it** (`changeDue`, which already needs a reason), so the count starts again.
     - **A member of a shared task** is escalated on their own record.
   - **The job:** 9:35 every working day (company calendar), under the same cron lock as the other jobs.

## Files that will change
| File | Change |
|---|---|
| `server/models/KraTask.js` | `number` (Number), `escalatedAt`; index `{company, number}` |
| `server/models/KraTaskCounter.js` (new) | `{company, seq}`: numbers handed out by `$inc` (no two the same) |
| `server/models/KraTaskSettings.js` | `escalateAfterDays` (default 3) |
| `server/services/kraTasks/kraTaskService.js` | `createTasks` reserves the numbers before `insertMany`; `addMember` keeps it; `changeDue` clears `escalatedAt`; `view()` sends `number` + `escalatedAt`; the search; get / save settings (1–30) |
| `server/services/kraTasks/kraEscalation.js` (new) | `runEscalations({ companyId?, now?, send? })` and the working-day count; `numberExistingOnce()` |
| `server/index.js`, `server/services/startupUpdates.js` | The 9:35 cron line (guarded); the one-time numbering |
| `client/src/components/kraTasks/MyTasks.jsx`, `TaskBoard.jsx`, `TaskDrawer.jsx` | "T-0042" beside the title; "Told management on …" in the window |
| `client/src/pages/hrms/Kra/KraPage.jsx` | The setting on the task settings card |

**Reused:**
- `calendarFor`, `addDays`, `dayStart`, `dayEnd`, `todayIndia`, `indiaDate` (`services/kraTasks/kraCalendar.js`)
- `companyDepartments`, `departmentOf` (`services/departmentSeedService.js`)
- `isHead` (`services/kraTasks/reviewers.js`)
- `OPEN` and `view()` (`kraTaskService.js`); the notification service; the cron `guarded` wrapper (`index.js`)

**Speed:**
- **The job reads only** open given tasks due at least N days ago and not yet escalated (`{company, status, dueAt}` index).
- **One query** for their people's leave, one for the company's people.
- **Numbers:** one counter update per task given.

## Verification
- **New suite `f63-task-number`** (made-up companies, removed after; the job called directly with a given date, bells not sent):
  - **Numbers:** in order per company, separate per company; a batch to 3 people → 3 numbers; a shared task → one; a member added later keeps it; routine items none; search by "T-2", "t-0002", "2"; the one-time numbering (oldest first, once, then new ones continue after it).
  - **Escalation:**
    - due Monday → not on Thursday, yes on Friday;
    - a holiday and a weekly off don't count; the person's leave doesn't count;
    - once only; a new due date resets it; submitted / accepted / cancelled / routine never;
    - recipients: the department head + the Company Admin, the giver who is the head left out, no head → the Company Admin; one bell listing two tasks;
    - the setting changes N; a non-working day runs nothing.
- **Regression:** the KRA task suites (f25 / f46 families in the kit) and the score suites that read tasks.
- **Checks:** syntax checks, a full production build of the frontend.
- **Browser steps:** `63-task-number-escalation-test-roadmap.md` (new).

## Docs and deploy
- The plan copied to `docs/client-features-2026-12/63-task-number-escalation-plan.md`, the changes doc, the README row, the daily report, memory.
- **At the deploy:** nothing to run. The numbering runs once at start; the job starts by itself.
