# Feature 38: The login screen shows the Platform Branding logo (what changed)

*Built 1 December 2026. Logic and decisions: [38-login-logo-logic.md](38-login-logo-logic.md) (A, D, E as recommended; B and C your way: the Super Admin chooses the shape). Plan: [38-login-logo-plan.md](38-login-logo-plan.md). Browser test: [38-login-logo-test-roadmap.md](38-login-logo-test-roadmap.md).*

## In one line
**The login screen shows the logo the Super Admin uploaded on Platform Branding,** as a **rectangle** or in a **circle**, whichever the Super Admin chose.

## Super Admin → Settings → Platform Branding
- **Under the logo:** a new choice, **Logo shape on the login screen**:
  - **Rectangle:** the whole logo, up to 260 × 72 px, nothing cut.
  - **Circle:** a round frame, 112 px across (the corners are cut).
- **Pre-selected from the picture's proportions:** a wide picture → Rectangle, about square → Circle, tall → Rectangle (shown whole). Picking a new file suggests again from that file.
- **A live "Login screen preview"** shows the result as you choose.
- **Save** stores the name and the shape. Upload Logo is unchanged; for a new logo: upload it, choose, Save.
- **Fixed on the way:** the small logo thumbnail there had `http://localhost:5000` written into it, so it wouldn't show on the live server. It now uses the server address the app is set up with.

## The login screen
- **It reads the branding before login,** from a new no-login address, `GET /api/branding`. That returns only the platform name, the logo's address (the file was already public) and its shape. Nothing else.
- **No logo uploaded, or the read or the picture fails:** today's Samtek banner.
- **A logo saved before this change** (no shape chosen yet): its proportions decide, as above.
- **No jump and no flash:** the logo space keeps a fixed height, and the picture shows once its frame is known.
- **The heading** "Welcome to Samtek ERP" is unchanged (decision D). **The Super Admin's top bar** is unchanged (decision E).

## On dev now
- The Platform Branding logo is a square picture with a round badge on white, and **no shape is chosen yet**, so the login shows it in a **circle** (from its proportions).
- Once you choose and Save on Platform Branding, the login follows your choice.

## Files
- **Server:**
  - `models/Settings.js` (`company.logoShape`)
  - `controllers/settingsController.js` (`getPublicBranding`; `updateCompanySettings` takes `logoShape`, anything but rectangle / circle → 400)
  - `auth-routes.js` (`GET /branding`, no login)
- **Screens:**
  - **new** `components/BrandLogo.jsx` (the framed logo + `brandLogoUrl`, `suggestShape`)
  - `pages/Login.jsx`
  - `pages/admin/AdminSettings.jsx` (the shape choice + preview)

## Tested
- **`loginlogo` 8/8:**
  - the no-login read returns only name / logo / shape
  - the Super Admin saves Circle and Rectangle; another shape is refused; saving only the name keeps the shape
  - a Company Admin (403) and no login (401) can't change it
  - the platform's real shape put back afterwards
- **Regression:** `superadmin` 31, `settingssplit` 32. The client files compile.
