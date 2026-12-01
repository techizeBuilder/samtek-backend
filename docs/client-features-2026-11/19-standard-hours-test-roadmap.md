# Feature 19: Standard hours (browser test)

*On test-1. What changed: [19-standard-hours-changes.md](19-standard-hours-changes.md). The suites `stdcalc` (24), `stdapprove` (33) and `stdprod` (52) already check the numbers and the rules; this is about the screens and a real run worked by hand.*

**Logins:**
- R&D (R&D Head)
- the Company Admin
- the Production Head

**You'll need:** an open order with an in-house step not started, for a part whose step you'll approve. Raise one from a customer order if there's none.

**Hand working.** The standard for n pieces with k people, from R&D's *h* hours per piece with *c* people, setup *s*, and the answer's σ (Yes 0.1 · Partly 0.3 · Hardly 0.6 · No 1):
- per piece for 1 person: p1 = h ÷ (σ + (1 − σ) ÷ c)
- standard = s + n × p1 × (σ + (1 − σ) ÷ k)
- Example: 3 h with 2 people, setup 0.5 h, Partly → p1 = 4.615. For 1 piece:
  - 1 person: 5.12 h
  - 2 people: 3.5 h
  - 3 people: 2.96 h
  - 4 people: 2.69 h

## 1. R&D sets a standard
1. R&D → the machine's (or Child Part's) BOM → Process steps → an in-house step. Type **3** h per piece with **2** people, setup **0.5**, answer **Partly**. Save.
   - The step's line: *"Waiting for the Company Admin to approve."*
   - The part has no "usual people at once" box any more.
2. Saving again without changes: no new bell for the Company Admin.

## 2. The Company Admin approves
1. Company Admin: the bell says *"Standard hours to approve: {part}"* and names the step.
2. HRMS → Company Admin → **Standard Hours** → Waiting → **R&D's changes**.
   - The step shows 3 h with 2 people, and 1 piece with 1 / 2 / 3 / 4 people = 5.12 / 3.5 / 2.96 / 2.69 h.
   - The 13 test-1 steps whose people count came from the old "usual people" box are listed too.
3. **Approve** it.
   - It moves to **Approved**, dated today.
   - R&D's line: *"In force: 3 h per piece with 2 people · from R&D · approved {today}"*.
4. **Reject** another one with a reason.
   - R&D's line for it shows the rejection and the reason.
5. **Versions** on the approved one: one row, by you, today.
6. "How is a standard worked out?": English and Hinglish both read right.

## 3. Production runs the step on the standard
1. Process Execution → the order → that step → **Add people**: 2 people.
   - The line: *"Standard 3.5 h for 1 piece with 2 people (approved {today}) · How?"* (for a batch of n pieces: use the formula)
   - No hours box.
2. Add a 3rd person to the plan: the line says **2.96 h** with 3 people. Remove them again: 3.5 h.
3. **How?**: 5.12 / 3.5 / 2.96 / 2.69 h and the explainer.
4. **Start** (any time, for example 2 hours ago). Nobody asks for hours.
5. **Add people** while it runs: 1 more, **Working since** 1 hour ago.
   - The line: *"Standard 2.96 h … with 3 people · {x} h for the crew so far"*
   - x = hours so far ÷ (1 ÷ 3.5 + 1 ÷ 2.96) for 1 h with 2 people, then 1 h with 3
   - With exactly those stretches: 2 ÷ (0.2857 + 0.3378) = **3.21 h**. Lunch or attendance gaps change it a little.
6. **Complete** it.
   - The line: *"Standard earned {y} h for 1 piece"*: the same stretch-by-stretch figure up to the finish.
   - *"took … h, … over / under plan"* compares with **y**, not with 3.5.
7. Work Planning:
   - while it ran, the row read *"{took} of {x} h standard"*
   - in the finished list, its plan is **y**

## 4. Flags
1. **Before the start:** on another step of an order with an approved standard → **Flag** → hours 5, reason "warped sheets" → Send.
   - The step: *"Flagged by {you}: needs 5 h (warped sheets). Waiting for the Company Admin…"*
   - No second Flag button while it waits.
   - **Start** still works at once.
2. Company Admin: the bell, then Standard Hours → Waiting → **Flagged steps**: the order, step, 5 h, the reason, who flagged it.
3. **Approve.**
   - Production's step: *"Flag approved by {admin}: 5 h counts for the score."*
   - The flagger's bell.
4. **After the finish:** flag the step from part 3, then the Company Admin **rejects** it with a reason.
   - The step: *"Flag rejected by {admin}: the standard counts. {reason}"*
5. Employee Performance → a person on those steps → finished steps:
   - the approved one's Planned is 5 h, marked "flag approved", with timing 5 ÷ took
   - the rejected one is back on its standard
   - while a flag waited, the step wasn't in the list (not counted)

## 5. A step with no approved standard
1. A step R&D hasn't typed, or one still waiting.
   - The panel shows the typed box and *"No approved standard yet: typed hours, this step isn't scored"*.
2. **Start** without typing: *"Type the planned hours for {step} before starting it (it has no approved standard yet)."* Type 1 h, Start.
   - *"Planned: 1 h (typed, no standard: not scored)"*
   - no Flag button
3. Work Planning, before the start:
   - *"no standard: type planned hours"*
   - after typing: *"planned 1 h (typed, not scored)"*

