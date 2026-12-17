# Feature 60, slice 4: happy customers → testimonials, and the library on the Marketing Dashboard (plan)

## Context
- **Where it comes from:** the client's deck, slide 17. The last of the library's 4 slices; slices 1–3 are built.
- **The problem today:**
  - Marketing can't see who is happy, though the ERP knows: installations rated by the customer, and complaints the customer closed as satisfied.
  - Nobody tracks asking them for a testimonial.
  - A testimonial isn't linked to its customer, and nothing records that the customer agreed to be shown.
  - The Marketing Dashboard doesn't show the library's own work.
- **Decided 15 Dec (the user): A–I as recommended** in `docs/client-features-2026-12/60-marketing-library-slice4-logic.md`.

## How it works
1. **Library → a "Happy customers" tab** (with All files / By product / Waiting for approval):
   - **Installations rated 4 or 5 stars:** customer, phone, email, machine, stars, comment, date.
   - **Complaints the customer closed as satisfied:** customer, phone, email, machine, comment, date. The automatic text "Customer was satisfied with the service." is shown as **"no words of their own"**.
   - **The last 90 days by default** (From / To can be changed), newest first, 20 a page; a status filter.
2. **Each customer's status:**
   - **To ask** (nothing done yet) → **Asked** (a note, who, when) → **Got it** or **Said no**. It can be set back.
   - **Got it** links a Testimonial: pick one from the library, or upload a new one (the usual upload, Testimonial preset; approval as any file, decision H).
   - **Linking needs the tick** "The customer agreed to be shown publicly" (decision E). The testimonial is marked as agreed and shows its customer.
3. **A Testimonial without the customer's agreement:**
   - isn't offered to Sales (slice 3's Material window);
   - can't be marked as posted.
4. **Marketing Dashboard:**
   - **Needs attention:**
     - Marketing Head: "N files waiting for your approval"; Company Admin: "N files waiting for you".
     - "N happy customers from the last 30 days not asked yet" (Head and Company Admin).
   - **My work:** "N of your files were sent back" and "N drafts not sent".
   - **Each line opens the Library tab** (the Company Admin's own Library page for them).

## Rules
- **Seeing the tab:** the Library View tick (the Company Admin too, as for the Library).
- **Changing a status or linking:** the Library Edit tick (Marketing only, as marking a file).
- **The customer's phone** is shown to whoever sees the tab (decision F).
- **Linking checks:** a testimonial of the same company, kind Testimonial.

## Files that will change
| File | Change |
|---|---|
| `server/models/MarketingHappyCustomer.js` (new) | One record per asked customer: `company, source ('installation' / 'complaint'), sourceId, status, note, by/at, asset`; unique `{company, source, sourceId}` |
| `server/models/MarketingAsset.js` | `consent` (the customer agreed) + `happyCustomer` (the record) |
| `server/models/DispatchOrder.js`, `models/ComplaintServiceModel.js` | Indexes `{company, feedback.collectedAt}` and `{companyId, closure.closedAt}` |
| `server/services/marketing/happyCustomers.js` (new) | `listHappy` (both sources by date, merged, paged, with status), `setStatus`, `linkTestimonial` |
| `server/routes/marketingLibrary.routes.js` | `GET /happy`, `POST /happy/:source/:id`, `POST /happy/:source/:id/link` |
| `server/services/marketing/material.js` | A Testimonial is offered only when agreed |
| `server/services/marketing/approval.js` | `addPost` refuses a Testimonial not agreed |
| `server/services/marketing/library.js` | `view()` adds `consent` and the customer's name |
| `server/services/marketing/dashboard.js` | The approval and happy-customer lines; sent back / drafts in My work; `can.library` |
| `client/src/components/marketing/HappyCustomers.jsx` (new) | The tab: list, filters, status, link window |
| `client/src/pages/marketing/Library.jsx` | The tab (`?tab=happy`); "Customer agreed · <name>" on testimonial cards |
| `client/src/pages/marketing/Dashboard.jsx` | The new lines' links; the My work counts |

**Reused:**
- `own`, `view`, `addressOf` (`services/marketing/library.js`)
- `APPROVED` (`services/marketing/approval.js`)
- `userHasPermission` (`middleware/permissions.js`)
- The Library page's upload window (preset to Testimonial), the existing attention-line pattern in `dashboard.js`

**Speed:**
- **Both sources:** read by the two new indexes within the period. At most page × 20 rows each are merged for a page.
- **Statuses:** read for the page's rows only. The "To ask" filter excludes the company's asked ids (bounded).
- **Dashboard counts:** by the existing `{company, status, waitingFor}` index and the new date indexes.

## Verification
- **New suite `f60-happy`** (made-up companies, removed after):
  - **The list:** installations at 3 stars and below left out; complaints not satisfied left out; the automatic text marked; the period; paging across both sources; another company's never.
  - **Statuses:** set, note, set back; the filter (To ask / Asked / Got it / Said no); View vs Edit ticks; another company refused.
  - **Linking:** without the tick refused; a non-Testimonial or another company's file refused; with the tick → Got it and the file marked agreed.
  - **Slice 3 and posts:** a Testimonial not agreed isn't in the Material window and can't be posted; agreed, it is offered and can be posted.
  - **Dashboard:** waiting for the Head / the Company Admin, happy customers not asked (30 days), sent back and drafts in My work, `can.library`.
- **Regression:** f60-library, f60-approval, f60-sales, f59-marketing-dashboard.
- **Checks:** syntax checks, a full production build of the frontend.
- **Browser test steps** added to the library's roadmap (slice 4).

## Docs and deploy
- The plan copied to `docs/client-features-2026-12/60-marketing-library-slice4-plan.md`, the changes doc, the README row, the daily report, memory.
- **At the deploy:** nothing to run (the new indexes are made by themselves at start).
