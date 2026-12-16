# Feature 60: the Marketing Library (changes)
Logic note and decisions: [60-marketing-library-logic.md](60-marketing-library-logic.md). Plans: [slice 1](60-marketing-library-plan.md), [slice 2](60-marketing-library-slice2-plan.md).

| Slice | What | State |
|---|---|---|
| **1** | The library, the markers | **BUILT 14 Dec** |
| **2** | Approval and Published | **BUILT 14 Dec** |
| 3 | Sales: material on the lead, sending, Sales Requests | Next |
| 4 | Happy customers → testimonials; waiting / sent back on the dashboard | |

## Slice 1 (14 Dec)
### What it does
- **One page, "Library",** for the Marketing Head and the Marketing Employee. It replaces Upload Content, the old empty Library and Categories; their addresses open it.
  - **All files:** 24 a page, by type, title, tag or product.
  - **By product:** a product's files, and what it uses now.
  - **Add files:** up to 10 at once, 50 MB each, or a YouTube / Google Drive link for a video or testimonial. Each file belongs to one or more products, or is General.
- **8 types:** Photo, Video, Brochure, Spec sheet, Ad design, Certificate, Company profile, Testimonial. Each takes only fitting files (a brochure is a PDF).
- **The markers:** "Main photo (quotation)", "Current brochure", "Current video". Marking changes the product at once: quotations, product lists and Sales' Marketing Content read it as before.
- **Nothing is replaced behind your back:** marking another file keeps the old one. A photo the product had before the library is brought in first.
- **Deleting a marked file** asks which file comes next, or none.

### Rules worth knowing
- **The marker isn't stored in the library.** It is the product's own photo / brochure / video field. If the Product Master changes it, the library shows "set from the Product Master" until a file is marked again.
- **Deleting really deletes:** links to that file already sent to customers stop working (the window says so). The file stays on the disk only while a product still uses it.
- **Known limit:** a photo brought in from the Product Master stays in the Product Master's folder. If it is marked again and then replaced in the Product Master, that form deletes the file, as it always has.
- **Ticks:** Library → View / Edit / Delete, Upload → Add. A Marketing Employee needs them switched on.

### Files
| What | Where |
|---|---|
| List, add, edit, delete, mark | `services/marketing/library.js` (new) |
| `/api/marketing/library…` | `routes/marketingLibrary.routes.js` (new), `index.js` |
| `kind`, `products`, `general`, `link`; indexes | `models/MarketingAsset.js` |
| The old upload and asset handlers removed | `controllers/marketingController.js`, `routes/marketingRoutes.js` |
| Links left out of the file matching | `controllers/marketingRequestController.js` |
| **Client:** the page | `pages/marketing/Library.jsx` (rewritten); `Upload.jsx`, `Categories.jsx` removed |
| **Client:** menu, addresses, context | `config/moduleRoutes.js`, `App.jsx`, `contexts/MarketingContext.jsx` |
| **Client:** a video link opens | `pages/sales/MarketingContent.jsx` |

**At the deploy:** nothing to run. The old `Upload.jsx` and `Categories.jsx` are deleted files: include the deletions in the commit.

### Tests
- **f60-library: 29 passed.** Adding and 11 refusals, the markers, the Product Master winning, editing, deleting with a choice, pages, who may, another company.
- **Regression:** f59-marketing-dashboard 30.
- The frontend's full production build works. Not browser-tested yet.

## Slice 2: approval (14 Dec)
### What it does
- **Draft → Waiting for approval → Approved,** or **Sent back** with a comment. A third tab, "Waiting for approval", holds everything not approved yet.
- **Who approves:** the Marketing Head. Brochure and Spec sheet then also wait for the Company Admin, who can change which types those are.
  - **The Marketing Head's own files** are approved at once, except the Company Admin's types.
  - **Without a Marketing Head,** the Company Admin approves everything.
  - **Nobody approves their own file** otherwise.