## 6. The delivery estimate
1. Leads → Estimate Delivery Date on the machine with the approved step.
   - "How this date is worked out": the people and usual-numbers points talk about approved standards.
2. If some steps are still R&D's unapproved figures: *"How sure: Rough"*, with "…including step hours R&D typed that the Company Admin hasn't approved yet".

## Log
| Step | Result | Notes |
|---|---|---|
| Setup | Run on ORD-2026-019 (IHT × 2) from feature 18's test; its unstarted steps take the standard live | IHT's BOM was locked: **Unlock BOM for the R&D Head** built (+ the server lock check on all 12 change routes, darker step text). `19-bom-unlock-and-readability.md`, suite `bomunlock` 23 |
| 1 | **Passed 27 Nov**: post painting 3 h × 2 people, setup 0.5, Partly → "Waiting for the Company Admin" | **Fixed:** the line needed a page refresh; saves now refresh it, and opening a part fetches it fresh |
| 2 (bell) | Fixed | The Company Admin's bell opened /notifications. The server sent the page in `data.link`, but the bell never read it. Now a notification's own app link wins, after the conduct-note and incentive role rules. `NotificationBell.jsx` (also used by the Notifications page); check `bellroute` 7/7. Also fixes the Production flag-decision bell (it went to Orders) |
| 2 | **Passed 27 Nov**: approved IHT post painting (3 h × 2 people, setup 0.5, Partly; 1 piece 5.12 / 3.5 / 2.96 / 2.69 h, as worked by hand), 1 version by Rahul Pramanik; rejected SCP-008 grinding, FB-01 drilling and CP-001 welding with "can add more people"; the explainer reads right in English and Hinglish | 10 still waiting (the old usual-people steps) |
| 3.1–3.3 | **Passed 27 Nov** on unit 1 post painting: 2 planned → 3.5 h; a 3rd → 2.96 h; back to 3.5; How? = the 4 figures + explainers | **Fixed:** the step line rounded standard figures to 1 decimal (2.96 → "3 h", 5.12 → "5.1 h") while the Company Admin's page shows 2. Standard figures now show 2 decimals (`fmtStd` in `StepCrew.jsx`); worked hours unchanged. **Asked:** a later step can't start until the one before is Completed, and a back-dated start can't be before that step's finish (step 1: the order's made-time). Steps never run at the same time |
| 3.4–3.5 | **Passed 27 Nov**: started 17:00 with 2 (no hours asked; "entered … by rahul", the full name); Test Worker Four joined at 17:30 → "Standard 2.96 h … with 3 people · 3.12 h for the crew so far" (by hand at 18:30: 1.5 ÷ (0.5/3.5 + 1/2.96) = 3.12) | Finished by mistake at 18:31 before the Work Planning check. **Reopened** (backup `f18-browser-test-2026-11-27/post-painting-before-reopen.json`): step back to In Progress, the 3 crew finish times cleared, the finished-run record deleted; IHT's price untouched |
| 3.6–3.7 | **Passed 27 Nov**: Work Planning while running "1.9 h of 3.1 h standard" (3.09); finished at 18:45 → "Standard earned 3.1 h for 1 piece" (1.75 ÷ (0.5/3.5 + 1.25/2.96) = 3.10), Actual 4.8 h (2×1.75 + 1.25), took 1.8 h, 1.3 h under plan; Finished today "1.8 h of 3.1 h · Early" | **Fixed:** (a) finishing showed no loading: the finish buttons now show Checking… / Completing…; (b) after a finish the card said Completed but its panel stayed on the running view until a page refresh: every production action now refreshes the step panels (`ProductionContext.jsx`) |
| 5 | **Passed 28 Nov** on unit 2 pre painting: Start refused without hours ("Type the planned hours…"); Work Planning "planned 1 h (typed, not scored)"; started 09:00 → 11:49, Actual 2.8 h, took 2.8 h, 1.8 h over plan; no Flag button | Done before part 4: it unlocks unit 2 post painting, the only startable step with a standard |
| (asked) | Flags explained: one-job exception for the score | **Built at the user's call:** approved / waiting flagged jobs left out of the history that proposes standards (`stdflaghist` 7) |
| 4 | **Passed 28 Nov.** **Before the start:** unit 2 post painting flagged 5 h "warped sheets"; no second Flag; started at once with 2. **Approved** (Flagged jobs tab): "Flag approved by Rahul Pramanik: 5 h counts"; finished, "took 0.8 h, 4.2 h under plan" against 5 h. **After the finish:** unit 1 post painting flagged 4 h "paint shortage", then **rejected** "the standard covers it". **Employee Performance (Test Worker Two):** approved job planned 5 h "flag approved", rejected job 3.1 h "standard" | **Built / fixed:** flags in their own tab (the user); approved / waiting flagged jobs out of standard history (the user); the decision bell opens the order and unit; while a flag waits, took-vs-plan uses the earned standard |
| 6 | **Passed 28 Nov.** IHT: the explainer talks about approved standards; Rough only for steps with no time (coating, 1 day each). Blower Pulverizer: "Rough because: typed numbers used …, including step hours R&D typed that the Company Admin hasn't approved yet" | |
| **Result** | **Feature 19 browser test COMPLETE, 28 Nov** | ORD-2026-019 and its test data deleted (66 records, backup `f18-browser-test-2026-11-27/deleted-at-cleanup.ejson`); Fan stock already 0. The IHT standard and the rejected R&D figures kept |
