# Feature 37: Settings move to the Company Admin (logic and decisions)

*1 December 2026, from the client meeting. It follows feature 28 ([28-settings-split-logic.md](../client-features-2026-11/28-settings-split-logic.md)), which moved the packing checklist, the employee document types and the custom roles to the Company Admin, and left SMTP, Backup / Restore and API with the Super Admin until the client reviewed it.*

## What the client asked
- **General settings and API:** move to the Company Admin.
- **Platform Branding** (the Super Admin's own logo and name): stays with the Super Admin.
- **Backup:** "put it where it's meant to be".

## What's on Super Admin → Settings (`/admin/settings`) today
| Section | What it really is today |
|---|---|
| **Platform Branding** | the Super Admin's own logo and name for the top bar. **Stays.** |
| **General → SMTP Settings** | **one mailbox per department** (Sales, Accounts, Purchase, HR, Info, Cash Access), **shared by every company**. Every email the app sends uses its department's mailbox, whichever company it's for |
| **General → Other → Backup / Restore** | a download of **the whole database** (every company), and a restore that **replaces the whole database** |
| **API** | **one setup for the whole group:** IndiaMART accounts, Acefone (calls), the website form key, the Google Ads key, the Facebook page, WhatsApp. Each lead source names **which companies get its leads**, and one incoming lead becomes **one lead in each company named** |

## What changes when they become the company's own

### 1. SMTP: each company's own mailboxes
**Where:** Company Admin → **Company Settings → Email (SMTP)**, with the same form (one mailbox per department).

**How email changes:**
- Every email is sent from **its company's** mailbox for that department: a Samtek Biosciences PO from Biosciences' Purchase mailbox.
- **Code:** the mailbox lookup takes the company. There are **28 places** that send mail (quotations, POs, RFQs, the 6 pm QC results, payment reminders, tasks, training, complaints, Cash Access OTP, "Send email"…). Each one already knows its company (the user's, or the record's), so each passes it on.
- **When a company has no mailbox for that department:** the existing message changes from "Ask your Super Admin…" to **"Ask your Company Admin to set it in Company Settings → Email."** The automatic emails' bell to the department head stays as it is.

**Moving today's mailboxes:** a one-time copy at server start puts **the current shared mailboxes into every existing company**. So nothing stops sending on the day it goes live. Each Company Admin can then change theirs.

### 2. API: each company's own lead sources
**Where:** Company Admin → **Company Settings → Integrations**: IndiaMART, Acefone, Website, Google Ads, Facebook, WhatsApp.

**What goes:** the "which companies get these leads" box goes. A company's settings bring leads **into that company only**, and the assignees are its own Sales people.

**How the incoming side finds the company:**

| Source | Today | After |
|---|---|---|
| **Website form, Google Ads** | the key → the one group setup → every company named | the key → **the company (or companies) that saved that key** |
| **IndiaMART** (webhook + the background pull) | one set of accounts → every company named | **each company's own accounts.** Two companies that both add the same IndiaMART account each get the leads, just as today |
| **Acefone** (call log + pull) | one key → every company named | the key → its company |
| **Facebook** | one page + verify token | each company's page; the incoming lead is matched by **its page id** |
| **WhatsApp** (sending only, no leads) | one number for every company | each company's own number; a company without one gets the existing "not configured" message (and the wa.me link) |

**Moving today's setup:** a one-time copy at server start. Each lead source is copied **to every company it sends leads to today**, and WhatsApp to every company. So leads keep arriving exactly where they do now.

### 3. Backup / Restore: "where it's meant to be"
- **Backup is the whole database.** It holds every company's data: customers, prices, salaries, bank details.
- **Restore replaces the whole database,** for every company at once.
- **If the Company Admin had it:**
  - one company's admin could download every other company's data
  - a restore by one company could wipe out all the others
- **So it belongs to the platform owner, the Super Admin.**

### 4. Found while looking (security, reported, not fixed)
**`GET / POST /api/leads/api-settings`** is guarded only by the Sales "leads" switches.
- **Read:** any Sales user, a Sales Employee included, in **any** company, can read **every integration secret on the platform** (IndiaMART keys, the Acefone key, the website and Google Ads keys, the Facebook and WhatsApp tokens).
- **Write:** anyone with **leads edit** can **overwrite them**, which would stop lead intake for every company.
- **No screen uses it.** Only an unused helper in the client calls it.
- **This change removes it** (decision G).

## Decisions for you (my recommendation first)
| # | Question | Recommendation |
|---|---|---|
| **A** | SMTP becomes each company's own, on Company Settings → Email | **Yes.** Today's mailboxes are copied into every company, so nothing stops |
| **B** | A company with no mailbox for a department | **No fallback** to another company's mailbox (it would send Biosciences' mail as Machinery). It says "Ask your Company Admin…" |
| **C** | API becomes each company's own, on Company Settings → Integrations, and leads go only to that company | **Yes.** Today's setup is copied to the companies each source feeds now, so leads keep arriving where they do |
| **D** | Two companies using the same IndiaMART / website / Google Ads key | **Allowed:** the lead goes to each company that saved that key (as today's "several companies"). Each company's copy is still its own |
| **E** | Passwords and tokens on the page | **Never sent back in full.** Shown masked (•••• and the last 4); leaving a box blank keeps the saved one. Today the page shows them in full |
| **F** | Backup / Restore | **Stays with the Super Admin**, next to Platform Branding, renamed "Platform Backup". A per-company "download my company's data" for the Company Admin could come later, as its own change, if the client wants it |
| **G** | The Sales `/api/leads/api-settings` route (section 4) | **Removed** in this change, along with the unused client helper |
| **H** | Who on the company side | **The Company Admin only.** These hold passwords and keys |
| **I** | The Super Admin's page afterwards | **Platform Branding + Platform Backup.** The API page (`/super-admin/api-settings`) and the SMTP section go; the Super Admin no longer sees any company's keys |

**Decided 1 Dec: A–I as recommended (you).** One client change at a time; you'll bring the others one by one.

**Next:** the plan (in plan mode), then the build, then the changes doc and the test roadmap.
