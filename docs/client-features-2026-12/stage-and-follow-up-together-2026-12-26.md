# Change Stage also takes the next follow-up date (Leads page), 26 Dec 2026
The client's request: when a salesperson moves a lead to **Contacted**, the ERP asks for a follow-up date first. After they set the date, the lead goes away from its place and they have to search for it again to change the stage. They want to **update the stage first, then the follow-up**.

## Why the lead went away
- The stage of an open lead with an owner is saved only when the lead has a follow-up date of **today or later** (feature 47, "an open lead always has its next follow-up"). A lead with no date, or with a passed one, was refused.
- So the salesperson set the date on the card first. But the tabs **Today's Follow-up**, **Pending Follow-up** and **Upcoming Follow-up** show leads by that date. The moment the date was set, the lead moved to another tab, before its stage was changed.
- The list itself is not ordered by the follow-up date. It is newest lead first.

## What changed, in plain words
- The **Change Stage** window (the thumbs-up button on a lead) now also has the **Next follow-up date**, under the stage:
  1. pick the stage;
  2. pick Hot / Warm / Cold, if it is asked (as before, once per lead);
  3. pick the next follow-up date;
  4. press **Submit** once. All of it is saved together.
- The lead stays in its place until Submit. Only then it goes to the tab of its new date.
- **What the date box shows:**

| The lead | The date box |
|---|---|
| has no date | empty: "Pick when to follow up next." Submit waits for it |
| its date has passed | empty: "The old date (…) has passed. Pick the next one." Submit waits for it |
| its date is today or later | already filled in. It can stay or be changed |
| has no owner, or is Lost / Nurture / Won | not shown, because no date is needed |

- A past day can't be picked.
- On a low screen the list of stages gets shorter and scrolls, so **Submit** is always in view.

## Why the date is in the same window
If only the stage was saved first, a new lead would leave the **New Leads** tab at that moment (a lead is new until its stage or status changes). The salesperson would have to search for it again, this time to set the date. With both in one window, it works the same in every tab, and no lead is left without a next follow-up.

## What did not change
- The rule on the server: an open lead with an owner still needs its next follow-up date.
- The date on the lead card can still be changed there.
- **Only the client (frontend) changed.** No server code, no database change, no script to run.

## Files
- **Client:** `pages/sales/Leads.jsx` (the Change Stage window).

## Tests
- **stage-date: 29 passed.** The real page in a browser, with a made-up company that was removed after:
  - Pending Follow-up: a passed date, one Submit saves the stage, Hot and the new date, then the lead is in Upcoming Follow-up;
  - New Leads: a lead with no date;
  - Today's Follow-up: the stage alone (the lead stays), then only the date;
  - Upcoming: the stage alone, the date is not touched;
  - a lead with no owner: works as before;
  - a small laptop screen and a phone: Submit is in view.
- **Not run:** the server's lead suites, because no server code changed.
