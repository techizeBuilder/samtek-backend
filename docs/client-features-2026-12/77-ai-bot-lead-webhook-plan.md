# Feature 77 plan: the AI Bot lead webhook

## Context
- **What it's for:** the company sells an AI Bot by subscription. It reviews leads in its own page, then pushes them into the ERP.
- **The contract** is already given to the user's senior: guide v1, `server/docs/client-features-2026-12/77-ai-bot-webhook-guide.html` (artifact HJtBX3QQUR9J6Grj4BmkY6). **The build must match it.**
- **Decisions:** A–I as recommended; D2 decided 18 Dec: the AI's Hot / Warm / Cold goes in its own `aiLabel` field and the status stays New.
  - Logic note: `77-ai-bot-lead-webhook-logic.md`; its "contract" section is the spec.

## Server (`server/`)
1. **`models/Lead.js`:** new fields
   - `botLeadId` (String);
   - `viaBot` (Boolean);
   - `aiLabel` (String, `Hot` / `Warm` / `Cold`);
   - and a unique partial index `{ companyId: 1, botLeadId: 1 }` (`partialFilterExpression: { botLeadId: { $type: 'string' } }`).
   - Existing leads have none, so the index builds safely on production's ~13k leads.
2. **`models/ApiSettings.js`:** `aiBot: { enabled, apiKey, assignedUserIds }`.
   - **`services/integrations/companyIntegrations.js`:**
     - add `aiBot` to `CHANNELS`, `SECRETS` (`apiKey`) and `REVEALABLE`;
     - in `saveChannel`, save it the same way as `website`, including "apiKey needed to switch on".
3. **`models/IntegrationLog.js`:** add `aiBot` to `INTEGRATION_CHANNELS` (the FailedLead enum uses it too).
   - **`services/integrations/integrationHealth.js`:** label "AI Bot"; it joins the company's watched connections when it's on.
4. **New `services/integrations/aiBotLeads.js`:**
   - **`aiBotLead(input, today)`** → `{ ok: false, error }` or `{ ok: true, botLeadId, fields }`. It applies the guide's rules:
     - **required:** `botLeadId` (text, ≤ 100), and mobile or email;
     - **mobile:** strip everything but digits, then keep the last 10;
     - **defaults:** `contactPerson` "AI Bot Lead", `companyName` = the contact person, `country` India, `productRequired` "General Enquiry", `source` "AI Bot";
     - **text:** trimmed and cut at 1,000 characters (5,000 for `summary` / `describeRequirements`);
     - **`contacts[]`:** `contactPerson` required in each, or that contact is dropped;
     - **`label`:** case-insensitive → `aiLabel`, anything else ignored;
     - **dates:** `leadDate` / `nextFollowUpDate` as `YYYY-MM-DD` India day → India midnight. A bad format, a `leadDate` in the future, or a follow-up before today → `failed`, with the reason;
     - **notes:** `summary` and `notes[]` → `notes` entries `{ content, userName: 'AI Bot' }`;
     - **ERP-set fields:** status New, stage N/A, `viaBot: true`, `botLeadId`, a history line "Created by the AI Bot (bot id …)".
   - **The ERP's own fields** (status, assignedTo, quotations …) are never read from the body. The builder lists only the allowed keys.
   - **`matchProducts(companyId)`:** one query per call for the company's products (non-motor Items: `name` + `machineDetails.variant`) and plants (`RDPlant`), the same queries as `services/leads/productPicks.js`.
     - It returns a matcher: `productRequired` matches a product's `productLabel` / name or a plant's `plantLabel` / name, ignoring case and extra spaces.
     - **Exactly one match** → `productPicks [{ kind, id, label }]`; otherwise nothing is linked.
5. **`controllers/leadController.js`: new `receiveAiBotWebhook`**, modelled on `receiveWebsiteWebhook`.
   - **The key:** `X-Api-Key` header or `?q=`, looked up with `companiesWithKey({ 'aiBot.apiKey': key, 'aiBot.enabled': true })`. No key or no match → 401.
   - **The body:** an object with `leads[]`, or one lead object. No lead or not an object → 400; more than 100 → 413.
   - **For each lead, in order:**
     1. build it; a build error → `failed`;
     2. look it up by `{ companyId, botLeadId }` (indexed) → `exists` + its `leadCode`;
     3. otherwise `fanOutLeadToCompanies({ companyIds: [C], assignedUserIds: integration people, dedupeQuery: { botLeadId }, door: 'aibot', buildFields })` → `created`;
     4. a duplicate-key error (two calls racing) → look it up again → `exists`;
     5. any other error → `keepFailed({ channel: 'aiBot', externalId: botLeadId, payload: the lead })` → `queued`.
   - **The answer:** `200 { success: true, results: [{ botLeadId, result, leadCode?, message? }] }`.
   - **The health log:** `recordRun` once per call (ok / created / failed).
   - **The route,** in `routes/leadRoutes.js` with the other webhooks (no login): `router.post('/ai-bot-webhook', receiveAiBotWebhook)`.
   - **Without auto-assign:** the integration's people list, as Website does. The page shows no list, so the lead is unassigned and the Crunchers give it out, the same as IndiaMART.
