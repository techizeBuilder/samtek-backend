# Feature 69: Product Master, several Applications / Accessories at once (changes)
16 Dec 2026. The client, through the user: "I will paste a paragraph with commas; each one should become its own entry." The user also chose (16 Dec):
- a pasted list with one item per line works too;
- other screens with the same kind of box get it too. Only Product Master has these boxes now: the Inventory form keeps old Applications but has no box for them.

## What it does
- **On Product Master's Add and Edit forms, the Applications and Accessories boxes** split what is typed or pasted:
  - **at each comma:** "A, B , C" + Enter or Add → **A**, **B**, **C**;
  - **at each line break:** a pasted list with one item per line becomes one entry per line. A one-line box would otherwise drop the line breaks, so they are kept as commas when pasting.
- **Spaces around each entry are trimmed.**
- **Empty pieces are skipped.**
- **Repeats are skipped,** in the paste or already on the list, any case: "Key" and "key" are one.
- **One entry typed alone works as before.**
- **The hint text says it:** "… separate with commas, press Enter to add".

## Files
| What | Where |
|---|---|
| The splitting (split, add without repeats, a pasted list) | `client/src/lib/splitList.js` (new) |
| The two boxes (one shared function for all four uses) | `client/src/pages/ResearchDevelopment/ProductMaster.jsx` (`renderTagListInput`) |

**Backup before the change:** the scratchpad's `pre101-ProductMaster.jsx`.

## Tests
- **splitlist: 8 passed:**
  - "A, B , C" → A · B · C;
  - spaces trimmed;
  - empty pieces skipped;
  - repeats (any case) skipped;
  - one per line;
  - one entry as before, blank → nothing;
  - already on the list → not added;
  - a pasted list's lines kept as commas, after what was typed.
- **esbuild on both files.**

## Browser steps
1. **Product Master → Add Product → Applications:** paste "Red Chilli, Coriander , Turmeric", press Enter. You should see 3 chips.
2. **Accessories:** paste a list from Excel or Notepad, one item per line, then Add. You should see one chip per line.
3. **Type "coriander, Cumin" into Applications.** Only Cumin is added, because Coriander is already there.
4. **Edit an existing product.** The same boxes behave the same.

## At the deploy
- **Nothing to run.** Frontend only.

## Log
- **16 Dec, the user in the browser:** Applications "A, B" → A · B, Accessories "C, D" → C · D. **Comma splitting passed.**
  - **Confirmed:** the Inventory form has no Applications / Accessories fields; Product Master is the only place.
  - **Not yet tried:** the one-per-line paste and the repeat skipping (steps 2–3).
