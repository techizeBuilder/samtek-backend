# What changed — IndiaMART leads now come in through IndiaMART's current Pull API (2 Dec 2026)

Plain-language writeup of why IndiaMART sync stopped working and how it works now. One change,
coded and unit-tested; the live test with the real key is the next step (see the end).

---

## 1. Why "Sync IndiaMart" was failing

**What was seen:** calling IndiaMART from Postman with the address our app used gave
`unconditional drop overload`.

**Why:** our app (and the client's old PHP software) called IndiaMART's **old** address
(`wservce/enquiry/listing/v2/` with the seller mobile + a mobile key). IndiaMART's front server
now drops those calls before they reach IndiaMART at all — no app change could have fixed that.
IndiaMART's current lead API is a different address that takes one **CRM key**.

**What we found on the client's two IndiaMART accounts:**
- **First account:** has no "IM Leads API" add-on, so no key can be made there. Automatic sync
  for it needs the add-on bought from IndiaMART.
- **Second account:** has the add-on.
  - **Push API is ON** and sends every new lead to the old PHP software in real time
    (`samtek.cloud/apis/indiamart_webhook.php`). That is how the PHP software really gets its
    IndiaMART leads; the PHP pull script was not working either.
  - The **Pull API key had expired** (20 Nov 2025, unused). A new key was generated on 2 Dec 2026.
    That is safe: the PHP software uses Push, and Push and Pull don't affect each other.
  - Tested in Postman with the new key: **CODE 200, one real lead returned.**

---

## 2. How the sync works now

**Where:** Leads page (`/sales/leads`) → **Sync IndiaMart** button, plus the automatic sync
every 10 minutes, plus the IndiaMART webhook (for later, when Push is pointed at our app).

**How it works now:**
- The app asks IndiaMART's current address (`wservce/crm/crmListing/v2/`) with the account's
  **CRM key** (the "API key" box in Company Settings → Integrations → IndiaMART), for the last
  3 days. The key is sent safely even when it contains "+".
- Each lead is saved once (checked by IndiaMART's lead number, `UNIQUE_QUERY_ID`), unassigned,
  for the Cruncher to assign — same as before.
- The lead now gets more of IndiaMART's details: the product name, the buyer's city / state /
  pincode, alternate mobile and email, the buyer's company (or their name when blank), and the
  enquiry time in India time. The mobile is saved as 10 digits (`+91-` removed), and the
  message keeps its line breaks instead of showing `<br>`. The history note says what kind of
  enquiry it was (direct enquiry, buy-lead, call, catalog view, WhatsApp).
- **If IndiaMART refuses**, the Sync button now shows IndiaMART's own reason (wrong or expired
  key, "called too soon", IndiaMART down) instead of failing silently or saying "non-JSON".

**What changed:** before, the three ways an IndiaMART lead could arrive each had their own copy
of the field mapping, and the two pull ones read field names the new API doesn't send (so every
lead would have been skipped). Now all three use one shared piece
(`services/integrations/indiamartLeads.js`), so a lead looks the same however it arrived.

**IndiaMART's rules to keep in mind:**
- At most **one call per key every 5 minutes**; more than 5 calls in a minute blocks the key for
  15 minutes. Our automatic sync runs every 10 minutes, so pressing Sync right after it may get
  "called too soon" — just wait 5 minutes.
- The key **expires after 7 days unused**. Generating a new key cancels the old one immediately.
- Leads from before the key was made show up 24 hours after it was made.

---

## Still to do

1. **Live test:** put the new CRM key into Company Settings → Integrations → IndiaMART (second
   account), press Sync IndiaMart once, and check the lead appears on the Leads page.
2. **Go-live (later):** change the second account's Push API webhook from the PHP address to our
   app's IndiaMART webhook, so leads arrive in real time. Until then, **don't touch Push** —
   the PHP software depends on it.
3. **Open question for the client:** the PHP software may share IndiaMART leads out automatically
   (round-robin / random) — ask for `indiamart_webhook.php` to check. Ours leaves them unassigned
   for the Cruncher.
4. **First account:** automatic sync only if the client buys IndiaMART's "IM Leads API" add-on.
