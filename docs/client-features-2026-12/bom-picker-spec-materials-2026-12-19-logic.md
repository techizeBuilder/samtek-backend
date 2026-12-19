# BOM pickers: specification and materials on each card (logic note, 19 Dec 2026)
- **The client (through the user), after the 18 Dec picker fix** ([bom-picker-names-pdf-fix-2026-12-18.md](bom-picker-names-pdf-fix-2026-12-18.md)): show a little more on the picker cards, **the specification and the materials used**, so R&D picks the right part without opening it.
- **Where:**
  - **Child Part BOM → "Add Sub Child"** (Sub Child Part cards);
  - **Machine BOM → "Add Child Part"** (Child Part cards).

## What the data has (dev read 19 Dec)
- **Specification:** both kinds of part have a "Specification" text on their master (e.g. "4x6", "1200mm"). On dev test-1, 5 of 9 Sub Child Parts have one.
- **A Sub Child Part's material:** its one source raw material, as its master records it:
  - the item;
  - the quantity per piece and its unit;
  - the size (one of the item's sizes), e.g. "ss sheet · 20 Centimeter Square per piece · 1.5 × 1250 × 2550".
  - **Already in the picker's list** (`GET /api/rd/sub-child-parts`): the source is filled in.
- **A Child Part's materials:** its Child Part BOM's material lines (with their R&D list, feature 78) and its sub child parts, with quantities.
  - **Not in the picker's list today** (`GET /api/rd/child-part-master` sends name, code, picture and specification). It already reads each Child Part's whole BOM, so adding them costs no extra query.

## Decided (the user, 19 Dec)
1. **A Child Part card shows all its materials:** its material lines and its sub child parts.
2. **On the card: the first few, then "+N more";** clicking it shows the whole list.
3. **The Quantity step** (after "Next") shows the details too.
4. **Deploy everything** that's built (this change, 66 slice 3, 67 slice 1).
