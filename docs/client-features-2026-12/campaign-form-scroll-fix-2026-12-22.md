# The campaign form could not scroll (22 December 2026)

*Fix list F6 of the [marketing walkthrough](marketing-browser-walkthrough-2026-12.md), found at step 3.2.*

## What was wrong
- The **New campaign / Edit campaign** window had no height limit and no scroll bar.
- It sits in the middle of the screen, so when the form is taller than the screen, its top and bottom are cut off and can't be reached.
- The new source list and its warning lines (campaign sources, 21 Dec) made the form taller, so it showed now. The user had to zoom the browser out (Ctrl −) to save.

## The fix
- The window now stops at 90% of the screen's height and scrolls inside, like the other Marketing windows (Agencies, the material window).
- One line in `client/src/pages/marketing/Campaigns.jsx` (the campaign form's `DialogContent`: `max-h-[90vh] overflow-y-auto`).
- Frontend only. Nothing else changes.
- **Browser-PASSED 22 Dec**: Edit campaign at normal zoom scrolls down to Save.

## Checked
- The file compiles (esbuild). Browser check: open New campaign at normal zoom and scroll to Save.
