# Test list for 3 December 2026 — R&D changes (do these yourself)

All of these are **frontend or import changes; nothing in the database changed** except the two production deletes (Part 0).
Test on **dev** first (http://localhost:5173, log in as R&D Head). Tick each box; write down anything that looks wrong.

---

## Part 0 — Production data deleted (already done; just confirm)
Backups are on your PC. Production = `db_samtek_live`.

| Backup folder | What it holds |
|---|---|
| `D:\cs\db-backups\prod-before-product-master-delete-2026-12-03\` | the whole production DB before the morning delete (Product Master 368, classification tree 894, templates 69). Undo: `restore-product-master.mjs` |
| `D:\cs\db-backups\prod-before-rd-wipe-2026-12-03\` | the whole production DB before the second delete (items 27, Fabrication Master 48 + 13 materials, sheet plan 1, purchase requests 3, notifications 7). Undo: `restore-rd-data.mjs` |

On the **live site** (production), as the client's R&D user:
- [ ] Product Master list is empty; Manage Classifications has no Category / Sub Category / Product Name / Variant / Source Type.
- [ ] Fabrication Master is empty. Inventory is empty. Motor Master is empty. BOM → Sub Child Part is empty.
- [ ] Dropdown lists are still there (Material Grade, Metallurgy, Power Source, Item Type "RAW MATERIAL", process category "FABRICATION").
- [ ] Adding a new product / inventory item / motor works (no error).
- [ ] If any page shows an old, stale list: refresh the browser (Ctrl+F5).

---

## Part 1 — Item Category removed from the Inventory form
Page: R&D → Inventory → **Add Item**.
- [ ] There is **no** "Item Category" chips box.
- [ ] Field numbers run 1 to 19 with no gap: 1 Item Type, 2 Item Process Type, 3 Item Name, 4 Item Code, 5 Model Number, 6 Brand Name, **7 Source Type, 8 Item Source Type, 9 Metallurgy, 10 Material Grade, 11 Unit Weight, 12 Purchase Unit, 13 Used Unit, 14 Receive Unit, 15 Size / Dimension, 16 Material Flow, 17 Item Status, 18 Description, 19 Image Upload.**
- [ ] Save a new item: it saves.
- [ ] Edit an **older** item (dev data that had categories): it opens and saves without error.

---

## Part 2 — "Fabrication Item" is now shown as "Fabrication Process"
Page: R&D → Inventory → Add Item, field 2 **Item Process Type**.
- [ ] The dropdown shows **Fabrication Process** (not "Fabrication Item").
- [ ] Choosing it opens the Fabrication Master picker, as before. Pick an entry: name, code and units fill in; the box says "Linked: …".
- [ ] The chosen value in the box reads "Fabrication Process".
- [ ] Click the **+** beside the dropdown, type `Fabrication Process` → refused ("already in the list"). Try `fabrication item` → refused too.
- [ ] Any other new option (e.g. "Test Process") still adds fine. Delete it afterwards.
- [ ] Save the fabrication item. Open it with **View**: Item Process Type row says "Fabrication Process".
- [ ] Production → Process Execution → a material list that includes that item: the "Process Type" column says "Fabrication Process" (other items show their Item Type).
- [ ] Purchase / reorder still works for that item (Store → low stock raises a purchase request as before).

---

## Part 3 — Fabrication Master: "Sheet Metal" ticks itself
Page: R&D → Fabrication Master → **Add Fabrication Item**.
- [ ] Choose category **Sheet**, enter a size, Save in the calculator → the **Sheet Metal** box is now **ticked**.
- [ ] Untick it by hand, click **Add Another Dimension**, add a size → it stays **unticked**.
- [ ] Choose a different category (Round bar, Pipe …) → Sheet Metal stays **unticked**.
- [ ] Save works. Open the saved entry: Material Type says "Sheet Metal" for the Sheet one.
- [ ] Edit an older entry: nothing changes by itself.

---

## Part 4 — "Metrology" is now "Metallurgy"
Look for the word on each of these. It should read **Metallurgy** everywhere; **no "Metrology" should be left**.
- [ ] R&D → Inventory → Add Item, field 9 label, and its "+" window title ("Add New Metallurgy").
- [ ] Inventory → View an item: the Metallurgy row.
- [ ] R&D → Product Master → Add: the dropdown label. Edit: the same. View a product: the Metallurgy tile.
- [ ] Product Master → the **Generate** button's hover text says "Name + Metallurgy + Variant".
- [ ] Adding a new value (e.g. "Test Metal") in the Metallurgy dropdown works and can be deleted.
- [ ] The Product Code made by Generate still works (e.g. Impact Pulverizer + MS + 6x12 → IPMS612).
- [ ] BOM pages: the column picker (where R&D picks which columns to show) says "Metallurgy".
- [ ] Import windows (both below): the template column, Lists sheet and help text say Metallurgy.

---

## Part 5 — Imports
Download the template fresh from each page (Import button → Download template).

### 5a. Inventory import
- [ ] The template has **no "Item Category" column** (37 columns). The Lists sheet has no Item Category list.
- [ ] Item Process Type list shows **Fabrication Process**; column header says **Metallurgy**.
- [ ] Fill 3 rows: a plain item (Item Type, Name, Code, Purchase or Make, units, Material Flow), one with a new Metallurgy value, one fabrication row (Item Process Type = `Fabrication Process` and a real Fabrication Master Code). Check → "Ready". Import.
- [ ] The fabrication row imports as a fabrication item (linked to its Fabrication Master entry, sizes copied).
- [ ] Type `Fabrication Item` (the old word) in another file → also accepted.
- [ ] An **old template** (one downloaded before today, still having Item Category and Metrology columns) still imports: Item Category column ignored; Metrology column still read.
- [ ] Open an imported item in the form: it opens fine.

### 5b. Fabrication Master import
- [ ] The Sheet Metal column's help says: blank = Yes for Sheet, No for others.
- [ ] A row with category `sheet_plate` and **Sheet Metal left blank** → entry is saved as **Sheet Metal (ticked)**.
- [ ] Same row with Sheet Metal = `No` → saved **unticked** (typed value wins).
- [ ] A row for another category (e.g. `round_bar`) blank → **unticked**.

### 5c. Product Master import
- [ ] Column "Metallurgy" (the old "Metrology" column in an old file also reads).
- [ ] A blank Product Code is made from Name initials + Metallurgy + Variant digits.
- [ ] The Lists / Tree sheets and the how-to notes say Metallurgy.

### 5d. Motor Master import
- [ ] Nothing changed. Import a few motors to be sure it still works.

---

## Part 6 — Known leftovers (not done; planned for 4 Dec)
"Item Category" still appears in four more places. They do not break anything:
1. **Store dashboard → Inventory Overview bars** group stock by Item Category. New items (no category) all fall under "Unspecified".
2. **RFQ/PO → category filter** when "Inventory" is picked: nothing to list for new items.
3. **BOM column picker**: still offers "Item Category".
4. **View Item window**: shows categories only for older items that have some.

Plan: switch 1 and 2 to **Item Type**, remove 3, leave 4.

---

## Automated tests (optional; the kit is in `server/docs/session handover/test-kit.tar.gz`)
From Git Bash, with the dev server running:
```bash
SP=<any scratch folder>
tar --force-local -xzf "/d/cs/Samtek-Backend/Samtek-Backend/server/docs/session handover/test-kit.tar.gz" -C $SP
bash $SP/kit/regress.sh today bulkinv-test bulkfab-test pmimport-test motorimport-test
cat $SP/kit/today.out
```
Expected: `bulkinv-test` **63 passed**, `bulkfab-test` **30 passed**, `pmimport-test` **44 passed**, `motorimport-test` should be unchanged.
If a suite says "fetch failed", the dev server was restarting: wait 10 seconds and run it again.
The suites use made-up companies and clean up after themselves ("cleanup: 0 left").

---

## What changed in the code (for whoever deploys)
Frontend: `SimpleInventoryForm.jsx`, `ViewItemModal.jsx`, `ProductMaster.jsx`, `FabricationMaster.jsx`, `BulkImportDialog.jsx`, `ProcessExecution.jsx`, new `utils/processTypeLabel.js`.
Backend: `inventoryController.js` (refuses a look-alike "Fabrication Process" option), `services/bulkImport/inventoryImport.js`, `fabricationImport.js`, `productMasterImport.js`, `models/RDBOMFieldConfig.js` (label only).
**No database migration is needed.** The saved values did not change ("Fabrication Item" and `metrology` are still stored as before).
