# BOM pickers: full names, wider, and PDF designs (fix, 18 Dec 2026)
- **Where:** R&D → BOM Management: **Child Part BOM → "Add Sub Child"** and **Machine BOM → "Add Child Part"**.
- **The client's two points:**
  1. **Long names were cut** to one line ("…"). Production's sub child part names run to 57 characters.
  2. **They upload designs as PDF, and a broken picture showed.**

## What was wrong (code + production read)
- **Names:** both pickers were 672 px wide (`max-w-2xl`) and each card's name was one line (`truncate`); the Quantity step too.
- **PDF:** every design on production is a PDF (`/uploads/rd-docs/rd-….pdf`: 1 child part, 3 sub child parts). The picker cards already showed a file icon for a PDF, but **two places put the PDF into an image tag** (a broken picture):
  - the **Quantity step** of both pickers (after "Next");
  - the **machine's own picture** at the top of a Machine BOM.

## What changed
- **Both pickers:** 896 px wide (`max-w-4xl`); **the whole name shows, wrapping onto more lines** (cards and the Quantity step); the full name also on hover.
- **A PDF design** shows a red file icon with "PDF design" on the cards, a file icon on the Quantity step and on the Machine BOM header. Pictures (JPG / PNG …) show as before.
- **Files (client only):** `pages/ResearchDevelopment/BOMManagement/MachineBOMTab.jsx`, `ChildPartMasterTab.jsx`. Backups: scratchpad `pre136fe/`.

## Checked
- esbuild on both files; the full `vite build` OK. Every remaining image tag in the two files is behind the PDF check.
- **Browser check (the user):** a long-named sub child part and a PDF-design one in both pickers; Next → the Quantity step; a Machine BOM whose machine has a PDF design.
