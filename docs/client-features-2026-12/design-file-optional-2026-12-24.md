# Design File optional for now (Child Part / Sub Child Part), 24 Dec 2026
The client's request: R&D → BOM Management, make the **Design File not required for now**, so they can enter parts quickly. When they say so, it becomes required again. **It is switched off, not removed.**

## What changed, in plain words
- **Child Part Master** and **Sub Child Part Master**: a part can be **created without a Design File**. The Create button no longer waits for it.
- **Editing a Child Part's details** (name / specification / design file) saves without a file too. A file can be removed.
- The upload is still on every form. Its label now reads "Design File **(optional for now)**" in place of the red *.
- A file given is saved exactly as before. Everything else is unchanged: name and code are still required, and a made Sub Child Part still needs its material and processes.
- **Later screens are fine without a file:**
  - Production's "Design" check looks at the **design approval**, not the file.
  - The Production / QC screens show "no design files", and the View button is off, for a part with none.

## How to make it required again (one word on each side)
- Server: `server/config/bomRules.js` → `export const DESIGN_FILE_REQUIRED = true;`
- Client: `client/src/config/bomRules.js` → `export const DESIGN_FILE_REQUIRED = true;`

Both have to be changed, then pushed and deployed. Parts made without a file while it was optional keep no file. They are asked for one only when someone edits a Child Part's details.

## Files
| Part | Files |
|---|---|
| Server | `config/bomRules.js` (new); `controllers/childPartBOMController.js` and `controllers/subChildPartMasterController.js` (create: `requireImage: DESIGN_FILE_REQUIRED`; edit: an empty file refused only when required) |
| Client | `config/bomRules.js` (new); `pages/ResearchDevelopment/BOMManagement/ChildPartMasterTab.jsx` (the Create check, the edit-details check, both labels); `SubChildPartMasterTab.jsx` (the Create check, the label) |

- **Backups:** scratchpad `designfile-bak/`.

## Tests
- **designfile-optional: 10 passed:**
  - Child Part and Sub Child Part made without a file;
  - a file given is saved;
  - a file removed on edit;
  - name / code, and a made part's material, still required.
- **bomrename: 11 passed.** Its "no design file → refused" check now follows the switch.
- **Browser (24 Dec):** a Sub Child Part created without a Design File: **passed** (the user). The Child Part is covered by the suite.
