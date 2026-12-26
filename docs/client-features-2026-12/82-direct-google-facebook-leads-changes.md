# Leads straight from Google and Facebook lose nothing (changes)

*26 December 2026. The question was: "If the client ends the AI tool and connects Google Ads, Meta and IndiaMART directly, does our normal way still work?" It does. The check found three older gaps in the Google and Facebook connections. The user: "fix them".*

**In short:** what a buyer fills in on a Google or Facebook form now reaches the lead completely. Only the server changed, no page.

**Is anything lost today?** Hardly. The leads come through the AI Bot, which has its own webhook ([77](77-ai-bot-webhook-1-2-changes.md)). This matters from the day Google or Facebook sends its leads straight to the ERP.

## What was wrong, and what happens now
| | Before | Now |
|---|---|---|
| **The form's own questions** ("Which capacity do you need?") | The answer was dropped | Question and answer are in the lead's **requirement**, on the card and in its window: "Which capacity do you need? 500 kg/hr · Budget: 5 lakh". Several choices are all kept |
| **Google: state and work phone** | Stayed empty: Google calls them `REGION` and `WORK_PHONE`, the ERP looked for other names. A buyer who gave only a work phone came in without a number | Both are saved |
| **Facebook: long numbers** | The last digits of the lead's, the form's and the ad's number could come out wrong. With a wrong lead number the ERP can't fetch that lead from Facebook | Every digit is exact |

## Where each answer goes
- **Product:** the answer to Google's ready-made question "Which product are you interested in?". On Facebook: the question whose **field name is `product`**. Without such a question: "Google Ads Enquiry" or "Facebook Ads Enquiry".
- **The buyer's company or job title no longer lands in the product.** The job title goes to the designation.
- **A second phone or email** goes to the alternate one. A WhatsApp number counts as a phone.
- **The street address and the country** are saved too.
- **Everything else** goes to the requirement, up to 5,000 characters.

**A tip for whoever makes the Facebook form:** give the question about the machine the field name `product`. Then the lead opens with the right machine, reports count it under that product, and auto-assign by product works.

## What stays as it was
- A lead from a form without questions of its own: exactly the same lead as before.
- IndiaMART, the website form and the AI Bot.
- The keys, the addresses, "sent twice", auto-assign, the retry of a lead that couldn't be saved.

## On the day the client connects them directly
1. Switch the AI Bot off and the direct connections on together. **Never both for the same source,** or each lead comes twice.
2. **Send one real lead through each form.** Google's own "Send test data" only checks the connection: the ERP makes no lead from it.
3. Look at that lead: phone, state, the answers, and the "Ad:" line.

**Nothing to run on production:** no script, no setting.

## How to check on the dev server
Switch Google Ads on under Integrations, save a key, and send this with the key in place of both `KEY`:
```
curl -X POST "http://localhost:5000/api/leads/google-ads-webhook?q=KEY" -H "Content-Type: application/json" -d "{\"google_key\":\"KEY\",\"lead_id\":\"test-form-1\",\"form_id\":1,\"campaign_id\":2,\"user_column_data\":[{\"column_id\":\"FULL_NAME\",\"string_value\":\"Test Buyer\"},{\"column_id\":\"WORK_PHONE\",\"string_value\":\"+919811122244\"},{\"column_id\":\"REGION\",\"string_value\":\"Gujarat\"},{\"column_id\":\"PRODUCT\",\"string_value\":\"Aata Chakki\"},{\"column_id\":\"q1\",\"column_name\":\"Which capacity do you need?\",\"string_value\":\"500 kg/hr\"}]}"
```
You should see `{"google_key":"KEY"}`, and in Leads a new lead: Aata Chakki, mobile 9811122244, state Gujarat, "Which capacity do you need? 500 kg/hr".

## Not proven yet
**No real lead has come from the client's own Facebook form.** Meta's examples send the long numbers in the way that caused the fault. The ERP now reads both ways right.

## Files
| Part | Files |
|---|---|
| Server | `services/integrations/leadBuilders.js` (both forms); `services/integrations/facebookBody.js` (new: exact numbers); `index.js` (keeps the text of a Facebook notification while it is read); `controllers/leadController.js` (`receiveFacebookWebhook` reads it) |

- **Backups:** scratchpad `pre82/`.

## Tests
- **direct-form-answers: 40 passed** (new): long numbers, in quotes and without; 5,000 random texts read exactly as before; every kind of answer from both forms, also in Hindi; the real Google webhook; Facebook from the notification to the lead, also for a lead kept for retry; the old code beside the new.
- **In a real browser: 7 passed** (new): both leads on the Leads page, the window with all answers, laptop and phone.
- **direct-doors: 24 passed:** a lead through every direct connection with the AI Bot switched off.
- **Before, still green:** f49-doors 19, f50-retry 35, f50-health 45, f47-campaigns 62, f52-sourcelock 22, f2-nonumber 51, f77-aibot 42, f77-aibot-ad 47, f66-google-use 63, f67-meta-use 33.
- **For Facebook, Meta's answer was imitated:** the ERP has no access to a real page yet.

*Where the names come from (read 26 December 2026): [Google, the lead form webhook](https://developers.google.com/google-ads/webhook/docs/implementation), [Meta, webhooks for leads](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-leadgen), [Meta, reading a lead](https://developers.facebook.com/docs/marketing-api/guides/lead-ads/retrieving).*
