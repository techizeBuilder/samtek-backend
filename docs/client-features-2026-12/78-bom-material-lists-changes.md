# Feature 78: BOM material lists set up by R&D (changes)
18 Dec 2026.
- **Logic note:** [78-bom-material-lists-logic.md](78-bom-material-lists-logic.md) (the full change, A–E as recommended). **Plan:** [78-bom-material-lists-plan.md](78-bom-material-lists-plan.md).
- **Test steps:** [78-bom-material-lists-test-roadmap.md](78-bom-material-lists-test-roadmap.md).

## What changed, in plain words
- **R&D → BOM Management → "Material Lists"** (beside BOM Format; the same people may change it). Each list has:
  - a **name**, the **Inventory Item Types it offers** (one list per Item Type), **Child Part BOM / Machine BOM** ticks, **on / off**, an order;
  - "used by N BOM lines"; a warning for Item Types in no list (their items can't be picked).
- **It starts as before:** Assembly Materials (types without "tool") and Consumables (types with it). On production that means Assembly = all three types, Consumables = none, **until R&D moves CONSUMABLES ITEMS and RAW MATERIAL** where they want.
- **The Child Part BOM and Machine BOM** show one section per list (after the fixed Sub Child Parts / Child Parts), each with "Add <list name>"; **the picker offers only that list's Item Types.** The Child Part create dialog stages per list too.
- **A list can't be removed once a BOM uses it** (switch it off: its lines stay, still count and still show, marked "switched off", with no Add). The two starting lists can't be removed either (older lines belong to them). Renaming is free and shows everywhere at once.
- **Production → Process Execution → Material List:** the sections are the list names in the list order (in place of "Assembly Materials" / "Consumables"); Child Part / Sub Child Part, Sheet Metal and Length Fabrication as before. **Store's request / transfer / issue / return go by each material's demand key: unchanged.**
- **Inventory → Child Part → Composition:** one count per list (one "Materials" total for a login that can't read the lists).
- **Costs:** the total is unchanged. `materialKind` stays (`tool` for the Consumables starting list, else `raw`), now from the list, not the word "tool".
- **Not changed:** the Sub Child Part BOM (its one list from all materials).

## Files
| Part | Files |
|---|---|
| Server | new `models/BOMMaterialList.js`; new `services/bom/materialLists.js` (`listsOf` + the starting lists, `listOfLine`, `itemFits`, `pickListForLine`, `groupLinesByList`, `sectionOrder`, `linesPerList`, `saveLists`); new `controllers/bomMaterialListController.js`; `routes/rdRoutes.js` (`GET` / `PUT /api/rd/bom-material-lists`, view / edit); `models/ChildPartBOM.js` (`materialList`, `materialListName` on the line schema MachineBOM shares); `controllers/childPartBOMController.js` + `machineBOMController.js` (add: the list checked; edit: a new item must fit the line's list, the list fields in the body ignored); `services/childPartReorderService.js` + `machineReorderService.js` (sections by list); `controllers/sheetMetalPlanController.js` (the sheet-metal mark alone) |
| Client | new `lib/useBOMMaterialLists.js`; new `pages/ResearchDevelopment/BOMManagement/BOMMaterialListsModal.jsx`; `BOMManagement/index.jsx` (the button); `MachineBOMTab.jsx`, `ChildPartMasterTab.jsx` (sections, pickers, staging); `components/inventory/ChildPartInventoryTab.jsx` (counts) |

- **Backups:** scratchpad `pre137/`, `pre137fe/`.
- **Production: nothing to run.** The starting lists are made when someone first opens a BOM page (or Material Lists); production has no material lines to convert. Old dev lines need no conversion either (read by their `materialKind`).
- **After the deploy:** R&D sets the lists (the client's naming).

## Tests
- **f78-matlists: 37 passed:** the starting lists (types with / without "tool", from the settings list and the items; made once); who may read / save; save rules (repeated / reserved / empty name, a type in two lists, > 12, removing a starting or used list refused, removing an unused one fine, rename keeps the id); adding by list (fits, case / spaces ignored, not ticked, unknown list, switched off, not for this BOM, no list sent → its type's list) for both BOMs; editing (outside the list refused, list / kind in the body ignored); an old `tool` line counted to Consumables; production's material list sections by list name and order, after a rename and a reorder, a switched-off list's lines kept, the demand key unchanged; another company's own lists.
- **Regression (all green):** matused 40, sec-prod-p2 6, material-ready 13, makebuy-s1 17, s2 19, s3 9, s4 10, bomunlock 23 (production's material list, request / issue, make-or-buy BOM lines, locked BOMs).
- **Not run:** the legacy RDBOM sheet-plan flow (`sheetMetalPlanController.js`, only the `tool` skip removed).
- **Full `vite build`:** OK.
