# Feature 41: A bigger notification bell, and a sidebar of icons that opens on hover (logic and decisions)

*2 December 2026. Two asks:*
- *the client: the notification icon and number a little bigger, for better visibility*
- *you: the sidebar shrinks to its icons, opens to today's full sidebar while the mouse is over it, and shrinks back when the mouse leaves*

## Today
**One top bar and one sidebar serve every role.** Every page goes through `ProtectedRoute` → `MainLayout`, which uses `layout/NavBar.jsx` (with the bell) and `layout/Sidebar.jsx`.
- **Not used anywhere:** the other layout files (`Header.jsx`, `SimpleHeader.jsx`, `ProductionLayout.jsx`, `pages/hrms/Layout.tsx`, `CompanyAdminLayout.tsx`, `UnitManagerSidebar.jsx`). They are left alone.

| | Today |
|---|---|
| **The bell** | 20 px, grey. The count is a red circle of 20 px with 12 px text at the bell's top-right corner; "99+" over 99. A small red dot when the live connection is down |
| **The sidebar** (screens 768 px and wider) | Always open, **288 px wide**, fixed on the left. The page starts right of it |
| **What's in the sidebar** | the company logo (64 px band); the menu (icon + name, 48 px rows; groups open with an arrow to show their pages); Profile; Logout |
| **Phones** (under 768 px) | The sidebar is hidden. ☰ in the top bar slides it in over the page |

## What changes

### 1. The bell (the client)
| | Today | New |
|---|---|---|
| **Bell** | 20 px | **24 px**, a little darker grey |
| **Count** | a 20 px circle, 12 px text | **22 px tall, 13 px bold text**, with a white ring so it stands off the bell. It widens for 2–3 digits ("12", "99+") instead of squeezing them into a circle |
| **The rest** | | the list that opens, sound, "Mark all": **unchanged** |

### 2. The sidebar (you)
**Normally: icons only, 72 px wide.**
- Each menu entry shows just its icon. The page you're on keeps its blue-purple highlight, so you can still see where you are.
- The logo is shown small to fit.
- Profile and Logout are their icons too.
- **The page gains about 216 px of width** (288 → 72), which helps the wide tables (Orders, Leads, Employees…).

**Mouse over the sidebar: it opens to exactly today's sidebar** (288 px, names, groups, arrows, the full logo).
- **It opens over the page,** like a drawer, with a shadow.
- **The page underneath doesn't move.** If the page shifted 216 px every time the mouse crossed the edge, tables and forms would jump about.

**Mouse leaves: it shrinks back to icons.**
- **No flicker:** it opens only after the mouse rests on it for a moment (about 0.15 s), so passing the mouse across the left edge on the way somewhere else doesn't flash it open. It closes about 0.3 s after the mouse leaves, so overshooting the edge a little doesn't snap it shut.
- **Groups you opened stay open** for the next time it opens, and the scroll position is kept.
- **Clicking a page** takes you there and the sidebar shrinks back as the mouse moves away.

```
 normal (icons)            mouse over (as today, over the page)
 ┌────┬───────────────     ┌──────────────────────┬────────
 │LOGO│ top bar  🔔⁽¹²⁾    │      COMPANY LOGO    │ top bar
 ├────┤                    ├──────────────────────┤
 │ ▣  │                    │ ▣  Dashboard         │  (page
 │ ▤  │   page, 216 px     │ ▤  Orders          › │   stays
 │ ▥  │   wider            │ ▥  Customers         │   where
 │ ▦  │                    │ ▦  Settings          │   it is)
 │ …  │                    │ …                    │
 │ ⛉  │                    │ ⛉  Profile           │
 │ ⏻  │                    │ ⏻  Logout            │
 └────┴───────────────     └──────────────────────┴────────
```

## Decisions for you (my recommendation first)
| # | Question | Recommendation |
|---|---|---|
| **A** | Bell size | **Bell 24 px, count 22 px with 13 px bold text** and a white ring (about 20% bigger). A bigger bell (28 px) would look heavy next to the profile picture |
| **B** | Icon width when shrunk | **72 px:** the 20 px icons with room around them, the active page's highlight visible |
| **C** | When it opens: over the page, or pushing the page | **Over the page.** The page stays 72 px from the left and never moves. Pushing it would make every table jump each time the mouse passes |
| **D** | Delays | **Opens after about 0.15 s** of the mouse resting on it; **closes about 0.3 s** after leaving |
| **E** | The logo when shrunk | **The same logo, shrunk to fit** the 72 px band (a wide logo becomes small). The full logo when open |
| **F** | Tablets and touch screens (768 px+ with no mouse) | **The full sidebar as today**, since there's no hover to open it. Phones (under 768 px) are **unchanged** too (☰) |
| **G** | A "pin open" button for people who want it always open | **Not now.** Everyone gets the icon sidebar, as you asked. It can be added later |
| **H** | Keyboard | **Tabbing into the sidebar opens it too,** and it closes when the focus leaves it |
| **I** | Who | **Everyone, every role:** it's the one shared sidebar |

**Not in this change:**
- the menu's contents and order, the permissions behind it
- the top bar's name and profile menu
- the notification list itself

**Decided 2 Dec (you): A–I as recommended.**

**Built 2 Dec** as decided: see [41-bell-and-icon-sidebar-changes.md](41-bell-and-icon-sidebar-changes.md).
- **Addition:** the name shows as a small tooltip on an icon.
- **Addition:** a group holding the open page is lit light blue while only the icons show.
