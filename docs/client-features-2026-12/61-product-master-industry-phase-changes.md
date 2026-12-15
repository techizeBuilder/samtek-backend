# Feature 61: Product Master "Industry" (one list with the lead's Industry) + Phase in power requirements (changes)
15 Dec 2026. Asked by the client through the user, decided the same day (the user: "the industry is the same field, wire them up"; "go ahead with all of it"). No logic note: a label, a link between two lists, one field.

## What it does
### 1. "Category" is now "Industry"
- **The top level of the product tree** (Atta Chakki, Cleaning Machine, Machine …) is called **Industry** wherever it shows:
  - **Product Master:** the Add / Edit forms, the list's column and filter ("All Industries", "Select Industry first"), the product's details, the Manage Classifications window (column, "New Industry…", its explanation).
  - **Plant Master's Add Machine picker, Product Master QC's filter, the Store's Product Master tab** (filter; column "Industry / Sub Category"; details).
- **Only the words changed.** The saved data is the same, so products, quotations and orders are untouched. "Sub Category" and the levels below keep their names.
- **Plant Master's own plant tree** (Category → Sub Category → Plant Name) is a separate list and keeps its name.

### 2. A lead's Industry is the same list
- **The qualification window's Industry choices are the Product Master's Industry list.** It is kept in one place: R&D → Product Master → Manage Classifications. An industry added there shows for Sales at once.
- **While the Product Master has no industries,** the lead rules card's list is used, as before (production's R&D is still entering data). From the first Product Master industry on, only that list is used.
- **The lead rules card** shows the industries and where they come from. Its "Industries" box is shown only while the Product Master list is empty.
- **Old leads keep the industry written on them.** One not on the list shows under "Other" with its text, as before. The Sales Funnel's Industry filter and breakdown read what is on the leads, as before.
- **The website form's industry** stays as the buyer typed it.

### 3. Phase
- **Each power requirement row has a Phase:** Single phase / Three phase, optional. A machine with two motors can have a different phase for each.
- **Shown** in the product's details and in Plant Master's power line ("Motor · Three phase · 5 HP …").
- **Anything else sent** is saved as no phase.
- **Excel import:** an optional **"Power 1/2/3 Phase"** column ("Single phase" / "Three phase"; "1" / "3" read the same; anything else is a problem on that cell).
  - The column "Category *" is now **"Industry *"**. Files made from an older template (with "Category *") still import.
- Old machines have no phase until somebody edits them.

## Files
| What | Where |
|---|---|
| `phase` on a power requirement | `models/Inventory.js` |
| Saved on create and edit (`phaseOf`) | `controllers/rdController.js` |
| The import: "Industry *" (old "Category *" still read), "Power N Phase", the reference sheets' headers | `services/bulkImport/productMasterImport.js` |
| The industries from the Product Master (`P-Type` options), else the lead rules' list; `industriesFrom` | `services/leads/leadDiscipline.js` (`disciplineContext`) |
| **Client:** labels, the Phase box, details | `pages/ResearchDevelopment/ProductMaster.jsx` |
| **Client:** Add Machine picker's labels, the power line | `pages/ResearchDevelopment/PlantMaster.jsx` |
| **Client:** filter labels | `pages/ResearchDevelopment/ProductMasterQC.jsx`, `pages/store/Inventory/tabs/ProductMasterTab.jsx` |
| **Client:** the lead rules card's Industries line | `components/leads/leadDiscipline.jsx` |

**Backups before the change:** the scratchpad's `pre64/` folder.

## Tests
- **f61-industry-phase: 12 passed** (made-up companies, removed after).
  - The Product Master list as the lead's industries; a second spelling in another letter case shown once, the first spelling kept; the defaults, or the company's own saved list, while the Product Master has none; a list sent with the rules doesn't replace the Product Master's; a new industry shows at once.
  - Phase: Three phase saved, an unknown one as none; the list sends it back; edited to Single phase.
  - Import: the template says "Industry *" and has "Power 1 Phase"; an older file with "Category *" and phase "3" → Three phase; "single" → Single phase; anything else → a problem on that cell.
- **Regression:** pmweight 3, f47-control 48, f54-nurture-groups 17, sec-rd-fixes 13. Full production build of the frontend: OK.
- **Nothing to run at the deploy.**

## Browser test (dev test-1)
| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | R&D / Company Admin | R&D → Product Master | The column, filter and form say **Industry**; "Select Industry first" under Sub Category |
| 2 | Same | Manage Classifications | The first column is **Industry**, "New Industry…"; the text says Sales uses the same list |
| 3 | Same | Add or edit a machine → Power Requirements → Add | Five boxes: Power Source, **Phase** (— / Single phase / Three phase), HP, KWH, RPM; save; the details show the phase |
| 4 | Same | Plant Master → a plant with that machine | The power line shows the phase. Add Machine's first filter says Industry |
| 5 | Same | Product Master → Excel import → download the template | "Industry *" and "Power 1 Phase" columns |
| 6 | Company Admin | Lead & Quotation Settings → lead rules card | "Industries come from R&D → Product Master …" with test-1's list (Atta Chakki, Cleaning Machine, …), no box |
| 7 | A salesperson | A lead → Qualification | Industry offers the Product Master's list + Other |
| 8 | R&D | Add an industry in Manage Classifications; back to step 7 | The new one is offered |
