# Feature 60: the Marketing Library, browser test steps (dev test-1)
Reload the app and sign in again. **Marketing Head:** testmarketinghead@gmail.com

## Slice 1
| # | Do | You should see |
|---|---|---|
| 1 | Open Marketing → **Library** | The page, with "All files" and "By product". No "Upload Content" in the menu |
| 2 | By product → open **Aata machine** | "Main photo (quotation): set from the Product Master" with its photo |
| 3 | Add files → Photo → choose 2 photos → Save | Both show on the product, unmarked |
| 4 | On one: **Make it the main photo (quotation)** | It gets the star; the earlier photo is now in the list too |
| 5 | As Sales: a quotation with Aata machine | The new photo |
| 6 | Add files → Brochure → a PDF; make it the current brochure | Star; Sales → Marketing Content can download it |
| 7 | Add files → Video → a YouTube link | A link card; opens YouTube. Made the current video: Sales' Video button opens it |
| 8 | Add files → Certificate → **General** | Under All files → type "General" |
| 9 | Delete the main photo | Asks which comes next, or none |
| 10 | Product Master: change the machine's photo; back to the Library | "set from the Product Master" again |
| 11 | Edit a file's title, tags and products | Saved; the search finds it |

## Slice 2: approval
There is no Marketing Employee on dev yet: make one first (Company Admin or HR), with Marketing → Library (View, Edit) and Upload (View, Add).

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 12 | Marketing Employee | Library → Add a photo for a product | It is under "Waiting for approval", not in All files |
| 13 | Marketing Head | The bell → the file | The photo with Approve / Send back |
| 14 | Marketing Head | Send back with a comment | The employee gets a bell, and sees the comment on the file |
| 15 | Marketing Employee | Change the file → Send for approval | Waiting again |
| 16 | Marketing Head | Approve | It is in All files and can be made the main photo |
| 17 | Marketing Head | Add a photo, then a brochure | The photo is approved at once; the brochure waits for the Company Admin |
| 18 | Company Admin (rahulpramanik007007@gmail.com) | Dashboard → "Marketing files" | Opens Marketing Library → Waiting for approval; approve the brochure |
| 19 | Company Admin | "Also need your approval": tick Certificate, Save | Kept after a reload; put it back |
| 20 | Marketing Head | The megaphone on an approved file → Instagram, today, a link | "Posted: Instagram …" on the card |

## Slice 3: Sales sends the material
On test-1. Have an approved brochure and a YouTube video on **Aata machine**, and a General certificate (slice 1 / 2 steps). Use a lead whose product mentions "Aata", with your own mobile / email.

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 21 | Salesperson | Leads → your lead → **Material** | Aata machine suggested; its current brochure first, then the main photo ("From the Product Master" if it isn't in the library), the video, then Company files |
| 22 | Salesperson | Search another product | Its files instead |
| 23 | Salesperson | Tick the brochure and the video → WhatsApp → Send | WhatsApp sends, or opens with the text and two links; the lead's history: "Material sent by WhatsApp: …" (or "WhatsApp opened to send: …") |
| 24 | Salesperson | Tick a file → Email (your own email) → Send | The email arrives from the Sales mailbox with the links (or, without one, your email app opens) |
| 25 | Marketing Head | Library → the brochure | "Sent to buyers 1 time · last …"; Delete warns that sent links stop working (Cancel) |
| 26 | Salesperson | Material → **Nothing fits? Ask Marketing** → a note → Send to Marketing | "Asked Marketing … waiting" in the window; the Marketing Head's bell |
| 27 | Marketing Head | Sales Requests → the request → pick files (the video link is offered) → send | The salesperson's bell; the lead's history; the files at the top of the lead's Material window |
| 28 | Salesperson | Sales → Marketing Requests → the answered one → **Send to the buyer** | The lead's Material window opens |
| 29 | Salesperson | Sales → Marketing Content → a product | The same files; send to a name + number |
| 30 | A colleague (another salesperson) | Open the first salesperson's lead | Not possible (as before); the window too |

## Slice 4: happy customers → testimonials
On test-1 (24 installations rated 4–5 stars since January 2025; none in the last 90 days, so change From first).

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 31 | Marketing Head | Library → **Happy customers**, From 1 Jan 2025 | Installations with their stars, complaints closed as satisfied ("No words of their own" when the customer typed nothing), phone and email |
| 32 | Marketing Head | **Asked** on one → a note → Save | Status Asked, the note, your name; the Status filter finds it |
| 33 | Marketing Head | **Got it** → Upload a new one (a YouTube link) without the tick | Can't save; with "The customer agreed …" ticked: Got it, the testimonial shown on the row |
| 34 | Marketing Head | All files → Testimonial | The card: "Customer agreed · <name>". Another testimonial without it: "Customer agreement not recorded"; its megaphone (Mark as posted) refused |
| 35 | Salesperson | A lead → Material | The agreed testimonial under Company files; the other not |
| 36 | Marketing Head | **Undo** on another row | Back to To ask |
| 37 | Marketing Head | The Marketing Dashboard | "N marketing files waiting for your approval" (if any), "N happy customers … not asked" (when some are in the last 30 days); a click opens the Library tab |
| 38 | Marketing Employee | A file sent back to you, a draft; the Dashboard | My work: "1 of your files was sent back · 1 draft not sent for approval" |

## Log
- **15 Dec, by script on the user's word** (`_f60_steps.mjs` in the kit), through the running server on test-1, on the product Aata machine. **30 checks, all passed.** The look (menu, stars, cards, Sales' buttons, the megaphone) is screen-only: browser test later.
  - **Slice 1:** the list; Aata machine's main photo comes from the Product Master (sent as "outside"); 2 photos by the Head approved at once; marking one makes it the product's photo, and the earlier one is kept as "photo used before"; a brochure (the Head's waits for the CA, approved) made current, its address opens; a YouTube link made the current video; a General certificate; deleting the main photo → 409 "It is the main photo of Aata machine. Pick which file comes next, or none.", then with the next one; a new Product Master photo shows as "from the Product Master"; title / tags / products edited, the search finds it.
  - **Slice 2:** the employee's photo waits for the Head, not in All files, its address 403 without signing in; the Head's bell "Marketing file waiting for approval" (link /marketing/library?tab=approval); send back needs a comment ("Say what has to change."), the employee's bell "Marketing file sent back"; replaced and sent again; approved → public folder, can be the main photo; the Head's photo at once, brochure to the CA; the CA's dashboard "Marketing files" 1, approved; Certificate ticked and kept, put back; posted on Instagram with the link.
  - **Put back:** Aata machine's photo / brochure / video exactly (its own photo file untouched), the CA's list, the employee's ticks. Removed every library record made and the uploaded test files (the upload folders hold only the product's own photo). **The ZZ Marketing Employee removed** with its 7 bells.
  - **My script's mistakes, not the app's:** the page's words searched in the server's answer, a link sent as "link" (the page sends "url"), the old photo used as the "new" Product Master photo.
