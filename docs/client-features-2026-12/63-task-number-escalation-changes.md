# Feature 63: task number and management escalation (changes)
15 Dec 2026. Logic note: [63-65-batch-e-logic.md](63-65-batch-e-logic.md) (decisions A–D as recommended, the user). Plan: [63-task-number-escalation-plan.md](63-task-number-escalation-plan.md). From the client's deck, slide 14; batch E. **For every department** (KRA tasks are shared).

## What it does
- **A number per company: T-0001, T-0002 …** on given tasks (one-time and surprise). Routine items don't get one.
  - **A shared task has one number** for all its members, also one added later.
  - **Shown** beside the title in My tasks, the task board and the task's window.
  - **The search finds it:** "T-42", "t-0042" or "42".
  - **Existing given tasks were numbered once at start,** oldest first (dev had none).
- **The third escalation step:** a given task still open (Assigned / In progress / Rework) N working days after its due day → **one bell to management**.
  - **N:** on the task settings card ("Tell management after … working days overdue"), default 3, 1–30.
  - **Counting:** the days between the due day and today; weekly offs, holidays and the person's approved leave don't count. At most 60 days are looked at; a task overdue longer is told at once. Example: due Monday, N 3 → told at 9:35 on Friday.
  - **To:** the person's department head(s) and the Company Admin. Never the person or the giver; when the giver is the head, the Company Admin only. People who can't sign in are left out.
  - **One bell per person per run,** listing the tasks with their numbers. It opens Task Management (the task itself when it is one).
  - **Once per task:** the task shows "Told management on …", and its history has a line. **A new due date clears it,** so the count starts again.
  - **The job:** 9:35 on working days (company calendar), under the cron lock.

## Files
| What | Where |
|---|---|
| `number`, `escalatedAt`; index `{company, number}` | `models/KraTask.js` |
| The counter | `models/KraTaskCounter.js` (new), `services/kraTasks/kraNumbers.js` (new) |
| `escalateAfterDays` | `models/KraTaskSettings.js`, `services/kraTasks/kraTaskService.js` (get / save) |
| Numbers when given; the due date resets the mark; the search | `services/kraTasks/kraTaskService.js` |
| The job, the one-time numbering | `services/kraTasks/kraEscalation.js` (new), `index.js` (09:35), `services/startupUpdates.js` |
| **Client:** the number, "Told management", the setting | `components/kraTasks/MyTasks.jsx`, `TaskBoard.jsx`, `TaskDrawer.jsx`, `pages/hrms/Kra/KraPage.jsx` |

**Backups before the change:** the scratchpad's `pre73/` (server) and `pre74/` (client) folders.

## Tests
- **f63-task-number: 28 passed** (made-up companies, removed after; the job called with given dates, no bells sent).
  - **Numbers:** a batch to 2 people → 1, 2; a shared task → 3 on both records; a member added later keeps 3; another company starts at 1; this one goes on (4); the search "T-2", "t-0002", "2".
  - **The one-time numbering:** oldest first after the last given (5, 6); a routine item none; a second run nothing; the next task 7.
  - **Escalation (due Monday 7 Dec):**
    - Thursday nothing; with the setting at 5, Friday nothing; Sunday (weekly off) the job does nothing; Friday: told.
    - Submitted, cancelled and routine never.
    - Recipients: given by the head → the Company Admin only; given by HR → the head and the Company Admin. The Company Admin gets one bell listing both tasks with their numbers.
    - Marked on the task with a history line; not again on Monday.
    - A holiday on Wednesday → Friday only 2, Saturday 3. The person's leave on Tuesday → Friday 2, Saturday 3.
    - A new due date clears the mark; overdue for months → at once.
    - The settings card saves 4; 45 refused.
- **Regression:** kratasks 43, sharedtask 67, f46-review 41, f46-approval 33, f46-routine 19, taskperm 22, krascore 28, kra 36, kradaily-shifted 62. (kradaily, with its fixed past dates, fails because of today's date, as noted since feature 46; its date-shifted version passes.) Full production build of the frontend: OK.
- **At the deploy:** nothing to run. The numbering runs once at start; the job starts by itself.
