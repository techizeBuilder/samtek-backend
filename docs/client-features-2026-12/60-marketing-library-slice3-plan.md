# Feature 60, slice 3: Sales sends the library's material (plan)

## Context
- **Where it comes from:** the client's deck, slides 5 and 17. Third of the library's 4 slices; slices 1 (library) and 2 (approval) are built and pushed (branch rahul).
- **The problem today:**
  - Sales' Marketing Content page sends only a product's one photo, video and brochure. Nothing else in the library reaches Sales.
  - The lead card has no material at all.
  - Nothing is recorded when something is sent.
  - Sales Requests can't be used: no button creates one; its category fallback died with slice 1; it never offers YouTube links.
- **Decided 15 Dec (the user): A–J as recommended** in `docs/client-features-2026-12/60-marketing-library-slice3-logic.md`.

## How it works
1. **Lead card → "Material"** (a button beside Lead History) opens a window for that lead:
   - **Product:** suggested from the lead's product words (up to 5 matching products); any other can be searched. Nothing is saved on the lead.
   - **Files, in this order:**
     - "Sent by Marketing for this lead" (answered requests)
     - The product's current brochure, main photo and current video
     - Its other approved files
     - The company's General files
   - **What's never offered:** Ad designs, files not approved yet, another company's files.
   - **Product Master files:** a photo, brochure or video set in the Product Master and not in the library is offered too, marked "From the Product Master" (what Sales sends today).
   - **Sending:** tick files, choose WhatsApp or Email. Name, mobile and email come from the lead and can be changed for this send.
2. **Sending:**
   - **WhatsApp:** the server tries the company's WhatsApp first (Cloud API). If that can't send (the 24-hour rule, or WhatsApp not set up), WhatsApp opens with the text ready, as today.
   - **Email:** sent by the server from the **Sales mailbox** (the one quotations use). With no Sales mailbox, the email app opens as today.
   - **What goes out:** one message, a line per file (type · title · link). At most 20 files per send. A placeholder email (…@noemail.com) is refused.
3. **What is recorded:**
   - **On the lead's history:** "Material sent by Email: Brochure – Aata machine; Video – demo" with the sender's name. A WhatsApp that only opened is recorded as "WhatsApp opened to send: …".
   - **On each library file:** `shareCount` +1 and the last-sent date. The Library card shows "Sent 12 times · last 15 Dec".
   - **A "Share" record per file** (who, method, the buyer's name and number), which the existing Marketing Reports page already counts. Today that page is always empty.
4. **Marketing Content page:** the same window without a lead. Search a product, then send by typing a name and number.
5. **"Ask Marketing"** in the window, when nothing fits:
   - It sends the product (picked or typed) and a note. The request is linked to the lead and the product.
   - The Marketing Head gets a bell, as today.
   - **Marketing's matching:** the product's approved files (by the product link, else by name), YouTube links included. Categories are dropped.
   - **The answer:** the salesperson gets a bell, and the files show at the top of that lead's Material window.
6. **Deleting a file that was sent:** the Library's delete window adds "Sent 12 times: links already sent stop working."

## Rules that keep it safe
- **Who may use the lead window:** the `/leads/:id/...` addresses pass `ownLeadParam` (a salesperson only their own or observed leads, a Cruncher every lead, heads all) plus `leadsView`.
- **The Marketing Content addresses** need the same permission as that page's product search (`salesOrdersView`).
- **Sent file ids are checked again on the server:** own company, approved, not an Ad design, and belonging to the chosen product, General, or this lead's answered request.
- **Fixed on the way:** `POST /api/marketing/requests` today has no permission check and doesn't check the lead belongs to the asker. It will use the same lead check. Nothing in the app calls it yet.
- **Full file addresses:** the page sends its media base (the same `VITE_API_URL` base it already uses for images). The server accepts only an http(s) origin.

## Files that will change
| File | Change |
|---|---|
| `server/services/marketing/material.js` (new) | `suggestProducts`, `materialFor` (the groups), `sendMaterial` (WhatsApp / email / records), `askMarketing` |
| `server/routes/leadRoutes.js` | `GET /:id/material`, `GET /:id/material/products`, `POST /:id/material/send`, `POST /:id/material/ask` |
| `server/routes/salesRoutes.js` | `GET /material`, `GET /material/products`, `POST /material/send` (no lead) |
| `server/services/emailService.js` | `sendMaterialEmail` (Sales mailbox, the quotation email's pattern) |
| `server/models/MarketingAsset.js`, `MarketingRequest.js`, `MarketingShareLog.js` | `lastSharedAt`; the request's `productId`; the share record's `lead` |
| `server/controllers/marketingRequestController.js` | createRequest: the lead check; matching by product, links included, no categories |
| `server/services/marketing/library.js` | `view()` adds `shareCount` / `lastSharedAt` |
| `client/src/components/marketing/MaterialWindow.jsx` (new) | The window (product picker, groups, send, Ask Marketing) |
| `client/src/lib/mediaUrl.js` (new) | One `mediaUrl()` instead of the copies in pages |
| `client/src/pages/sales/Leads.jsx` | The Material button + window |
| `client/src/pages/sales/MarketingContent.jsx` | Rebuilt on the window (no lead) |
| `client/src/pages/marketing/Library.jsx` | "Sent N times" on cards; the delete warning |
| `client/src/pages/sales/MarketingRequests.jsx`, `pages/marketing/SalesRequests.jsx` | No categories; links open; "add it in the Library" |

**Reused:**
- `addressOf`, `view`, `productFiles`'s "outside" idea and `searchProducts` (`services/marketing/library.js`)
- `APPROVED` (`services/marketing/approval.js`)
- `sendWhatsAppText` (`services/whatsappService.js`), `getDeptMailer(DEPARTMENTS.SALES)` (`config/mailAccounts.js`)
- `ownLeadParam` (`middleware/salesOwnRecords.js`), the notification service

**Speed:** everything is bounded and indexed (assets by `company + products`, requests by company + lead, at most 50 general files, 20 files a send); no history reads.

## Verification
- **New suite `f60-sales`** (made-up companies, removed after; no real email, as a made-up company has no mailbox):
  - **Groups:** the order; marked files first; Ad designs, drafts, waiting and other-company files never offered; Product Master "outside" files; General files.
  - **Suggestions:** from the lead's words; search.
  - **Access:** a salesperson on a colleague's lead → refused; a Cruncher allowed; the Marketing Content addresses' permission.
  - **Send:**
    - Email with no mailbox → the email-app fallback and its text.
    - WhatsApp with no settings → the open-WhatsApp link, recorded as "opened".
    - Each send: the history line, `shareCount`, Share records.
    - Refused: a file of another product, a placeholder email, 21 files.
  - **Ask Marketing:** the request with product + lead, the Head's bell, matching by product incl. a link, the answer shows in the lead's window, the requester's bell. The old create address refuses another salesperson's lead.
- **Regression:** f60-library, f60-approval, f51-repeat, f47-leads, sec-sales-fixes.
- **Checks:** syntax checks, a full production build of the frontend.
- **Browser test steps** added to the library's roadmap (`60-marketing-library-test-roadmap.md`, slice 3).

## Docs and deploy
- The plan copied to `docs/client-features-2026-12/60-marketing-library-slice3-plan.md`, the changes doc, the README row, the daily report, memory.
- **At the deploy:** nothing to run. Email needs the Sales mailbox set on production (Company Settings → Email); without it the email app opens, as today.
