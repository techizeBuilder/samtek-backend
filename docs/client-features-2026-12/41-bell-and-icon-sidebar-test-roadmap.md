# Feature 41: The bell and the icon sidebar (browser test)

*On dev, on a PC with a mouse, any role (e.g. test-1's Company Admin, then a Sales Employee). Refresh the page once (Ctrl + F5). What changed: [41-bell-and-icon-sidebar-changes.md](41-bell-and-icon-sidebar-changes.md).*

## 1. The sidebar at rest
1. **The sidebar is a narrow strip of icons** (72 px). The page starts right after it and is wider than before.
2. **The page you're on:** its icon has the blue-purple highlight.
3. **Open a page inside a group** (e.g. as the Company Admin, a Settings / HRMS page with sub-pages), then move the mouse away: **the group's icon is lit light blue.**
4. **Rest the mouse on one icon** without moving: the name appears as a small tooltip (it may open the sidebar first; either is fine).

## 2. Hover
1. **Move the mouse onto the strip and keep it there:** after a moment it opens to the full sidebar (names, arrows, full logo), **over** the page with a shadow. **The page behind doesn't move.**
2. **Move the mouse off:** a moment later it shrinks back to icons.
3. **Sweep the mouse quickly across the left edge** (e.g. to reach a page's left column): it does **not** flash open.
4. **Open a group** (click its name), move away, come back: the group is still open.
5. **Click a page** while it's open: the page opens; the sidebar shrinks when the mouse leaves.
6. **A long menu** (e.g. the Super Admin or HR): scroll it while open, leave, come back: same place.

## 3. Keyboard
1. **Click in the browser's address bar, then press Tab** until the focus reaches the sidebar: it opens. Tab on into the page: it closes.

## 4. The bell
1. **Top right:** the bell is bigger, and the red count is bigger and bold with a white ring.
2. **Counts:** a single digit is round; **12** or **99+** make a wider pill and stay readable.
3. **Click it:** the list opens as before; clicking a notification still goes to its page.

## 5. Other screens
1. **Narrow the browser window below 768 px** (or the phone view in DevTools): no strip. ☰ opens the full sidebar over the page, and × closes it, as before.
2. **Optional, a touch tablet** (or DevTools' device mode with touch): the full sidebar as before.

## Result
**2 Dec 2026 (your first look, test-1 Production Head on Work Planning):**
- **The icon strip and the hover-open over the page: as planned.**
- **Fixed from your screenshots:**
  - **the count "31" covered most of the bell:** it now sits off the bell's top-right corner
  - **a scrollbar showed inside the 72 px strip:** now hidden while shrunk (the mouse wheel still scrolls); it shows when open
- **Seen, not part of this change:** the small red dot under the bell means the live notification connection is down (the bell's "Disconnected" dot).
- **Rest of the roadmap:** **done 3 Dec 2026: marked done by the user.** I didn't see the remaining steps being run, so I can't say which were each ticked.
