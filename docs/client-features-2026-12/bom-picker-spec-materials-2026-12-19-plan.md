# BOM pickers: specification and materials on each card, then push everything (plan)

## Context
- **The client asked (19 Dec), after the 18 Dec picker fix:** show **the specification and the materials used** on the cards of:
  - **Child Part BOM → "Add Sub Child"** (Sub Child Part cards);
  - **Machine BOM → "Add Child Part"** (Child Part cards).
- **Logic note + the user's answers:** `server/docs/client-features-2026-12/bom-picker-spec-materials-2026-12-19-logic.md`.
  - A Child Part shows **all** its materials: its material lines **and** its sub child parts.
  - On the card: the first few, then **"+N more"**, which shows the whole list when clicked.
  - **The Quantity step** shows the details too.
  - **Then push everything built** (this change, 66 slice 3, 67 slice 1); the user deploys.

## Server (one small change)
- **`controllers/childPartBOMController.js` `getChildPartMasters`** (`GET /api/rd/child-part-master`, the Machine BOM picker's list).
  - It already reads each Child Part's whole `ChildPartBOM`. Each row now also carries:
    - **`materials`:** the not-discontinued material lines, as `{ code, item, quantity, unit, size, materialGrade, listName }`. `listName` = the line's `materialListName`, else the starting list by `materialKind` (feature 78's rule);
    - **`subChildParts`:** the not-discontinued lines, as `{ code, name, quantity, unit }`.
  - No extra query; the existing fields are unchanged, so the other users of the list are unaffected.
- **Sub Child Parts: no server change.** `GET /api/rd/sub-child-parts` already sends `specification` and the source raw material (`subChildPartDetails.sourceItem` with its sizes, `sourceQty`, `sourceUnit`, `sourceDimensionVariantId`).

## Client
### New pure `client/src/lib/bomPartDetails.js` (tested by bundling)
- **`sizeText(variant)`:** the variant's designation, else its values joined with "×" (e.g. "1.5 × 1250 × 2550").
- **`subChildPartDetails(item)`** gives `{ spec, materials: [line] }`. The one line is "ss sheet · 20 Centimeter Square per piece · 1.5 × 1250 × 2550" (size only when one was picked).
- **`childPartDetails(item)`** gives `{ spec, materials: [...] }`:
  - the sub child parts first ("Sub Child Part: Fan Blade × 2 Pieces");
  - then the material lines ("MS Pipe 25 mm · 2 Meter", plus the grade / size when set, and the list name).

### New `pages/ResearchDevelopment/BOMManagement/PartDetailsBlock.jsx`
- **Shows:** "Spec: …" (only when set), then the materials list: the first 3, then a **"+N more"** link that shows them all (and "Show less").
- **The link stops the click,** so it doesn't select or unselect the card.

### Where it shows
- **`ChildPartMasterTab.jsx` `SubChildPartPickerModal`:**
  - on each card, under the name;
  - on the Quantity step, under the name (the full item is kept in `selected` to have it there).
- **`MachineBOMTab.jsx` `ChildPartPickerModal`:** the same, for Child Parts.
- **A part with neither:** "No specification or materials recorded" in grey.

## Docs
- `bom-picker-spec-materials-2026-12-19-changes.md` (+ test steps inside); README line; daily report; memory.

## Verification
- **`bompicker-details` (a client helper test):**
  - `sizeText` (designation / values);
  - a Sub Child Part with and without a size or spec;
  - a Child Part with sub child parts + materials (order, units, list name, grade / size);
  - empty parts.
- **`bompicker-cp-list` (a server suite, dev, made-up company):** the list carries `materials` (discontinued left out; `listName` for an old line without a list) and `subChildParts`, and the old fields are unchanged.
- **Regression:** f78-matlists 37 (the BOM lines and lists).
- **Client:** esbuild, the full `vite build`.
- **Browser (dev test-1):**
  - Add Sub Child: "Fan Blade" shows "Spec: 4x6" and "ss sheet · 20 Centimeter Square per piece · 1.5 × 1250 × 2550";
  - Add Child Part: a Child Part's sub child parts + materials, "+N more" opens all without selecting the card;
  - Next: the Quantity step shows them too.

## Then: push everything
- **What goes:** this change, 66 slice 3, 67 slice 1. Each file added by name (never `git add -A`); every changed file checked against the documented changes first.
- **Backend** → branch `rahul`, **frontend** → `main`.
- **Production:** nothing to run for any of the three.
