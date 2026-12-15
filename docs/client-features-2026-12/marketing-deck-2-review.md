# Client's marketing deck (Dec 2026), slide-by-slide review

- **Deck:** `C:\Users\rahul\Downloads\Samtek_Advanced_Marketing_ERP_Developer_Presentation.pptx` (24 slides, "ERP Developer Requirement Blueprint").
- This file keeps what was agreed for each slide. Nothing here is built until it goes through logic note → plan → build.
- **The deck is the client's vision, not a requirement list** (the user, 11 Dec: the client made it with ChatGPT). Keep what fits how the client really works; recommend leaving the rest.

## Slide 2: the goal (discussed 10 Dec)
- **Source:** live with the gap. UTM / medium come later, with campaigns.
- **Product:** Product Master once a salesperson has set it, else the keyword group. Decided, not built.
- **Spend:** the Integrations Google Ads / Facebook connections are lead webhooks only. Automatic spend needs the client's Google Ads API (corrected 11 Dec: no developer token any more, see slide 10) and Meta Marketing API (ads_read + token + ad account id). Until then, a monthly hand entry.
- **Waiting on the user / client:**
  - "order value" vs Billed (Pakka) under the money rule. **ON HOLD (the client, 12 Dec):** whether Marketing should see the money at all (order value / Billed (Pakka) / Collected) is a Sales matter; the client will ask higher up. Until then: change nothing already built (the Sales Funnel / Campaigns money as on 9 Dec), and the planned items that show money to Marketing wait:
    - the Marketing Dashboard's Billed / ROAS tiles (slide 16)
    - cost per Hot lead and ROAS-type figures for the Marketing roles (slides 9, 15)
    - The lead card's Money strip (slide 7, Sales' screen) and the Company Admin's Marketing card are not affected.
  - who gives ad-account access
- **For planning:** check how Accounts records customer payments, to see if "Collected" should include receipts against invoices.

## Slide 3: the 7 rules (11 Dec)

### Rule 1: Single Lead ID: AGREED (11 Dec)
- **Today:**
  - **Hand entry:** blocks any mobile or email that already has a lead.
  - **IndiaMART / Google Ads / Facebook:** skip only a resend of the same enquiry (same `UNIQUE_QUERY_ID` / `lead_id` / `leadgen_id`). A new enquiry from the same buyer already becomes a new lead, with no link.
  - **IVR:** skips any mobile that already has an IVR lead, so a repeat caller is dropped silently.
  - **Website:** always makes a new lead, with no link.
- **Agreed rule:**
  - **Same message sent twice** (the provider resends the same enquiry, same id): skip, as now, for every source.
  - **Same buyer, new enquiry:** a new lead, **linked** to the buyer's earlier leads. The match is the last 10 digits of the mobile. This applies to every source.
  - **No merging, no deleting, no blocking.**
- **Changes this needs:**
  - **The lead card:** a "Repeat enquiry: N earlier leads (LD-…)" label that opens them.
  - **The funnel:** unique buyers shown next to total enquiries.
  - ~~**IVR:** skip only the same call…~~ **Dropped 12 Dec: IVR is not in use.**
  - **Hand entry:** a warning in place of the block ("This buyer has LD-101 (Lost, March). Add a new enquiry anyway?"). The new lead is then linked.

### Rule 2: Source traceability: AGREED (11 Dec)
- **Today:**
  - **Saved:** source, lead date + created time, campaign (feature 47), ad ids (Google: campaign id / name + form id; Facebook: form id + ad id). The website source = the landing-page name the form sends.
  - **Not saved:** medium / UTM.
  - **Gap:** the server still accepts a change to `source` and `leadDate` (both in `LEAD_EDITABLE`, `controllers/leadController.js`) with no history line. Only the edit form greys out Source.
- **Agreed:**
  - **UTM: only if the client asks** (changed 11 Dec, from "later"). **Not needed for SEO:** SEO is on the main website only (the client, 11 Dec). Each landing page already sends its own name as the source, so a page per ad / offer is enough, and the campaign rule can match on it. UTM matters only if paid ads send people to a page that ordinary search also reaches. If ever done, it needs both sides:
    - the client's landing page (their PHP) reads the tags from the address and sends them with the form
    - our website webhook saves them
  - **IndiaMART enquiry type** (direct enquiry / buy-lead / call (PNS) / catalog view / WhatsApp): save it as a field (today only in the history note text), so it can be filtered and counted in the funnel by source.
  - **Lock source and lead date** after a lead is created. Only the Company Admin / Sales Head can correct them, with old → new in the history (ties to rule 4).
  - **Optional, left for now:**
    - Google ad group / ad id (Google sends them; not kept)
    - Facebook campaign / ad set (needs an extra call to Facebook)
  - Google / Facebook / IVR / hand entry need no medium: it follows from the source.

### Rule 3: Ownership: AGREED (11 Dec)
- **Today:**
  - **Leads:** owner + hand-over log + auto-assign (done).
  - **KRA tasks:** assignee (done).
  - **Campaigns:** only `createdBy`. The campaign bells (budget, no leads, CPL jump) go to the heads.
- **Agreed:** an **Owner** on each campaign.
  - Defaults to the creator; the Company Admin / Marketing or Sales Head can change it.
  - The campaign bells go to the owner as well as the heads.
  - The campaign list shows an Owner column and can be filtered by owner.
- **Asked along the way: placing ads from the ERP.**
  - Google Ads API and Meta Marketing API can create and pause ads. IndiaMART can't: its API only gives leads.
  - **Not planned.** The client makes ads in their own Google Ads / Ads Manager. The ERP **reads** the results, as on slide 10 / phase 3: daily spend, clicks, impressions, leads.
    - Google Ads API reporting + Meta `ads_read`, same access as slide 2.
    - Until then, spend is a monthly hand entry.
  - A "Pause" button in the ERP only if the client asks: it needs `ads_management` + Meta App Review and full Google developer access.