6. **`services/leads/autoAssign.js`:** add `{ key: 'aibot', name: 'AI Bot' }` to `DOORS`. The auto-assign settings screen reads its doors from the server, so no client change is needed.
7. **`services/integrations/failedLeads.js` `attempt()`:** an `aiBot` row is rebuilt with `aiBotLead(payload)`, `dedupeQuery { botLeadId }`, door `aibot`, and products matched.
8. **`getLeads`:** a new `aiLabel` filter: `Hot` / `Warm` / `Cold` → `query.aiLabel`; `any` → `query.viaBot = true`. The list already returns every lead field, so the new fields come with it.

## Client (`client/src/`)
- **`components/settings/IntegrationsSettings.jsx`:** a new **AI Bot** tab, the same as Website:
  - the on / off switch;
  - the key with Generate and the saved hint;
  - the webhook URL (`/api/leads/ai-bot-webhook`) with Show URL, the key carried by `revealKey="aiBot"`;
  - a hint: "Give the key to the AI Bot's setup; switch off to stop its leads."
- **`pages/sales/Leads.jsx`:**
  - **the list row's Source cell:** "IndiaMART · via AI Bot", plus a small "AI: Hot" chip (Hot red, Warm amber, Cold blue);
  - **the open lead:** the same chip beside `RepeatBadge`;
  - **Advanced Filters:** "AI label" (Any AI Bot lead / Hot / Warm / Cold) → the `aiLabel` query parameter, cleared with the other filters.

## Not in this build
- Changing a lead from the bot (decision I), and a product-list address for the bot (C, later).
- The AI label on the dashboards and reports.

## The guide
- **Same contract, v1.** Only one sentence is clarified: a bad date, a future `leadDate` or a past `nextFollowUpDate` makes that lead `failed`, with the reason.
- After the build: republish the artifact and update the local file.

## Tests (scratchpad kit, through the resolve hook; made-up companies, removed after)
- **New `kit/f77-aibot-test.mjs`:**
  - **the key:** none / wrong / switched off → 401; `X-Api-Key` and `?q=` both work; one company's key never reaches another company;
  - **one lead:** every field lands; the defaults; status New, stage N/A; `aiLabel`, `viaBot`; the source sent, or "AI Bot"; the summary and notes as "AI Bot" notes; the history line; the mobile cleaned; a long text cut;
  - **ERP-set fields** sent in the body (status Won, assignedTo, leadCode) are ignored;
  - **the same `botLeadId` again** → `exists` with the same code; two parallel calls → one lead;
  - **a batch:** created / exists / failed results in order; 101 leads → 413; not JSON / empty → 400;
  - **failed:** no `botLeadId`, no mobile or email, a bad date, a future `leadDate`; a wrong label → ignored, not failed;
  - **products:** exactly one match → `productPicks`; two same-name products → none;
  - **auto-assign:** by source with an `aibot` row → given to that person;
  - **the retry:** a FailedLead `aiBot` row → `retryFailedLead` makes the lead once;
  - **the list:** `getLeads?aiLabel=Hot` / `any`;
  - **the index:** unique, on `companyId` + `botLeadId`.
- **Regression** (shared parts changed): `f50-retry`, `f50-health`, `f49-autoassign`, `f51-repeat` (the Lead model).
- **Checks:** `node --input-type=module --check` on the server files, esbuild on the 2 client files, a full `vite build`.
- **Server restarts:** after the backend edits, wait for 401 ×4 on `/api/leads/check`, and change no server files while a suite runs.
- **Browser roadmap `77-…-test-roadmap.md`:**
  - the Integrations AI Bot tab: switch on, generate, Show URL;
  - a `curl` example to send a test lead;
  - the lead in Leads with "via AI Bot", its AI chip and the note;
  - the AI label filter;
  - auto-assign by source "AI Bot";
  - the health page.

## Docs after the build
- `77-…-plan.md` (a copy of this), `changes.md`, `test-roadmap.md`;
- the README row, the daily report, memory;
- backups `pre135/`, `pre135fe/`.
- **Production:** nothing to run. The index builds at server start, and the key is made by the Company Admin.
