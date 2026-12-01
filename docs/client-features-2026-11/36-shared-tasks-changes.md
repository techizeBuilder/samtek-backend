# Feature 36: shared tasks (what changed)

*Built 30 November 2026. Logic and decisions A–H: [36-shared-tasks-logic.md](36-shared-tasks-logic.md). Browser test: [36-shared-tasks-test-roadmap.md](36-shared-tasks-test-roadmap.md) (run together with feature 25's slice 2).*

## In one line
With 2 or more people picked, the giver chooses **one task each** (as before) or **one shared task**. A shared task is done together: one set of steps, any member submits, and one review counts for everyone. Each member still has their own KRA item, their own share of the hours and their own daily update.

## The New task form
- **With 2+ people:** a switch, **One task each / One shared task**, with a line saying what each means.
- **Shared:**
  - **Hours per member:** a box next to each person, split equally by default, and split again when people or the total change. Once the giver types their own numbers, a **Split equally** link puts the split back. The line *"Members' hours: 30 of 30 h"* turns red when the shares don't add up, and saving is refused.
  - **Each step** gets a *"For: any member / For: Asha only"* dropdown.
  - **The button:** *"Give the shared task (2 people)"*.

## Picking people (the user, 30 Nov, during the browser test)
- **The typed search is now a dropdown list,** like Process Execution's order picker. Click it to see everyone you may give a task to, with a search box at the top and **Prev / Next** pages (8 a page, paged on the server).
  - In the New task form it stays open, so you can pick several. People already picked are ticked.
  - **+ Add member** on a shared task uses the same list.
- **People with no login aren't listed,** and a task for one is refused (*"… has no login: tasks are for people who can open My tasks"*). They can't open My tasks; routine items already skip them.
- `components/kraTasks/PeoplePicker.jsx` (new); `givablePeople`, `createTasks` and `addMember` check the login.

## Everyone, by department (the user, 30 Nov, during the browser test)
- **HR, MIS Admin, the Company Admin and Admin** get a **Department** dropdown next to *Everyone*: *All departments* or one department (by role, as everywhere else).
- **Filtered on the server**, so paging and the tab counts follow it.
- **A shared task across departments** shows under each of them, as that department's member (the same rule as a head's *My department*). Under *All departments* it is one row.
- **Heads don't get it:** they see only their own department, and the server ignores the filter for them.
- `listTasks` (`department`, and the department list with Everyone), `TaskBoard.jsx`.

## The task window
- **Daily updates on a shared task** list every member's updates with their name (the user saw only one member's, unnamed, at the browser test).
- **A submission** says who sent it; a second click on an unticked step no longer writes to the history.
- **For:** all the members' names.
- **A Members box** (indigo):
  - each member: name, department, KRA item and hours
  - on medium / long work, each member's last daily update
- **The giver, until it's submitted:**
  - **+ Add member:** search, pick their KRA item; the hours are split equally again
  - **Change hours:** a box per member; saved only when they add up
  - **✕** on a member removes them, as long as one stays
- **Steps:**
  - show *"for Asha"* when given to one member; only that member can tick them
  - on a shared task, a ticked step shows who ticked it
- **History:** *"Submitted by …"* and *"Done: … (Asha)"*, so it's clear who did what.

## The board (Task Management)
- **A shared task is one row:** the first two members' names (*"Asha, Ravi +1"*), "shared task", the members' KRA items, and an indigo **Shared · 2** chip. Hovering the chip lists each member's hours, and "mine 15 h" shows when it differs from the total.
- **Given by me, Everyone, My department:** one row per shared task. In My department, one row per department that has members, showing that department's member.
- **The tab counts** count a shared task once.
- **Search** finds a shared task by any member's name.
- **My tasks:** each member sees it in their own list, as before.

## The rules (on the server)
- **A shared task:** at least 2 people, each once, each under their own KRA item.
  - A head: only their own department. HR / MIS Admin / the Company Admin: any department.
  - The hours shares add up to the task's hours, each more than 0.
  - A step can be given only to a member.