### Rule 4: Audit trail: AGREED (11 Dec)
- **Today:**
  - **Leads:** every history line has the user + time. Old → new is kept only for status and stage. Assignment / campaign / notes are kept as actions. Other field edits leave no trace.
  - **Campaigns:** budget history is full. Edits to name, dates, pause / resume and match rule leave no trace (slide 10 asks for "Pause / resume / edit history").
- **Agreed:**
  - **Leads:** a history line with user, time and old → new when any of these changes:
    - mobile, alternate mobile, email
    - company name, contact person
    - product required, deal value
    - source, lead date (the rule 2 correction)
    - state, city
    - lost reason
    - One edit = one line listing every change ("Edited: Mobile 98… → 97…; Deal value ₹2,00,000 → ₹2,50,000").
    - Shown in the lead's existing history; no new screen.
  - **Campaigns:** an edit history (pause / resume, end date, name, product / region, match rule, owner), shown in the campaign details next to the budget history.
  - **Long text** (requirement description, quotation items): no old → new, only "Requirement text edited".

### Rule 5: No silent failure: AGREED (11 Dec). Build first among the slide 3 gaps
- **Today:**
  - **IndiaMART background pull (10 min):** server log only. A short outage heals itself (each pull asks for 3 days). A wrong / expired key fails every 10 minutes with nobody told; IndiaMART expires a key after 7 days unused.
  - **Facebook lead ad:** the webhook sends only the leadgen_id, and we fetch the details from the Graph API. If that fetch fails (expired page token, no page set up), the lead is **dropped** with a log line; Facebook won't resend. Facebook keeps leads for about 90 days, so they can be fetched again if we keep the id.
  - **Google Ads / website / IndiaMART push:** if their side breaks, nothing reaches us at all.
  - **IVR pull:** log only; caught up next pull.
  - **Sync buttons:** the error is shown to the person who pressed it.
- **Agreed:**
  1. **Integration log:** one record per pull / webhook: connection, company, time, OK / failed, leads saved, error. Removed after 90 days (TTL), so it stays small.
  2. **Retry:**
     - A failed Facebook lead keeps its id and is retried every 15 minutes for 24 hours.
     - After that, a **"Failed leads"** list with **"Retry now"**.
     - The IndiaMART pull already re-asks.
  3. **Bells to the CA + Sales Head:**
     - **Failing:** 2 failures in a row ("IndiaMART account 1: key rejected since 10:20"); at most once a day per connection, plus a "working again" bell.
     - **Gone quiet:** a connection that normally brings leads brings none for 48 hours ("No website leads since Monday"). Catches failures on their side.
  4. **Integration health card** on the Integrations page: last success, last failure + error, leads today, failed-leads count per connection.
  5. **Not here:** CSV fallback / manual reconciliation (slide 21) goes with the CSV import, later in the deck.

### Rules 6–7
- **6 Sales feedback:** built (feature 47).
- **7 Role security:** security row 16 (Marketing); findings first.

## Slide 4: the system map: AGREED (11 Dec)
- **The client's real sources** (the user, from the 10 Dec meeting):
  - **API:** IndiaMART (pull + push), Meta Ads (lead-ad webhook + Graph fetch), Google Ads (lead-form webhook)
  - **Landing-page webhook:** Website
  - **Made by hand in the ERP:** YouTube, Call / WhatsApp, Referral / Events
  - **SEO:** likely never used; the landing pages' source field covers the website.
- **Tracing ads:**
  - **Lead-form ads (Google / Meta):** the API sends their ids (`adRef`: Google campaign id / name + form id; Meta form id + ad id). The campaign rule links them, so they're fully traced today.
  - **Ads pointing to a landing page:** traced by the page name only. That's enough with one page per ad; UTM only if the client asks (rule 2).
- **Agreed:**
  1. **Hand-entry source list:** YouTube, Phone Call, WhatsApp, Referral, Event in the client's Lead Settings (the Add Lead form reads `AdminSettings.leadSources`). A settings task, no code. Production's current list still to be checked (a prod read, when the user says so).
  2. **Events:** already covered: a campaign on the "Event" platform, with the stall cost as spend; leads entered by hand get linked to it. Referral: the lead's Reference field. Nothing to build.
  3. **Exceptions panel** (one list of open problems on the Sales Funnel dashboard): optional, later. Worth doing after the rule 5 integration alerts.
  4. **IVR (Acefone): not in use** (the user, 12 Dec: the client uses a different platform). The rule 1 IVR change is dropped.

## Slide 5: the 8 core modules: AGREED (11 Dec)
- **1 Marketing Library: REDESIGN** (the user, 11 Dec). Correction: on 10 Dec it was read as "not built". What's there:
  - **Upload Content** (`/marketing/upload`, `pages/marketing/Upload.jsx`): one product item, **1 image + 1 video + 1 PDF brochure**. A new upload replaces and deletes the old one (`uploadItemMedia`, `controllers/marketingController.js`). No titles, no history, no general files.
  - **Sales side** (`pages/sales/MarketingContent.jsx`): search an item, see / share those 3 files.
  - **Library page** (`/marketing/library`, `MarketingAsset` model: many files, category, product, tags, version, share count): **not in the menu, and nothing uploads to it**, so it's always empty. The Sales Requests "matching assets" search uses it, so it always finds nothing. The Categories page only serves it.
  - **Limit:** 50 MB a file (`middleware/marketingUpload.js`).
- **First idea for the redesign** (logic note to come, after the deck):
  - One library, many files: title, type, product(s), category, tags, who / when.
  - **Types:** photos, videos, brochures / catalogues, spec sheets, ad creatives, certificates, company profile, testimonials / site videos.
  - Organised by product (Product Master item / group) plus general files.
  - **Versions:** the current one + history.
  - **Sales:** "Material for this product", from Leads too; share by WhatsApp / email with the share log.
  - **Reuse `MarketingAsset`;** move the items' existing image / video / brochure into it.
  - **Video:** a YouTube / Drive link as well as an upload, because of disk space.
