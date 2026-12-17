# Feature 60: the Marketing Library, redesigned (logic note)

*From the client's deck, slides 5, 12 and 17. Agreed in the deck review on 11 Dec ([marketing-deck-2-review.md](marketing-deck-2-review.md)). **Batch C**, the biggest piece of the deck. Written 14 Dec. **Decided 14 Dec (the user): B no, D the marker, I already covered; the rest as recommended.** Build starts today.*

## What happens today
- **Each product holds one photo, one video and one PDF brochure.** Marketing uploads them on Upload Content; Sales sees them on Marketing Content and sends them by WhatsApp or email.
- **The Library page exists but is always empty:** nothing uploads to it, and it isn't in the menu. The Sales Requests page searches it for matching files, so it never finds any.

### Problems found while reading the code
| Problem | Why it matters |
|---|---|
| **A new upload deletes the old file** | Links already sent to customers stop working |
| **No place for anything else:** certificates, company profile, ad designs, customer videos | They stay on people's phones |
| **Nobody checks a file before Sales can send it** | Wrong specs or prices can go out |
| **Uploaded files are open to anyone who has the link** | Needed for sending to customers, but wrong for a draft |
| **The nightly backup doesn't include uploaded files** (feature 40: only the "Download uploaded files" button does) | A library makes the files more valuable |
| **The product photo can also be changed in the Product Master** | Two places, one photo |

**On dev now:** test-1 has 43 items, 16 with a photo, none with a video or brochure. Little to move over.

## The proposal
### 1. One library, many files
- **Each file has:** a title, a type, its product(s) or "General", tags, who uploaded it and when.
- **Types:** Photo, Video, Brochure / catalogue, Spec sheet, Ad design, Certificate, Company profile, Testimonial.
- **Find by** product, type, status or text.
- **Videos: a YouTube link, or a file up to 50 MB** as today. Links are better: they cost no disk space and open quickly on a phone.
- **A new version keeps the old one.** The file page shows v1, v2 and v3, and a link sent earlier still opens what was sent.
- It replaces Upload Content, the empty Library page and Categories.

### 2. Main photo and current brochure
- **One photo per product is the "Main photo (quotation)",** the one on quotations and in product lists. One brochure is the "Current brochure", the one Sales sends with one click.
- Marking another file moves the badge. Removing the marked one asks which comes next.
- **If somebody changes the photo in the Product Master,** the later change wins, and the library says "Main photo set from the Product Master".

### 3. Approval before anything goes out
- **Draft → Waiting for approval → Approved,** or **Sent back** with a comment. The corrected file is the next version.
- **Who approves:** the Marketing Head. For the types the Company Admin picks in settings (to start: Brochure and Spec sheet), the Company Admin also approves, because those carry claims and specifications.
- **The Marketing Head's own files** are approved at once, except those types.
- **Until it is approved,** a file can't be shared, can't be the main photo, and can't be opened with just a link.
- **Published:** an approved file can be marked as posted: where, when, the web address, by whom.

### 4. Sales
- **"Material for this product" on the lead card** and on the Marketing Content page: the approved files, the current brochure first.
- **Pick files and send** by WhatsApp or email. The lead's history keeps what was sent and when.
- **Sales Requests** finds matching files again.

### 5. Happy customers → testimonials
- **Complaints closed as "Satisfied"** show in a list for Marketing: customer, machine, what they said.
- Marketing asks for a video or a quote, and uploads it as a Testimonial.

## How it would be built
| Slice | What | Can be used alone? |
|---|---|---|
| **1** | The library, versions, main photo and current brochure; today's files moved in | Yes |
| **2** | Approval and Published | Yes |
| **3** | Sales: material on the lead, sending, Sales Requests | Yes |
| **4** | Happy customers; "waiting for approval" and "sent back" on the Marketing Dashboard | Yes |

## Decisions for you (my recommendation first)
| | Question | Recommendation |
|---|---|---|
| **A** | One library instead of Upload Content, Library and Categories | **Yes,** with the 8 types above |
| **B** | Old versions | **Keep them,** so links already sent still work |
| **C** | Videos | **YouTube link, or a file up to 50 MB** |
| **D** | The product photo changed in the Product Master | **The later change wins,** and the library shows where it came from |
| **E** | Who approves | **The Marketing Head; Brochure and Spec sheet also the Company Admin** (a setting) |
| **F** | The Marketing Head's own uploads | **Approved at once,** except the Company Admin's types |
| **G** | Drafts | **Private** until approved, even to somebody with the link |
| **H** | Files already on products today | **Moved in as Approved,** so Sales loses nothing |
| **I** | Backup of the files | **Leave it out of this feature,** but decide it before the library fills up: add the files to the nightly backup, or download them every week |
| **J** | Build order | **Four slices,** each with its own plan and test |

## Not in this feature
- **Event Flyer** stays as it is.
- **A content calendar, and likes or views from the platforms:** skipped on 11 Dec.
- **A login for the agency:** Marketing uploads what the agency sends.

## To ask the client
- Who should approve brochures and spec sheets: the owner, or a technical person?
- Do they already have photos, videos and brochures somewhere that need to be brought in?

## Decided, 14 Dec (the user)
- **B: no versions.** Production has no marketing files yet. A file is added or deleted; nothing is replaced behind its back. To update a brochure: upload the new one and mark it "Current brochure".
- **D: the marker, as settled on 11 Dec.** The photo marked "Main photo (quotation)" is the one on quotations. The Product Master form writes the same field, so if somebody changes the photo there later, the library shows "set from the Product Master" until a photo is marked again.
- **I: no backup work.** Uploaded files have their own backup already (feature 40: "Download uploaded files" and "Check files"), kept apart from the nightly one on purpose, because media takes long to process.
- **A, C, E, F, G, H, J:** as recommended.
- **When:** build today. Production only handles leads for now, so the library doesn’t affect Sales there.
