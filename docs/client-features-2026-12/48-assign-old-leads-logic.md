# Feature 48: give the old-system leads back to their salespeople (logic note)
10 Dec 2026. Follows feature 45 (the PHP leads import, 5 Dec), which brought every old lead in **unassigned** because production had no salespeople then (feature 45, decision C: "the client gives a name list").

## What the client asked
Today they created 4 sales employees on production. The leads brought from the old system should now go to them, the way they were in the old system.

## What production has (read-only, 10 Dec)
**The new salespeople** (SAMTEK MACHINERY, created this morning):
| New user | Email | Old-system name it matches |
|---|---|---|
| Amit Yadav | amityadav@gmail.com | Amit Yadav |
| Anjali maurya | anjali.samtek@**gamil**.com | Anjali Maurya |
| Divya | divyasingh@gmail.com | Divya Maurya, and "Divya" |
| vipul yadav | vipulyadav@gmail.com | vipul |
| (Sales Head) Sumit Verma | sumitvermaaaaa07@gmail.com | – |

Anjali's email is spelt **gamil.com**, so no email will reach her until it's corrected.

**Where the old owner's name is:** each imported lead's first history line ("Imported from the old system … assigned to Amit Yadav …"). The 92 leads merged into production leads that already existed carry the same line.

**The leads per old owner** (after the 9 Dec Open / Lost / Won split):
| Old owner | Open | Lost | Won | Goes to |
|---|---|---|---|---|
| Amit Yadav | 296 + 29 merged = **325** | 4,964 | 1 | Amit Yadav |
| Anjali Maurya | 153 + 20 = **173** | 4,015 | – | Anjali maurya |
| Divya Maurya | 171 + 25 = **196** | 3,387 | – | Divya (to confirm) |
| Divya | 1 + 1 = **2** | 52 | – | Divya (to confirm) |
| vipul | 41 + 17 = **58** | 125 | – | vipul yadav |
| Priya Verma | 6 | 83 | 4 | nobody (no new user) |
| Demo, Saket Maurya, nobody | – | 26 | – | nobody |
| **Total to the 4** | **754 open** | 12,543 | 1 | |

None of these leads has an owner today. The 754 open ones: 278 have a follow-up date that has passed, 215 have no date, 175 have a date to come (counted on the 668 imported; the 92 merged come on top).

## What could go wrong if it's done the normal way
- **Assigning in the app sends a "New Lead Assigned" bell per lead:** 754 bells (and 13,000+ with the closed ones).
- **Assigning starts the first-contact clock** (feature 47 slice 1): tomorrow's 9:32 bells would say "325 new leads not contacted yet". After 4 office hours the Sales Head would get "Lead not contacted in time" for hundreds of leads. The dashboard's "Waiting for first contact" would jump. These aren't new enquiries; they were worked in the old system.

## Decisions for you (my recommendation first)
| | Question | Recommendation |
|---|---|---|
| **A** | The name list | As in the table above. **Confirm "Divya Maurya" (and "Divya") → the new user "Divya" (divyasingh@gmail.com)**: the surnames differ |
| **B** | Which leads | **Open, Lost and Won**, so each person's Lost tab holds their old closed leads and the funnel's Salesperson view tells the truth. Lost leads raise no bells. (Other way: only the 754 open) |
| **C** | Priya Verma, Demo, Saket, nobody (6 open, 109 closed, 4 won) | **Stay unassigned**; the Sales Head hands out Priya's 6 open ones by hand |
| **D** | The first-contact clock | **Treat them as already worked:** assigned on and first contact = the lead's date in the old system (no response-time minutes, so the response figures stay as they are); no late-contact alert. Then no "not contacted" bells or counts for them |
| **E** | The 7-day idle alert | **Start it today:** an open one left untouched for 7 days gives the usual once-only "Leads with no activity" bell (one per person, plus one to the head). (Other way: no idle alert for these at all) |
| **F** | Bells | **No bell per lead.** One bell per salesperson: "325 open leads from the old system are now yours (4,964 closed ones are in your Lost tab)". One summary bell to the Sales Head |
| **G** | Follow-up dates | **Leave as they are.** Tomorrow's 9:32 bell will show each person's real backlog (overdue / no date). (Other way: set every past or missing date to today) |

**Decided (the user, 10 Dec): A–G as recommended.** Divya Maurya and "Divya" → Divya (divyasingh@gmail.com).

## How it would run (safety, the same way as feature 45)
- One script, `scripts/assignOldLeads.mjs`: **dry run** first (counts per person and per result, what stays unassigned), then the real run; `--db prod` writes only with `--yes`.
- **Backup** of the touched leads first. Every changed lead gets a run mark and a history line ("Assigned to Amit Yadav: their lead in the old system", by System).
- **Undo** by run mark: owner back to none, the clock fields back as they were, the history line removed.
- Only leads that have no owner are touched. A lead someone has already assigned by hand is left alone.
- Tested on dev first (test-1 has the same import, with stand-in users), with a suite. Then the production dry run, which you check before the real run.
