# Feature 36: shared tasks (browser test)

*On test-1, inside feature 25's slice 2 test ([25-kra-slice2-test-roadmap.md](25-kra-slice2-test-roadmap.md), part 3). What changed: [36-shared-tasks-changes.md](36-shared-tasks-changes.md). The suite `sharedtask` (59) already checks the rules; this is about the screens.*

**Logins:**
- **Sales Head:** `testsalesadmin@gmail.com`
- **A:** `newtestsalesemployee@gmail.com` (testsales employee)
- **B:** `newtestsalesemployee2@gmail.com` (testsales employee2)
- **C:** `testsalescruncher@gmail.com` (test sales cruncher)
- **HR:** `testhr@gmail.com`

## 1. Give a shared task (the Sales Head → Task Management → + New task)
1. Pick **A** and **B**. The switch **One task each / One shared task** appears. Pick **One shared task**: the line under it explains it.
2. Pick each one's KRA item.
3. Fill in:
   - **Title:** *"Visit the Pune customer together"*
   - **Due:** in 3 days
   - **Steps:** two steps of 15 h each
     - *Prepare*: for any member
     - *Visit*: **for testsales employee2 only**

   The size reads **Medium (30 h)**. The hours boxes show **15** and **15**, and the line reads *"Members' hours: 30 of 30 h"*.
4. Change A to 20 h: the line turns red (*35 of 30 h*). Click **Split equally**: back to 15 / 15.
5. **Give the shared task (2 people).**
   - The board shows **one row**: *"testsales employee, testsales employee2"*, "shared task", and the **Shared · 2** chip.
   - **Open** counts it once.

## 2. Working together (A, then B)
1. **A → My tasks:** the task is there. Open it:
   - the indigo **Members** box (both, their KRA items, 15 h each)
   - *Visit* says *"for testsales employee2"*, and A can't tick it
2. **A ticks *Prepare*.** It shows "✓ testsales employee".
3. **A → Submit:** refused, *"Finish every step first: Visit"*.
4. **B → My tasks:** the same task, with *Prepare* already ticked. B ticks *Visit* and **submits** with a note.
5. **The Head** gets **one** "Task to review" bell, not two.

## 3. One review (the Sales Head)
1. **To review (1).** Open it: the submission says it's by testsales employee2.
2. **Rework · Minor** with a note. Both A and B get a bell, and both see **Rework**.
3. **A submits again.** **The Head: Accept · Good.** Both see **Accepted**. The history lists both submissions with who sent them.

## 4. Members and hours (a new shared task, the Sales Head)
1. Give **A + B** a shared task of 30 h, no steps.
2. **Open it → + Add member → C**, and pick C's KRA item. The Members box shows **3 members, 10 h each**, and C gets a bell.
3. **Change hours:** 15 / 10 / 5. **Save hours** works only when they add up to 30.
4. **✕ on B.** B is gone from the box, and the hours are split equally again (15 / 15).
   - **B → My tasks → Done:** the task is there as **Cancelled**, *"Removed from the shared task"*.
5. Try to remove the last member: refused.

## 5. Daily updates and a blocker
1. **A → that task → Daily updates:** write today's update. (If it was given today, the update is due from tomorrow; writing one still works.)
2. **The Head opens it:** the Members box shows A's last update, and *"No daily update yet"* for C.
3. **C → I'm blocked** with a reason. A sees the red **Blocked** box too, and the Head gets one bell.
4. **A → Clear.** It's cleared for everyone.

## 6. Who sees what
1. **HR → Task Management → Everyone:** each shared task is one row.
2. **Searching for C's name** finds the shared row.

## 7. Clean up
I remove the tasks the test made, their bells and their files.

## Log
- **30 Nov 2026: parts 1–6 PASSED.** Fixed: the early red "0 of 0 h", who submitted, a second untick logged, every member's daily updates with names. Clean-up after feature 25's slice 4.
