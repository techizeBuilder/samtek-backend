# Feature 77: leads pushed in by the AI Bot (a webhook) (logic note)
18 Dec 2026.
- **The request (the user):** the company sells an **AI Bot** (a separate program, by subscription). Leads land in the bot's own leads page first; the AI reviews and organizes them, then **pushes each lead into this ERP**. The ERP needs an address (a webhook) that takes **every lead field the Leads page has**, so the bot can send whatever it knows.
- **Status:** **A–I DECIDED 18 Dec (the user): all as recommended.** **D2 decided the same day: the AI's label in its own field.** **BUILT 18 Dec** ([changes](77-ai-bot-lead-webhook-changes.md)); browser test next. **The guide for the bot's developer:** [77-ai-bot-webhook-guide.html](77-ai-bot-webhook-guide.html), **version 1.2 since 26 Dec** (the lead's ad: [what changed](77-ai-bot-webhook-1-2-changes.md)).

## Today (code read 18 Dec)
- **Push webhooks already in the ERP** (`routes/leadRoutes.js`, no login, a key in `?q=`): Website, IndiaMART, Google Ads, Facebook, IVR (`controllers/leadController.js`).
  - **The key** is kept per company in the integrations settings (`services/integrations/companyIntegrations.js`, `companiesWithKey`); Company Admin → Integrations makes and shows it.
  - **A lead is made by** `fanOutLeadToCompanies` (lead code, the company, auto-assign through the save hook with a `door`).
  - **Feature 50:** every call is logged (`recordRun`, the health page), a lead that fails to save is kept and retried (`keepFailed`).
- **The fields a person can fill** (`LEAD_EDITABLE` / `LEAD_CREATE` in `leadController.js`): contact, business, requirement, source, dates, notes, extra contacts, product picks.
- **Hot / Warm / Cold is not a field of its own: it is the lead's status** (`services/leads/warmth.js`). Feature 55 keeps the first and the latest of them (`firstLabel`, `lastLabel`) from status changes; feature 72's "New lead" = status New + stage N/A.
- **Auto-assign** (feature 49) has a "by source" mode over these doors: IndiaMART, Website, Google Ads, Facebook, IVR (`services/leads/autoAssign.js` `DOORS`).

## Decisions (18 Dec, the user: as recommended)
| | Question | Decided |
|---|---|---|
| **A** | The key | **One key per company,** made in Company Admin → Integrations → **AI Bot** (like Website): on / off, generate, show. Given to that customer's bot when they subscribe; switched off when the subscription ends (calls then get 401) |
| **B** | Fields | **Every field the Add Lead form has,** each optional except **mobile or email** (the list in the guide). Unknown fields ignored; what the ERP decides itself can't be sent (lead code, status / stage / result, the salesperson, quotations, payments, campaign, the repeat link, history) |
| **C** | Products | **The product name as text** (`productRequired`). When exactly one Product Master product or plant has that name / variant label, the ERP also links it (feature 68's picks); otherwise the text alone. A product list address for the bot: later |
| **D** | The AI's review | **The summary becomes a note** on the lead, by "AI Bot". **The label (Hot / Warm / Cold): see D2** |
| **E** | The salesperson | **The ERP's auto-assign** (feature 49), with a new door **"AI Bot"** for its "by source" mode. Without auto-assign: the people chosen on the AI Bot integration, as Website does |
| **F** | Source | **The bot sends where the lead really came from** (IndiaMART, WhatsApp, a call …); the ERP marks every such lead **"via AI Bot"** (its own field, filterable). No source → "AI Bot" |
| **G** | Sent twice | **The bot's own lead id** (`botLeadId`, required). The same id again (a retry) → "already created, LD-…", no second lead. A new enquiry from the same mobile is a new lead, linked as a repeat buyer (feature 51) |
| **H** | Many at once | **One lead, or up to 100 in `leads: [...]`.** The answer lists each: created / already there / failed and why |
| **I** | Changing a lead later | **Not in the first version** (create only) |

## D2: the AI's Hot / Warm / Cold — DECIDED 18 Dec (the user): option 1, its own "AI label" field; the status stays New
- **Why it matters:** the label is the lead's status. If the bot's "Hot" became the status, the lead would **not count as a New lead** (feature 72's New Leads card and follow-up rules), and the salesperson's first call (response time, feature 47) would start from a lead already marked.
- **Options:**
  1. **Recommended: its own field, "AI label"** (Hot / Warm / Cold), shown on the lead card and the list, filterable. **The status stays New**; the salesperson's own Hot / Warm / Cold stays the first label of feature 55 (so its quality report still measures the salesperson's judgment), and later a report can compare the AI's label with the salesperson's.
  2. **The status itself:** the lead arrives as Hot / Warm / Cold, and feature 55 counts the AI's label as the first label. Simpler, but the lead skips "New".
- **The bot's side doesn't change either way:** it sends `label`.

## How a call works (for the build)
- **`POST /api/leads/ai-bot-webhook?q=<key>`** (or the header `X-Api-Key`). JSON body: one lead, or `{ "leads": [ … ] }` (≤ 100).
- **Per lead:** check (mobile or email; `botLeadId`); already there by `botLeadId` in the company → "exists"; else make it (`fanOutLeadToCompanies`, door `aibot`): status New, stage N/A, source (sent or "AI Bot"), `viaBot: true`, `botLeadId`, the AI note, the history line "Created by the AI Bot", products linked when one fits.
- **Answers:** 200 with each lead's result (even when some failed); 400 a bad body; 401 a wrong or switched-off key; 413 more than 100.
- **Feature 50:** each call on the health page (channel "AI Bot"); a lead that can't be saved is kept and retried, its answer "received, saved shortly".
- **Speed:** a unique index on `{ companyId, botLeadId }` (only where set), so the "sent twice" check is one indexed read; nothing new on the Leads list query.

## The contract as given to the bot's developer (the guide, v1, 18 Dec): the build must match it
- **Address / key:** `POST /api/leads/ai-bot-webhook`; key in `X-Api-Key` (preferred) or `?q=`; one key = one company.
- **Field names = the Lead's own names** (camelCase): `botLeadId` (required, ≤ 100 chars), `mobile` / `email` (one required; mobile: `+91`, spaces, dashes removed), `contactPerson` (blank → "AI Bot Lead"), `companyName` (blank → the contact person), `designation`, `alternateMobile`, `alternateEmail`, `address`, `city`, `state`, `pincode`, `country` (blank → India), `website`, `contacts[]` (`contactPerson` required in each), `customerType`, `gstNumber`, `pan`, `iec`, `tan`, `cin`, `profile`, `reference`, `productRequired` (blank → "General Enquiry"), `describeRequirements`, `industry`, `capacity`, `budget`, `purchaseTimeline`, `source` (blank → "AI Bot"), `leadDate` (`YYYY-MM-DD` India day, not future; blank → today), `label` (Hot / Warm / Cold, any case; else ignored), `summary` (a note by "AI Bot", ≤ 5,000), `notes[]` (strings, a note each), `nextFollowUpDate` (`YYYY-MM-DD`, today or later).
- **Text:** trimmed; cut at 1,000 characters (5,000 for `summary`, `describeRequirements`). Empty string = not sent. Unknown fields ignored.
- **Answers:** 200 `{ success, results: [{ botLeadId, result: created | exists | queued | failed, leadCode?, message? }] }` in the order sent; 400 not JSON / no lead; 401 key; 413 > 100. `queued` = feature 50's kept-for-retry.
- **Guide:** [77-ai-bot-webhook-guide.html](77-ai-bot-webhook-guide.html) (also a claude.ai artifact, owner only: https://claude.ai/artifact/XoCbKtPavNGRemUGb7SdB9). **A change to the contract → a new guide version.**

## Added to the contract since
- **1.1 (23 Dec):** `leadDate` may carry the time.
- **1.2 (26 Dec), for the marketing rework ([81](81-marketing-rework-logic.md)):**
  - **`ad`**, one object, saved as the lead's `adRef`: `platform` (`meta` / `google`), `campaignId`, `campaignName`, `adSetId`, `adSetName`, `adId`, `adName`, `formId`, `formName`, `gclid`. Numbers are text, digits only (Meta's are longer than a JavaScript number can hold). A part that can't be used is left out and named in `warnings`; it never fails the lead.
  - **`enquiryType`**, for IndiaMART leads only: its `QUERY_TYPE` code, or the ERP's own word for it (feature 52).
  - **The answers** get `adSaved` (only when an `ad` was sent) and `warnings`. Without them they are as in version 1.
  - **Decision I (create only) has one exception:** the same lead sent again gets the ad details it still misses. Nothing else changes, and when a saved number differs, nothing is added.