- **Sent back:** the person who added it sees the comment, changes the file and sends it again.
- **Until it is approved,** a file can't be marked on a product, isn't offered in Sales Requests, and opens only inside the app.
- **Mark as posted:** where, when, the web address. Several posts on one file.
- **Bells** to whoever decides next, and to the person who added the file.
- **The Company Admin** has "Marketing Library" in the menu and a "Marketing files" card on the dashboard. They see everything and approve; adding, editing, marking and deleting stay with Marketing.

### Rules worth knowing
- **Files not approved lie in `uploads/marketing-drafts/`,** which the server keeps closed, also for encoded addresses. The last approval moves them to `uploads/marketing/`.
- **An approved file turned into a brochure** (or another of the Company Admin's types) goes back to them, and is closed again.
- **A YouTube / Drive link can't be hidden** by us; the form says to keep the video "Unlisted" until it is approved.
- **Files from slice 1 without a status** count as approved.

### Files
| What | Where |
|---|---|
| The rules, the moves, the bells, posts | `services/marketing/approval.js` (new) |
| Status on every file; swap; the file itself | `services/marketing/library.js`, `routes/marketingLibrary.routes.js` |
| `status`, `waitingFor`, `approvals`, `sentBack`, `published` | `models/MarketingAsset.js` |
| The Company Admin's types | `models/AdminSettings.js` (`marketingApproval.adminKinds`) |
| The closed folder | `index.js`, `middleware/marketingUpload.js` |
| Only approved files for Sales | `controllers/marketingRequestController.js` |
| The Company Admin's queue | `services/companyDashboard/waiting.js` |
| **Client** | `pages/marketing/Library.jsx`, `CompanyAdminDashboard.tsx`, `App.jsx`, `config/moduleRoutes.js` |

**At the deploy:** nothing to run. The server must be able to write in `uploads/`.

### Tests
- **f60-approval: 40 passed.** Both approvals, two people at once, sent back and corrected, drafts, the closed folder (8 ways to write the address), no way round the Company Admin, posts, bells.
- **Regression:** f60-library 29, f59-marketing-dashboard 30, cadash1 19 (its list of queues has one more now), cadash2 23.
- The frontend's full production build works. Not browser-tested yet.

## Slice 3: Sales sends the material (15 Dec)
Logic note: [60-marketing-library-slice3-logic.md](60-marketing-library-slice3-logic.md) (decisions A–J as recommended, the user). Plan: [60-marketing-library-slice3-plan.md](60-marketing-library-slice3-plan.md).

### What it does
- **"Material" on the lead card** (beside Lead History) opens a window for that lead:
  - **The product** is suggested from the lead's product words (up to 5); any other can be searched. Nothing is saved on the lead.
  - **The files, in order:** "Sent by Marketing for this lead"; the product's current brochure, main photo, current video; its other approved files; the company's files (certificates, company profile).
  - **A photo / brochure / video kept in the Product Master** and not in the library is offered too ("From the Product Master").
  - **Never offered:** an Ad design, a file not approved yet, another product's or company's file.
- **Send:** tick files (at most 20), WhatsApp or Email. The buyer's name, mobile and email come from the lead (never a placeholder) and can be changed.
  - **WhatsApp:** the company's WhatsApp sends it by itself when it can. Otherwise WhatsApp opens with the text ready.
  - **Email:** sent from the Sales mailbox, as links. Without a Sales mailbox, the email app opens.
- **Recorded:**
  - **The lead's history:** "Material sent by Email: …", or "WhatsApp opened to send: …" / "Email app opened to send: …".
  - **Each library file:** sent count + last date; the Library card shows "Sent to buyers N times · last …"; deleting a sent file warns that sent links stop working.
  - **A "Share" record per file:** the existing Marketing Reports page counts these (it was always empty before).
- **Marketing Content page:** the same window without a lead.
- **"Ask Marketing"** in the window: the product and a note, linked to the lead. The Marketing Head gets a bell.
  - **Marketing's match:** by the product picked, else by its name; YouTube links included; categories dropped.
  - **When Marketing answers:** the salesperson's bell, a line on the lead, and the files at the top of the lead's window.
- **Sales Requests pages:**
  - **Sales side:** the two buttons ("Mail" said "coming soon"; WhatsApp sent without a record) became one, "Send to the buyer", which opens the lead's window.
  - **Both sides:** no categories; links open.

### Rules worth knowing
- **The lead window's addresses** (`/api/leads/:id/material…`) pass `ownLeadParam` (a salesperson only their own or observed leads, a Cruncher every lead) and the Leads page's View.
- **Marketing Content's addresses** (`/api/sales/material…`) need the permission of that page's product search (`sales.orders` View).
- **Every send is checked again on the server:** own company, approved, not an Ad design, the chosen product's / a company file / an answer to this lead's request.
- **Fixed on the way:** `POST /api/marketing/requests` had no permission check and let anybody ask on any lead of the company. Now it needs the Leads page and the same lead rule.
- **Full addresses:** the page sends its server origin (the one it shows pictures from). The server takes only an http(s) origin.

### Files
| What | Where |
|---|---|
| The window's content, send, records, Ask Marketing | `services/marketing/material.js` (new) |
| Its addresses | `controllers/materialController.js` (new), `routes/leadRoutes.js`, `routes/salesRoutes.js` |
| The email | `services/emailService.js` (`sendMaterialEmail`) |
| `lastSharedAt`; the request's `productId` + index; the share record's `lead` | `models/MarketingAsset.js`, `models/MarketingRequest.js`, `models/MarketingShareLog.js` |
| Create: the lead rule; matching by product / name, links | `controllers/marketingRequestController.js`, `routes/marketingRoutes.js` |
| Sent count on the files | `services/marketing/library.js` (`view`) |
| **Client:** the window | `components/marketing/MaterialWindow.jsx` (new), `lib/mediaUrl.js` (new) |
| **Client:** the button, the page, the counts, the requests | `pages/sales/Leads.jsx`, `pages/sales/MarketingContent.jsx` (rebuilt), `pages/marketing/Library.jsx`, `pages/sales/MarketingRequests.jsx`, `pages/marketing/SalesRequests.jsx` |

**Backups before the change:** the scratchpad's `pre65/` (server) and `pre66/` (client) folders.

### Tests
- **f60-sales: 49 passed** (made-up companies, emails on .invalid only; removed after).
  - **The window:** the suggestion; the order; marked and Product Master files; nothing waiting, draft, Ad design or of another product / company; placeholders not offered.
  - **Who:** a colleague's lead refused; a Cruncher, the Sales Head and the Company Admin allowed.
  - **Send:** email (the email app without a mailbox) and WhatsApp (opens without WhatsApp set up), with full addresses and links as they are; the history line in the ticked order; the counts and Share records; 11 refusals.
  - **Ask Marketing:** the request, the Head's bell, the history line; the older address refuses a colleague's lead and a login without the Leads page; Marketing's match by product (links included) and by name; the answer's bell, history line, and the files in the lead's window, also sendable.
  - **Marketing Content:** the same files, its permission, a Share record without a lead.
  - **The Library:** the sent count.
- **Regression:** f60-library 29, f60-approval 40, f51-repeat 35, f47-leads 58, sec-sales-fixes 55, f53-audit 20. Full production build of the frontend: OK.
- **At the deploy:** nothing to run. Email needs the Sales mailbox on production; without it the email app opens.

## Slice 4: happy customers → testimonials; the library on the Marketing Dashboard (15 Dec)
Logic note: [60-marketing-library-slice4-logic.md](60-marketing-library-slice4-logic.md) (decisions A–I as recommended, the user). Plan: [60-marketing-library-slice4-plan.md](60-marketing-library-slice4-plan.md). **With this, the library's 4 slices are built.**

### What it does
- **Library → "Happy customers"**, read live from:
  - **Installations rated 4 or 5 stars** (the dispatch feedback): customer, phone, email, machine, stars, comment, date, order number.
  - **Complaints the customer closed as satisfied:** the same. When the customer typed nothing, the automatic text shows as **"No words of their own"**.
  - **The last 90 days by default;** From / To can be changed; a status filter; newest first, 20 a page.
- **Statuses:** To ask (nothing yet) → **Asked** / **Said no** (with a note, who, when), or **Got it**.
  - **Got it:** link a Testimonial (pick one, or upload a new one: it goes through approval). It needs the tick **"The customer agreed to be shown publicly"**.
  - **Undo** returns to To ask. Moving away from Got it unlinks the testimonial; its agreement stays.
- **A Testimonial without the agreement:**
  - isn't offered to Sales (Material window), and can't be sent;
  - can't be marked as posted;
  - its Library card says "Customer agreement not recorded", or "Customer agreed · name".
- **Marketing Dashboard:**
  - **Needs attention:** the Marketing Head sees "N marketing files waiting for your approval"; the Company Admin "… waiting for you (Company Admin)".
  - **Also in Needs attention:** "N happy customers from the last 30 days not asked for a testimonial yet" (Head and Company Admin). Each line opens its Library tab (the Company Admin's own Library page for them).
  - **My work:** "N of your files were sent back · N drafts not sent for approval".

### Rules worth knowing
- **Seeing the tab:** the Library View tick (and the Company Admin).
- **Changing a status or linking:** the Library Edit tick.
- **A testimonial belongs to one customer.** Another company's file, or a file that isn't a Testimonial, can't be linked.
- **A happy customer must still be one:** a 3-star installation, or another company's, is "not found".

### Files
| What | Where |
|---|---|
| What Marketing did per customer | `models/MarketingHappyCustomer.js` (new) |
| `consent`, `happyCustomer`, `customerName` on a file | `models/MarketingAsset.js` |
| Date indexes | `models/DispatchOrder.js` `{company, feedback.collectedAt}`, `models/ComplaintServiceModel.js` `{companyId, closure.closedAt}` |
| The list, statuses, linking, the dashboard count | `services/marketing/happyCustomers.js` (new) |
| `GET /happy`, `POST /happy/:source/:id`, `POST /happy/:source/:id/link` | `routes/marketingLibrary.routes.js` |
| Only agreed testimonials to Sales; posting needs it; the card | `services/marketing/material.js`, `services/marketing/approval.js`, `services/marketing/library.js` |
| The dashboard's lines, My work, `can.library` | `services/marketing/dashboard.js` |
| **Client:** the tab, the link and note windows | `components/marketing/HappyCustomers.jsx` (new), `pages/marketing/Library.jsx` |
| **Client:** the lines' links, My work | `pages/marketing/Dashboard.jsx` |

**Backups before the change:** the scratchpad's `pre67/` (server) and `pre68/` (client) folders.

### Tests
- **f60-happy: 35 passed** (made-up companies, removed after).
  - **The list:** 4–5 stars and satisfied only; the automatic text; the period; newest first across both sources; paging; From after To refused; the Company Admin yes, no Library tick no, another company only its own.
  - **Statuses:** Asked with its note and name, the filters, Said no, set back, "Got it" only by linking, View without Edit refused, a 3-star / other company / unknown source not found.
  - **Linking:** without the agreement, a photo, another company's file refused; Got it, the note kept, the file agreed with its customer; one testimonial for one customer; the row and the Library card.
  - **The agreement:** Sales offered only the agreed one and can't send the other; posting the other refused, the agreed one allowed; set back → unlinked, the agreement kept.
  - **Dashboard:** the Head's and the Company Admin's waiting lines, the happy line (30 days), My work's sent back and drafts, `can.library`.
- **Regression:** f60-library 29, f60-approval 40, f60-sales 49, f59-marketing-dashboard 30. Full production build of the frontend: OK.
- **At the deploy:** nothing to run (the two indexes are made at start).
