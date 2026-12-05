# Feature 45: The old PHP system's leads into the new server (logic and decisions)

*5 December 2026, from the client: bring their leads from the old PHP server into this one. Dev first, then production.*

## What they sent
`srv1_samtekerp (5).sql`, 26 MB: a phpMyAdmin dump of the **whole old ERP** (95 tables, MariaDB), taken 5 Dec 06:29 UTC. Read as text only; nothing in it is run. Passwords and API keys in it (employee logins, SMTP, IndiaMART / IVR keys) are **not** read or used.

**The lead tables** (parsed into JSON in the scratchpad):
| Old table | Rows | What it is |
|---|---|---|
| `leads` | **13,417** | one per enquiry, 10 Apr 2024 → 5 Dec 2026 11:59 (12,260 of them in 2026); all company 1 "Samtek Machinery" |
| `buyers` | 11,447 | the person behind a lead (name, company, mobile, email, city, GST …); joined to a lead by `query_id` (13,414 of 13,417 match) |
| `lead_comments` | 22,106 | the sales team's comments (who, when, text), up to 24 per lead |
| `lead_history` | 57,511 | Stage / follow-up / status / assignment changes, regrets |
| `regret_history` | 12,788 | the disqualify reason and who / when |
| `employee` | 14 | salespeople (names only are used) |
| meetings, buyer contacts, branches | 0 | empty |

