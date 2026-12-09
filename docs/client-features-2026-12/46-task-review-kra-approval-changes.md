# Feature 46: what changed

*Client meeting 8 December 2026. Design: [the logic note](46-task-review-kra-approval-logic.md). Steps to try: [the test roadmap](46-task-review-kra-approval-test-roadmap.md).*

## Slice 1 (8 Dec): who reviews, reporting manager, missing pages

### Who can review a task
| Whose task | Who can review |
|---|---|
| Employee | the department head, their reporting manager, HR, the Company Admin, or whoever gave it |
| Department head or Manager | their reporting manager, HR, the Company Admin, or whoever gave it |
| HR | the Company Admin only |

Nobody reviews their own. MIS Admin can still review as before, except HR's tasks.

### Reporting manager
- A new list in Task Management: **My team (reporting to me)**, across departments.
- They can give tasks to those people, review them, clear blockers and see their report.
- It works only where **Reporting Manager** is filled on the person.

### Who gets the bell when work is submitted
- Employee: whoever gave it, the department head and the reporting manager.
- Head: whoever gave it, HR and the reporting manager.
- HR: the Company Admin.
- The 9:30 reminder "Waiting for your review" now goes to the same people.

### Complaint and Marketing
These people had no task pages at all. Heads now have **Task Management** and **My Task**; employees have **My Task**. Existing Complaint and Marketing heads get the permission switch once, when the server starts.

### One limit
If a department has two heads, one head's submitted task still shows in the other head's "To review" list, without an Accept button.

### Not yet
At the end of slice 1, daily duties were not reviewed yet (done in slice 2 below) and KRAs applied as soon as HR saved them (done in slice 3 below).

### Files
- **Server:** `services/kraTasks/reviewers.js` (new), `kraTaskService.js`, `kraRoutineService.js`, `kraReportService.js`, `services/kra/kraService.js`, `routes/kraTasks.routes.js`, `services/hrPermissionBackfill.js`, `services/startupUpdates.js`
- **Screens:** `config/moduleRoutes.js`, `App.jsx`, `lib/roleModulesConfig.js`, `components/kraTasks/TaskBoard.jsx`, `components/notifications/NotificationBell.jsx`
- Copies from before: `D:\cs\db-backups\f46-slice1-2026-12-08\`
- **Deploy: backend and frontend together.**

### Tests
- New suite `f46-review`: 41/41.
- Older suites: kra 36, kratasks 43, sharedtask 67, taskperm 22, score 50, scorecard 113, customroles 48, people 123, all passing.
- `kradaily` and `krascore` fail as written **because of today's date**, not this change: one uses fixed days around 30 Nov, the other puts work up to 8 days back and scores "this month". Copies with the dates moved pass fully (62/62 and 28/28).
- The screens compile. **Not yet tried in a browser.**

## Slice 2 (8 Dec): daily duties with review

### What changed
- On HR's KRA page every tracked duty has a **Needs review** switch. It is off unless HR turns it on.
- **Off:** as before. Marked done is done.
- **On:** marked done → **Waiting for review**. The department head and reporting manager get a bell (HR for a head's duty, the Company Admin for HR's). They **Accept** or **Send back** (Minor or Major, with a reason). No rating.
- Waiting duties show under **To review**, and in the 9:30 reminder.
- Nobody reviews it for 7 days → accepted automatically.

### Score
- On time and completion count from the moment it is marked done.
- "First time right" waits for the review. A duty sent back earlier still counts as not right first time.
- The "How the score is worked out" panel says this, in English and Hinglish.

### To know
The switch applies to duties made **from the next day**. Today's items, already created, stay as they were.

### Files
- **Server:** `models/KraSet.js`, `models/KraTask.js`, `services/kra/kraService.js`, `services/kraTasks/` (`kraTaskService`, `kraRoutineService`, `kraScore`, `kraScoreSource`, `kraReportService`)
- **Screens:** `components/kra/` (`kraUi`, `KraItemsEditor`, `KraItemsView`), `components/kraTasks/` (`TaskDrawer`, `TaskReports`), `components/score/ScoreParts.jsx`
- Copies from before: `D:\cs\db-backups\f46-slice2-2026-12-08\`

### Tests
New suite `f46-routine` 19/19, with the worked example (on time 10 of 10, completion 7.5 of 10, first time right 6 of 12). Older suites pass: f46-review 41, kra 36, kratasks 43, kradaily 62, krascore 28 (both with dates moved), sharedtask 67, taskperm 22, score 50, scorecard 113. **Not yet tried in a browser.**

## Slice 3 (8 Dec): the Company Admin approves KRAs

### What changed
- HR saves a KRA (a role's, or one person's own) → **Waiting for approval**. The button says **Send for approval**. The old KRA stays in force, and tasks and daily duties keep using it.
- The KRA page shows a **Waiting for approval** box. The Company Admin opens it, sees **Now** beside **Proposed**, then **Approves** or **Rejects** (with a reason). HR can **Withdraw**.
- The Company Admin gets a bell when something is waiting; HR gets one with the answer.
- The Company Admin's own changes apply at once. If HR had a change waiting for the same role or person, it is closed.
- One waiting change per role or person.
- Approved after its start date → it applies from the day of approval, never backwards.
- HR's own KRA works the same way, so HR can't decide it alone.
- History shows which versions were rejected or withdrawn.

### To know
- KRAs that exist today count as approved. No data change is needed.
- When setting KRAs for the first time, each role needs one approval.
- Surprise work that needs a new temporary KRA item now waits for the Company Admin.

### Files
- **Server:** `models/KraSet.js`, `services/kra/kraService.js`, `routes/kra.routes.js`
- **Screen:** `pages/hrms/Kra/KraPage.jsx`
- Copies from before: `D:\cs\db-backups\f46-slice3-2026-12-08\`
- **Deploy (all three slices): backend and frontend together.**

### Tests
New suite `f46-approval` 33/33. All others pass: f46-review 41, f46-routine 19, kra 36, kratasks 43, sharedtask 67, taskperm 22, kradaily 62, krascore 28, score 50, scorecard 113, people 123. The older KRA suites now include a Company Admin approval step. **Not yet tried in a browser.**
