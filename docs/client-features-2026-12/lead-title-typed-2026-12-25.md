# Typed lead titles for now (Add Lead / Edit Lead Title), 25 Dec 2026
The client's request: R&D's product data isn't ready yet, but Sales is working leads. Since feature 68, a lead's title (product required) can only be **picked** from real products / plants. So, for now, a salesperson can also **type** it. When R&D's data is set up, it goes back to picking only. **It is switched, not removed.**

## What changed, in plain words
- In **Add Lead** (Product / Service Required) and **Edit Lead Title**:
  - type in the search box;
  - press **Enter**, or click the first row "**Use "…" as typed text**";
  - the text becomes a chip with a small **typed** tag.
- Real products and plants can still be picked, and typed and picked parts can sit together on one lead.
- A typed part is saved as **text only**, with no product link, the same as an old lead's text.
  - Commas become spaces, because the title is the chips joined with ", ".
  - The same text twice is added once.
- **Nothing else changes.** The server already accepted any title text and checks only the real-product picks.
- **Feature 80** treats a typed-only lead as "No product picked" (its Sales Funnel row and its reminder at Product Qualified), because nothing links it to a product.

## Going back to picking only (one word)
- `client/src/config/leadRules.js` → `export const LEAD_TITLE_FREE_TEXT = false;` (client only), then push and deploy.
- Titles typed in the meantime **stay as they are**. They show as text chips, and a salesperson can replace them with the real products later in Edit Lead Title.

## Files
- **Client:** `config/leadRules.js` (new); `pages/sales/Leads.jsx` (ProductPlantPicker: the typed row, Enter, the "typed" tag).
- **Backup:** scratchpad `Leads.jsx.bakTitle`.

## Tests
- **typed-title: 3 passed.** These are server saves exactly as the page sends them:
  - Add Lead with a typed title only;
  - Edit Lead Title with a real product and a typed part (title has both, one pick);
  - Edit back to typed only (the pick removed).
- **Browser:** for the user.