**What's in the leads:**
- **722 open**, **12,695 disqualified** ("regretted"; `status` 0 always has a regret reason): Junk 4,141 · Not responding 3,475 · Dropped requirement 2,207 · Duplicate 1,303 · Not potential 673 · Local vendor 457 · and 10 smaller reasons.
- **Status:** Pending 12,631 · Cold 563 · Followup 113 · Warm 60 · Hot 43 · New 4 · Star Lead 3. **Won:** 12 (7 of them later regretted). No deal values filled; 12 closure dates; 4,482 follow-up dates (493 on open leads).
- **Stage** isn't a column: it's in the history ("Lead stage changed from 'Contacted' to 'Call Not Picked'"). Values: Contacted, Call Not Picked, Product Qualified, Sent Marketing Data, Quatation Sent, Budget Qualified, Visit Scheduled, Bank / Self Funding, Visited, Deal Won, Deal Closing.
- **Source** (from the buyer): IndiaMART 10,659 (Direct Enquiries, Buy-Leads, PNS Calls, Catalog-views), Website 426, YouTube 214, IVR 108, Reference 23, Direct Visit 8, Instagram 5, WhatsApp 4.
- **Assigned to** (by name): Amit Yadav 5,290 · Anjali Maurya 4,188 · Divya Maurya 3,583 · vipul 183 · Priya Verma 93 · Divya 54 · Demo 2 · Saket Maurya 1 · none 23. Observers likewise.
- **Gaps:** 515 leads with no product name; 7,852 buyers with no company name (we use the person's name); 3 leads with no buyer; 2 buyers with no mobile.
- **Repeat buyers:** 1,540 mobiles have 2 or more leads (kept as separate leads, as both systems do).
- **Times are India time** (the newest lead is 11:59, the dump was made at 06:29 UTC).

## The new app already matches the old one
- **Status list** is the same: Hot, Warm, Cold, Pending, Star Lead, Followup.
- **Stage list** is the same (including the old spelling "Quatation Sent").
- **Disqualifying a lead** sets its status to the reason, and the reason list is word for word the old 16 regret reasons (on production too). So an old regretted lead lands in the **Disqualified** tab as it would if disqualified here.

## What production has today (read-only, 5 Dec)
- One company, SAMTEK MACHINERY; **121 leads** (LD-0001 → LD-0116; 102 IndiaMART, 19 Website).
- **82 of the old leads are already on production:** IndiaMART leads both systems pulled (same IndiaMART query number).
- **None of the old salespeople exist as users** (production's users: Amit Kumar, Ankur Gupta, Sumit Verma, Test Sales Head, reena kumari …). Whether "Amit Kumar" is "Amit Yadav" only the client knows.
- **Seen, not part of this:** LD-0001 to LD-0005 each have a second copy under a company id that no longer exists (website leads from 12–23 Nov, when the old shared website key sent each lead to two companies). 5 orphan leads; your call later.

## How each old lead becomes a new lead (proposed)
| New field | From |
|---|---|
| Lead number | **a new LD number** after the highest one there, in the old leads' date order (decision D); the old lead number kept on the lead (`legacyLeadId`) and shown in its history |
| Lead date / created | the old `created_at` (India time) |
| Product required | `product_name`, else the subject, else "General Enquiry" |
| Describe requirements | the old `message` (the enquiry text) |
| Source | normalised: every IndiaMART kind → **IndiaMart** (the name the new IndiaMART sync uses); Website, YouTube, IVR, Reference, Direct Visit, Instagram, WhatsApp as they are. The IndiaMART kind (Buy-Lead, Direct Enquiry, PNS Call, Catalog view) goes into the history line |
| IndiaMART query no. | `query_id` for IndiaMART leads (so the new IndiaMART sync never pulls it again) |
| Status | open: the old status (Pending / pending → Pending). Regretted: **the regret reason** (Disqualified tab). Won and not regretted: **Won** |
| Stage | the last stage in its history; none → N/A |
| Next follow-up / closure date / deal value | as they are |
| Assigned to / observer | decision C |
| Contact | from the buyer: name, company (or the name), mobile, alternate mobile, phone, email, country / state / city, address, pincode, designation, GST / PAN / IEC / TAN / CIN, website, profile, reference, buyer type |
| Notes | each old comment (who and when kept) |
| History | one line "Imported from the old system (lead #id)", then each old history line and regret (who and when kept) |

## Decisions for you (my recommendation first)
| # | Question | Recommendation |
|---|---|---|
| **A** | Which leads | **All 13,417.** The 12,695 disqualified ones sit in the Disqualified tab, out of the way, and Sales can still see a repeat buyer's past enquiries. (Alternative: open + won only, 734) |
| **B** | The 82 already on production | **Keep the production lead, don't make a second one;** add the old one's comments and history to it, marked "from the old system" |
| **C** | Salespeople (none exist on production) | **The client gives a name list** (old name → new user, e.g. "Amit Yadav → Amit Kumar"). Names not on the list: the lead is **unassigned** and the old name is kept in its history. Closed leads matter less; the 722 open ones need it |
| **D** | Lead numbers | **New LD numbers after the current highest**, in the old date order; the old number kept and searchable. (Alternative: a separate series, e.g. "OLD-12345") |
| **E** | History | **All of it** (comments → notes, history and regrets → history lines with who and when) |
| **F** | Leads with gaps | **Import them** with the fallbacks above (product "General Enquiry", company = the person's name, missing mobile → shown as "not given"); none dropped |
| **G** | The old system is still live (its newest lead is from 11:59 today) | **Dev now with this file. For production, a fresh export on the day they stop using the old system.** The import remembers the old lead numbers it brought, so running it again on a newer file adds only the new leads |
| **H** | Where on dev | **A separate made-up company on dev** ("Samtek Machinery (import test)") with a Sales Head login for you to look through, so test-1 isn't flooded with 13,000 leads. Removed in one step afterwards |
| **I** | Safety | Backup first; every imported lead carries an import mark, so **one undo removes exactly what was imported**; a dry run first prints the counts (to import, skipped as already there, unassigned) without writing |

**Decided 5 Dec (you): A, B, D, E, F, G, I as recommended, with two changes:**
- **C:** every imported lead is **unassigned** (production has no users for the old salespeople yet); the old assignee / observer names stay in the lead's history.
- **H:** no extra company. **Delete test-1's leads on dev** (backup first), then import into **test-1**.
- **Production:** after the dev test; the client has given the go-ahead.
- **Deleting test-1's leads (you, 5 Dec):** the 177 leads and the records that only belong to a lead (24 quotation histories, 4 meetings, 2 item requests) go, after a backup. **Orders (23), order forms (19) and lead payments (87) stay**, with the books untouched; they will point at a lead that's gone.

## How it will be tested
- **Dry run** on the file: counts per status / source / stage, the 82 skipped (on production), how many end up unassigned.
- **A suite on a tiny hand-made sample** (5 old leads: an open one with comments, a regretted one, a won one, one with no product name, one already present) → each field checked against the table above; run twice → nothing doubled; undo → nothing left.
- **Dev import** of the whole file into the test company → counts match the dry run; you look through the Leads page (tabs, a lead's notes and history, search by mobile).
- **Then production**, with its own backup, on the final export.
