# Security check row 16: Marketing (15 December 2026)

*The full way, as rows 6–13. **Findings first; nothing is fixed until the user says.***

## What was checked
- **The menus** (client `config/moduleRoutes.js`): the Marketing Head's and the Marketing Employee's.
  - Dashboard, Task Management / My Task (KRA, covered by its own suites), Library, Event Flyer, Sales Requests, Marketing Expenses, Reports, Sales Funnel, Campaigns, Agencies, Audit Logs, Notifications, Import leads.
- **Their server files:**
  - `routes/marketingRoutes.js` (25 addresses)
  - `marketingLibrary.routes.js` (19)
  - `agencies.routes.js` (18)
  - `campaign.routes.js` (14)
  - `salesFunnel.routes.js` (9)
  - `leadImport.routes.js` (6)
- **91 addresses.** 3 were not called because they send email: library send / send back, agency bill send.
- **Part A** (probe `sec-mkt-probe`): every address against 12 callers on a made-up company.
  - The callers: no login; the Marketing Head (every tick); a Marketing Employee (its default ticks); view-only, view+add-only and view+edit-only Marketing Employees; a **Marketing Employee with no ticks**; a Sales Employee; the Sales Head; Production; HR; the Company Admin.
  - Writes sent `{}` and ids that don't exist.
- **Part B** (probe `sec-mkt-partB`): real records across two companies and two people.
  - **Another company's** category, sales request, expense, event flyer, library file, agency, campaign (with a waiting budget) and lead import: 24 tries by id as the Marketing Head and the Company Admin, plus 8 lists.
  - **Person against person:** expenses, event flyers, a Sales Employee's own requests.
  - **Event Flyer** without the tick.
  - **`createLead`**, which takes the request body (noted before the check, from the deck review).
- **Afterwards:** every record the runs made was in the made-up companies, and all were removed. The event flyer images the tries saved were removed through the app. No email was sent.

## What held
- **No login:** 401 on all 88 addresses called.
- **Other departments** (Sales, Production, HR) are refused everywhere except the items below.
- **The ticks:**
  - View-only can't add, edit or delete; view+add can't edit or delete; view+edit can't add or delete.
  - A Marketing Employee with no ticks is refused (except Event Flyer, below, and the dashboard).
- **By decision, and as built:**
  - The Company Admin decides budgets and agency bills; the Marketing Head can't.
  - The Sales Head sees the Sales Funnel (their tick) and imports leads (feature 65).
  - The Company Admin sees the Library, Agencies, Campaigns and the Funnel.
- **Another company:**
  - All 24 tries by id → 404 (403 where the role is refused first), and all 7 records were unchanged afterwards.
  - None of the 8 lists shows the other company's record.
- **Person against person:**
  - Employee B can't change or delete A's expense or event flyer (403, unchanged).
  - A Sales Employee can't change A's flyer.
  - "My requests" shows only one's own.
- **Budget withdraw** answers 404 to everyone for a made-up id, but it loads the campaign within the company first, then lets only the asker, a Campaigns editor or the Company Admin withdraw. It holds.

## Findings (all fixed the same day, see below)
| # | How serious | What |
|---|---|---|
| V2 | **High** | **A Sales Employee adding a lead can set fields the form never sends.** `createLead` copies the whole request body into the new lead (only the company, the lead number, the history, the campaign and the labels are taken out). Tried as a Sales Employee, `POST /api/leads`: **kept** — `paymentCheckStatus: 'Paid'` and `sentToAccount: true` (the lead looks paid without Accounts' check), `status` / `result` **Won**, `dealValue` 9,99,999, `quotationFinalAmount`, `closureDate`, `firstContactAt` (fakes the response time the slow-response bells and discipline figures read), a made-up `repeatOf`, **`assignedTo` and `observer` set to a person of another company**, and the import marks `leadImport` (another company's import), `importBatch`, `legacyLeadId`, `assignRun`, plus `indiamartQueryId`, `enquiryType` and `deliveryEstimate`. Not kept: the company, the lead number, `mobileKey`, the campaign, the first label. By the code, not tried: a planted `indiamartQueryId` would make a real IndiaMART enquiry with that id be skipped as a duplicate; the old-import undo scripts remove leads by `importBatch` / `assignRun`. |
| V1 | Medium | **Event Flyer has no permission check.** Every signed-in person of the company (a Sales Employee, Production, HR, the Company Admin, a Marketing Employee with no ticks) can list the event flyers and **add** one: tried, each saved a flyer and its image on the server (up to 15 MB a file). Changing or deleting is limited to one's own flyer (the Marketing Head: any), within the company, which held. The route's comment says it was "left ungated pending a product decision", but the `eventFlyer` tick has since been added to the tick list and the menu uses it. |
| V3 | Low | **Lead import reads the file before checking the role** (`/api/lead-imports/check` and `/`, feature 65, built today): a Sales Employee sending a file gets 403 only after the upload (up to 5 MB, in memory, nothing kept). Without a file, everyone gets 400 "Choose the file" instead of 403. |

