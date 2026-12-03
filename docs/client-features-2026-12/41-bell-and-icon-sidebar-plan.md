*Feature 41, approved 2 Dec 2026 (plan mode). Logic: [41-bell-and-icon-sidebar-logic.md](41-bell-and-icon-sidebar-logic.md).*

# Plan: Feature 41, a bigger bell and an icon sidebar that opens on hover

## Context
Two asks on 2 Dec 2026:
- **the client:** the notification bell and its number a little bigger, for visibility
- **you:** the sidebar shrinks to its icons, opens to today's full sidebar while the mouse is over it, and shrinks back when the mouse leaves

The logic doc `docs/client-features-2026-12/41-bell-and-icon-sidebar-logic.md` was **decided A–I as recommended**:
- the bell 24 px, the count 22 px / 13 px bold
- the sidebar 72 px when shrunk, opening **over** the page (the page never moves)
- opens after ~0.15 s, closes ~0.3 s after the mouse leaves
- the logo shrunk to fit
- touch screens / tablets keep today's full sidebar; phones unchanged
- no pin; keyboard focus opens it; every role

**The only live layout:** `ProtectedRoute` → `components/layout/MainLayout.jsx`, which renders `layout/Sidebar.jsx` and `layout/NavBar.jsx` (→ `components/notifications/NotificationBell.jsx`). The other layout files are unused and stay untouched.

**Client only:** no server change, so no restart.

## Changes

### 1. `components/notifications/NotificationBell.jsx` (A)
- **The trigger button:** `relative h-10 w-10 p-0 text-slate-600 hover:text-slate-800`.
- **The bell:** `h-6 w-6` (24 px, was 20).
- **The count `Badge`:** `absolute -top-1 -right-1 h-[22px] min-w-[22px] px-1.5 rounded-full text-[13px] font-bold leading-none ring-2 ring-white flex items-center justify-center`.
  - a pill that widens for "12" / "99+"
  - `Badge` merges classes with `cn` (tailwind-merge), so these override its `px-2.5 py-0.5 text-xs`
- **The "disconnected" dot and the dropdown:** unchanged.

### 2. New `hooks/useIconSidebar.js`
- **`useIconSidebar()`** → true when the screen is ≥ 768 px **and** has a real mouse: `matchMedia('(min-width: 768px) and (hover: hover) and (pointer: fine)')`.
- **No flash on load:** read synchronously in `useState(() => …)`, and kept live with a `change` listener.
- **Same pattern as** `hooks/use-mobile.tsx`.

### 3. `components/layout/MainLayout.jsx` (C, F)
- **`const iconSidebar = useIconSidebar()`.**
- **The content column's left margin:**
  - `md:ml-[72px]` when `iconSidebar`
  - otherwise today's `md:ml-80 lg:ml-72` (touch tablets unchanged)
- **The page never moves on hover:** the margin depends only on the device, never on the hover state.
- **`<Sidebar … iconMode={iconSidebar} />`**

### 4. `components/layout/Sidebar.jsx` (B, D, E, H)
**State:** `hoverOpen` (false), plus `openTimer` / `closeTimer` refs.
- **`iconsOnly = iconMode && !hoverOpen`.**

**On the `<aside>`:**
- **Mouse:**
  - `onMouseEnter`: clear the close timer, start the open timer (150 ms → `hoverOpen = true`)
  - `onMouseLeave`: clear the open timer, start the close timer (300 ms → `false`)
- **Keyboard (H):**
  - `onFocus`: open now
  - `onBlur`: close when `e.relatedTarget` is outside the aside
- **Cleanup:** the timers are cleared on unmount.

**Width:**
- `iconsOnly ? 'w-[72px]' : 'w-80 sm:w-72'`, with `transition-[width] duration-200` and `overflow-hidden`.
- **Shadow:** `shadow-2xl` while hover-open over the page; today's `shadow-xl` otherwise.
- **The mobile slide-in** (`translate-x` classes, overlay, ×) is unchanged: `iconMode` is false under 768 px.

**When `iconsOnly`:**
- **Menu rows:**
  - centred (`justify-center px-0`), the icon with no right margin
  - **not rendered:** the name `<span>`, the group chevron, the submodule list
  - `aria-label={item.label}` and `title={item.label}` on each button
- **A group holding the active page** (`item.submodules.some(s => fullPath === s.path)`) gets a light highlight (`bg-blue-100 text-blue-700`), so you still see where you are. A normal active item keeps today's gradient.
- **Spacing:** `ScrollArea` padding `px-2` (was `px-3 sm:px-4`).
- **Profile and Logout:** icon only, centred, same `aria-label`.
- **The logo band:**
  - `px-2`
  - the `<img>` becomes `max-h-full max-w-full object-contain`, so a wide logo shrinks to the 72 px band instead of spilling (E)
  - the same classes when open (the logo still fills the 64 px band as today)

**Labels:** `whitespace-nowrap` on the name spans, so text doesn't wrap while the width animates.

**`expandedModules` and the scroll position:** kept, since the component isn't re-mounted, so open groups are still open on the next hover.

**Clicking a link:** navigates as today. The sidebar stays open while the mouse is on it, and shrinks when the mouse leaves.

## Files
- **Changed:**
  - `client/src/components/notifications/NotificationBell.jsx`
  - `client/src/components/layout/MainLayout.jsx`
  - `client/src/components/layout/Sidebar.jsx`
- **New:** `client/src/hooks/useIconSidebar.js`
- **Docs:**
  - `41-…-plan.md` (a copy of this), `41-…-changes.md`, `41-…-test-roadmap.md`
  - the README row
  - logic doc marked built
  - daily report + memory

## Verification
1. **Compile:** `npx esbuild` on the four files (as for feature 40), no errors.
2. **No kit suite:** there's no server or data logic. The checks are visual, so they're your browser test.
3. **The browser test roadmap:**
   - **Mouse PC, any role:** the sidebar shows icons only (72 px); the active page highlighted; the page wider.
   - **Mouse over:** after a short moment it opens to today's sidebar over the page. The page doesn't move.
   - **Mouse out:** it shrinks back.
   - **Passing the mouse quickly across the left edge:** no flash.
   - **A group:** open it, leave, come back: still open. A page inside a group: the group's icon is highlighted when shrunk.
   - **Click a page while open:** it opens; the sidebar shrinks after the mouse leaves.
   - **Tab with the keyboard into the sidebar:** it opens.
   - **The bell:** bigger; count 1, 12 and 99+ readable; the list opens as before.
   - **Narrow the browser below 768 px:** ☰ and the slide-in as today.
   - **Optional:** a touch tablet / the browser's device mode with touch shows today's full sidebar.
