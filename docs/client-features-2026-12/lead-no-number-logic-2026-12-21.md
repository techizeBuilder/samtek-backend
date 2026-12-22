# F2: a lead with no number keeps its mobile empty (logic note)

*From the marketing browser walkthrough, step 2.7 (fix list F2, [marketing-browser-walkthrough-2026-12.md](marketing-browser-walkthrough-2026-12.md)). **The user's way (19 Dec):** a lead that came with no number keeps its mobile **empty**, so Sales never mistakes a made-up number for a real one. Written 21 Dec. **Decided 21 Dec (the user): A–E as recommended.***

## What happens today
- **The Lead record requires a mobile** (`models/Lead.js`, `mobile: { required: true }`). So every automatic door makes one up when the buyer gave none: **`0000000000`**, in 7 places:
  - `services/integrations/indiamartLeads.js` (IndiaMART)
  - `services/integrations/leadBuilders.js` ×3 (website form, Google Ads, Facebook)
  - `services/integrations/aiBotLeads.js` (AI Bot, feature 77)
  - `services/leads/leadImport.js` (lead import, feature 65)
  - `scripts/lib/phpLeadMap.mjs` (the old-system import, feature 45)
- **The old system's data** also has made-up numbers that came in as they were.
- **On dev (read 21 Dec):**

  | Number | test-1 | Nexora |
  |---|---|---|
  | `0000000000` | 7 (all IndiaMART) | 0 |
  | `9999999999` | 2 (LD-0001, LD-10725) | 1 |
  | `1111111111` | 1 | 1 |

  - **Production** isn't read yet. Its counts come from the clean-up's dry run (decision E).
- **Parts that already skip `0000000000`** (built for features 49, 51, 47, 60):
  - the buyer key `keyOf` (so no "Repeat" link)
  - auto-assign's repeat rule (`/^0+$/`)
  - the Duplicates report
  - the funnel's buyer count
  - lead import's preview
  - the marketing material send
  - **They don't skip `9999999999`.** That's why LD-0001 and LD-10725 show as one buyer ("Came again 1").
- **Parts that show `0000000000` as if it were real:**
  - the lead card ("Mobile: 0000000000")
  - the Call button (puts it in the dial pad)
  - the WhatsApp send
  - the quotation preview / PDF ("Mobile:")
  - the IVR panel's text
  - Marketing Requests

## Found in the sweep (outside F2, reported, not fixed)
- **Deal Won makes a Customer from the lead** (`controllers/leadController.js` ~1312). It first looks for an existing customer with the lead's email **or mobile**.
- **test-1 already has 11 customers with mobile `0000000000`.** So today, a second no-number lead marked Won is put on the **first** one's customer: the wrong buyer.
- **The Customer record requires a real 10-digit mobile.** With F2, a no-number lead can't make a customer at all. Decision D covers it.
- **Checked:** an empty email / mobile in that lookup matches nothing (a read on dev). So F2 itself adds no wrong match.
- **The 11 existing customers keep `0000000000`.** A Customer must have a mobile, so this note doesn't touch them. Clearing them is a separate question, if you want one.

## The proposal
1. **The mobile becomes optional on the Lead record.** Each door that made up `0000000000` saves **nothing** instead.
   - A door still refuses a lead with **neither** a mobile **nor** an email, as AI Bot already does. IndiaMART / Google / Facebook always carry an id, so they never hit this.
2. **Screens:**
   - **Where a lead has no mobile, the screens say "No number":** the lead card, the Leads list, quotation preview / PDF (the line is left out), Marketing Requests and the IVR panel.
   - **Call and WhatsApp are hidden** on such a lead (or disabled with "No number").
3. **The counting and matching parts** treat empty like `0000000000` today:
   - no buyer key, so no Repeat link
   - no auto-assign repeat
   - not counted in Duplicates
   - counted as its own buyer in the funnel
   - all with **one shared test**, `isNoNumber(mobile)`, instead of the scattered `/^0+$/` checks (decision B says what it covers).
4. **Editing a lead:**
   - **A salesperson may add the number later.** The save gives it a buyer key from then on. The Repeat link isn't recomputed, as feature 51 sets it once.
   - **A real number can be changed but not cleared.**
5. **The clean-up** (decision E) empties the existing made-up numbers. On those leads it also clears the buyer key (`mobileKey`) and the stored "Repeat" link (`repeatOf`), so LD-10725 stops pointing at LD-0001.

## Decisions
| | Question | Recommendation | Why |
|---|---|---|---|
| **A** | **Add Lead by hand:** still needs a mobile? | **Yes**, 10 digits as today | A salesperson entering a lead is talking to the buyer. An empty number there is a missed field, not "the buyer gave none". |
| **B** | **Which made-up numbers count as "no number":** only `0000000000`, or `9999999999`-style too? | **All ten one-digit numbers** (`0000000000`, `1111111111` … `9999999999`): emptied by the clean-up and refused / emptied at every door | No real mobile is one digit repeated. `9999999999` is why LD-0001 / LD-10725 link as one buyer. The dry run lists each number with its count and source before anything changes. |
| **C** | **The sweep:** everything in "The proposal" 2–4 | **As listed** | Each part either shows the number or matches on it. Leaving one out shows "undefined" or links strangers. |
| **D** | **Deal Won / a payment on a no-number lead** (a Customer needs a real mobile) | **Won asks for the number first:** "Add the buyer's mobile to mark this Won", refused by the server too | An order needs a customer you can call. It also stops orders landing on a stranger's customer (the `0000000000` bug above). |
| **E** | **The clean-up of existing leads** | **dev first; production as a deploy step**: dry run (counts per company / number / source) → backup of id + mobile + mobileKey + repeatOf → run with a batch id → undo by batch | The same way as features 51 / 52 / 55. |

## Worked example (dev, test-1, after A–E as recommended)
- **Before:** 7 IndiaMART leads show "Mobile: 0000000000" with a Call button. LD-0001 and LD-10725 (`9999999999`) show "Came again 1" / "Repeat".
- **Clean-up dry run:** test-1 `0000000000` 7 (IndiaMART), `9999999999` 2, `1111111111` 1; Nexora `9999999999` 1, `1111111111` 1. **Total 12.**
- **After the run:**
  - Those 12 leads show "No number", with no Call / WhatsApp.
  - LD-0001 and LD-10725 no longer link.
  - The funnel counts them as 12 separate buyers.
- **A new IndiaMART lead** with no mobile is saved with an empty mobile, gets no buyer key, and auto-assign goes by its row (no repeat check).
- **Marking one of them Won:** "Add the buyer's mobile to mark this Won". After the salesperson adds 98xxxxxxxx, Won works and makes or finds that buyer's customer.

## Next
Your answers to A–E → plan mode (plan file, then a copy as `lead-no-number-plan-…md`) → build → tests → the dev clean-up → the production clean-up as a deploy step.
