# Feature 78 plan: BOM material lists set up by R&D

## Context
- **The problem:** the Child Part BOM and the Machine BOM have two fixed material sections, Assembly Materials and Consumables. They are split by a hard-coded rule: Inventory Item Type contains "tool" → Consumable.
  - Production's Item Types are ASSEMBLY MATERIAL / RAW MATERIAL / CONSUMABLES ITEMS, so Consumables offers nothing and Assembly offers everything.
- **The client wants:**
  - each section to offer only the Item Types R&D chooses;
  - R&D to create and name the sections themselves.
- **Decided (the user, 18 Dec):** the full change, A–E as recommended. Logic note: `server/docs/client-features-2026-12/78-bom-material-lists-logic.md`.
- **Unchanged:** the fixed Sub Child Parts / Child Parts sections and the Sub Child Part BOM.
- **Production has no material lines yet.**

## Server (`server/`)
1. **New `models/BOMMaterialList.js`:**
   - fields: `{ company, name, itemTypes: [String], order, forChildPart, forMachine, active, seedKey: 'assembly' | 'consumables' | null }`;
   - indexes: `{ company, order }`, and `{ company, seedKey }` unique where a seedKey is set.
2. **New `services/bom/materialLists.js`** (one place for the rule):
   - **`listsOf(companyId)`:** the company's lists by order. The first time, it creates the two starting lists:
     - Assembly Materials (`seedKey 'assembly'`): every Item Type without "tool";
     - Consumables (`'consumables'`): the types with "tool";
     - both for both BOMs, so nothing changes until R&D edits them;
     - Item Types come from `InventoryMasterOption` field `ItemType`, plus the distinct `itemType` values on the company's materials.
   - **`listOfLine(line, lists)`:** the line's `materialList`. A line without one (made before this build) → its `materialKind` (`tool` → the consumables seed list, else the assembly seed list). **So old dev lines need no conversion.**
   - **`itemFits(item, list)`:** the item's Item Type ticked on the list, ignoring case and spaces.
   - **`listForLevel(list, level)`:** the list is on and ticked for `'childPart'` / `'machine'`.
   - **`groupLinesByList(lines, lists)`** → `[[name, lines]]` in list order, for the production sections.
   - **`RESERVED`:** Child Part(s), Sub Child Part(s), Sheet Metal, Length Fabrication.
3. **New `controllers/bomMaterialListController.js`**, routes in `routes/rdRoutes.js`:
   - **`GET /api/rd/bom-material-lists`** (`bomManagementView`) → the lists, plus:
     - `itemTypes [{ name, count, list }]`, giving the "not in any list" warning;
     - `inUse { listId: lines }`, one aggregate over the company's ChildPartBOM + MachineBOM;
     - `canEdit`.
   - **`PUT /api/rd/bom-material-lists`** (`bomManagementEdit`, the BOM Format gate): saves the whole set `[{ _id?, name, itemTypes, forChildPart, forMachine, active }]` in the order sent. It refuses with a plain message when:
     - a name is empty, over 40 characters, repeated (case ignored) or reserved;
     - an Item Type is in two lists;
     - a list with lines is left out ("switch it off instead");
     - there are more than 12 lists.
     - Seed lists keep their `seedKey` through renames.
