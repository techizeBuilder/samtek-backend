# BOM pickers: specification and materials on each card (changes, 19 Dec 2026)
- **Logic note:** [bom-picker-spec-materials-2026-12-19-logic.md](bom-picker-spec-materials-2026-12-19-logic.md). **Plan:** [bom-picker-spec-materials-2026-12-19-plan.md](bom-picker-spec-materials-2026-12-19-plan.md).
- **No production step.**

## What changed, in plain words
- **Child Part BOM → "Add Sub Child":** each Sub Child Part card shows, under its name:
  - **Spec:** its Specification (e.g. "4x6");
  - **Materials:** the raw material it's made from, how much per piece, and the size, e.g. "ss sheet · 20 Centimeter Square per piece · 1.5 × 1250 × 2550".
- **Machine BOM → "Add Child Part":** each Child Part card shows:
  - its **Spec**;
  - **all its materials:** its sub child parts ("Sub Child Part: Fan Blade × 2 Pieces"), then its material lines ("MS Pipe · 2 Meter · IS 2062 · 25 mm (Fabrication Steel)").
- **Long lists:** the first 3 on a card, then **"+N more"**. Clicking it shows them all ("Show less" folds back), and doesn't select the card.
- **The Quantity step** (after "Next") shows the same under each name (the first 5, then "+N more").
- **A part with neither** says "No specification or materials recorded".
- **Left out:** discontinued sub child parts / materials; prices.

## Files
| Part | Files |
|---|---|
| Server | `controllers/childPartBOMController.js` (`getChildPartMasters`: + `subChildParts`, `materials` with the list name; feature 78's `listOfLine` for an old line) |
| Client | new `client/src/lib/bomPartDetails.js` (`sizeText`, `subChildPartDetails`, `childPartDetails`); new `pages/ResearchDevelopment/BOMManagement/PartDetailsBlock.jsx`; `ChildPartMasterTab.jsx`, `MachineBOMTab.jsx` (the cards, the Quantity step; the details are not sent with the rows) |

- **Backups:** scratchpad `pre142/`, `pre142fe/`. Patch `kit/p142.cjs`.

## Tests
- **bompicker-details: 11 passed** (the helper bundled and run in node): sizes, dev's "Fan Blade", no size / no spec / no source, a Child Part's order and wording, rounding, empty parts.
- **bompicker-cp-list: 8 passed:** the list's old fields unchanged, sub child parts and materials (discontinued left out), an old line's list name (Assembly Materials / Consumables), an empty Child Part, no prices.
- **Regression:** f78-matlists 37 passed.
- **Client:** esbuild on each file; the full `vite build` OK.

## Browser test (dev test-1)
| # | Do | You should see |
|---|---|---|
| 1 | Child Part BOM → a Child Part → **Add Sub Child** | "Fan Blade": "Spec: 4x6" and "ss sheet · 20 Centimeter Square per piece · 1.5 × 1250 × 2550"; one with nothing: "No specification or materials recorded" |
| 2 | Select two → **Next** | The Quantity step shows the same under each name |
| 3 | Machine BOM → a machine → **Add Child Part** | Each Child Part: Spec, its sub child parts, its materials (with their list) |
| 4 | A Child Part with more than 3 → **+N more** | All of them; the card is not selected by the click; **Show less** folds back |
| 5 | Select → Next → quantity → Add | Added as before |

## Log
- 19 Dec: built, pushed (backend 1adefe8, frontend 631a49e). **Browser test PASSED** (the user, with screenshots: Sub Child Part cards with spec + material and size, "No specification or materials recorded", Child Part cards with sub child parts + materials and their list, "+1 more" / "Show less").
