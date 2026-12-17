# Feature 60, slice 4: happy customers → testimonials, and the library on the Marketing Dashboard (logic note)

*From the client's deck, slide 17; section 5 of [60-marketing-library-logic.md](60-marketing-library-logic.md). The last of the library's 4 slices (1 library, 2 approval, 3 Sales built). Written 15 Dec. **Decisions A–I below are waiting for the user.***

## What happens today
- **Marketing has no way to find happy customers.** Two places in the ERP already know who is happy:
  - **Installations:** after a machine is installed, the customer rates it 1–5 with a comment (Packing & Dispatch → feedback link or by hand).
  - **Complaints:** the customer approves the fix from the link in their email, and the ticket closes as satisfied.
- **Nobody tracks** whether a happy customer was asked for a video or a quote, or what came of it.
- **The Testimonial type exists in the library** (slice 1), but nothing links a testimonial to the customer it came from, or records that the customer agreed to be shown.
- **The Marketing Dashboard doesn't show the library's work:** files waiting for approval and files sent back are only on the Library page.

### What the dev data shows
| Source | Dev | Note |
|---|---|---|
| Installations rated | 33 (24 at 4 stars, 9 at 3) | Real comments when the customer filled the form |
| Complaints closed as satisfied | 3 (test-1 2, Nexora 1) | **All three carry the automatic text** "Customer was satisfied with the service.", not the customer's words |

**Production** handles only leads for now, so this list will fill once service and dispatch run there.

## The proposal
### 1. "Happy customers" in the Library
- **A new tab in Marketing → Library, listing:**
  - **Installations rated 4 or 5 stars:** customer, contact, machine, stars, their comment, date.
  - **Complaints the customer closed as satisfied:** customer, contact, machine, their comment, date. A complaint with only the automatic text is marked "no words of their own".
- **The last 90 days by default;** any period can be picked. Newest first, 20 a page. Read by indexed fields, never all history.

### 2. Asking, and the answer
- **Each row has a status:** **To ask** → **Asked** (who, when, a note: "called, will send a video on Monday") → **Got it** or **Said no**.
- **Got it:** upload the video or quote as a **Testimonial** (it goes through approval as any file), or pick one already uploaded. The row and the testimonial point to each other.
- **The customer's agreement:** linking a testimonial asks "The customer agreed to be shown publicly". Only a testimonial with that tick is offered to Sales (slice 3's Material window) and can be marked as posted.

### 3. The Marketing Dashboard
- **Needs attention:**
  - Marketing Head: "N files waiting for your approval".
  - "N happy customers from the last 30 days not asked yet".
- **My work** (whoever uploaded): "N of your files were sent back" and "N drafts not sent".
- **Each line opens** the right Library tab.

## Decisions for you (my recommendation first)
| | Question | Recommendation |
|---|---|---|
| **A** | Where happy customers come from | **Installations rated 4–5 stars, and complaints the customer closed as satisfied** |
| **B** | Where Marketing sees them | **A "Happy customers" tab in the Library** |
| **C** | How far back | **The last 90 days by default,** any period can be picked; paged |
| **D** | Tracking | **To ask / Asked (with a note) / Got it / Said no** |
| **E** | The customer's agreement | **Required to link a testimonial;** without it, Sales isn't offered it and it can't be marked posted |
| **F** | The customer's number | **Shown to Marketing** (Library view), as they call the customer |
| **G** | Dashboard lines | **Waiting for your approval (Head), sent back and drafts (My work), happy customers not asked (Needs attention)** |
| **H** | Testimonials' approval | **As any file:** the Marketing Head; not added to the Company Admin's types |
| **I** | Complaints with only the automatic text | **Shown, marked "no words of their own"** |

## Not in this slice
- **Asking the customer by WhatsApp or email from the ERP:** Marketing calls them. It can come later through slice 3's sending.
- **A public testimonials page on the website.**

## To ask the client
- Is 4 stars the right bar, or only 5?
- Do they want testimonials only with the customer's written agreement (a form or a message), or is Marketing's tick enough?
