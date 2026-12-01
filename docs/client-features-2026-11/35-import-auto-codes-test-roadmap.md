# Feature 35: Codes made in the R&D imports (browser test)

*On test-1, as R&D. What changed: [35-import-auto-codes-changes.md](35-import-auto-codes-changes.md). The suites `bulkinv`, `pmimport`, `motorimport` and `bulkfab` check the server; this is about the screens.*

**Before:** download each template fresh (the code columns now say "(blank = made)"). **After:** I delete the test items, products, motors and plant (backup first).

## 1. Inventory
1. **A file with three normal items:** two with the Item Code blank (e.g. "Zz Bearing 6205", "Zz Bearing 6206") and one typed.
2. **Check:** the blank ones show codes like `ZZB-001`, `ZZB-002`, marked *made*; the typed one is unchanged.
3. **Import:** the **Codes** box lists all three; **Copy** and paste into Excel: Row, Name, Code, Made.
4. **A fabrication item** (with its Fabrication Master Code, Item Code blank) still takes the master's code.

## 2. Product Master
1. **Products:**
   - two products with the code blank and Product Ref P1 / P2 (e.g. "Zz Impact Pulverizer", Metrology MS, Variant 6x12)
   - one with a typed code
2. **Specifications:** a row for P1 and a row for the typed code.
3. **Check:**
   - the blank ones get the Generate button's code (`ZIPMS612`, then `-2` if a second one makes the same)
   - the specifications count shows on each
4. **Import:** the Codes box. On Product Master, the products have those codes and P1's specification.
5. **Mistake checks:** a Ref that's also a typed code is refused; a Specifications row with an unknown Ref says a blank-code product needs a Ref.

## 3. Motor Master
1. **Two motors with the code blank, one typed.**
2. **Check:** the next `MTR` numbers, marked *made*.
3. **Import:** the Codes box.

## 4. Plant Master with the copied codes
1. **A plant file** whose "Machines & Motors" rows use the codes copied from steps 2 and 3. It imports.

## 5. Fabrication Master
1. **A file with one entry's code blank:** the check shows the made code (*made*), and the import lists it in the Codes box.

## 6. Clean up
I delete the test items, products, motors, Fabrication Master entries and plant (backup first).

## Result (1 December 2026): PASSED
*On test-1, as R&D, with the files in `Downloads\bulk-import-test\feature-35\` (built from the live templates by the kit's `f35-build.mjs`).*

| Step | What the screen showed |
|---|---|
| **1. Inventory** | Zz Bearing 6205 / 6206 → **ZZB-001 / ZZB-002** (*made*); ZZ35-INV1 typed; the fabrication row took **ROU-001** from its master. Codes box Copy pasted into Excel as Row, Name, Code, Made. |
| **2. Product Master** | Mistakes file: both problems (a Ref that's a code; "R9 … needs a Product Ref"). Good file: **ZIPMS612**, **ZIPMS612-2** (same initials → `-2`), ZZ35-PM3 typed; specs 2 / 0 / 1, and on Product Master. |
| **3. Motor Master** | **MTR-003 / MTR-004** (*made*, after MTR-001/002); ZZ35-MTR3 typed; KWH from HP. |
| **4. Plant Master** | The made codes worked: 2 plants, 1 + 2 machines, 2 + 1 motors. |
| **5. Fabrication Master** | **ZZA-001** (*made*); ZZ35-FAB2 typed; weights worked out. |

**Fixed during the test (wording only):**
- **The Codes box:** a fabrication item's code now says **from master**, not "typed". The server marks the row `fromMaster`.
- **The problem count:** "2 problems in 3 rows" now reads **"2 problems (3 rows checked)"**. The number is the file's rows.
- **Fabrication sizes:** the field names are now in words: "legLength 50" reads **"leg length 50"**, and the same for OD, wall thickness, side A and thickness T.
- **Checks:** `bulkinv` 61/61, and the client file compiles.

**Clean-up:** done after a dry run.
- **Deleted:** 10 items, 2 Fabrication Master entries, 2 plants, 15 tree / list values, 2 Store bells.
- **Unchanged:** ROU-001's master entry; nothing else in test-1 changed.
- **Backup:** `D:\cs\db-backups\f35-browser-test-2026-12-01\` (manifest + `deleted-at-cleanup.json`).
