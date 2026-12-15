# Feature 49: auto-assign new leads (changes)
10 Dec 2026. Logic note and decisions A–L: [49-auto-assign-leads-logic.md](49-auto-assign-leads-logic.md). Plan: [49-auto-assign-leads-plan.md](49-auto-assign-leads-plan.md).

## What it does
The Sales Head (or the Company Admin) picks how new leads are handed out: **Off / Equally / By source / By product**. Every row sends its leads to **a team, in turn**, or to **the crunchers, in turn**. "Everyone else" takes what no row takes.

- **Which leads:** every new lead that arrives **without an owner**, whichever way it came: IndiaMART (pull, Sync button, push), Website, Google Ads, Facebook, IVR. A lead added by hand keeps the person who added it. Imports and leads already waiting are not touched.
- **By source** follows **how the lead arrived**, not the source text. Website leads carry the landing-page name as their source, and still go to the Website row.
- **By product** = the **product group** read from the buyer's text (the Sales Funnel's groups in Lead Settings). "Buyer call" / "General enquiry" → Everyone else.
- **In turn:** each row remembers who got its last lead, and the next free person after them gets the next one. Inactive people and anyone on **approved leave today** are skipped; their turn comes back when they return.
- **Nobody free** in the row → Everyone else. Nobody there either → the lead stays unassigned and the Sales Head gets a bell "LD-… could not be auto-assigned".
- **Same customer:** a repeat enquiry (same mobile in any form, an open lead of the last 60 days) → the person who has the earlier lead, outside the turn.
- **Bells and history:**
  - the salesperson gets the usual "New Lead Assigned" bell
  - the lead's history says "Auto-assigned (by source: IndiaMART)" / "(equally, crunchers)" / "(same customer as LD-…)"
  - the first-contact clock starts as for any assignment
- **The old per-source "people" lists** (from before the Integrations page was rebuilt; random pick, all empty on production) are ignored while auto-assign is on, and work as before while it's off.
- **Changes are recorded:** who, when, from → to (last 50).

## Where
| What | Where |
|---|---|
| The setting | `models/AdminSettings.js` → `leadAutoAssign` (mode, rows, turns, history) |
| The rules | `services/leads/autoAssign.js` (new): `autoAssign`, `nextInTurn`, `doorOf`, `rowKeyOf`, `crunchersOf`, the bells |
| One place for every door | `models/Lead.js` save hook: a new lead with no owner → `autoAssign` (a failure never stops the save); after the save, the bells |
| How the lead arrived | `controllers/leadController.js`: `fanOutLeadToCompanies` takes `door` (website, IndiaMART push, background sync, Google Ads, Facebook, IVR); the IndiaMART Sync button and the IVR Sync button set it too. With auto-assign on, the old random pick and the IVR "person pressing Sync" fallback are skipped |
| The API | `GET` / `PUT /api/leads/auto-assign` (Sales Head, Company Admin, Super Admin; others 403; a user without a company 400). Teams only take the company's own Sales Employees |
| The screen | `client/src/components/leads/AutoAssignSettings.jsx` (new) |
| Where it's shown | **Sales Head:** (1) the Lead Settings window (Manage → Lead Settings → **Auto-assign**, saved at once, no approval request; `components/sales/LeadSettingsRequestPanel.jsx`, added 10 Dec after the user looked for it there), (2) Leads page, button "Auto-assign: …" above Team follow-ups. **Company Admin:** Lead & Quotation Settings page, card under the follow-up rules |
| Integrations note | `components/settings/IntegrationsSettings.jsx`: the IndiaMART note mentions auto-assign |

- The screen has an "How auto-assign works" explanation with the English / Hinglish switch.
- Crunchers can't be ticked into a team; a row is either a team or the crunchers. "Crunchers" is greyed out while nobody has the Cruncher designation.

## Tests
- **Suite `f49-autoassign` 35/35** (kit), on a made-up company. It covers:
  - **the pieces:** the turn with skips, the door, the product row, the mobile tail
  - **the setting:** a Sales Employee gets 403; crunchers flagged by designation (id or text); another company's employee refused; an unknown row / mode refused
  - **Off:** nothing happens
  - **Equally:** 6 leads → A, B, C, A, B, C; the history / assignment lines; 6 "New Lead Assigned" bells
  - **By source** (the logic note's example): Divya on leave skipped, back after; Google Ads → Everyone else (crunchers); the website lead with a landing-page source → Website row
  - **The website webhook over HTTP:** → the Website row, and the old random list ignored
  - **Crunchers** 1, 2, 1; a repeat enquiry (+91 form) → the earlier owner, outside the turn
  - **By product:** haldi → Masala, atta chakki → Flour mill, buyer call → Everyone else
  - **Nobody free** → unassigned + one bell to the head
  - **Never auto-assigned:** a lead with an owner; `insertMany`
  - **Two leads at once** → two people
  - **Off again** → the old random list works; the change history kept
  - cleanup 0
- **Regression:** `f47-leads` 55, `f47-campaigns` 62, `f47-funnel` 72, `f48-assign` 37. `phpimport` 31/32: its test lead's follow-up date is 10 Dec, so "Upcoming" fails today; not this change.
- Client files compile (esbuild check).
- **Code backups:** `D:\cs\db-backups\f49-autoassign-2026-12-10\` (server: Lead.js, AdminSettings.js, leadController.js, leadRoutes.js; client: Leads.jsx, LeadSettingRequests.jsx, LeadSettingsRequestPanel.jsx; the last one was rebuilt from the edited file by reversing the feature 49 lines).

## Production
Nothing changes until someone sets a mode (default Off). After the deploy, the client's Sales Head sets it on the Leads page.
- Production has **no Cruncher** yet: to use "Crunchers", give a Sales Employee the Cruncher designation first.
- Anjali's email typo (gamil.com) doesn't matter here: the bells are in-app.

## Bug fixed, 14 Dec (the user’s word)
- **Leads that arrive with no number** (saved as `0000000000`) were all taken as "the same customer" while auto-assign was on, so they went to one person. Now they take their turn like any other lead. `services/leads/autoAssign.js`, step 2.
- New suite `f49-doors` 10 (the real website, IndiaMART and Google webhooks); `f49-autoassign` 35.

## The cruncher’s work, 14 Dec (browser test)
- **Login and `/auth/me` send the designation’s name** (`auth-routes.js`), so the Leads page shows a Cruncher the "Assigned to" list and the "Unassigned Leads" tab. They need Leads → View and Edit.
- **Passing on their own lead needs no reason** (`updateLead` → `ctx.passesOn`, and the page). Moving somebody else’s lead still does.

## People without the Leads page, 14 Dec (browser test, the user)
- **Auto-assign skips anyone without Sales → Leads → View,** like someone on leave: in every row, for crunchers, and for "same customer". Their turn comes back when they get the page.
- **The setting shows them grey, "(no Leads page)",** and they can’t be ticked.
