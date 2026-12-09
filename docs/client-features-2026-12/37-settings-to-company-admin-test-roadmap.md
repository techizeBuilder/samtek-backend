# Feature 37: Settings move to the Company Admin (browser test)

*On dev. What changed: [37-settings-to-company-admin-changes.md](37-settings-to-company-admin-changes.md). The server is checked by the `settingsmove` suite; this is about the screens.*

**Before:** nothing to set up. The one-time copies already ran on dev: every company has the old mailboxes; test-1 has the website form and WhatsApp; Nexora has IndiaMART too.
**Careful with real email:** dev's mailboxes are real (the Purchase one emails the vendor), so only send to yourself.

## 1. Super Admin → Settings
1. **The left menu:** only **Platform Branding** and **Platform Backup**. No General, SMTP or API.
2. **Platform Backup:** the note says it's the whole database and stays with the Super Admin; **Download Backup** still downloads.
3. **The old API page** (`/super-admin/api-settings`, if you have it bookmarked): it's gone.

## 2. test-1's Company Admin → Company Settings → Email
1. **The tabs:** Packing checklist, Employee documents, Custom roles, **Email**, **Integrations**.
2. **Email lists** Sales, Purchase and Accounts, each with its address, "password saved", and what it's used for.
3. **Edit** the Sales mailbox:
   - the password box is empty, with "leave blank to keep it"
   - change nothing and Save: it still sends (step 5)
4. **Add** an HR mailbox (any address of yours with an app password); delete it again.
5. **Send one real email from test-1:** e.g. Leads → a lead of yours → Send email (Sales), to your own address. It arrives from the Sales mailbox.

## 3. A company without a mailbox
1. **On a test company** (not test-1), delete its **Sales** mailbox in Company Settings → Email.
2. **As one of its Sales users,** send an email from a lead. It's refused with *"The Sales email isn't set up yet. Ask your Company Admin to set it in Company Settings → Email."*
3. **Add the mailbox back** (or tell me, and I'll put it back from the copy).

## 4. Company Settings → Integrations (test-1's Company Admin)
1. **Website form:** switched on.
   - the key shows as **"Saved ••••xxxx: leave blank to keep"**
   - **Show URL** gives the full webhook URL, with **Copy**
2. **Save without typing a key:** it stays (Show URL gives the same URL).
3. **WhatsApp:** the access token is masked the same way.
4. **IndiaMART:** no accounts on test-1. **Add account** with made-up numbers, Save, then Remove it and Save again.
5. **Facebook:** switching it on without a **Page ID** is refused ("To switch it on, fill in: pageId").

## 5. Others can't see them
1. **test-1's HR or Sales Head:** Company Settings (if they have the page) shows no Email or Integrations tab.
2. **Nexora's Company Admin:** their Integrations show IndiaMART, the website form and WhatsApp, with no test-1 data.

## 6. Leads still arrive where they did
I send one test website lead with test-1's key (a script, after your OK). It appears in **test-1's** Leads only, and I delete it afterwards.

## Result
**Done 3 Dec 2026: marked done by the user.** I didn't see the steps being run, so I can't say which numbered steps were each ticked.
What I do know from 3 Dec: the Company Admin's Integrations tab took the IndiaMART account (label, seller mobile, CRM key) and saved it, and the 10-minute sync then pulled 21 real leads into test-1's Leads page (86 → 107). That covers the per-company IndiaMART setting and "leads arrive in the company that has the key". Step 6's website-lead script and the "others can't see them" checks (section 5) were not run by me.