- **Written to every member's record together** (one database update, so two members ticking at once both stay):
  - start
  - step ticks
  - submit (every step ticked first)
  - review
  - due date and its changes
  - edit
  - cancel
  - blocker and clearing it
  - comments
  - history
- **Each member's own:**
  - **daily update:** written only on their own part; another member's part is refused
  - **KRA item**
  - **department**
  - **hours share**
- **Who reviews:** the giver, the members' department head or a top admin, **never a member** (decision B).
- **Members change only until it's submitted (decision G):**
  - **Adding:** they join the task as it stands. Their daily updates are due from the next working day.
  - **Removing:** their part becomes **Cancelled** (*"Removed from the shared task: …"*), so it never counts. It stays in their Done list. A step given to them becomes a step for anyone.
  - At least one member stays.
- **When the giver edits the hours,** the shares are split equally again, or set by the giver.
- **Bells:**
  - each member on giving (*"New shared task — … (with Ravi; your part 15 h)"*), rework, accept, due change, cancel, being added or removed, and others' comments
  - the giver **once** on submit and on a blocker
- **The giver's 9:30 bell** counts a shared task once.

## The score (feature 25, slice 4)
- **Each member counts the shared task under their own KRA item, weighted by their share of the hours** (not the whole task's).
- On time, first-time-right, the rating and completion are the same for every member (one submission, one review).
- **Worked example** (in the logic doc, checked in the suite): Asha's *Lead management* has two of her own 5 h tasks on time, plus a shared 30 h task with her share 15 h, submitted late. Her No delay = (5 + 5) ÷ 25 = **40%**.
- **A removed member's part** is cancelled, so it doesn't count.

## Files
- **Server:**
  - `models/KraTask.js`:
    - `share` (id, hours, removed, primary, deptPrimary, members)
    - a step's `forPerson` / `forName`
    - `submissions.byName`
    - an index on `share.id`
  - `services/kraTasks/kraTaskService.js`:
    - `createTasks` (`shared`, `assignments[].hours`, `steps[].forPerson`)
    - the share helpers (`shareFilter`, `applyAll`, `rewriteShare`, `splitEqual`, `checkShares`, `tellMembers`)
    - `roleOf` (member, worker; review / manage never by a member)
    - every life action through one `updateMany`
    - `writeUpdate` on the member's own record
    - new `addMember` / `removeMember` / `setShares`
    - lists: one row per shared task, and search by member name
    - `getTask` returns each member's updates
  - `services/kraTasks/kraScore.js`: `taskFacts` counts `share.hours`
  - `kraScoreSource.js`: reads `share.hours`
  - `kraRoutineService.js`: the giver's 9:30 count
  - `routes/kraTasks.routes.js`: `POST /:id/members`, `DELETE /:id/members/:personId`, `PUT /:id/shares`
- **Screens** (`components/kraTasks/`):
  - `TaskForm.jsx`: the switch, hours per member, a step's member
  - `TaskDrawer.jsx`: `MembersBox`, step owners
  - `TaskBoard.jsx`: the shared row
  - `taskUi.jsx`: the Shared chip

## Tested
- **New suite `sharedtask`: 67 of 67** (59, plus the paged people list and someone with no login, plus the department filter), through the running server on a made-up company:
  - giving (split, own hours, refusals)
  - the lists, counts and search; mixed departments
  - steps for a member, two ticks at once, submit
  - one review, rework, accept
  - daily updates per member
  - adding, removing and changing hours
  - due date, edit, blocker, comments, cancel
  - the score's worked example
  - the 9:30 count
  - one task each still as before
- **Regression:** `kratasks` 43, `kradaily` 62, `krascore` 28, `kra` 36, `taskperm` 23.
  - Two `kradaily` checks assumed the test isn't run on its own fixed dates (30 Nov / 1 Dec). They are now date-aware; this wasn't a code problem.
- **The screens bundle.**
