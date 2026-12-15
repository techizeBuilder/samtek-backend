# Feature 60, slice 1: the Marketing Library (plan)

## Context
- **Where it comes from:** the client's deck, slides 5 and 12. Batch C, the first of 4 slices.
- **The problems today:** a product holds one photo, one video and one brochure; a new upload deletes the old file; there is no place for certificates, company profile or ad designs; the Library page is always empty.
- **Logic note:** `server/docs/client-features-2026-12/60-marketing-library-logic.md`. **Decided 14 Dec:** no versions; the "Main photo (quotation)" marker; no backup work; the rest as recommended.
- **This slice:** the library and the markers. Approval is slice 2, Sales' side slice 3, testimonials from happy customers slice 4. Until slice 2, a file can be used as soon as it is uploaded, as today.

## What the user gets
- **One page, "Library"** (replaces Upload Content, the empty Library and Categories in the Marketing menu):
  - **All files,** 24 a page, filtered by type, product or text.
  - **By product:** search a product and see its files, with "Main photo (quotation)", "Current brochure" and "Current video" marked.
  - **Add files:** several at once, or a YouTube / Google Drive link for a video; type, product(s) or "General", tags.
- **Marking** a file moves the badge and changes the product at once: quotations, product lists and Sales' page all read it, as today.
- **Nothing is replaced behind your back:** marking another photo keeps the old one in the library.
- **Deleting a marked file** asks which file comes next, or none.
- **A photo set in the Product Master** shows on the product as "Set from the Product Master".

## Files that will change
| File | Change |
|---|---|
| `server/services/marketing/library.js` (new) | List, add, edit, delete, mark |
| `server/routes/marketingLibrary.routes.js` (new), `server/index.js` | `/api/marketing/library…`, by the existing Library / Upload ticks |
| `server/models/MarketingAsset.js` | New fields: kind, products, general, link; `fileUrl` empty for a link |
| `server/controllers/marketingController.js`, `server/routes/marketingRoutes.js` | The old upload that deletes files, and the unused asset addresses, go |
| `client/src/pages/marketing/Library.jsx` | Rewritten |
| `client/src/pages/marketing/{Upload,Categories}.jsx` | Removed; their addresses open the Library |
| `client/src/contexts/MarketingContext.jsx`, `App.jsx`, `config/moduleRoutes.js` | Follow |
| `client/src/pages/sales/MarketingContent.jsx` | A video that is a link opens instead of "downloading" |

## Backend rules
- **Types and what they accept:** Photo (image); Video (file or link); Brochure (PDF); Spec sheet (PDF, Word); Ad design (image, video, PDF); Certificate (PDF, image); Company profile (PDF, Word); Testimonial (video, image, PDF, link). 50 MB a file, 10 files at once. The saved name uses the existing `safeExt` rule.
- **The marker isn't stored twice.** A file is the main photo when the product's own `image` points at it (the same for `brochureUrl`, `videoUrl`). So the Product Master and the library can't disagree.
- **Marking** writes that field on the product. If the old photo / brochure / video isn't in the library yet, it is added first, so it isn't lost. That also brings today's files in as they are needed: **no script, nothing to do at the deploy.**
- **Deleting a file** that is marked needs the next one or "none". The file on disk goes only when no product uses it.
- **Own company only:** files, and the products they are tied to. Only http(s) links of YouTube and Google Drive.
- **Ticks:** Library → View to see, Upload → Add to add, Library → Edit to edit and mark, Library → Delete to delete. Every upload, edit, mark and delete goes to the existing Audit Logs.
- **Kept as they are:** Sales Requests and its categories, Event Flyer, the share log.
- **Speed:** pages in the database, indexed by company + type and company + product.

## Verification
- **New suite `f60-library`** (test kit, a made-up company, its files and records removed after):
  - add several files, a link, General; a wrong type for a kind, a web page, a link to another site → refused
  - mark a photo → the product's `image` changes; mark another → the first stays; a brochure and a video the same
  - a photo from the Product Master: shown as such; marking another brings it into the library
  - delete a marked file: refused without a choice, works with "next" and "none"; the file on disk goes only when unused
  - list, filters, pages; by product
  - ticks: view only, no library, a salesperson; another company's file and product → refused
- **Regression:** `f59-marketing-dashboard` (same controller and context).
- **Checks:** syntax check, a full production build of the frontend (routes and menus change).
- **Your dev server** restarts when I save the backend files. Browser test steps for you.

## Docs
- `60-marketing-library-{plan,changes,test-roadmap}.md` (one set for all slices), the README row, the daily report, memory.
