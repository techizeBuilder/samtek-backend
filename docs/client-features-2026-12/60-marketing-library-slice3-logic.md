# Feature 60, slice 3: Sales sends the library's material (logic note)

*From the client's deck, slides 5 and 17; section 4 of [60-marketing-library-logic.md](60-marketing-library-logic.md). Slices 1 (the library) and 2 (approval) are built. Written 15 Dec. **Decisions A–J below are waiting for the user.***

## What happens today
- **Sales' Marketing Content page** finds a product and shares its one photo, one video and one brochure, by WhatsApp or email.
  - It reads only those three fields of the product. Everything else in the library (spec sheets, certificates, company profile, testimonials, more photos) never reaches Sales.
- **The lead card has no material at all.** A salesperson goes to another page, searches the product again, and types the customer's name and number again.
- **Sharing leaves no trace.** Nobody can see what was sent to which buyer, or how often a brochure is used.
- **Email opens the salesperson's own email app** (a "mailto" link), so the ERP never knows whether it went.

### Problems found while reading the code
| Problem | Why it matters |
|---|---|
| **No button creates a Sales Request.** The server accepts them, Marketing has a page to answer them, Sales has a page to see the answers, but nothing in the app sends one (it never existed) | The whole Sales Requests flow is unused |
| **Matching a request falls back to categories,** which slice 1 removed | Only the product-name match still works |
| **A YouTube link is never offered** for a request | A video request can't be answered with the video |
| **WhatsApp sends by itself only inside 24 hours** of the buyer's last message (Meta's rule); otherwise it opens WhatsApp for the salesperson to press Send | We can't know if the manual ones went |

## The proposal
### 1. "Material" on the lead card
- **A Material button on the lead card** opens a window for that lead:
  - **The product's files first:** the current brochure, the main photo and the current video, then its other approved files.
  - **Then the company's General files:** company profile, certificates.
  - Each with its type, title and a preview (photo thumbnail, PDF icon, YouTube icon).
- **Which product?** A lead's product is free text ("250 kg/hr Flour Mill Plant…"), not a product of the Product Master. The window suggests the products whose names match the lead's words; the salesperson can search any other product.
- **Tick the files, pick WhatsApp or Email, Send.** The buyer's name, mobile and email come from the lead and can be changed for this send.

### 2. How it goes out
- **WhatsApp:** one message with a line per file (title + link), as today. Sent by itself when the 24-hour rule allows, else WhatsApp opens with the text ready.
- **Email: sent by the server from the Sales mailbox**, the one quotations use, with the files as links. If the Sales mailbox isn't set up, the email app opens as today.
- **Links, not attachments:** WhatsApp links can't carry files, emails stay small, and a link always opens the approved file.

### 3. What is recorded
- **On the lead's history:** "Material sent by Email: Brochure – Aata machine, Video – Flour mill demo (Rahul)". For a WhatsApp that only opened: "WhatsApp opened to send: …".
- **On each file:** "Sent 12 times, last on 15 Dec". The library shows it on the file.
- These records are for counting; no customer data is copied into the library.

### 4. Marketing Content page
- **The same window, without a lead:** search a product, see all its approved files and the General ones, send by typing a name and number as today.

### 5. Sales Requests, working at last
- **"Ask Marketing" in the Material window,** when nothing fits: the product (as picked or typed) and a note. It is linked to the lead.
- **Marketing's answer:** the matching files are the product's approved files, links included; categories are dropped. Marketing ticks some and sends them back, or says no with a reason (as today).
- **The salesperson gets a bell,** and the files show at the top of that lead's Material window as "Sent by Marketing for this lead", ready to send to the buyer.

## Decisions for you (my recommendation first)
| | Question | Recommendation |
|---|---|---|
| **A** | Where Sales finds material | **On the lead card (new) and on Marketing Content,** the same window |
| **B** | Which product a lead is about | **Suggested from the lead's product words, changeable;** nothing new saved on the lead |
| **C** | Which files Sales may send | **All approved files except Ad designs** (those are for the ads, not for buyers) |
| **D** | Email | **Sent by the server from the Sales mailbox,** so it is known to have gone; the email app only if no mailbox |
| **E** | Files or links | **Links** |
| **F** | What is recorded | **A line on the lead's history, and a count on each file** |
| **G** | Who can send | **Whoever can open the lead** (its salesperson, the heads, a Cruncher); Marketing Content: whoever has that page |
| **H** | Sales Requests | **"Ask Marketing" in the Material window; matched by product, links included; categories dropped; the answer shows on the lead** |
| **I** | A file that was sent is deleted later | **Warn on delete:** "Sent 12 times: links already sent stop working" |
| **J** | Build | **One slice** (this one), its own plan and test |

## Not in this slice
- **Did the buyer open it?** No link tracking.
- **WhatsApp templates** (to send by itself after 24 hours): they need Meta's approval of each text. Later, if the client wants.
- **Slice 4:** happy customers → testimonials; "waiting for approval" and "sent back" on the Marketing Dashboard.

## To ask the client
- Should Ad designs ever go to buyers?
- Is the Sales mailbox set up on production (Company Settings → Email)? Without it, email falls back to the salesperson's email app.
