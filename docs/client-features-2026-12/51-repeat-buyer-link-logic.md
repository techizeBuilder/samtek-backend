# Feature 51: repeat-buyer link + clean mobile / email (logic note)

*From the client's deck, slide 3 rule 1 ("एक customer enquiry का एक unique record; duplicates link हों") and slide 6 (mobile / email normalisation). Agreed in the deck review on 11 Dec ([marketing-deck-2-review.md](marketing-deck-2-review.md), rule 1 + slide 6): a resend of the same enquiry is skipped as now; the same buyer with a new enquiry gets a **new lead, linked** to the earlier ones; no merging, deleting or blocking; hand entry warns instead of blocking; the funnel shows unique buyers. IVR's change is dropped (not in use). Batch A, item 2. Written 12 Dec. **Decided 12 Dec (the user): A–I as recommended.***

## What happens today
- **Matching a buyer:** two places already compare mobiles by their **last 10 digits**:
  - feature 49 (a repeat enquiry goes to the earlier owner, 60 days)
  - the Sales Funnel's **Duplicates** report (feature 47 slice 2: repeats in the period / of older leads, by source, top 20 numbers)
  - **Both search the saved spellings** (`9876543210`, `09876543210`, `919876543210`, `+919876543210`), so **a number saved any other way is missed.**
- **How each door saves the mobile:**
  - **Google / Facebook / IVR:** last 10 digits.
  - **IndiaMART:** digits (its own `cleanNum`), or `0000000000` when the buyer gave none.
  - **Website:** **only trimmed**, so "+91 98765-43210" is saved exactly like that.
  - **Hand entry:** checked to be 10 digits.
- **Email:** saved as given (case kept). Many automatic leads carry a placeholder (`…@noemail.com`).
- **Nothing on a lead says "this buyer came before".** A salesperson sees it only by searching.
- **Hand entry (Leads → Add Lead, step 1):**
  - It calls `GET /api/leads/check` (exact mobile or email match) and **stops** with "This lead already exists (LD-…)". A returning buyer can't be entered without editing an old (maybe closed) lead.
  - **That endpoint returns the whole lead,** whoever owns it, to anyone with Leads view, a Sales Employee included. It's a data leak, to fix here: the new check returns only what the warning shows. **Noted for security row 16 too.**
- **The server** has no duplicate check on `createLead`. The block is only in the screen.

## The proposal

### 1. A matching key on every lead: `mobileKey`
- **`mobileKey` = the last 10 digits** of the mobile ("+91 98765-43210" → `9876543210`). Empty when fewer than 10 digits, or for the placeholder `0000000000` (never linked).
- **Set by the Lead save hook** when a lead is made, or when its mobile is edited, whatever the door.
- **Indexed** `{ companyId, mobileKey, createdAt }`, so finding a buyer's leads is one exact, fast query, whatever the spelling.
- **The existing leads** get it from a one-time script (dev first; **production only on your word**). See decision G.
- **Later:** the funnel's Duplicates report and feature 49's repeat rule switch to `mobileKey` (exact, every spelling). Same results for the spellings they knew, plus the ones they missed.

### 2. Clean the mobile and email of new leads
- **Mobile, in the save hook, for new leads and edits:**
  - Remove spaces, dashes and brackets.
  - An Indian number (10 digits starting 6–9, with or without +91 / 91 / 0 in front) is saved as **the 10 digits**.
  - **Anything else** (a foreign number, a landline) is kept as given, trimmed. It still gets its `mobileKey` when it has 10+ digits.
- **Email:** trimmed and **lower case**.
- **Old leads' mobiles are not rewritten**: only `mobileKey` is added (decision C).

