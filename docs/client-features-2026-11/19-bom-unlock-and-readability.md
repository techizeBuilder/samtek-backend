# Unlock BOM for the R&D Head, and easier-to-read process steps (27 Nov 2026)

*Found at the start of feature 19's browser test: IHT's BOM is locked, so R&D couldn't type standard hours on its steps, and the step boxes were hard to read.*

## 1. Unlock BOM (the user's choice: "a button only for the R&D Head")
- **What it does:** a locked Machine BOM shows an **Unlock BOM** button, for the **Research & Development Head only**.
  - It asks **why** (3–300 characters).
  - The BOM opens for editing.
  - R&D locks it again with **Lock BOM** when done, which makes a new PDF, as before.
- **Kept with the BOM:** every unlock (when, who, why) in `unlockHistory`. While unlocked, the BOM card shows the last one: *"Unlocked 27 Nov, 17:20 by …: typing standard hours. Lock it again when the change is done."*
- **Unlocking alone changes nothing else:**
  - Changing the steps or parts still pulls back the BOM approval and Release, as before.
  - **Standard hours don't**: hours, people, setup and the "do more people help" answer have their own approval (the Company Admin's).
- **The old way still works:** an approved R&D Change Request also unlocks the BOM.
- **Who can't:** R&D Employees (even with BOM edit), every other role, and an R&D Head of another company (the BOM isn't found).
- **Only the Machine BOM** has a lock. Child Part and Sub Child Part BOMs never had one.

## 2. Easier to read (the step boxes on every BOM level)
- **Notes** (e.g. "the Company Admin approves it", "No standard yet …", "Materials for this step") are a darker grey (slate-500 from slate-400).
- **Empty-box hints** ("hours", "people") are darker (slate-400 from slate-300).
- **A locked BOM's boxes** show their values in full dark text on light grey, no longer faded to half.
- **The Yes / Partly / Hardly / No buttons** fade only slightly when locked.
- **A material picked by another step** (struck through) is readable.

## Files
- **Server:**
  - `models/MachineBOM.js` (`unlockHistory`)
  - `controllers/machineBOMController.js` (`unlockMachineBOM`)
  - `routes/rdRoutes.js` (`PUT /api/rd/machine-bom/:machineId/unlock`, BOM-edit switch, plus the R&D Head role check inside)
- **Screen:**
  - `pages/ResearchDevelopment/BOMManagement/MachineBOMTab.jsx` (button, window, last-unlock line)
  - `components/inventory/ProcessDefinitionEditor.jsx` (colours)

## Tested
**Suite `bomunlock` 10/10:**
- an R&D Employee and a Production Head are refused
- a missing or over-long reason is refused
- the R&D Head unlocks; the history records the person's full name and the reason
- unlocking an unlocked BOM is refused
- the approval and Release are kept
- another company's R&D Head gets 404

Both screen files compile.

## 3. The lock is checked on the server too (the user: "yes add the server lock check")
- **Before:** a locked BOM was protected only by the screen hiding the buttons, so anyone with R&D BOM edit could change it through the API.
- **Now every change is refused on a locked BOM (423):**
  - child parts: add, edit, delete, discontinue, reactivate
  - materials: the same five
  - production cost
  - process steps, standard hours included
- **The message:** "This BOM is locked. The R&D Head can unlock it (or approve a change request), then change it and lock it again."
- **Not changed:** opening and downloading a locked BOM; Lock BOM; Unlock BOM.
- **How:** `resolveMachineBOMDoc(…, { forEdit: true })` in `controllers/machineBOMController.js`, passed by the 12 change handlers.
- **Tested:** suite `bomunlock` now **23/23**. All 12 change routes refuse a locked BOM and work again after an unlock. `stdapprove` 33 (the only other suite calling these routes).

## 4. The step lines refresh themselves (found in part 1)
- **Before:** after **Save Process Definition**, the step still showed its old line; "Waiting for the Company Admin to approve" appeared only after a page refresh. The standards status was kept forever and nothing refreshed it.
- **Now:**
  - every save refreshes it: Machine, Child Part (edit and create), Sub Child Part
  - opening a part fetches it fresh, so the Company Admin's approval or rejection shows without a hard refresh
- **Files:** `MachineBOMTab.jsx`, `ChildPartMasterTab.jsx`, `SubChildPartMasterTab.jsx`, `ProcessDefinitionEditor.jsx`. All bundle.
