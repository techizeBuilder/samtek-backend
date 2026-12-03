# Feature 38: The login screen logo (browser test)

*On dev. What changed: [38-login-logo-changes.md](38-login-logo-changes.md).*

## 1. The login screen before choosing
1. **Sign out.** The login screen shows dev's round Samtek badge **in a circle** (no shape is chosen yet, so its proportions decide).
2. **Reload a few times:** the form doesn't jump, and the old banner never flashes first.

## 2. Super Admin → Settings → Platform Branding
1. **Under the logo:** "Logo shape on the login screen", with **Circle pre-selected** (the picture is about square).
2. **The preview** shows the badge round. Choose **Rectangle**: the preview shows the whole square picture. Choose **Circle** again.
3. **Save,** then sign out: the login shows it in a circle.
4. **Choose Rectangle, Save,** sign out: the login shows the whole picture, up to 260 × 72 px.

## 3. A wide logo
1. **Pick a wide picture** (e.g. the Samtek banner: right-click the old login logo → save, or any wide logo). **Rectangle** is pre-selected and the preview shows it whole.
2. **Upload Logo, then Save.** Sign out: the login shows the banner whole.
3. **Put dev's round badge back** afterwards (or tell me, and I'll restore the file and the setting).

## 4. When there's no branding
1. **If the logo can't be loaded** (e.g. stop the server and reload the login page), the login shows today's Samtek banner. The sign-in itself needs the server anyway.

## Result (1 Dec 2026)
- **Circle:** dev's round badge shows in a circle on the login screen ✓.
- **Rectangle:** a wide picture uploaded and Rectangle chosen; the login shows it whole, 72 px tall ✓.
- **Steps 1–3 PASSED.** Step 4 (no branding → the old banner) is covered by the code's fallback; not pressed.
- **Left on dev:** Platform Branding now has the wide test picture, not the round badge.
