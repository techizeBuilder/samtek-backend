# Feature 78: BOM material lists set up by R&D (logic note)
18 Dec 2026.
- **The request (the client, through the user):**
  - "Why is there nothing to pick under **Consumables**?" They made their own Item Types in Inventory (ASSEMBLY MATERIAL, RAW MATERIAL, CONSUMABLES ITEMS), and **Assembly Materials must offer only assembly items**, not consumables.
  - **On top:** R&D should be able to **make the material lists themselves** (their names), beyond Assembly and Consumables. Their higher-ups will propose the names.
- **The user's call:** do the full change now (named lists) rather than the two fixed lists first and the full change later.
- **Status:** **DECIDED 18 Dec (the user): the full change, A–E as recommended.** **BUILT 18 Dec** ([changes](78-bom-material-lists-changes.md)); browser test next.

## Today (code + production read 18 Dec)
- **Where:** R&D → BOM Management → **Child Part BOM** and **Machine BOM**. Each shows the fixed **Sub Child Parts / Child Parts** section, then **Assembly Materials** and **Consumables**.
- **Stored:** one `materials[]` list per BOM (`models/ChildPartBOM.js` `MaterialLineSchema`, used by `MachineBOM.js` too), each line with `materialKind` **`raw`** (Assembly) or **`tool`** (Consumables).
- **The split is hard-coded on a word:** an item is a Consumable only when its Inventory **Item Type contains "tool"**:
  - the server sets `materialKind` that way (`childPartBOMController` / `machineBOMController`, add and update);
  - the pickers filter that way (`MachineBOMTab.jsx` / `ChildPartMasterTab.jsx`).
- **Production's inventory (187 materials):** Item Types ASSEMBLY MATERIAL 136, RAW MATERIAL 29, CONSUMABLES ITEMS 22. None has "tool": **Consumables offers nothing, Assembly offers all 187.**
- **Production's BOMs:** 2, with **no material lines yet** (nothing to convert there).
- **Item Types** are the company's own settings list (`InventoryMasterOption`, field `ItemType`; "+" to add in Inventory).
- **Who reads `materialKind`:**
  - **costs:** `computeChildPartCost` / machine's: `rawCost` + `toolsCost` = `materialsCost` (only the sum is used or shown);
  - **Production's material list** (Process Execution, Child Part and Machine orders): `childPartReorderService` / `machineReorderService` build named sections ("Assembly Materials", "Consumables", plus Child Part / Sub Child Part, Sheet Metal, Length Fabrication). The screen draws whatever sections it gets, by name;
  - **Sheet Metal Plan:** skips `tool` lines (with the sheet-metal mark);
  - **Child Part Inventory** (the "made of" panel): counts raw / tool lines;
  - **QC checklists:** read only the old legacy BOM (unaffected).
- **Not affected:** Store's material request / transfer / issue / return and the stock pre-check work per material and per order demand (`plainMaterialGroupsFromBOM` takes every non-fabrication line together).
- **The Sub Child Part BOM's own material list** is one list from all inventory materials (no split, no "tool"). **Unchanged.**

## Decisions (18 Dec, the user: the full change, as recommended)
| | Question | Decided |
|---|---|---|
| **A** | Who manages the lists | **Whoever may change BOM Format** (the BOM Management *edit* permission, the same gate as BOM Format & Modification: R&D Head, Company Admin) |
| **B** | One Item Type in two lists? | **No: one list per Item Type.** A material has one place and is never counted twice |
| **C** | Child Part BOM vs Machine BOM | **One set of lists; each has ticks "Child Part BOM" / "Machine BOM"** |
| **D** | Removing a list a BOM uses | **Not allowed: switch it off.** Its lines stay (and count); no new picks. Renaming is always fine |
| **E** | An Item Type in no list | **Its items can't be picked** until ticked; the setting warns "not in any list: RAW MATERIAL (29)" |
| — | Fixed sections | **Sub Child Parts (Child Part BOM) and Child Parts (Machine BOM) stay as they are** |
| — | The Sub Child Part BOM | **Unchanged** |

## The rule (after the build)
- **A list:** name, the Item Types ticked, the order, used in Child Part BOM / Machine BOM, on / off.
- **The start for every company:** "Assembly Materials" (every Item Type without "tool") and "Consumables" (those with "tool"), both for both BOMs. **So nothing changes until R&D edits them.**
  - On production that means Assembly = all three types, Consumables = none. R&D then moves CONSUMABLES ITEMS to Consumables and RAW MATERIAL to a new list, or wherever they decide.
- **A BOM page:** one section per list that's switched on and ticked for that BOM, in order, each with its own "Add …". The picker shows only items whose Item Type is ticked for that list (case and spaces ignored).
  - A switched-off list still shows on a BOM that already has lines in it (marked "switched off"), so nothing is hidden.
- **A line remembers its list** (its id + its name at the time). Old lines: `raw` → Assembly Materials, `tool` → Consumables (dev only; production has none).
- **The server checks** a picked item's Item Type is ticked for that list (and that the list is on and for that BOM level).
- **Production's material list:** the list names in the list order, in place of "Assembly Materials" / "Consumables". Child Part / Sub Child Part, Sheet Metal and Length Fabrication stay.
- **Costs:** the total is unchanged (all lists added together); no screen shows the split.
- **Sheet Metal Plan:** goes by the sheet-metal mark alone (it already does in practice).
- **Child Part Inventory "made of":** one count per list.
