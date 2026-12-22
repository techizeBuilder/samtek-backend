# BOM Management: edit a Child Part's name, specification and design file (fix, 21 Dec 2026)
- **Found by the client:** a Child Part's name can't be changed in R&D → BOM Management.
- **Why:** the Child Parts tab had no way to change a part's own details after it was made. The server already took a new name / specification / design file (`PUT /api/rd/child-part-master/:id`, which refuses a name another Child Part has), but nothing on the screen called it. Sub Child Parts already had an **Edit** button.
- **Also found:** each BOM line keeps its own copy of the part's name (the Machine BOM page and its PDF show it). A rename didn't reach those copies, for Child Parts on Machine BOMs or for Sub Child Parts on Child Part BOMs.

## What changed (the user's go-ahead, 21 Dec)
- **The Child Part's page:**
  - **Edit details** (next to the name) opens a window: Name, Code (shown, can't be changed), Specification, Design File (open / **Replace**).
  - The same rules as before apply: a name is needed, a design file is needed, and a name another Child Part has is refused.
  - **The specification now shows under the name** on the page. Before, it was only in the create form and the pickers.
- **The Sub Child Part's open row** shows its specification under the name too (before, only in View).
- **A rename reaches the BOM lines:**
  - a Child Part's new name goes onto every Machine BOM line of the company that uses it;
  - a Sub Child Part's new name goes onto every Child Part BOM line that uses it;
  - other companies are never touched;
  - **past documents keep the name they had** (production orders, purchase orders, issues).
- **Unchanged:**
  - The code can't be edited.
  - Editing name / specification / design file doesn't pull back a BOM approval, the same as the server already did for Sub Child Parts.

## Files
| Part | Files |
|---|---|
| Server | **new** `services/bom/lineNames.js` (`renameChildPartLines`, `renameSubChildPartLines`: one `updateMany` per rename, scoped to the company, never fails the rename); `controllers/childPartBOMController.js` (`updateChildPartMaster` calls it when the name changed); `controllers/subChildPartMasterController.js` (`updateSubChildPart` the same) |
| Client | `pages/ResearchDevelopment/BOMManagement/ChildPartMasterTab.jsx` (Edit details button + window, the specification line); `SubChildPartMasterTab.jsx` (the specification line) |

- **Backups:** scratchpad `pre156/`. Patches `kit/p156.cjs`–`p158.cjs`.

## Tests
- **bomrename: 11 passed:**
  - the page opens
  - rename + specification + new design file saved trimmed, the code unchanged
  - both machines' lines renamed, another part's line untouched, another company's BOM untouched
  - the page gets the specification
  - a duplicate name (any case), an empty name, no design file: all refused
  - a save without a new name leaves the lines alone
  - another company's R&D gets 404
  - a Sub Child Part rename reaches the Child Part BOM line
- **Regression and build:** bompicker-cp-list 8, f78-matlists 37, f70-size-price 19 passed; full build OK.

## Browser check
- R&D → BOM Management → Child Parts → open one that's on a Machine BOM.
  1. **Edit details** → change the name and specification → Save. The header shows the new name and "Specification: …".
  2. Machine BOM tab → that machine: its line shows the new name.
  3. Edit details → **Replace** the design file → Save. The new file shows in the header.
  4. Edit details → the name of another Child Part → refused with the usual message.
  5. Sub Child Parts tab → open one: "Specification: …" under its name.

## Log
- 21 Dec: built; bomrename 11 passed. Regression: bompicker-cp-list 8, f78-matlists 37, f70-size-price 19 passed; full `vite build` OK. Browser check next.
- **21 Dec: browser check PASSED** (the user, steps 1–5): CP-002 → "Chamber Mk2" + "6 mm MS" (database: the item and Aata machine PRO001's line), design file replaced, "Fan" refused (CP-001), FB-01 shows "Specification: 4x6". Afterwards CP-002 put back to "Chamber" with no specification (the new design file kept).
- **PDF designs (the user asked):** every design picture in BOM Management checks for a PDF first: the Child Part, Sub Child Part and Machine BOM headers, both pickers' cards and Quantity step, the create forms and the new Edit details window. A PDF shows the red file icon, never a broken picture.
