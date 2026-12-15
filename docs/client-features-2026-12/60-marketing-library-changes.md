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