4. **Lines:** `MaterialLineSchema` (`models/ChildPartBOM.js`, which MachineBOM uses too) gets `materialList` (ObjectId) and `materialListName` (a snapshot).
   - **`addMachineBOMMaterial` / `addChildPartMasterMaterial`:**
     - body `materialList` (required; when absent, the list that holds the item's type, for older callers);
     - the list must be on, for this BOM level, with the item's Item Type ticked → else 400 "X isn't in the list Y";
     - `materialKind` stays set (`tool` for the consumables seed list, else `raw`), so the cost split keeps working.
   - **`update…Material` with a new code:** the new item must fit the line's own list. `materialKind` follows the list, not the "tool" word.
5. **Production's material list** (`services/machineReorderService.js`, `services/childPartReorderService.js`):
   - the `['Assembly Materials', …], ['Consumables', …]` pair becomes `groupLinesByList(nonFabLines, lists)`;
   - `CATEGORY_ORDER` becomes `[fixed first, ...list names, 'Sheet Metal', 'Length Fabrication']`;
   - the current name comes from the list (a rename shows at once); a switched-off list's lines still show.
   - Store's request / transfer / issue / return go by demand key, so they're unchanged. **I'll trace one Machine order's request → transfer → issue in the test to confirm.**
6. **`controllers/sheetMetalPlanController.js`:** go by the sheet-metal mark alone (drop the `tool` skip).

## Client (`client/src/`)
- **New `pages/ResearchDevelopment/BOMManagement/BOMMaterialListsModal.jsx`**, opened by a **"Material Lists"** button beside "BOM Format & Modification" in `index.jsx` (same `canEdit`):
  - a row per list: name, the Item Type ticks (each type offered once; one already in another list shows "in <list>"), Child Part BOM / Machine BOM ticks, on / off, up / down, "used by N lines";
  - Add list; Remove only when unused;
  - the "not in any list" warning; Save.
- **New hook `lib/useBOMMaterialLists.js`:** query `['bom-material-lists']`, plus `listsFor(level)` and `itemsFor(list, inventoryItems)`.
- **`MachineBOMTab.jsx` / `ChildPartMasterTab.jsx`:**
  - the two fixed sections become one section per list for that level (and any switched-off list the BOM still has lines in, marked "switched off", without Add);
  - `MaterialRowsDialog` takes the list (title "Add <name>", items filtered by its types) in place of `mode`;
  - the add calls send `materialList`.
  - **Child Part create** (staged rows): staged per list (`{ listId: rows }`) and posted with `materialList`.
  - The `/tool/` filters go.
- **`components/inventory/ChildPartInventoryTab.jsx`** ("made of"): one count per list, named from the hook.

## Tests (scratchpad kit, resolve hook; made-up companies, removed after)
- **New `kit/f78-matlists-test.mjs`:**
  - **seeding:** a company with types "ASSEMBLY MATERIAL / CONSUMABLE TOOLS / RAW" → Assembly gets the two without "tool", Consumables gets the one with it; a second GET makes no new lists;
  - **saving:** rename; add a list; refused for a repeated name, a reserved name, a type in two lists, removing a used list; switching a used list off is allowed; > 12 lists refused; the salesperson / view-only user gets 403;
  - **adding a line:** an item whose type is ticked → 201 with the list; not ticked → 400; list off → 400; list not for this BOM level → 400; no list sent → the type's list; Child Part and Machine BOM both;
  - **updating a line's code** to an item outside the list → 400;
  - **an old line** (no `materialList`, `materialKind` `tool` / `raw`) → resolved to the seed lists;
  - **production's material list** for a Machine and a Child Part order: sections named by the lists, in list order, after a rename, and a switched-off list's lines still listed;
  - **the Store trace:** one request → transfer → issue on such a row goes through as before;
  - **the sheet plan** picks a sheet-metal line in any list.
- **Regression:** the suites that touch BOM materials and production's material list: `matused`, `sec-prod-p2`, `material-ready`, `makebuy-s1`…`s4`, `bomunlock`. Old suites only for these shared parts; I'll say which were skipped or out of date.
- **Checks:** `node --input-type=module --check` on the server files, esbuild on the client files, the full `vite build`, and wait for the server restarts.
- **Browser roadmap `78-…-test-roadmap.md`** (dev test-1):
  - Material Lists: rename, a new "Raw Material" list, CONSUMABLES ITEMS to Consumables;
  - the Child Part BOM / Machine BOM sections and pickers;
  - a switched-off list;
  - Process Execution's material list names;
  - Child Part Inventory counts.

## Docs / production
- `78-…-plan.md`, `changes.md`, `test-roadmap.md`, the README row, the daily report, memory; backups `pre137/`, `pre137fe/`.
- **Production: nothing to run.** The lists are created on the first open, and there are no lines to convert.
- **After the deploy:** R&D sets the lists (the client's naming).