### 3. The link on the lead
- **When a lead is made**, it records **how many earlier leads** of the same company have its `mobileKey`, and **the latest of them** (id + code). These never change afterwards, so the Leads list can show a badge with no extra query.
- **The lead card shows "Repeat enquiry: 3 earlier leads"**, which opens a short list (newest first, up to 10, live):
  - code, date, source, product, owner, result (Open / Won / Lost + reason / Nurture)
  - Clicking a code opens it **if you may open it** (a Sales Employee only their own, as today; others' show as text).
- **The Leads list:** a small **"Repeat"** badge (with the count) next to the lead code.
- **A lead isn't marked as a repeat of a later lead.** The first lead stays the original. Its card shows "Came again: 2 later leads" (live), so the first owner also sees it.

### 4. Hand entry warns instead of blocking
- **Step 1, after the mobile is typed:** if leads with that mobile exist, show **"This buyer has 2 earlier leads"** with each one (code, date, product, owner, result), then:
  - **Open LD-245:** only if you may open it.
  - **Add a new enquiry:** goes on to step 2. The new lead is linked as in part 3.
- **A new, safe check** returns only those fields, for leads of your company. The old full-lead answer goes away.
- **Email:** the check also warns on the same real email (placeholders ignored).
- **No server block:** a duplicate is never refused (rule 1: no blocking).

### 5. Unique buyers in the funnel
- **The funnel's first step shows** "120 leads · **104 buyers**". Buyers = different `mobileKey`s among the period's leads; a lead without a key counts as its own buyer.
- **The Duplicates report** keeps its figures, now read through `mobileKey`.
- **The ⓘ explains it** in English / Hinglish.

### Worked example
- **10 Mar:** Ramesh enquires on IndiaMART (+91-9876543210) → **LD-101**: `mobileKey 9876543210`, no earlier leads. Later marked **Lost** ("Quoted Price Is High").
- **2 Dec:** Ramesh fills the website form as "+91 98765-43210".
  - The mobile is saved as `9876543210`.
  - **LD-245** is created with "Repeat enquiry: 1 earlier lead (LD-101)", and the Leads list shows "Repeat 1".
  - Auto-assign (feature 49) doesn't send it to LD-101's owner, because LD-101 is closed (its 60-day open rule is unchanged). It gets the usual turn.
  - LD-101's card now shows "Came again: 1 later lead (LD-245)".
- **5 Dec:** Ramesh calls the office, and a salesperson types 9876543210 in Add Lead.
  - The warning shows LD-101 (Lost, Mar) and LD-245 (Open, owner Amit). The salesperson chooses "Add a new enquiry" (or opens LD-245 if it's theirs).
- **The December funnel:** 2 leads from Ramesh (LD-245 and the hand-entered one), **1 buyer**.

## Decisions for you (my recommendation first)
| | Question | Recommendation |
|---|---|---|
| **A** | How a buyer is matched | **The last 10 digits of the mobile only** (stored as `mobileKey`, indexed). Email isn't used for linking: too many placeholders. |
| **B** | Which earlier leads count | **All earlier leads of the company with the same number,** any age and any result (Lost / Won / Nurture included) |
| **C** | Clean the stored mobile / email | **New leads and edits only:** Indian numbers → 10 digits; others trimmed; email lower case. **Old leads' mobiles are not rewritten.** |
| **D** | What the lead shows | **"Repeat enquiry: N earlier leads"** (count + the latest, saved when made) with a live list of up to 10; the original shows "Came again: N later leads"; a **"Repeat"** badge in the Leads list |
| **E** | Opening linked leads | **As today's rights:** a Sales Employee opens only their own; others' show code / date / owner / result as text |
| **F** | Hand entry | **Warn, don't block:** "This buyer has N earlier leads" → "Open" (if allowed) or "Add a new enquiry". The check is replaced by a safe one (only the warning's fields, own company). |
| **G** | The existing leads | **A one-time script** sets `mobileKey` and the earlier count / latest lead on every lead (oldest first). **Dev now; production only on your word**, with a backup and an undo (by batch). |
| **H** | The funnel | **"Buyers" next to leads** on step 1; the Duplicates report and feature 49's repeat rule read `mobileKey` |
| **I** | Build order | **One piece:** the key + cleaning + link (server), the lead card + list badge + hand-entry warning + funnel (client), the script (dev). Production backfill after your OK. |

## Not in this feature
- **Merging leads:** never (rule 1).
- **IVR:** not in use; its repeat-caller skip stays as is.
- **Matching by email or company name:** not now (decision A).
- **Security row 16:** the old check endpoint's full-lead answer is removed here. The other Marketing findings stay for row 16.
