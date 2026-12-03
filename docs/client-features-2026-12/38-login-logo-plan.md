# Feature 38: The login screen shows the Platform Branding logo (plan)

## Context
- **The client's ask:** the logo the Super Admin uploads (Platform Branding) appears on the login screen, which adapts to a rectangular or a circular logo.
- **Today:** the login screen (`client/src/pages/Login.jsx`) shows a fixed `/logo Semtek.webp` banner. The Platform Branding logo is saved on the platform settings (`Settings.company.logo`, an `/uploads/...` path; `/uploads` is public static), but every address that returns it needs a login.
- **Decided 1 Dec:**
  - **A:** a no-login read
  - **B:** the Super Admin chooses Rectangle / Circle, pre-selected from the picture's proportions, with a login preview; an older logo without a choice uses its proportions
  - **C:** Rectangle is never cropped; Circle is a round frame
  - **D:** the heading is unchanged
  - **E:** the top bar is not included
- **Logic:** `server/docs/client-features-2026-12/38-login-logo-logic.md`.

## Server
- **`models/Settings.js`:** `company.logoShape: { type: String, enum: ['rectangle', 'circle', null], default: null }`.
- **`controllers/settingsController.js`:**
  - `updateCompanySettings` accepts `logoShape` (`'rectangle' | 'circle'`; anything else → 400; Super Admin only, as today)
  - new `getPublicBranding`: returns **only** `{ name, logo, logoShape }` from `Settings.getSettings()`
- **`auth-routes.js`:** `router.get('/branding', getPublicBranding)`, **with no `verifyToken`**, so it is `GET /api/branding`. Nothing else is exposed (the logo file is already public).

## Client
- **New `components/BrandLogo.jsx`:** one component used by both the login screen and the preview.
  - **Props:** `src` (an `/uploads/...` path or a data URL), `shape` (`'rectangle' | 'circle' | null`), `fallback` (`/logo Semtek.webp`).
  - **The URL:** built the way `components/layout/Sidebar.jsx` does it (`VITE_API_URL` without `/api` + path).
  - **The shape:**
    - **`rectangle`:** `<img>` with `max-h-[72px] max-w-[260px] object-contain` (nothing cut)
    - **`circle`:** a 112 px `rounded-full overflow-hidden` frame, `object-cover`
    - **`null`:** decided on `onLoad` from `naturalWidth / naturalHeight` (≥ 1.3 rectangle, 0.77–1.3 circle, < 0.77 tall: up to 112 px high)
  - **Loading:** the space keeps a fixed height while loading (no jump, no flash of the old banner). A failed load → the fallback banner.
  - **`suggestShape(img)` helper,** exported for Platform Branding's pre-selection.
- **`pages/Login.jsx`:** fetches `GET {VITE_API_URL}/branding` (plain `fetch`, no token) and renders `<BrandLogo>`. With no logo, or if the request fails → today's banner. The heading and text are unchanged.
- **`pages/admin/AdminSettings.jsx` → Platform Branding:**
  - **The choice:** a **Rectangle / Circle** choice under the logo. It's pre-selected from the saved `logoShape`, else from the picture's proportions (`suggestShape`). A newly picked file re-suggests from its own proportions.
  - **The preview:** a small "Login screen preview" card with `<BrandLogo>` and the "Welcome to Samtek ERP" heading, live as the choice or file changes.
  - **Save:** saves `name` + `logoShape` (`PUT /api/settings/company`). Upload Logo is unchanged.
  - **A fix on the way:** the preview `<img>` there uses a hard-coded `http://localhost:5000`; it now goes through `BrandLogo`'s URL rule.

## Tests and docs
- **New kit suite `loginlogo`** (it puts back the platform's real logo shape afterwards):
  - `GET /api/branding` with no login → 200 and only `name` / `logo` / `logoShape`
  - the Super Admin saves `logoShape` `circle` / `rectangle` → it's read back; `'square'` → 400
  - a Company Admin → 403
- **Checks:** the ESM syntax check on the changed server files; an esbuild of the changed client files.
- **Docs:** `38-login-logo-changes.md`, `38-login-logo-test-roadmap.md`, the README row, the daily report, memory.

## Verification
1. **`loginlogo` passes;** `superadmin` and `settingssplit` (they touch Platform Branding) still pass.
2. **In the browser (you):**
   - **Platform Branding:** dev's round badge is pre-selected **Circle** and the preview shows it round. Switch to Rectangle and the preview shows it whole. Save.
   - **The login screen** (signed out): the badge in a circle. Then upload a wide banner (e.g. the Samtek webp), choose Rectangle, and the login shows the whole banner.
   - **With no logo** (or the server stopped), the login shows today's banner.
