# Feature 60, slice 2: approval before anything goes out (plan)

## Context
- **Where it comes from:** the client's deck, slide 12: nothing goes public without review. Second of the library's 4 slices; slice 1 is built.
- **The problem today:** a file can be used on quotations and sent to customers the moment it is uploaded, and anybody with its link can open it.
- **Decided 14 Dec** (logic note `60-marketing-library-logic.md`, E, F, G): the Marketing Head approves; Brochure and Spec sheet also the Company Admin (a setting); the Marketing Head's own files are approved at once, except those types; drafts are private.

## How it works
1. **Adding a file:** "Send for approval" is ticked. Unticked, it stays a **Draft** for later.
2. **Waiting for approval:** the Marketing Heads get a bell. They **Approve**, or **Send back** with a comment (required).
3. **Brochure and Spec sheet:** after the Marketing Head, the file waits for the **Company Admin**, who approves or sends back in the same way. They are told by a bell and by a new card in "Waiting for your approval" on their dashboard.
4. **Sent back:** the person who added it gets a bell with the comment, puts the corrected file in its place, and sends it again. This is the only time a file is swapped, and it was never out.
5. **The Marketing Head's own files** are approved at once; a Brochure or Spec sheet goes straight to the Company Admin.
6. **A company without a Marketing Head:** the Company Admin approves everything.
7. **Until it is approved,** a file can't be marked, can't be picked as the next file on a delete, isn't offered in Sales Requests, and its address doesn't open without being signed in.
8. **Published:** on an approved file, "Mark as posted": where (Facebook, Instagram, YouTube, LinkedIn, Website, Other), the date, the web address. Several posts can be kept.

**Files already in the library count as approved,** also those brought in from a product.

## Rules that keep it safe
- **Nobody approves their own file,** except the Marketing Head's shortcut above.
- **An approved file can't be changed into a Brochure or Spec sheet** to get past the Company Admin: the type change sends it to them again, and it is refused while a product uses the file.
- **A YouTube / Drive link** can't be made private by us; the screen says so when a link is added.

## Files that will change
| File | Change |
|---|---|
| `server/models/MarketingAsset.js` | `status`, `waitingFor`, `approvals`, `sentBack`, `published`; one index |
| `server/models/AdminSettings.js` | Which types also need the Company Admin |
| `server/services/marketing/approval.js` (new) | Send, approve, send back, replace the file, post; the bells |
| `server/services/marketing/library.js`, `server/routes/marketingLibrary.routes.js` | Status on every file; drafts kept apart; the new addresses; the Company Admin may see and approve |
| `server/index.js` | `/uploads/marketing-drafts` is closed, as `/uploads/conduct-notes` already is |
| `server/controllers/marketingRequestController.js` | Only approved files |
| `server/services/companyDashboard/waiting.js` | The queue "Marketing files" |
| `client/src/pages/marketing/Library.jsx` | Status badges, a "Waiting for approval" tab with Approve / Send back, the correction, posts |
| `client/src/pages/hrms/CompanyAdmin/CompanyAdminDashboard.tsx`, `App.jsx`, `config/moduleRoutes.js` | The card, and "Marketing Library" in the Company Admin's menu |

- **Private drafts:** saved in `uploads/marketing-drafts/`, opened only through the library's own address after the same checks; moved to `uploads/marketing/` at the last approval. They stay inside `uploads`, so the file backup includes them.
- **The Company Admin's library page** is the same page: they see everything, approve and send back, and pick the types that need them. Adding, editing, marking and deleting stay with Marketing.
- **Speed:** waiting files are read by an index; pages as in slice 1.

## Verification
- **New suite `f60-approval`** (test kit, a made-up company, removed after):
  - an employee's photo: waiting → the Head approves → public; a brochure: Head, then Company Admin
  - the Head's own photo at once, own brochure to the Company Admin; no Head → the Company Admin
  - sent back needs a comment; correct and send again; a draft
  - nobody approves their own; an employee, a salesperson, another company → refused
  - a draft's address: closed to the world and to others; open to those who may see it; after approval the file has moved
  - marking, deleting with "next", Sales Requests: approved files only; the type change
  - the bells, the Company Admin's queue, the setting, posts
- **Regression:** `f60-library` (its uploads are by a Marketing Head: only the brochure steps change), `f59-marketing-dashboard`, `cadash1`, `cadash2`.
- **Checks:** syntax check, a full production build of the frontend.
- Browser test steps for you, added to the library's roadmap.

## Docs and deploy
- The library's changes and roadmap docs, the README row, the daily report, memory.
- **At the deploy:** nothing to run.
