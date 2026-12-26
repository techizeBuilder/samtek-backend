# AI Bot webhook 1.2: a lead brings its ad (changes)

*26 December 2026. Asked for the same day: "update the webhook with what you need, then give me the documentation". It is the first piece of the marketing rework ([81](81-marketing-rework-logic.md), Part 1, point 7).*

**In short:** a lead from the AI Bot can now say which ad brought the buyer. The ERP saves it, shows it on the lead, and the search finds the lead by it. The guide for the bot's developer is now **version 1.2**: [77-ai-bot-webhook-guide.html](77-ai-bot-webhook-guide.html).

## Why
- The client wants to see what the leads of each campaign cost, and which of them become orders. Meta and Google can tell what was spent. **Only the lead itself can tell which ad it came from.**
- The leads come through the AI Bot. Until today the webhook had no place for the ad, so it was dropped.

## What is new
| | What the bot can send now | What the ERP does with it |
|---|---|---|
| **The ad** | `ad`: whose ad it is (Meta or Google), the numbers and names of the campaign, ad set, ad and form, or Google's click id. The ad's number alone is enough | Saves it on the lead |
| **IndiaMART's kind of enquiry** | `enquiryType`: direct enquiry, buy-lead, call, catalog view, WhatsApp | Shown beside the source, and the sales funnel's "IndiaMART type" view works for these leads too. The ERP had this field since feature 52, but leads that come through the bot lost it |
| **An earlier lead again** | The same lead once more, now with its ad | The ad is added to the lead that is already there. No second lead, nothing else changes, and an ad that is already saved is never overwritten |

**The answer to the bot says more:** `adSaved` (yes or no) and `warnings` (what was left out, and why).

**A wrong ad never costs a lead.** If a number is unusable, that part is left out and named in the answer. The lead is saved as always.

## On the Leads page
- **A new line on the lead:** "Ad: Facebook / Instagram, campaign Aata Chakki June, ad set Gujarat owners, ad Video 2, form Price request". Pointing at it shows the numbers. If the bot sent only a number, the number is shown. A lead without an ad has no such line.
- **The search box** also finds a lead by the name of its campaign, ad set, ad or form.
- **Why both are needed:** the guide asks the bot to send the source plain ("Facebook / Instagram Ads") and the name in its own field. A name inside the source counts as a new source in every report. Without the line and the search, the salespeople would lose the name they see there today.

## What stays as it was
- A lead without an ad: the same answer and the same lead as before. **The bot can go on as it is until its developer is ready.**
- The key, the limit of 100 leads per call, the dates, "sent twice", auto-assign, the retry of a lead that couldn't be saved.
- **The direct connections** (IndiaMART, Google Ads, Facebook / Instagram forms, the website form) and the reading of campaigns and cost from Google and Meta. They don't need the AI Bot: they were tested with it switched off. (Three older gaps in Google's and Facebook's were fixed the same day: [82](82-direct-google-facebook-leads-changes.md).)

## The order
1. **The ERP first.** Before that, an `ad` is ignored: nothing breaks, but it isn't saved.
2. **Then the bot.** The guide has a test that needs no new lead: send an old one again with its ad. The answer shows whether the ERP is ready.
3. **Then the earlier leads once more,** if the bot still has their ads.

**Nothing to run on production:** no script, no setting.

## How to check on the dev server
Send this (put the AI Bot key in place of `KEY`), then open Leads:
```
curl -X POST http://localhost:5000/api/leads/ai-bot-webhook -H "Content-Type: application/json" -H "X-Api-Key: KEY" -d "{\"botLeadId\":\"test-ad-1\",\"contactPerson\":\"Test Buyer\",\"mobile\":\"9811122233\",\"productRequired\":\"Aata Chakki\",\"source\":\"Facebook / Instagram Ads\",\"ad\":{\"platform\":\"meta\",\"campaignName\":\"Aata Chakki June\",\"adId\":\"120210987654323276\"}}"
```
| Do | You should see |
|---|---|
| Send it | `"result":"created"` and `"adSaved":true` |
| Open Leads | The lead has a line "Ad: Facebook / Instagram, campaign Aata Chakki June" |
| Type "chakki june" in the search box | The lead is found |
| Send it again without the quotes around the number, and with another `botLeadId` | `"created"`, with a warning that `ad.adId` was not saved |

## Not in this
- **The ERP doesn't connect the ad to a campaign by itself yet.** That comes with the first slice of the rework, when Meta's and Google's campaigns are read by the API. What the bot sends from now on is kept for it.
- The sources that already have a name inside stay as they are.

## Files
| Part | Files |
|---|---|
| Server | `services/integrations/aiBotLeads.js` (`adDetails`, `addMissingAd`, `enquiryType`); `controllers/leadController.js` (the answers, the search); `models/Lead.js` (`adRef`: platform, ad set, names, click id); `services/integrations/indiamartLeads.js` (`enquiryTypeText`) |
| Client | `components/leads/leadDiscipline.jsx` (`LeadAdLine`); `pages/sales/Leads.jsx` |

- **Backups:** scratchpad `pre81hook/`.

## Tests
- **f77-aibot-ad: 47 passed** (new): every number digit for digit; every name; WhatsApp with only the ad's number; the click id alone; an empty ad = none; eleven kinds of wrong ad, each lead still saved and the reason given; fields outside `ad`; the lead sent again (added once, never mixed with another ad, also with three calls at the same moment); another company untouched; IndiaMART's kinds; a kept lead keeps its ad; the search.
- **In a real browser: 14 passed** (new): the line with names, with a number, with a click id, with very long names; laptop and phone; the search.
- **The guide itself: 35 passed** (new): each example in it was sent to the webhook and answered as written; the page at five sizes.
- **Before, still green:** f77-aibot 42, f50-retry 35, f47-campaigns 62, leadfilters 18, f52-sourcelock 22.
- **The direct connections, with the AI Bot switched off: 24 passed** (new): this change touched none of their code, and a lead came in through each. Still green: f49-doors 19, f50-health 45. Campaigns and cost by API: Google 51, 63 and 36, Meta 53 and 33.
- **Full frontend build:** OK.

*Where the facts in the guide come from (26 December 2026): [Meta, reading a lead](https://developers.facebook.com/documentation/ads-commerce/marketing-api/guides/lead-ads/retrieving), [the lead's fields in Meta's own kit](https://github.com/facebook/facebook-python-business-sdk/blob/main/facebook_business/adobjects/lead.py), [WhatsApp messages](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/text/), [Messenger](https://developers.facebook.com/docs/messenger-platform/reference/webhook-events/messaging_referrals), [Instagram](https://developers.facebook.com/docs/instagram-platform/webhooks/examples), [Google lead forms](https://developers.google.com/google-ads/webhook/docs/implementation).*
