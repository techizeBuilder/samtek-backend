# Feature 78: browser test steps
- **Reload the app first. On dev test-1, as the R&D Head** (or anyone with BOM Management edit).
- **Dev's inventory** may use other Item Types than production's (ASSEMBLY MATERIAL / RAW MATERIAL / CONSUMABLES ITEMS); use whatever it has.

| # | Do | You should see |
|---|---|---|
| 1 | R&D → BOM Management | A new **Material Lists** button beside "BOM Format & Modification" |
| 2 | Open it (the first time) | Two lists, **Assembly Materials** (every Item Type without "tool") and **Consumables** (the ones with it), both for both BOMs; a yellow note for any Item Type in no list; "used by N BOM lines" |
| 3 | Untick a type from Assembly Materials, **Add a list** "Raw Material", tick it there; move Consumables' tick as wanted; Save | Saved. A type already in one list shows greyed with "in <list>" on the others |
| 4 | Try naming a list "Sheet Metal", or two lists the same name | Refused with a plain message |
| 5 | Child Part BOM → open a Child Part | Sections: Sub Child Parts, then **Assembly Materials, Raw Material, Consumables** (your order) |
| 6 | **Add Raw Material** | The picker offers only items of the Raw Material types; add one → it shows in that section |
| 7 | New Child Part (the create dialog) | One staged section per list; add to two lists; Create → each line in its list |
| 8 | Machine BOM → a machine | The same sections (the lists ticked for Machine BOM) |
| 9 | Material Lists: untick "Machine BOM" on Raw Material; Save | The Machine BOM no longer shows Raw Material (unless it already has lines there: then it shows, marked switched off, without Add) |
| 10 | Switch Raw Material **off**; Save; open a Child Part that has a Raw Material line | The section still shows its lines, marked "switched off", no Add button |
| 11 | Try removing a list that has lines | The bin is greyed ("switch it off instead") |
| 12 | Production → Process Execution → a Child Part or Machine order of that BOM → Material List | Sections named by your lists, in your order (Child Part / Sheet Metal / Length Fabrication as before); Request → Transfer → Issue as before |
| 13 | Inventory → Child Part → Composition | One count per list |

## Log
- 18 Dec: built. f78-matlists 37, regression (see the changes doc), full build OK. Browser test next.
