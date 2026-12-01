# Feature 36: shared tasks (one task done by several people)

*The user, 30 November 2026, during feature 25's slice 2 browser test. Decisions A–H as recommended. Builds on feature 25 ([25-kra-tasks-logic.md](25-kra-tasks-logic.md)); this changes its decision K.*

## Why
- **Feature 25 decision K** chose *"one task per person"*: several people picked = a separate task each. It was approved in the A–N batch on 23 Nov, and it was **my recommendation, not a client requirement** (the client asked for KRAs, three kinds of task, three sizes, splitting and scoring; nothing either way on several people).
- **The old module had shared tasks,** and real work is often done by two or three people together (a customer visit, a stock count, an installation).
- **So the giver gets both:** *one task each* (as now) or *one shared task*.

## What the giver sees (the New task form)
- **With 2 or more people picked**, a choice appears:
  - **One task each:** as today. Every person gets their own task.
  - **One shared task:** one task, done together.
- **Each person still picks their own KRA item** (the rule *"no task outside a person's KRA"* holds). Two members can do the same task under different items, e.g. *Lead management* and *Customer follow-up*.
- **Hours per member (decision C):** the task's planned hours are split **equally** by default (30 h for 2 people = 15 h each). The giver can change each share. The shares must add up to the task's hours.
- **Steps (decision A):** optionally, a step can be **given to one member**, and then only that member ticks it. A step given to nobody can be ticked by any member.
- **Size and steps (decision D):** the size comes from the **total** hours (30 h = medium). Long work still needs steps of at most 2 working days (16 h) each, the same as now.

## How a shared task works
It behaves as **one task**:

| | Shared task | One task each (today) |
|---|---|---|
| Steps | one list; any member ticks (or the member a step is given to) | each person their own |
| Start | any member starts it, for everyone | each person |
| Submit | any member submits it, for everyone (every step ticked first) | each person |
| Review | one review: Accept + rating, or Rework Minor / Major; it applies to every member | per task |
| Due date, edit, cancel | the giver, once, for everyone | per task |
| Blocker | any member raises it; it shows for everyone | per task |
| Comments and history | one thread and one history | per task |
| **Daily update (decision E)** | **each member writes their own**, on medium / long work | each person |
| Bells | each member on giving, rework, accept, due change, cancel; the giver once on submit and blocker | per task |

- **Who reviews (decision B):** as now, the giver, the members' department head or a top admin, **never a member**. One review counts for every member.
- **History says who did what:** *"Ticked by Asha"*, *"Submitted by Ravi"*.

## Who can be in it (decision F)
- **A department head** gives a shared task only to people in their own department (as today).
- **HR / MIS Admin / the Company Admin** can mix departments. Each member's department head sees that member's part.

## Changing members (decision G)
- **The giver can add or remove members until the task is submitted.**
  - **Adding:** pick the person and their KRA item. They join the task as it stands (its steps, ticks, comments, history). The hours are split equally again, unless the giver sets them.
  - **Removing:** the member's part is **cancelled ("removed from the shared task")**, so it never counts in their score, and it stays in their Done list with the reason. At least one member must stay. A step given to them becomes a step for anyone.

## Old tasks (decision H)
- **Tasks already given stay one per person.** Nothing is converted.

## Scoring (feature 25, slice 4)
- **Every member's score counts the shared task like their own task**: on time or not, accepted the first time or not, the final rating, finished or open past due. **The result is the same for every member** (one submission, one review), but each member counts it **under their own KRA item**.
- **Its weight inside the item is the member's share of the hours, not the whole task's.** (Inside a KRA item, each task counts by its planned hours.)
- **The minimum of 3 tasks** counts a shared task once per member, like any task.
- **Daily updates still aren't scored** (feature 25 decision H).

### Worked example
**Asha's KRA item *Lead management*** this month:
- two of her own tasks, 5 h each, both **on time**
- a **shared** task with Ravi, 30 h, Asha's share **15 h**, submitted **late**

**Her No delay for that item** = on-time hours ÷ finished hours = (5 + 5) ÷ (5 + 5 + 15) = 10 ÷ 25 = **40%**.

If the whole 30 h were counted instead, it would be 10 ÷ 40 = 25%: the shared task would weigh twice as much for her as the work she actually did. The share keeps it fair.

**Ravi** (share 15 h, under *Customer follow-up*, with no other tasks) gets No delay 0 ÷ 15 = **0%** for that item, from the same late submission.

## The lists
- **My tasks:** each member sees the shared task in their own list, as today.
- **Task Management (the board):** a shared task is **one row** with its members' names (*"Asha, Ravi +1"*), not one row per member:
  - *Given by me* and *Everyone*: one row per shared task
  - *My department*: one row per shared task for the department's members
- **The tab counts** (Open, To review, Overdue …) count a shared task **once**, the same way.
- **Reports (per person):** the task counts for every member (it's part of each one's work).
- **The giver's 9:30 bell** (*"Waiting for your review: 2"*) counts a shared task once.

## How it's stored (for the build)
- **One record per member** (as today), linked by a share id. Every member keeps their own person, KRA item, department, hours share and daily updates.
  - **Kept as they are:** My tasks, who can see a task, the scorecard and the reports, all of which work per person.
- **The shared parts are written to every member's record together:** status, steps, submissions, reviews, due date and its changes, blocker, comments and history.
- **Each record keeps the list of members** (name, KRA item, hours), so a row can show them without another query.
- **The record that stands for the task in a list:** one for the whole task (*Given by me / Everyone*) and one per department (*My department*). So lists and counts stay simple database queries, paged as today.