- **Must-have: the "Main photo (quotation)" marker** (the user, 11 Dec).
  - `item.image` is used ERP-wide: the quotation PDF (`pages/sales/Quotation.jsx` ~1966) and its product list, product pickers, order forms, inventory lists, the item view.
  - It's set from Upload Content **and** from the Product Master / inventory item form.
  - **The marker:**
    - One photo per product is marked "Main photo (quotation)".
    - Marking it writes `item.image`, so everything shows it; marking another moves the badge.
    - Deleting the marked one asks which photo becomes main (or none).
    - The same for the brochure: one marked "Current brochure" (`item.brochureUrl`, also settable from the item form). That's the file Sales sends with one click.
  - **To decide in the logic note:** if the Product Master form changes the image after Marketing marked one, does the later change win (shown as "Main photo set from Product Master"), or is Marketing the only place to set it?
- **Modules 2–8:**
  - **2 Campaign Manager:** discussed at **slide 10**, which has the full list. Campaigns also come up on slides 16 (dashboards), 18 (tables incl. daily metrics), 20 (paused / rejected / delivery-drop alerts), 22 (reconcile spend with leads), 24 (approvals).
    - **Built (feature 47 slices 3–4):** platform, objective, product, region, monthly budget, dates, budget approval / history, spend, leads → Billed, CPL, ROAS, 3 bells.
    - **Agreed today:** owner (rule 3), edit history (rule 4).
    - **Not built:** ad set / ad / creative, audience, keywords, daily clicks / impressions, delivery alerts. Most need the Google / Meta read access.
  - **3 Lead Capture & CRM:** built (+ the slide 2–3 gaps).
  - **4 Website & Landing Pages:** **the client's own work, not this ERP** (the user). Leads per landing page already show in the funnel by source.
  - **5 SEO: settled (11 Dec).** The client uses an **SEO agency**, **on the main website only, not on the ad landing pages** (the client, via the user). So the source tells SEO leads apart, and **no UTM is needed**. Earlier reasoning:
    - **If SEO and ads share the landing pages,** search leads and ad leads arrive with the same source, so **UTM becomes needed** (rule 2's "only if the client asks" case).
    - **If they're on separate pages,** the source field is enough.
    - **No SEO module either way:**
      - the agency's fee → a campaign on the existing "SEO" platform (CPL for SEO)
      - the agency's work → KRA tasks
      - rankings / traffic stay in the agency's reports and Google Search Console
  - **6 Content Calendar:** skip for now. Agency posts / reels can be KRA tasks; build only if the client asks.
  - **7 Agency & Task Control:** discussed at **slide 13** (the full list; slide 14 = task rules).
    - **Built (feature 47 slice 4, decision C):** the agency has no login; its jobs are KRA tasks of the Samtek person who handles it (proof attached, reviewed and scored, feature 46); recurring reports are routine duties; its bill is a Marketing Expense.
    - **Real gaps:**
      - pay the bill only after the work is delivered (not linked today)
      - a simple agency record with its monthly scope
  - **8 Analytics & ROI:** built (Sales Funnel + Campaigns).

## Slide 6: lead capture: AGREED (11 Dec)
- **Already covered:**
  - **Channels:** settled on slide 4.
  - **Auto capture:** webhook / API with lead id + time + source, built.
  - **Manual entry:** built.
  - **Source / campaign / product / city / time:** rule 2 + slide 2.
  - **Unassigned alert + assignment SLA:** built (feature 47 slice 1 bells, feature 49 auto-assign + "not auto-assigned" bell).
  - **Failed captures:** rule 5's "Failed leads" list.
- **Agreed:**
  1. **Clean the mobile and email on every source, built together with rule 1:** digits only, last 10 for Indian numbers, email in lower case.
     - IndiaMART / Google / IVR already keep the last 10 digits.
     - **The website webhook only trims** (`controllers/leadController.js` ~1809), so "+91 98765-43210" is saved as typed and rule 1's matching would miss it.
     - Hand entry checks for 10 digits.
  2. **Lead CSV import: build** (medium). For exhibition / dealer lists, or catching up after an outage.
     - Validates every row; an error report of skipped rows with the reason.
     - Applies rule 1 (repeats linked); one source / campaign for the whole file; auto-assign on each lead.
     - Follows the existing bulk-import pattern (`services/bulkImport/`, which has no leads today; feature 45 was a one-off script).
  3. **Consent / opt-in: later, only if the ERP itself ever sends bulk WhatsApp / email.** India's DPDP Act would then need a consent record with its source.
  4. **Missing-field exception list: skip.** Rule 5 covers failed captures. A "No mobile" filter on Leads (IndiaMART leads with no mobile are saved as `0000000000`) only if wanted.
  5. **Unassigned alerts:** built. The dev-only gap (dev test-1 not split, so old leads have no `result`) is still open from the 10 Dec handover.

## Slide 7: the lead's fields: AGREED (11 Dec)
- **Already there:**
  - **Identity:** all.
  - **Attribution:** source, campaign, ad ids, landing page. Medium / UTM per rule 2. **Keyword: skip** (Google lead forms don't send it).
  - **Requirement:** product required + the qualification fields (capacity, material, industry / output, budget, timeline). Product from the Product Master is the slide 2 decision.
  - **Location:** all.
  - **Ownership:**
    - salesperson / current owner + hand-over log
    - "created by" = the history's first line ("Lead Created" + user); automatic leads are known by their source
    - **Named teams: skip** (auto-assign uses lists of people, enough for 4 salespeople)
  - **Progress:** all (stage, last activity, first contact, next follow-up, notes, result + lost reason).
  - **Control:** created / updated times. Consent: slide 6 (later). Duplicate link: rule 1. Audit: rule 4.
- **Agreed: a "Money" strip on the lead card** (small).
  - Shows quotation value → order number + value → Billed (Pakka) → Collected, linked to the order / bill.
  - Today the lead keeps only the quotation number + final amount (`quotation`, `quotationFinalAmount`). The order links back by `Order.leadId`. Billed / Collected exist only in the Sales Funnel.
  - Reuses the funnel's per-lead figures and follows the money rule (Pakka only, cash hidden). Who sees it is decided in its logic note.

## Slide 8: the lead's path and status: AGREED (11 Dec)
- **The slide's steps vs ours:**
  - **New, Contacted, Qualified, Quotation, Won / Lost:** built (feature 47 funnel steps + results).
  - **Collection:** built (funnel money: Billed (Pakka) → Collected).
  - **Assigned:** recorded (assigned time + unassigned bell). Not a funnel step: with auto-assign it would be ~100%.
- **"A reason + history on every status change":** built. Lost needs a reason; reopening (Sales Head) and reassigning need a reason; stage / status changes are kept old → new.
- **Agreed:**
  1. **Opportunity** (technical discussion / site visit): **a stage, no code.** The client said Sales already has what it needs (meeting, 10 Dec). The client adds e.g. "Technical Discussion / Site Visit" to their stage list (Lead Settings) between Qualified and Quotation; the funnel counts it under Qualified.
  2. **A Nurture reason: include (small).**
     - A short required list, editable in settings like the lost reasons: Project on hold / Budget next year / Waiting for land, licence or loan / Other (+ a note).
     - Today Nurture needs only the "come back on" date.
     - The funnel shows why leads are parked.
  3. **Lost-reason groups: include (small).**
     - Each lost reason gets a group, set once in settings (CA / Sales Head): **Not qualified / No response / Lost to price or terms / Other**.
     - **Nothing changes for Sales:** same button, same 16 reasons; salespeople never see the group.
     - **For the reports:** the funnel's lost-reason report shows the groups **per source and per campaign** (e.g. "IndiaMART: 45% Not qualified"). That's rule 6's lead-quality signal to Marketing.
     - **Starting map** (to confirm in the logic note):
       - **Not qualified:** Junk Enquiry, Irrelevant Product Enquiry, Low / Retail Quantity, Invalid Contact Number, Not Potential, Duplicate Leads
       - **No response:** Client Is Not Responding, Quoted But Delaying Decision
       - **Lost to price / terms:** Quoted Price Is High, Freight Charged Are High, Payment Term Is Out Of Scope, Purchased From Local Vendor, Payment Not Received
       - **Other:** Legal Issue, Delivery Location Is Out Of Scope, Client Dropped His Purchase Requirement, the company's own reasons until grouped

## Slide 9: qualification: AGREED (11 Dec)
- **Already built (feature 47 slice 1):**
  - **Fit:** product, industry, capacity + unit, material, output, machine material, automation.
  - **Intent:** timeline, budget, decision maker, readiness, new plant / expansion.
  - **Qualified stage** needs capacity + timeline.
  - **Not qualified:** Lost + reason (slide 8's "Not qualified" group).
- **The client's intent** (meeting, via the user): Sales already marks Hot / Warm / Cold; **make that data useful for Marketing.** Today the label is picked by hand and nothing reports on it.
- **Agreed (the user: "with your pick"):**
  1. **Save the first warmth label:** the first Hot / Warm / Cold a salesperson gives, and its date, kept on the lead.
     - **Why the first:** it's the lead's quality as Marketing delivered it. A later change (Hot → Cold after a slow follow-up) is Sales' data and stays on the lead card / Leads filters.
     - Also, Won overwrites the status, so the warmth would be lost otherwise.
     - **Old leads:** filled in from their history (status changes are kept old → new).
     - **Label mapping (my pick):** Star Lead counts as **Hot**. New / Pending / Followup = "Not labelled yet".
  2. **"Lead quality" breakdown in the Sales Funnel**, by source, campaign, product and state: Hot / Warm / Cold / Not qualified (slide 8 group) / Not labelled yet, as % of leads.
     - **A "First label / Current label" switch** (my pick: include; first label is the default).
  3. **Campaigns page:** a **Hot %** column and **cost per Hot lead** (spend ÷ Hot leads, first label), next to the CPL.
  4. **Dropped / left out:**
     - **Suggested label** from the qualification answers: left out for now (my pick); only if labels prove inconsistent between salespeople.
     - **Follow-up limit per label:** dropped (a Sales rule, not what the client asked).
     - **Nurture sequence** (automatic messages): skip; the ERP sends no bulk messages.

## Slide 10: campaign management: AGREED (11 Dec), the API phase likely, to confirm with the client
- **Built / agreed already:**
  - **Built:** platforms (9 incl. YouTube / Event / SEO), objective, product, location, monthly budget, dates, pause, budget approval + history.
  - **Agreed:** owner (rule 3), edit history (rule 4). UTM: rule 2.
- **Skip:**
  - **Daily budget:** set inside Google / Meta; our monthly budget is the company's control.
  - **Audience, keywords:** live in the ad account and change often.
- **The API phase (the one real item):** the ERP reads each campaign's (and ad set's / ad's) **daily spend, clicks, impressions, leads** from the Google Ads / Meta accounts.
  - **This also gives:** the hierarchy, daily figures, "delivery drop / ad rejected" alerts (slide 20), the agency check (slide 13), and no more hand entry of spend.
  - **Read only:** never change or spend.
  - **The user (11 Dec):** the client will most probably give access; not asked yet.
- **What it takes:**
  - **Google Ads (checked on Google's pages 11 Dec; this corrects what was said earlier the same day):**
    - **Developer tokens were retired on 9 Sep 2026.** Access is now a level on a **Google Cloud project**, applied for on the Cloud Console's Google Ads API Overview page.
    - **No manager (MCC) account is needed any more.**
    - **Our side** (one project serves every company on the ERP):
      1. Make a Cloud project and enable the Google Ads API (this gives Test access: test accounts only).
      2. Apply for **Explorer**: usually approved automatically. It allows 2,880 operations a day on real accounts, reporting included, which is enough for a daily sync.
      3. Credentials: a **service account** (simplest for a server).
      4. **Basic** (15,000 a day) only if ever needed: brand verification of the project + a short use-case form; automated, minutes. **Standard** (a manual audit, about 10 business days) is not needed.
    - **The client's side:**
      - An **admin** of their Google Ads account adds our service account's email as a user with **Read only** access (Admin → Access and security → Users).
      - They give the **10-digit customer id** (no hyphens), and the manager account id too if they reach the account through one (e.g. the agency's).
      - If the agency is the admin, the agency must do it.
  - **Meta:**
    - An app with **`ads_read`**. An app in the client's own Business Manager reading only its own ad accounts usually needs only basic access; full App Review is mainly for reading other businesses' accounts.
    - The client makes a **System User** with view access to the ad account + a non-expiring token, and gives the **ad account id** (`act_…`).
    - **Check:** our Facebook lead connection already uses a Meta app + page token. If it's live for the client, the app may only need `ads_read` added.
  - **Questions for the client:**
    - Who is admin of their Google Ads account? Do they have a manager (MCC) account, or does the agency hold it?
    - Who is admin of their Meta Business Manager / ad account: the client or the agency? (Slide 13: the accounts should be Samtek's.)
    - Are they OK with view-only access?
- **Later, small:** after the library redesign, a campaign lists which library creatives it uses (the ad copy stays in the ad account).
- **Until the API:** monthly spend by hand, as today.

## Slide 11: website, landing pages, SEO: AGREED (11 Dec), tracking only; SEO settled
1. **Landing page tracking: ours, built.** Each landing page sends its name as the source, so the funnel shows leads → qualified → quotation → orders → Billed per page. Making / editing / versioning pages is the client's work.
2. **Website health** (form test, speed, broken links, SSL, uptime): **the client's / agency's work**, for landing pages and the main website. Ours: rule 5's "no website leads for 48 hours" bell.
3. **SEO workspace** (keywords, rankings, Search Console clicks / impressions, technical fixes, backlinks, content plan): **the SEO agency's work, not ERP.**
4. **SEO business result** (organic leads → qualified → orders, by product / location): **ours. The client answered (11 Dec): SEO is on the main website only, so main-website leads = SEO; nothing to build, no UTM.** To check: does the main website's enquiry form send leads to our website webhook, and under what source name?
   - SEO on its own pages / the main website: the source tells us; nothing to build.
   - SEO on the same landing pages as the ads: UTM needed (rule 2).

## Slide 12: content: AGREED (11 Dec), approval before publishing, built into the library redesign
- **The slide's centre** (the user's reading, agreed): **nothing goes public without review and approval.**
  - The 7 stages (idea → brief → production → approval → publishing → performance → reuse) are the life of one piece of content.
  - **Content ownership:** owner, reviewer, final approver.
  - **Brand control:** logo, product claims, technical specs, language approved.
- **Agreed: the approval flow lives in the library** (not KRA review, which scores a person's work):
  1. **Upload as Draft:** the Marketing person uploads it, incl. what the agency sends.
  2. **Review:** the reviewer (e.g. Marketing Head) approves, or rejects **with a comment**. The fix is uploaded as v2 and goes back to review.
  3. **Final approval where needed:** e.g. the Company Admin, or a technical person for specs / claims. Who approves which type = a setting (to settle in the library logic note).
  4. **Only Approved files** can be shared by Sales or marked **"Published"**: platform, date, URL, who posted. That gives the record "approved by X on …, posted on … on …".
  5. **Idea / brief / production:** KRA tasks (or a planned date on the draft).
  6. **Performance** (views, reach): stays on the platforms.
  7. **A calendar view:** only if the client asks.

## Slide 13: agency and team control: AGREED (11 Dec), a small "Agencies" page
- **Today:**
  - The agency has no login (the client, 9 Dec); its jobs are KRA tasks of the Samtek person who handles it.
  - Its bill is a Marketing Expense, with **no approval step and no agency field** (`models/MarketingExpense.js`: category + optional campaign only).
- **Agreed: an "Agencies" page under Marketing** (medium):
  - **The agency:** name, contact, services (Ads / SEO / Social / Website), start date, monthly fee, the Samtek person handling it, Active / Exited.
  - **Monthly scope:** lines with quantities and due dates ("Reels 12, Blog posts 4, Google Ads management 1").
  - **Acceptance = approved in the library (slide 12):** agency content approved there counts as delivered ("Reels: 10 of 12").
  - **Ad accounts stay with Samtek:** an item on the agency's checklist (e.g. "Google Ads: agency Standard access, Samtek admin").
  - **Verify the agency's report:** the agency's campaigns are tagged to it; the page shows the ERP's own figures (leads, qualified, CPL, Hot %) for them. The platform figures come with the Google API (slide 10).
  - **Exit handover (the client's idea, meeting 10 Dec):**
    - A **"Given to the agency" list**: item (page roles, ad-account access, website login, brand kit, photos, domain access…), date given, given by.
    - On exit, Marketing ticks each **"Taken back / access removed"** with date + who.
    - The agency can be marked **Exited** only when all are ticked, or with a written reason.
  - **Reviews (daily / weekly / monthly):** no new screens. The Sales Funnel / Campaigns filtered to the agency's campaigns; a weekly review can be a KRA routine duty.
  - **Unchanged:** the agency's jobs stay KRA tasks; no agency login.
- **Invoice approval: INCLUDE, light** (my pick; the user: "note it with your pick"):
  - **Why:** the slide asks for it; the agency bill is the biggest recurring marketing cost; without a check it gets paid for undelivered work.
  - **Only agency bills** (an expense tagged to an agency + month) need approval. Other marketing expenses stay as today, so small costs aren't slowed.
  - **One approval, the Company Admin's:**
    - The approver sees the month's scope vs delivered ("12 reels, 10 delivered") beside the bill.
    - Approving a short delivery needs a note.
    - Reject needs a reason.
  - **Same pattern as the campaign budget approval** (feature 47 slice 4): a Marketing Head's / employee's entry waits for the Company Admin; the Company Admin's own entry applies at once.
  - **A waiting bill:** shown as "₹… waiting" and **counted in campaign spend / CPL only once approved**.
  - **Payment itself is unchanged** (Accounts pays as today). The approval is the "OK to pay" record.

## Slide 14: task, approval, accountability: AGREED (11 Dec), our KRA Task Management
- **This is our task management** (KRA tasks, features 25 / 46), written for Marketing's work but general. Already built:
  - owner + shared helpers
  - brief / submission files
  - priority (Low / Medium / High / Critical)
  - start + due + reminders; due changes with a reason
  - status: Assigned / In Progress / Submitted / Rework / Accepted, plus Blocked with a reason
  - the review (who, decision, rating, note, time)
  - closure: accepted by + time
  - the 9:30 bells: overdue → the owner; overdue + blocked → the giver
- **Approval rule:**
  - budget ✓ (campaign budget approval)
  - public claim → the library approval (slide 12)
  - vendor commitment → the agency invoice approval (slide 13)
  - discount = a Sales / quotation matter, outside Marketing
- **Agreed (my pick, both small; for every department's tasks, since KRA tasks are shared):**
  1. **A task number** (e.g. T-0042), per company, shown on the task and searchable. Existing tasks get numbers once.
  2. **The third escalation step:** a task still overdue after **N working days** (setting, default 3) sends **one** bell to the department head / Company Admin.
     - Owner → giver → management, as the slide asks.
     - Once per task (not daily); leave days respected like the other KRA bells.

## Slide 15: marketing KPIs: AGREED (11 Dec)
- **Built** (Sales Funnel, feature 47 slice 2; Campaigns, slice 3):
  - spend + "Other marketing cost"
  - CPL, Qualified CPL (CPQL)
  - lead quality tile
  - first response (median + % within the limit, per salesperson)
  - lead → order %
  - Billed (Pakka) as revenue ("order value" = the open slide 2 money-rule question)
  - Collected
  - ROAS with its formula in the ⓘ
- **Agreed (all small):**
  1. **"Valid leads" for lead quality %:** leads lost as **Junk Enquiry, Duplicate Leads, Invalid Contact Number** leave the base ("of real enquiries, X% qualified"). Junk stays visible in slide 8's "Not qualified" group.
  2. **Spend split:** media / campaign spend vs agency fees as two tiles. Comes with the slide 13 Agencies page (agency bills tagged to the agency).
  3. **Attribution written in the ⓘ:** "a lead's order and money count for the source and campaign the lead arrived with (first source)". That's how it works today.
  4. **Platform conversions vs ERP orders, side by side:** with the Google API phase (slide 10).

## Slide 16: four dashboards: AGREED (11 Dec), mapped to our roles
- **Our roles** (the user): Marketing has only **Marketing Head** and **Marketing Employee**, plus the **Company Admin**.
- **Found:** the current Marketing Dashboard (`pages/marketing/Dashboard.jsx`, `getDashboard` in `controllers/marketingController.js`) shows only library counts from the empty `MarketingAsset` library (slide 5), so **it shows zeros**.
- **Agreed:**
  1. **Management → the Company Admin:** a **"Marketing" card** on the Company Admin dashboard (feature 42, which today shows only leads → converted → conversion %).
     - This month: budget vs spend, qualified leads, orders, Billed (Pakka), Collected, ROAS.
     - Money rule applies; links to the Sales Funnel.
  2. **Marketing Head → rebuild the Marketing Dashboard page** from what exists:
     - **This month:** spend vs budget, leads, qualified, CPL, CPQL, Hot %, Billed
     - **Campaigns needing attention:** over budget, no leads, CPL jump
     - agency scope progress (slide 13); library files waiting for approval (slide 12)
     - the team's overdue / blocked tasks
     - integration health (rule 5)
     - The old library counts move to the library page.
  3. **Marketing Executive → the Marketing Employee:** no separate dashboard. A **"My work"** section on the same page: campaigns I own (rule 3), my drafts sent back, my tasks due.
  4. **Sales Manager: not now** (the user). The Sales Head already has the Sales Funnel + Leads page.
- **Filters:** date, product, location, source, owner. The Sales Funnel has them; the dashboard's tiles link there.

## Slide 17: links to other departments: AGREED (11 Dec)
- **Sales / CRM:** built (feature 47); Marketing sees it in the funnel.
- **Management** (approvals, targets, budget, audit, review): built / agreed (budget approval, targets, rule 4, slide 16).
- **Accounts:**
  - **No new payment page.** Today a Marketing Expense is a plain cost record (category, amount, date, notes, campaign): **no payment, bank, UTR or vendor**. Vendor payments (`models/VendorPayment.js`: mode, reference no. / UTR, bank account → the bank ledger) are tied to purchase bills (PO / invoice) or go to advance / credit.
  - **Who Marketing pays:**
    - **The agency:** the main case, by bank transfer with a UTR.
    - **Other marketing vendors:** video shoot, printing, influencer.
    - **Google / Meta ad spend:** charged automatically by the platform to a card / prepaid balance, so **no payment entry**, only the reconciliation.
  - **Agreed approach (to confirm with the client):** the agency is a **vendor** in Accounts.
    1. Its bill is approved by the Company Admin (slide 13).
    2. Accounts sees it "approved to pay" and pays through the **existing vendor payment flow** (bank, UTR, passbook).
    3. The Agencies page shows "Paid on …, UTR …".
  - **To check in the logic note:** vendor payments are built around purchase bills; an agency bill may need a small **"service bill"** kind a vendor payment can settle.
  - **Questions for the client:**
    - Do they pay the agency from the same bank account(s) as in the ERP's Accounts?
    - Do they want agency / marketing-vendor payments in the ERP's books, or only an "approved to pay" record?
    - How is Google / Meta ad spend paid: card, prepaid, or the agency pays and bills Samtek? If the agency bills it, its bill includes ad spend and the reconciliation must allow for that.
  - **Ad spend reconciliation: with the Google API phase.** Per campaign per month, "Google says ₹X spent" next to "bills entered ₹Y", flagged above a set difference. A comparison, not a payment.
  - **Customer collection:** built (funnel Collected).
- **Production:**
  - **"Coming demand" tile: OUT** (the user, 11 Dec).
  - Delivery estimate (for Sales) already exists.
- **Purchase: skip.** Not Marketing's business for a machinery maker; cost changes flow through the BOM price push.
- **Service (include, small):**
  - A complaint closed **"Satisfied"** (Complaint closure: `isSatisfied` + feedback) shows in a **"Happy customers"** list for Marketing, as a source for **testimonials** (a video / quote goes into the library as a "Testimonial").
  - **Complaints per product** on the Marketing Dashboard: a warning before promoting a product.
  - Repeat demand = rule 1's repeat-buyer link.

## Slide 18: database structure: NOTED (11 Dec), our own design
- **The user:** an illustrative structure only; how the code is built is up to us. Our design (MongoDB, history inside the record) covers every table:
  - **`marketing_campaigns`** → `Campaign` (owner per rule 3)
  - **`marketing_ads`** → the Google API phase (slide 10): ad sets / ads read from the platform
  - **`marketing_assets`** → `MarketingAsset`, the library redesign (slides 5 + 12: approval status, versions, the main-photo marker)
  - **`leads`** → `Lead`
  - **`lead_activities`** → the lead's history + notes (user + time each), next follow-up date
  - **`lead_attribution`** → on the lead: source, campaign, ad ids; one touch = the first source (slide 15's ⓘ); UTM only if asked (rule 2)
  - **`marketing_tasks`** → `KraTask` (task number per slide 14)
  - **`marketing_daily_metrics`** → a new collection with the Google API phase: one row per campaign per day
  - **`audit_logs`** → rule 4: old → new inside the lead's / campaign's own history
  - **`integration_logs`** → a new collection (rule 5), kept 90 days (TTL)
- **The standing rules apply to every new collection:**
  - indexed, bounded queries; server-side pages for growing lists
  - no Mongo transactions (dev and prod are standalone)

## Slide 19: security, backup, error handling: AGREED (11 Dec)
- **Already covered:**
  - **Roles:** Company Admin, Marketing Head / Employee, Sales, per-page view / add / edit / delete ticks ("Viewer" = view-only ticks); agency: no login.
  - **Field history:** rule 4. **Failures:** rule 5. **Import errors:** slide 6.
  - **Backup:** feature 40 (nightly, retention, real restore tested 2 Dec).
  - **Keys never shown:** feature 37: "••••1234"; only a few revealable by the Company Admin.
- **Least privilege:** security row 16 (Marketing), next in the security list. Already noted: Marketing Expenses routes have no permission check; `createLead` copies the whole request body.
- **Agreed (include, small):**
  1. **A login log (whole ERP):** who, when, device / IP, success or failed; kept e.g. 180 days; the Company Admin sees it per person. Today only `User.lastLogin`.
  2. **A report footer line** on every report / CSV export: "Generated <date time> IST · Filters: … · Source: ERP leads".
- **Lead delete: no screen deletes a lead** (the user, checked).
  - The client's `leadApi.delete` (`api/leadService.js`) has no caller.
  - **But the server route is still there:** `DELETE /api/leads/:id` (`deleteLead`, guarded only by the 'sales / leads / delete' tick). It **removes the lead completely**, with no record. Anyone with that tick can call it directly.
  - **Recommendation:** remove the unused route (and the unused client function), so a lead can only be marked Lost, never deleted. That meets "no silent deletes" with nothing new to build.
  - **A security finding:** goes into row 16, fixed only on the user's word.
  - So the "Deleted leads store" idea is dropped.
- **Skip / later:**
  - **Export logs:** no lead list export exists; the funnel exports totals only. Only if a lead export is ever built.
  - **Consent / opt-out, retention / deletion policy:** later, with consent (slide 6).

## Slide 20: automatic alerts: AGREED (11 Dec)
- **Built (feature 47 / 49, KRA):**
  - **Lead unassigned:** the Sales Head's 9:32 bell + feature 49's "Lead not auto-assigned". **Stays with the Sales Head only** (the user: assignment is Sales' job, not Marketing's).
  - **Slow response:** the owner ("not contacted yet") + the Sales Head ("not contacted in time"), office hours.
  - **Budget anomaly:** "Budget used up" → Marketing Head + Company Admin.
  - **Overdue task:** KRA 9:30 → owner + giver, plus slide 14's management step.
  - **Missing feedback:** "no follow-up date" (owner) + "no activity for 7 days" (owner + Sales Head).
  - **Thresholds configurable:** the Company Admin's lead rules card. New thresholds go there too.
- **Agreed (small):**
  1. **Tracking failure:** rule 5's bells also go to the **Marketing Head** (with the Company Admin + Sales Head).
  2. **Campaign issue:**
     - The "no new leads" bell also goes to the **campaign's owner** (rule 3).
     - Paused / rejected / delivery drop come with the **Google API phase**.
  3. **Low lead quality: a new monthly bell** (first working day, like the CPL bell).
     - For each source / campaign with at least N leads last month whose **qualified %** is below the threshold (e.g. "Google Ads – Besan: 8% qualified (40 leads)").
     - Goes to the Marketing Head + Sales Head.
     - The threshold and N go on the lead rules card.

## Slide 21: the roadmap: OUR BUILD ORDER AGREED (11 Dec; the user: "we decide the order ourselves, I'll go with your roadmap")
- **The client's phases vs today:**
  - **Phase 1** (capture, CRM, sales link, roles, tasks): built; today's gaps are batch A.
  - **Phase 2:** campaigns / budget / agency tasks built; UTM not needed; content approval = batch C.
  - **Phase 3:**
    - Google / Meta APIs = batch F
    - **WhatsApp / call tracking: skip** (entered by hand, slide 4)
    - website monitoring = the client's work + our "gone quiet" bell
  - **Phase 4:** ROI + product / location insights built (funnel); SEO = the agency's; **forecast: skip for now** ("after reliable data").
- **Proposed order** (each batch: logic note → decisions → plan → build):
  - **A: lead safety + clean data:**
    1. no silent failure (rule 5)
    2. repeat-buyer link + mobile / email cleaning + hand-entry warning + unique buyers (rule 1, slide 6)
    3. lock source / lead date + IndiaMART enquiry type (rule 2)
    4. audit old → new + campaign edit history + campaign owner (rules 3, 4)
  - **Batch A BUILT 12 Dec** as features 50 (no silent failure), 51 (repeat-buyer link), 52 (source lock + IndiaMART type), 53 (lead field history + campaign owner / edit history). Production backfills (51, 52) are deploy steps.
  - **B: Marketing reporting:**
    - nurture reason + lost-reason groups (8)
    - first warmth label + Lead quality + Hot % / cost per Hot lead (9)
    - valid leads + attribution ⓘ + report footer (15, 19)
    - Money strip (7)
    - low-quality bell + campaign owner bells (20)
    - Marketing Dashboard rebuild + My work + CA Marketing card (16), last
  - **Batch B BUILT 12–14 Dec** as features 54 (Nurture reason + lost groups), 55 (first label), 56 (valid leads + report footer), 57 (Money strip), 58 (low-quality bell), 59 (Marketing Dashboard + My work + the Company Admin’s card). On hold in it: cost per Hot lead, and Billed / ROAS for the Marketing roles (the client’s money answer). Production backfill: feature 55 (a deploy step).
  - **C: Library:** redesign + main photo / current brochure + approval before publishing + Happy customers → testimonials (5, 12, 17).
  - **D: Agencies:** page, scope, exit checklist, invoice approval, payment via vendor flow (13, 17). **Needs the client's payment answers.**
  - **E: smaller general items:** task number + management escalation (14), login log (19), lead CSV import (6).
  - **F: Google Ads API** (when access is given): daily metrics, ad hierarchy, spend reconciliation, platform conversions, paused / rejected alerts; then Meta.
  - **Separate track:** security row 16 (Marketing): 3 findings noted (Marketing Expenses routes, `createLead` body, the lead delete route). Fixes on the user's word.

## Slides 22–24: delivery (11 Dec), our work planning
- **22 Acceptance checklist:** each item maps to a decision above. Each batch's test roadmap covers its part; hand-worked totals as usual. "Go-live after critical tests + training + owner sign-off" = the client's process.
- **23 The client's 10 questions to the developer:** answered by today's decisions (sources / APIs, failure fallback, duplicate rule, one touch = first source, same lead id, money from Orders / Pakka bills / payments, live vs synced, permissions / audit, backup / monitoring). The timeline / training / support one = the user and the senior.
- **24 Decisions to finalise:**
  - **Answered:** approvals (budget, content, agency bills); source of truth (the ERP for leads / orders / collection; Google / Meta for spend once the API is in).
  - **SLA:** already settings (the lead rules card).
  - **For the user / client:** phase scope (slide 21), the owner of each module, the delivery dates.

## Waiting on the client (all slides)
- "order value" vs Billed (Pakka) (slide 2): **ON HOLD**, the client asks higher up whether Marketing sees money at all (12 Dec)
- Google Ads access: who is admin, MCC / agency, view-only (slide 10)
- Agency payment: same bank? in the ERP books? how ad spend is paid? (slide 17)
- Does the main website's form reach our ERP, and with what source? (slide 11)
- ~~Is IVR (Acefone) used? (slide 4)~~ **Answered 12 Dec: not in use** (the client uses a different platform). Rule 1's IVR change is dropped.
- Production's lead-source list in Lead Settings (slide 4: a prod read when the user says)

## Correction (12 Dec): the landing page doesn't send its source
- **Read in the client's pulverizer landing page** (`C:\Users\rahul\Downloads\index (3).php`, the 4 Dec copy):
  - The form **collects** `source = "google_ads_landing"`, `form_name`, `page_url`, **`gclid`** and **`utm_source / utm_medium / utm_campaign / utm_term / utm_content`** from the address (~line 5393, `collect`).
  - **But `crmPayload` (~5417) sends only:** name, mobile, product, capacity, timeline, country, requirement, city / state. The PHP forwarder's allowed list (~line 70) has no `source` either.
  - **So every lead from this page reaches the ERP as Source = "Website".**
- **What this changes:**
  - **Slides 4 / 11:** "each landing page sends its own name as source" is **not true** for this page today. With more than one landing page, the ERP can't tell them apart, and website ad leads can't be told from main-website (SEO) leads unless the main website sends something different.
  - **Rule 2 (UTM):** the page **already reads the UTM tags and gclid**; they're dropped before sending. Keeping them is a small change on both sides: add the keys to `crmPayload` and the PHP's allowed list; our webhook saves source (already supported) + page / form name + UTM / gclid.
- **Already handled by the user (12 Dec):** the client was told and given the latest field documentation (`docs/website-webhook-fields-2026-12.md`, which has `source` since 9 Dec). **Nothing to build on our side for the source**; waiting for the client to update the page.
  - **Advice to pass on:** a **distinct source per landing page** (e.g. "LP – Pulverizer") and a different one from the main website (e.g. "Website – Organic"), so ad pages and SEO stay apart in the funnel.
  - **UTM / gclid:** not in our webhook or the doc; stays "only if the client asks" (the page already reads them, so it would be cheap then).
- **The page's own fallback** (for feature 50): its PHP forwarder, then our address directly. On failure the visitor sees "Submission failed… call / WhatsApp"; an email copy goes out separately.

## Open, outside the deck: the "Manager" role (the user, 11 Dec)
- The client said a few days ago that **every department has its own manager**, and the manager's pages should be built per department.
- **Today "Manager" is one role across the whole ERP, with no pages of its own.**
- A role redesign for later (logic note first). A Sales Manager dashboard (slide 16) waits for it.
