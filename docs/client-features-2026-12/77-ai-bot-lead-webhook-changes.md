# Feature 77: leads pushed in by the AI Bot (changes)
18 Dec 2026.
- **Logic note:** [77-ai-bot-lead-webhook-logic.md](77-ai-bot-lead-webhook-logic.md) (A–I and D2 as recommended). **Plan:** [77-ai-bot-lead-webhook-plan.md](77-ai-bot-lead-webhook-plan.md).
- **The guide for the bot's developer:** [77-ai-bot-webhook-guide.html](77-ai-bot-webhook-guide.html) (v1; also artifact https://claude.ai/artifact/HJtBX3QQUR9J6Grj4BmkY6). **The build matches it.**
- **Test steps:** [77-ai-bot-lead-webhook-test-roadmap.md](77-ai-bot-lead-webhook-test-roadmap.md).

## What changed, in plain words
- **A new address the AI Bot sends leads to:** `POST /api/leads/ai-bot-webhook`, with the company's key (`X-Api-Key` or `?q=`). One lead, or up to 100 in `leads: [...]`.
- **Company Admin → Integrations → AI Bot** (a new tab): switch on, generate the key, show the URL. Switching off stops the bot's leads (it gets "invalid key").
- **Each lead the bot sends** takes every field of the Add Lead form (the guide's table). The ERP sets the rest itself:
  - status **New**, stage N/A; the salesperson by auto-assign; a history line "Created by the AI Bot";
  - **"via AI Bot"** beside the source the bot sent ("AI Bot" when none);
  - **the AI's Hot / Warm / Cold** in its own field (the status stays New), shown as an "AI: Hot" chip;
  - **the AI's summary and notes** as notes by "AI Bot";
  - **the product linked** when its name fits exactly one product or plant.
- **Sent twice** (the same `botLeadId`): "exists" with the first lead's code, never a second lead; also when two calls race.
- **The answer** lists each lead: created / exists / failed (and why) / queued (kept and retried, feature 50).
- **Auto-assign** has a new source **"AI Bot"** for its "by source" mode.
- **The health card** (Integrations) lists **AI Bot**; its calls are logged and a lead that can't be saved is retried like the others.
- **Leads page:** the Source cell says "· via AI Bot" with the AI chip; the open lead shows the chip beside its code; **Advanced Filters → AI label** (any AI Bot lead / Hot / Warm / Cold).

## Files
| Part | Files |
|---|---|
| Server | `models/Lead.js` (`botLeadId`, `viaBot`, `aiLabel`; unique partial index `companyId + botLeadId`); `models/ApiSettings.js` (`aiBot`); `models/IntegrationLog.js` (channel `aiBot`); new `services/integrations/aiBotLeads.js` (`aiBotLead`, `productMatcher`); `services/integrations/companyIntegrations.js` (channel, key, reveal); `services/integrations/integrationHealth.js` (label, connection); `services/integrations/failedLeads.js` (retry); `services/leads/autoAssign.js` (door `aibot`); `controllers/leadController.js` (`receiveAiBotWebhook`, the `aiLabel` list filter); `routes/leadRoutes.js` |
| Client | `components/settings/IntegrationsSettings.jsx` (AI Bot tab); `pages/sales/Leads.jsx` (chip, "via AI Bot", AI label filter) |

- **Backups:** scratchpad `pre135/`, `pre135fe/`.
- **Production:** nothing to run. The new index builds at server start (existing leads have no `botLeadId`). The Company Admin makes the key.
- **Without auto-assign** a bot lead arrives unassigned (the Crunchers give it out), as IndiaMART's do: the Integrations page has no people list for the bot (nor for Website since feature 37).

## Tests
- **f77-aibot: 42 passed:** the key (none / wrong / off → 401; header and `?q=`; another company untouched); every field; mobiles cleaned; long text cut; the body's status / owner / code / deal value / aiLabel / viaBot ignored; status New; dates at India midnight; notes; history; the product linked (and not when two fit); the defaults; exists on a repeat; two racing calls → one lead; a batch's results in order with reasons; a wrong label ignored; 101 → 413; empty / broken JSON → 400; auto-assign by source "AI Bot"; the retry of a kept lead (a now-past follow-up dropped); the list filter; the health log; the index.
- **Regression:** f50-retry 35, f50-health 45, f49-autoassign 35, f49-doors 19, f51-repeat 35. The f50-health and f49-autoassign suites updated for the new connection / door (5 connections, 6 doors).
- **Full `vite build`:** OK.