## Notes (not findings)
- **The Marketing dashboard** opens for a Marketing Employee with no ticks (by role: it is their "My work"). Intended, as built in feature 59.
- **`GET /api/campaigns/options`** (the platform / objective lists for the form) opens for anyone signed in. It holds no company data.
- **Event flyer and approved library files** are served from `/uploads/marketing/…` without a login, by design (material to share). Drafts stay closed (feature 60).

## Fixed (15 Dec, the user: "yes, fix V1, V2 and V3 as proposed")
| # | Fix |
|---|---|
| V2 | `createLead` keeps only the Add Lead form's fields (`pickCreate`). It uses the edit's list (`LEAD_EDITABLE`) **without** the outcome / money / second-owner fields the form never sends (status, stage, closure date, deal value, observer, assign reason, qualification, quotation items / charges, lead date), plus the enquiry date (saved as the lead date). **The owner** must be an active person of the same company who is either in the form's owner list roles (Sales, Sales Employee, Sales Head, Manager, HR-Admin, as `/api/leads/users` offers them) or has the Leads page; otherwise 400 "Pick the owner from the list." No owner sent = the person adding it, as before. |
| V1 | The `eventFlyer` tick on each address: view (list, types), add, edit, delete, checked **before** the image is saved. `EVENT_FLYER_GRANTS` gives it once at start (stamp `eventFlyerGrantedAt`) to Marketing Heads and Employees who have no Event Flyer tick: all four, as the defaults (a tick someone turned off stays off). On dev it stamped 2 people. The own-flyer rule is unchanged. |
| V3 | The role is checked for every `/api/lead-imports` address before anything else (403), so a file is never read for someone who may not import. |

**Files:** `controllers/leadController.js`, `routes/marketingRoutes.js`, `services/hrPermissionBackfill.js`, `services/startupUpdates.js`, `routes/leadImport.routes.js`. Copies before: the scratchpad's `pre79/`.

**Tests:** suite `sec-mkt-fixes` **32 passed**:
- **V2:** the Add Lead form's fields all kept, with the enquiry date as the lead date. The 22 fields the form never sends are not kept. Another company's / an inactive / a Production / a made-up owner → 400, with nothing saved. HR-Admin as the owner → saved. No owner → the person adding it.
- **V1:** Sales / Production / HR / a no-tick Marketing Employee can't list or add (no image saved). View-only lists but can't add, change or delete. With the tick → adds. The grant: missing → given; turned off → stays off; Sales → nothing; once only.
- **V3:** a Sales Employee → 403 with or without a file; the Sales Head unchanged.

Both probes were re-run: Part A shows the Event Flyer and lead-import rows refused for everyone without the tick / role. In Part B, every try holds; its lead with another company's owner is now refused (400).

**Regression:** f47-leads 58, f47-campaigns 62, f55-first-label 36, f65-lead-import 57, sec-sales-fixes 55, f51-repeat 35, f52-sourcelock 22, f49-autoassign 35.

**Deploy:** backend only. The Event Flyer grant runs once at start. No data change needed. **Not covered by the fix:** leads already made with such fields stay as they are. A one-time read could list leads whose `paymentCheckStatus` is set without an Accounts history line, if wanted.
