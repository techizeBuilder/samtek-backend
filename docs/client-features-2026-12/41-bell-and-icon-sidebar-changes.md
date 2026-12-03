# Feature 41: A bigger bell, and a sidebar of icons that opens on hover (what was built)

*Built 2 December 2026. Logic and your decisions (A–I as recommended): [41-bell-and-icon-sidebar-logic.md](41-bell-and-icon-sidebar-logic.md). Plan: [41-bell-and-icon-sidebar-plan.md](41-bell-and-icon-sidebar-plan.md). Browser test: [41-bell-and-icon-sidebar-test-roadmap.md](41-bell-and-icon-sidebar-test-roadmap.md).*

**Screen only:** no server change.

## The bell (the client)
| | Before | Now |
|---|---|---|
| **Bell** | 20 px, light grey | **24 px**, a little darker; the button around it 40 × 40 px |
| **Count** | a 20 px circle, 12 px text | **22 px tall, 13 px bold**, with a white ring. It widens into a pill for "12" or "99+" |

**Also:** screen readers hear "Notifications, N unread". The list that opens is unchanged.

## The sidebar (you)
**Only where there's a mouse:** a screen 768 px or wider with a real mouse.
- **Touch tablets** keep today's full sidebar (F).
- **Phones** keep ☰ and the slide-in.

**Normally: 72 px of icons.**
- Each entry is its icon, centred. **The page you're on** keeps its blue-purple highlight.
- **A group holding the page you're on** (e.g. Settings → Platform Backup) is lit light blue, so you still see where you are.
- **Its name** shows as a small tooltip if the mouse rests on an icon.
- **The logo** shrinks to fit. **Profile and Logout** are icons too.
- **The page starts 72 px from the left**, so it's about 216 px wider than before.

**Mouse on it: today's full sidebar.**
- **When:** after about 0.15 s. It opens **over the page**, with a shadow, and the page doesn't move (C).
- **What you see:** names, groups with their arrows, the full logo.
- **Groups you opened** stay open the next time; the scroll position is kept.

**Mouse off: back to icons** after about 0.3 s (D).
- **Just crossing the edge** on the way somewhere else doesn't open it.

**Keyboard:** Tab into the sidebar opens it; tabbing out closes it (H).

**Who:** every role (one shared sidebar).

## Code (client)
- **New:** `hooks/useIconSidebar.js` (screen ≥ 768 px with hover and a fine pointer).
- **`components/layout/MainLayout.jsx`:** the page's left margin `md:ml-[72px]` in icon mode (fixed, never changes on hover); otherwise as before. Passes `iconMode` to the sidebar.
- **`components/layout/Sidebar.jsx`:**
  - `hoverOpen` with the open / close timers, plus focus / blur
  - `iconsOnly` hides the names, the arrows and the sub-pages, and centres the icons
  - the group highlight; `aria-label` / `title`
  - the logo `max-h-full max-w-full object-contain`
  - the width `w-[72px]` ↔ `w-72`, over the page
- **`components/notifications/NotificationBell.jsx`:** the sizes above.
- **Unused layout files are not touched:** `Header.jsx`, `SimpleHeader.jsx`, `ProductionLayout.jsx`, `pages/hrms/Layout.tsx`, `CompanyAdminLayout.tsx`, `UnitManagerSidebar.jsx`.

## Tests
- **Compiled** with esbuild (the four files).
- **No kit suite:** nothing on the server, and the checks are visual, so the browser test is the test.
