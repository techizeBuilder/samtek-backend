# Feature 48: the old-system leads given to their salespeople (changes)
10 Dec 2026. Logic note and decisions A–G: [48-assign-old-leads-logic.md](48-assign-old-leads-logic.md). Follows feature 45 (the import, 5 Dec).

## What was built
| What | Where |
|---|---|
| **The run**: dry run, real run, undo. `--db prod` writes only with `--yes`. Reads the old owner from each old-system lead's first history line and matches it to a name list | `scripts/assignOldLeads.mjs` (new) |
| **The run mark** `assignRun` on a lead (the undo finds the leads by it) | `models/Lead.js` |

How a lead is assigned (decisions B, D, E, F, G):
- **Which leads:** only old-system leads (`legacyLeadId` set) that have **no owner**, whatever their result: Open, Lost or Won. A lead someone assigned by hand is never touched.
- **Treated as already worked:** "assigned on" and "first contact" = the lead's date in the old system, and the late-contact alert is marked done. So no "not contacted yet" bell, no late-contact bell, and "Waiting for first contact" doesn't count them. The response-time figures are unchanged (no minutes stored).
- **Open leads start the 7-day idle clock today.** One left untouched until 17 Dec gets the usual once-only "Leads with no activity" bell. Closed leads are left alone.
- **Follow-up dates are as they were.**
- **History and assignments:** a history line "Assigned to <name>: their lead in the old system" (by System) and an assignment entry with the same reason.
- **Bells:** one per salesperson and one to the Sales Head. No "New Lead Assigned" bell per lead.
- **Open / Lost / Won are read the app's way:** a lead never split (dev) counts as Lost when its status is a lost reason.

## Tests
- **Suite `f48-assign` 37/37** (kit), on a made-up company. It covers:
  - the old name read (case, the " · " cut, the observer after it, the merged lead's line)
  - Divya Maurya + Divya → one user
  - Priya / nobody left unassigned; an owned lead untouched; a lead made here untouched
  - a wrong email stops the run before any write
  - the dry run writes nothing
  - the clock fields
  - the 9:32 bell shows only follow-up lines
  - the sweep gives no late-contact or idle bell today, but the idle bell after 8 days
  - the team panel's "not contacted" = 0
  - 3 bells (2 people + head)
  - a second run finds nothing
  - the undo puts every lead back exactly (fields that weren't there are removed again) and deletes the run's bells
  - cleanup 0
- **Regression:** `f47-leads` 55/55. `phpimport` 31/32: the one failure is its test lead's follow-up date being 10 Dec (today, so "Today's" not "Upcoming"), not this change.
- **Dev dry run** on test-1 with stand-in users (testsales employee / employee2): 13,296 to assign, 2 already owned, Priya Verma 6 open / 83 lost / 4 won left. Not run for real on dev (it would change the test data slice 2 Part 4 uses).

## Production, 10 Dec (done)
- **Name list:** Amit Yadav → Amit Yadav (amityadav@gmail.com) · Anjali Maurya → Anjali maurya (anjali.samtek@gamil.com) · Divya Maurya and Divya → Divya (divyasingh@gmail.com) · vipul → vipul yadav (vipulyadav@gmail.com).
- **Dry run, then the run** `assign-20261210-135222` on SAMTEK MACHINERY: **13,298 leads**.

| Salesperson | Open | Lost | Won |
|---|---|---|---|
| Amit Yadav | 325 | 4,964 | 1 |
| Anjali maurya | 173 | 4,015 | – |
| Divya | 198 | 3,439 | – |
| vipul yadav | 58 | 125 | – |
| **Total** | **754** | **12,543** | **1** |

- **Left unassigned (no user for the old name):** Priya Verma 6 open / 83 lost / 4 won, Demo 2, Saket Maurya 1, nobody 23 (119 in all). The Sales Head hands out Priya's 6 open ones by hand.
- **Checked read-only after the run:**
  - 13,298 leads carry the run mark, and none of them counts as "not contacted"
  - 5 bells saved (4 salespeople + Sumit Verma), and no "New Lead Assigned" bells
  - the live push from this PC failed (Pusher 400): the bells were still saved and show after a reload
- **Backup:** `D:\cs\db-backups\prod-f48-assign-20261210-135222\before.ejson` (the touched fields of every lead before the run).
- **Undo:**
  ```
  node scripts/assignOldLeads.mjs --undo assign-20261210-135222 --company 6ad1afb2fdfd5bf04bc5a982 --db prod --yes
  ```
- **Code backup** before the change: `D:\cs\db-backups\f48-assign-2026-12-10\Lead.js`.

## Things to know
- **Anjali's email is spelt `gamil.com`.** In-app bells reach her; emails won't until it's corrected.
- **Old notes checked (10 Dec):** every one of the 22,106 comments in the 5 Dec dump is on its production lead (9,345 leads). The dump was generated 5 Dec 06:29 UTC, i.e. **about 11:59 India time**: newest lead 11:59:10, newest comment 11:55:43. Notes written in the old system after that aren't in it. The other 4,072 leads had no comments; their old history lines are system entries, in Lead History. To bring later notes, the client sends a fresh dump. `importPhpLeads.mjs` would then need a small addition, because today it skips leads it has already brought.
- **Production must be deployed** for the server to know `assignRun` by name. Until then the field just sits on the leads; nothing reads it except the undo.
