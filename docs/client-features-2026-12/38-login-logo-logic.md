# Feature 38: The login screen shows the Platform Branding logo (logic and decisions)

*1 December 2026, from the client. Follows feature 37 (Super Admin → Settings = Platform Branding + Platform Backup).*

## What the client asked
**The logo the Super Admin uploads** (Platform Branding) is shown on the **login screen**. The screen adapts to its shape: a **rectangular** logo or a **circular** one.

## Today
- **The login screen:** the Samtek banner, a fixed file in the app (`/logo Semtek.webp`), 48 px tall, then "Welcome to Samtek ERP".
- **The Platform Branding logo:** saved by the Super Admin as `/uploads/company-logo-….jpeg` on the platform settings, with the platform name.
  - **Where it's used:** today it only shows in the Super Admin's own top bar.
  - **Who can read it:** only through addresses that need a login. The login screen is before login, so it can't read it yet.
- **On dev it's a square picture with a round badge on white** (1254 × 1254). The current Samtek banner is a wide rectangle.

## What changes
1. **A small no-login read,** `GET /api/branding`, returning **only the platform logo's address and the platform name**. Nothing else; the logo file is already public under `/uploads`.
2. **The login screen** loads it and shows the uploaded logo. With none uploaded (or if it fails to load), it shows today's Samtek banner.
3. **The Super Admin says the shape (your point, 1 Dec):** Platform Branding gets **Rectangle / Circle** next to the logo upload.
   - **Pre-selected** from the picture's proportions (wide → Rectangle, about square → Circle), so usually nothing to change.
   - **A small preview** of the login screen shows the result before saving.
   - **Saved with the logo** (`company.logoShape`) and sent with it by `/api/branding`.

   **On the login screen:**
   - **Rectangle:** the whole logo, up to 260 × 72 px, nothing cut.
   - **Circle:** a round frame, 112 px across (the corners are cut; the Super Admin chose it and saw the preview).
   - **No shape saved yet** (a logo uploaded before this change): taken from the proportions as in the table below.

   *My first idea (superseded): read the shape from the picture alone:*

| The picture | Shown as |
|---|---|
| **Wide** (1.3 : 1 or wider), e.g. the Samtek banner | a rectangle, up to 260 px wide × 72 px tall, nothing cut |
| **About square** (between 0.77 : 1 and 1.3 : 1), e.g. a round badge | a 112 × 112 px square, the **whole** picture inside, nothing cut. A round logo still looks round: its corners are white or see-through and blend into the white card |
| **Tall** (narrower than 0.77 : 1) | up to 112 px tall, nothing cut |

**Nothing is ever cropped** (your question, 1 Dec). Only the frame size follows the shape.

4. **No flash:** the logo space keeps its size while the picture loads, so the form doesn't jump, and the old banner isn't shown first.

## Decisions for you (my recommendation first)
| # | Question | Recommendation |
|---|---|---|
| **A** | Where the login logo comes from | **The Platform Branding logo**, via the new no-login `GET /api/branding` (logo + name only). Today's banner when none is uploaded |
| **B** | How the shape is decided | **Your point (1 Dec): the Super Admin chooses Rectangle or Circle** on Platform Branding, pre-selected from the picture's proportions, with a login preview. A logo saved before this change has no choice yet, so its proportions decide |
| **C** | Cropping | **Rectangle: never cropped.** **Circle: a round frame** (the corners go), which the Super Admin chose with the preview in front of them |
| **D** | The heading "Welcome to Samtek ERP" | **Unchanged.** (Could become "Welcome to" + the platform name, but on dev the name is "Samtek Machinery 00") |
| **E** | The Super Admin's top bar (it shows the same logo) | **Not in this change.** Only the login screen, as asked |

**Decided 1 Dec (you):** A, D, E as recommended; B and C as revised (the Super Admin chooses Rectangle / Circle, with a preview).

**Next:** the plan (in plan mode), then the build, the changes doc and the test roadmap.
