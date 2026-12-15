# Feature 49: auto-assign, browser test steps (dev test-1)
Restart the backend, reload the app, sign in again.
- **test-1 people:**
  - Sales Head testsalesadmin@gmail.com
  - Company Admin rahulpramanik007007@gmail.com
  - Salespeople newtestsalesemployee@gmail.com and newtestsalesemployee2@gmail.com
  - Cruncher: "test sales cruncher"
- **Making a lead arrive:** the website webhook needs test-1's website key (Company Settings → Integrations). Or I create test leads through the save hook for you (they count as IndiaMART / Website / Google arrivals).

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | Sales Head | Leads | A button **"Auto-assign: Off"** above Team follow-ups; and in the Lead Settings window (Manage), **Auto-assign** under Lead Settings |
| 2 | Salesperson | Leads | No such button |
| 3 | Sales Head | Open it → **Equally** → tick both salespeople → Save | Saved; the button reads "Auto-assign: Equally"; "Changes (1)" |
| 4 | – | 4 new leads arrive | 2 each, alternating; each salesperson gets "New Lead Assigned"; the lead's history: "Auto-assigned (equally)" |
| 5 | Sales Head | **By source**: IndiaMART → employee + employee2; Website → employee2; Everyone else → **Crunchers** | Saved |
| 6 | – | 2 IndiaMART leads, 1 website lead, 1 Google Ads lead | IndiaMART alternate; website → employee2; Google → the cruncher |
| 7 | – | The same mobile enquires again | Goes to whoever has the earlier lead; history "same customer as LD-…" |
| 8 | Company Admin | Lead & Quotation Settings | The **Auto-assign new leads** card, showing By source; change history |
| 9 | Company Admin | **By product**: Masala / Spice → employee; Everyone else → employee2 | A "haldi grinding machine" lead → employee; "Buyer call" → employee2 |
| 10 | – | Approve a leave for employee today, a Masala lead arrives | employee skipped → Everyone else (employee2) |
| 10b | – | 2 leads arrive with no phone number (bug fixed 14 Dec) | They take their turn; the history doesn’t say "same customer" |
| 11 | Sales Head | Make Everyone else empty, a lead nobody can take arrives | Stays unassigned; Sales Head bell "could not be auto-assigned" |
| 12 | Sales Head | **Off** → Save | New leads come in unassigned again |
| 13 | Either | "How auto-assign works" → Hinglish | The explanation switches; stays after a reload |

## Log
| Date | Step | Result | Notes |
|---|---|---|---|
| 14 Dec | Before step 1 | 3 bugs found by the user / while checking, fixed | In the lead’s Edit window: a salesperson could pick another owner (now they only see the name; the server refuses it too); a head had no reason box, so the save failed (now "Why is the lead moving?" appears when the owner changes); a lead with no owner went to whoever saved Edit (now it stays without one). f47-leads 58. To check in the browser. |
| 14 Dec | 3 | Passed | The Sales Head saved Equally with the two salespeople (checked in the data) |
| 14 Dec | 4 | Data correct, the user checks the screen | LD-13418 → employee, 13419 → employee2, 13420 → employee, 13421 → employee2; "Auto-assigned (equally)"; one "New Lead Assigned" bell each |
| 14 Dec | 4 | Passed | The user saw the history "Auto-assigned (equally)", Updated By: Auto-assign |
| 14 Dec | 5–6 | Data correct, the user checks the screen | By source, saved with IndiaMART → both, Website → employee2, Google / Facebook / IVR / Everyone else → employee. LD-13422 employee, 13423 employee2, 13424 (website) employee2, 13425 (Google) employee. **Crunchers not tested yet** (Everyone else was set to employee) |
| 14 Dec | 7 | Data correct | LD-13426: the website buyer's number through IndiaMART as +91-9811155501 → employee2, "same customer as LD-13424", outside the turn (employee was next) |
| 14 Dec | Edit window fixes | Passed | The user: name only for a salesperson, reason box for the Sales Head |
| 14 Dec | Decision | – | In Add Lead a salesperson may still assign their new lead to someone else (the user) |
| 14 Dec | 4–7 | **Gap found by the user** | testsales employee2 had no Leads page (Sales → Leads off), yet auto-assign gave them leads: `autoAssign.js` checks active and leave, not the Leads permission. The user switched it on. Fix proposed: skip people without Leads View, and show them greyed on the setting; waiting for the user. The cruncher on dev has Leads Edit off, so can't pass leads on |
| 14 Dec | 6 (crunchers) | Data correct, the user checks the screen | Google row empty, Everyone else → Crunchers: LD-13428 (Google) → test sales cruncher, "everyone else, crunchers". The user switched on Leads Edit for the cruncher |
| 14 Dec | 10b | Data correct | LD-13429 and 13430, both with no number: employee, then employee2, in turn; not "same customer" (the bug fixed today) |
| 14 Dec | 6 (cruncher's work) | **2 found by the user, fixed, to recheck** | (1) A cruncher had no "Assigned to" list, even with Leads Edit on: login and `/auth/me` never sent the designation, so the page never knew a cruncher (nor showed "Unassigned Leads"). Now they send its name. (2) A cruncher passing on their own lead isn't asked for a reason; history: "Moved: Passed on by the cruncher". Somebody else's lead still needs one. f49-doors 14 |
| 14 Dec | 6 (cruncher's work) | Passed | LD-13428: the cruncher moved it to employee without a reason; history "Passed on by the cruncher" (checked in the data) |
| 14 Dec | 9 | Data correct, the user checks the screen | By product (saved by the Sales Head "rahul", not the Company Admin as first logged): Haldi grinding machine (13431) and Masala Plant (13432) → employee; Buyer call (13433) and Atta Chakki (13434, its row is empty) → employee2 |
| 14 Dec | Gap (Leads page) | Fixed (the user: yes), to check | Auto-assign skips a person without Leads → View, also for "same customer" and crunchers; on the setting they are grey, "(no Leads page)", and can't be ticked |
| 14 Dec | 10 | Passed (run by Claude on the user's word, through the data and the server, not the screen) | employee on approved leave today: a Haldi lead (13435) → employee2, "everyone else" |
| 14 Dec | 11 + no Leads page | Passed (same way) | employee on leave and employee2 without the Leads page: 13436 and 13437 stay unassigned; the Sales Head gets a "could not be auto-assigned" bell for each; the server marks employee2 "no Leads page". Both put back: 13438 → employee, 13439 → employee2; leave removed, permissions as before. The grey name on the screen wasn't looked at |
| 14 Dec | 8 | **Not tested yet** | Every change so far was saved by the Sales Head; the Company Admin's card hasn't been used |
| 14 Dec | 12 | Not saved | The user said Off, but the data still says By product, with no new change recorded; no lead sent |
| 14 Dec | 8, 12 | Passed | Off saved from the Company Admin's card ("Rahul Pramanik" in the changes); LD-13440 (IndiaMART) and 13441 (website) arrive unassigned, no bell |
| 14 Dec | **Feature 49** | **Browser test done**, but for step 13 (Hinglish, stays after a reload) and the grey "(no Leads page)" name: the user to look at both. Not committed, not deployed | |
