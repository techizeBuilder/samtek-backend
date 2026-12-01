# Delivery estimate: deep test log

*The plan: [05-deep-test-plan.md](05-deep-test-plan.md). Each run gets its expected result worked out by hand **before** it runs.*

## Round 0: the fresh start (19 Nov)
**The reset:**
- Run on test-1 after a dry run, which showed exactly what would change. Your go-ahead: run it, with the sweeps off.
- Backup: `D:\cs\db-backups\test-1-reset-2026-11-19\`, 40 files (each collection's deleted records, each changed record as it was, and the balance changes).

| What | Result |
|---|---|
| Deleted | 1,061 records, matching the dry run collection by collection. The main ones: 110 production orders, 59 open customer orders (43 order forms, 56 sales), 46 reservations, 40 outsource orders, 90 QC jobs, 322 material logs, 66 postings, 46 dispatch trips, 28 purchase requests, 2 open POs |
| Kept, link cleared | 118 records: delivered orders' packing and dispatch, received POs, quote groups (8 left empty became Cancelled), lunch overrides, freight expenses, warranty claims, 3 sold or rejected serial units |
| Money | 66 postings reversed. All 9 accounts landed exactly as planned (e.g. Job Work Charges ₹9,630 → ₹0; SBI −₹13,420.94 net) |
| Stock | 0 on every item and every fabrication size. No serial unit left in Stock |
| Sweeps | Off on the 18 watched items. **Put them back after the test** from `changed-before.items.json` (materialFlow fields). *(19 Nov, B5: the two part sweeps are off too. Put minStock back from `b5.changed-before.items.json`. 21 Nov: also the Low Flow set in the client demo on BP816, ROU-001 and T, from `test-1-clean-2026-11-21/changed-before.items.json`)* |
| Second dry run | Nothing left to delete, no money left to reverse, no link left pointing at a deleted record |

**Empty check:** 0 production orders, reservations, step runs, crew entries, outsource orders, job-work orders, open customer orders, open purchase requests and open POs.

**The estimate on empty data:** all four test items say **can't estimate yet** and name what's missing. That's right: there's no history and nothing typed.

| Item | Says missing |
|---|---|
| Aata machine (PRO001) | 14: usual hours for 6 in-house steps (drilling, coating, pre and post painting, assemble…) and usual days for 8 job-work steps, across Chamber frame, Motor Mount, Chamber and the machine |
| Blower Pulverizer (BP816) | 13: across Fan Blade, Fan Bush, Fan and the machine |
| purchase mahine test (PMT) | never bought, no quote, no lead time |
| Motor A (MTR-001) | never bought, no quote, no lead time |

## Round 1: typed numbers (19 Nov)
**Step 1 (browser):** passed. "Can't estimate yet" lists all 14 missing step hours and job-work days for the Aata machine.

**Step 2 (browser), R&D's numbers:** all saved, checked in the database.

| Part | Hours per piece | Usual people |
|---|---|---|
| Aata machine | assemble 4 · post painting 2 | 2 |
| Chamber | coating 3 · pre painting 1 · post painting 1 | 2 |
| Chamber frame | drilling 0.5 | 1 |
| Motor Mount | grinding 0.5 | 1 |

Job work: laser cutting 2 · welding 2 · grinding 1 · pre painting 2 days.
- **The machine's BOM went back for R&D approval** ("process steps changed", 11:08). The cause: pre painting's "Includes the assembled part built so far" was unticked while typing. That's a real step change, so it's right. The estimate shows the amber BOM warning, which checks §11 change 7 live.
- **Two problems found here, both fixed (B1, B2 below).** After the fixes the estimate says attendance "not measured yet: 100%". It needs lead times for **C channel, Test Motor and Test Sensor** (under 3 receipts each). NUT Bolts (3 receipts) and Tool-A (6) keep their history, from dev tests: about 2 days and 1 day.

**Step 3 (browser), Purchase's numbers:** passed.
- Days to buy: Test Motor 5, C channel 3, Test Sensor 4. Cost and its label unchanged (checked against the reset backup).
- History shown: NUT Bolts 2 days (3 receipts), Tool-A 1 day (6), matching the hand working (middle receipt 1.32 → 2, and 0.28 → 1).
- Job Work Time shows all the processes with the right "used by". R&D's box is gone.

### Run 1: Aata machine × 1, worked by hand BEFORE pressing Estimate (19 Nov)
**Inputs:**
- **Today and people:** Thu 19 Nov; Sundays off, no holidays. 6 Production people, 9 h a day each, all 100% (under 20 recorded days). Nothing in hand; free stock 0 everywhere.
- **Buying** (all raised today): Tool-A 1 day → Fri 20 · NUT Bolts 2 → Sat 21 · C channel 3 → Sun 22, so usable Mon 23 · Test Sensor 4 → Mon 23 · Test Motor 5 → Tue 24.
- **QC:** no history, so a QC is decided by the end of the day it's ready, and the next step starts the next working morning.
- **Job work in a row = one trip** (the longer days): Chamber frame's welding + grinding = 2 days; the Chamber's welding + grinding = 2 days.
- **Skills:**
  - post painting: only Test Worker Four
  - assemble: Rahul, Test Worker Two, Test Worker Five
  - coating / pre painting: Test Production Employee and Rahul (and others)

**The plan:**

| Day | What happens |
|---|---|
| Mon 23 Nov | C channel in → **Chamber frame laser cutting** goes out (2 days) |
| Tue 24 | Test Motor in → **Motor Mount welding** goes out (2 days) |
| Wed 25 | Laser cutting back; QC by the end of the day |
| Thu 26 | Chamber frame **drilling** (2 pieces × 0.5 h = 1 h, 1 person); QC. Motor Mount welding back; QC |
| Fri 27 | Chamber frame **welding + grinding** out in one trip (2 days → Sun 29, so back Mon 30). Motor Mount **grinding** 0.5 h; QC → Motor Mount ready Sat 28 |
| Mon 30 | Chamber frame back; QC by the end of the day |
| Tue 1 Dec | Chamber frames ready → **Chamber welding + grinding** out in one trip (2 days → Thu 3) |
| Thu 3 | Back; QC by the end of the day |
| Fri 4 | Chamber **coating** 3 h ÷ 2 people = 1.5 h → **pre painting** 1 h ÷ 2 = 0.5 h → **post painting** 1 h (Test Worker Four alone); QC |
| Sat 5 | Chamber ready → Aata **assemble** 4 h ÷ 2 people = 2 h → **pre painting** out (2 days → Mon 7) |
| Mon 7 | Back → **post painting** 2 h (Test Worker Four alone) → final QC by the end of the day |
| Tue 8 | Ready → packing |
| **Wed 9 Dec** | **Dispatch** |

**Expected:**
- **Likely:** Wed 9 Dec.
- **Buffer:** 17 working days (20 Nov–9 Dec) × 15% = 2.55 → **3 days**.
- **Commit:** **Sat 12 Dec**. **Delivered by:** + 2 travel days = **Mon 14 Dec**.
- **What decided it:** the machine waited for the Chamber (ready Sat 5 Dec), and the pre painting trip.
- **Counted on:** Team One (2 people) from Thu 26 Nov; Team Two (2 people) from Fri 4 Dec.
- **How sure:** Rough (mostly typed numbers).
- **Amber warning:** the Aata machine's BOM isn't approved.
- **Note:** 6 QC checkpoints each cost a working day here (decided the same day, used the next). Round 2's QC history will show whether that's realistic.

**Result, first press (browser):** likely **Sat 5 Dec**, commit Wed 9 Dec, delivered by Fri 11 Dec. **That differs from the hand working.**
- **The cause (B4):** a job-work step's **QC tick was ignored**. Laser cutting came back Wed 25 and drilling started that same day, when QC should decide first. It happened on 4 trips (laser cutting, Chamber frame welding + grinding, Motor Mount welding, Chamber welding + grinding).
- **Also seen:** "1 open order has steps with no time". A part sweep raised **ORD-2026-019 (Bracket × 5, for stock)** at 16:00, plus PR048 (ms round bar), because the reset set Bracket's stock to 0 against its minimum of 5. My reset had switched off only the material-flow sweeps. It doesn't change this date: its steps run Thu 19 and Fri 20, before the Aata chain needs anyone.

**After the B4 fix (re-estimated by script on test-1):** likely **Wed 9 Dec**, 17 working days → buffer 3, commit **Sat 12 Dec**, delivered by **Mon 14 Dec**. Every trip date, "counted on" (Team One 2 from 26 Nov, Team Two 2 from 4 Dec), Rough and the BOM warning **match the hand working exactly**. ✓ Your browser check of the same is next.

**Browser, second press (after the fixes):** commit **Sat 12 Dec**, likely Wed 9 Dec + 3, delivered by Mon 14 Dec. All 5 decided-by lines, "counted on", Rough (typed numbers only) and the BOM warning **match**. **Run 1 PASSED.**

### Run 2: Aata machine × 5, worked by hand BEFORE pressing Estimate (19 Nov)
*(× 2 was worked too. It gives the same date as × 1, since every step takes hours and the days come from trips and QC, so × 5 is the run that tests the people.)*

**What changes from × 1:**
- 5 machines and 5 Chambers, one unit at a time.
- 10 Chamber frames in one batch: drilling 5 h, 1 person.
- 5 Motor Mounts in one batch: grinding 2.5 h.
- 5 Test Sensors.
- **The cap:** 2 people at once on the whole Aata order and 2 on the whole Chamber order, shared by all their units (decisions L + N).
- **Only Test Worker Four does post painting:** 1 h per Chamber, 2 h per machine.

| Day | What happens |
|---|---|
| Mon 23 → Fri 27 Nov | As in × 1: laser cutting out Mon 23 / back Wed 25 / QC; drilling 5 h Thu 26 / QC; welding + grinding out Fri 27. Motor Mounts: welding out Tue 24, grinding 2.5 h Fri 27, ready Sat 28 |
| Tue 1 Dec | All 10 Chamber frames ready → all 5 Chambers' welding + grinding out (back Thu 3, QC) |
| **Fri 4** (9 h day) | Chambers one by one with the cap of 2: coating (2 people 1.5 h, or 1 person while Test Worker Four post-paints the one before), pre painting 0.5 h, post painting 1 h. **Chambers 1–3 finish and pass QC; Chamber 4's coating ends exactly at the day's end** |
| Sat 5 | Machines 1–3 assemble (2 people, 2 h each), so their pre painting goes out (back Mon 7). Chamber 4 pre + post painting, and Chamber 5 coating + pre + post: their QC is decided Saturday evening → **usable Mon 7** |
| **Mon 7** | Machines 1–3 back → **post painting 2 h each, one after another (only Test Worker Four)**. Machines 4–5 assemble, but with **1 person**, because Test Worker Four post-painting counts as one of the order's 2 people. Machine 4 done 4 h after the day starts → pre painting out (back Wed 9); machine 5 (a second person joins midway) → out the same day (back Wed 9) |
| Tue 8 | Machines 1–3 ready |
| Wed 9 | Machines 4–5 back → post painting 2 h each (Test Worker Four) → final QC |
| Thu 10 | All 5 ready → packing |
| **Fri 11 Dec** | **Dispatch** |

**Expected:**
- **Likely:** Fri 11 Dec.
- **Buffer:** 19 working days × 15% = 2.85 → **3**.
- **Commit:** **Tue 15 Dec**. **Delivered by:** **Thu 17 Dec**.
- **Counted on:** Team One (2 people) from Thu 26 Nov; Team Two (3 people) from Fri 4 Dec.
- **How sure:** Rough. **BOM warning:** yes.

**Two things this run shows:**
1. **One person can be the limit.** Post painting needs Test Worker Four, so 5 machines queue for one person.
2. **The cap is shared across the order.** While Test Worker Four post-paints, only 1 assembler can work, because the 2 people at once count for the whole order (decision N, "the same cap for bigger orders").

**Script check (before the browser):** likely Fri 11 Dec, 19 working days → buffer 3, commit Tue 15 Dec, delivered by Thu 17 Dec. Machine 4 waited for Chamber 4 (ready Mon 7). Trips and "counted on" (Team One 2 from 26 Nov, Team Two 3 from 4 Dec) all **match the hand working**. ✓

**Browser:** commit **Tue 15 Dec**, likely Fri 11 Dec + 3, delivered by Thu 17 Dec. Decided-by (machine 4 waited for Chamber 4 on Mon 7; every trip) and counted on (Team One 2 from 26 Nov, Team Two 3 from 4 Dec) **match**. **Run 2 PASSED.**

### Run 3: a bought machine (route 1), worked by hand BEFORE pressing Estimate (19 Nov)
`purchase mahine test` (PMT): bought (not in-house), stock 0, no receipts, no quote, no usual days.
- **3a, as it is:** **Can't estimate yet**: "purchase mahine test: bought fewer than 3 times, no quote, no usual days to buy — Purchase can type its usual days to buy on Purchase → Inventory".
- **3b, after Purchase → Inventory → Product Master → PMT, Usual Days to Buy = 7:**
  - The line under the box says "Estimate uses your number". In by Thu 26 Nov (19 + 7).
  - Packing Thu 26, dispatch **Fri 27 Nov** = likely.
  - Working days 20–27 Nov = 7 × 15% = 1.05 → the minimum **2**.
  - Commit **Mon 30 Nov** (Sat 28, Mon 30). Delivered by **Wed 2 Dec**.
  - Decided by: "purchase mahine test: to buy, Purchase's usual 7 days to buy — Thu 26 Nov".
  - No "counted on" (nobody builds it). Rough (a typed number). No BOM warning.
- **3c, PMT × 1 and Aata machine × 1 together:** the order's date is the later one, so likely **Wed 9 Dec** (Aata: "sets the date"), commit **Sat 12 Dec**, delivered by Mon 14 Dec. PMT's own line: likely Fri 27 Nov. The BOM warning is back (for the Aata machine).

**Browser (20 Nov; today Fri 20, so 3b moves one day):**
- **3a:** "Can't estimate yet" with exactly that line ✓.
- **3b:** likely Sat 28 Nov, buffer 2, commit Tue 1 Dec, delivered by Thu 3 Dec; "Purchase's usual 7 days to buy — Fri 27 Nov" ✓.
- **3c:** likely Wed 9 Dec (the Aata line "sets the date"), commit Sat 12 Dec, delivered by Mon 14 Dec. PMT's line: Sat 28 Nov ✓.
  - 3c was worked out after it was pressed. C channel now arrives Mon 23, where on 19 Nov it arrived Sun 22 but was usable Mon 23 anyway, so the chain is the same.
  - The Test Motor arriving Wed 25 isn't needed before Sat 5 Dec.
  - 16 working days → buffer 3.
- **Run 3 PASSED.** Found I5 (below), fixed.

### Run 4: a machine in stock (case 0), worked by hand BEFORE pressing Estimate (20 Nov)
*Setup by script: Aata machine stock 0 → **1**. Set back to 0 after runs 4.*
- **4a, Aata machine × 1:** taken from stock, nothing built.
  - Ready today → packing Fri 20, dispatch **Sat 21 Nov** = likely.
  - 1 working day → buffer = the minimum **2** → commit **Tue 24 Nov**. Delivered by **Thu 26 Nov**.
  - Decided by: "Aata machine: in stock".
  - **No BOM warning** (nothing to build), no "counted on". How sure: **Good** (no typed numbers).
- **4b, Aata machine × 2:** 1 from stock, 1 built.
  - The built one decides: as run 1 → likely **Wed 9 Dec**, commit **Sat 12 Dec**, delivered by Mon 14 Dec.
  - The BOM warning is back, and Rough.

**Browser:**
- **4a:** commit Tue 24 Nov, likely Sat 21 + 2, delivered by Thu 26; "Aata machine: in stock — Fri 20 Nov"; Good; no warning, no "counted on" ✓.
- **4b:** commit Sat 12 Dec, likely Wed 9 Dec, delivered by Mon 14; BOM warning, Rough, the built machine's chain ✓.
- **Run 4 PASSED.** Suggested I6 (below).

### Run 5: a Child Part in stock (case 1), worked by hand BEFORE pressing Estimate (20 Nov)
*Setup by script: Aata machine back to **0**; Chamber (CP-002) stock 0 → **1**.*

**Aata machine × 1:** the Chamber comes from stock, so no Chamber, Chamber frame, Motor Mount or Test Sensor is built or bought. Only the machine's own steps.

| Day | What happens |
|---|---|
| Wed 25 Nov | Test Motor in (Purchase's usual 5 days) → **assemble** 4 h ÷ 2 people = 2 h (Rahul + Test Worker Two) → **pre painting** out (2 days) |
| Fri 27 | Back → **post painting** 2 h (Test Worker Four) → final QC by the end of the day |
| Sat 28 | Ready → packing |
| **Mon 30 Nov** | **Dispatch** (Sunday off) |

**Expected:**
- **Likely:** Mon 30 Nov.
- **Buffer:** 8 working days × 15% = 1.2 → the minimum **2**.
- **Commit:** **Wed 2 Dec**. **Delivered by:** **Fri 4 Dec**.
- **Decided by:** "Test Motor: to buy, Purchase's usual 5 days to buy (needed for assemble) — Wed 25 Nov"; pre painting out Wed 25, back Fri 27.
- **Counted on:** Team One (1 person) and Team Two (2 people), from Wed 25 Nov.
- **BOM warning:** yes. **How sure:** Rough.
- **Script check (20 Nov):** all of the above matched ✓.

**Re-worked for Sat 21 Nov, BEFORE pressing (the browser run is on the 21st):**
- **The plan:**
  - Test Motor bought today (5 days) → **Thu 26 Nov** → assemble 2 h, 2 people → pre painting out Thu 26, back **Sat 28**
  - post painting 2 h (Test Worker Four) → final QC Saturday evening → Sunday off
  - **Mon 30** packing → **Tue 1 Dec** dispatch
- **Expected:**
  - **Likely:** Tue 1 Dec.
  - **Buffer:** 8 working days → **2**.
  - **Commit:** **Thu 3 Dec**. **Delivered by:** **Sat 5 Dec**.
  - **Decided by:** Test Motor (Thu 26 Nov, needed for assemble); pre painting out Thu 26, back Sat 28.
  - **Counted on:** Team One (1) and Team Two (2), from Thu 26 Nov. BOM warning; Rough.

**21 Nov, the client demo's data:**
- **What happened:** on 20 Nov, for the client meeting, the Blower Pulverizer, ROU-001 and T were set to Low Flow. The Blower Pulverizer's save raised ORD-2026-019 (for stock) with its Fan, Fan Blade, a job-work order and purchase requests. As work in hand it changed run 5's "counted on" (Team Two 3); the dates stayed right.
- **Your choice:** remove it. Cleaned with the reset script into a **separate** backup, `D:\cs\db-backups\test-1-clean-2026-11-21\`:
  - 3 orders, 1 job-work order, 1 crew entry, 7 reservations and 9 requests deleted
  - the sweeps off on BP816, ROU-001 and T
  - a check run afterwards: nothing left
- **Run 5 by script after the clean-up:** likely Tue 1 Dec, commit Thu 3 Dec, delivered by Sat 5 Dec; counted on Team One (1) + Team Two (2) from Thu 26 Nov. **Matches the hand working exactly** ✓.

**Browser (21 Nov):** commit Thu 3 Dec, likely Tue 1 Dec + 2, delivered by Sat 5 Dec. Decided by: Test Motor (Thu 26, needed for assemble) and pre painting out Thu 26, back Sat 28. Counted on: Team One (1) + Team Two (2) from Thu 26. BOM warning, Rough. No Chamber chain (from stock). **Run 5 PASSED.** The Chamber's stock was set back to 0.

### Run 6: Blower Pulverizer × 1, worked by hand BEFORE pressing Estimate (21 Nov)
**Setup, by script at your ask** (old values in `test-1-clean-2026-11-21/run6-before.json`):
- BP assemble 6 h and coating 2 h, usual people 2
- Fan Blade drilling 0.25 h, people 1
- job work: cutting 1 day, drilling 1 day
- Fan Bush people 1. The Fan already had people 1.

**As saved now:**
- **BP:** assemble (6 h, QC; picks Fan, NUT Bolts, Tool-A) → pre painting [job work, QC] → post painting [job work, final QC] → coating (2 h, QC). The BOM is locked.
- **Fan** (*changed since 19 Nov, probably in the demo*): welding (in-house 1 h, QC; picks Fan Blade × 6, Fan Bush × 2) → grinding (1 h, QC; Tool-A) → coating (2 h, QC; NUT Bolts, bearings) → pre painting + post painting [job work].
- **Fan Blade × 6** (batch): laser cutting [job work, no QC] → drilling 0.25 h/piece = 1.5 h, QC.
- **Fan Bush × 2** (batch): cutting + drilling [job work, both QC] = one 1-day trip.
- **Buying, all raised today:** **ss sheet** (both blades' and bushes' raw material) history **13 days** → **Fri 4 Dec**. NUT Bolts 2 days, bearings 2 and Tool-A 1 → Mon 23 Nov.
- **Skills:** welding is Test Worker Three only; assemble is Rahul, Test Worker Two or Test Worker Five.

| Day | What happens |
|---|---|
| **Fri 4 Dec** | ss sheet in → **Fan Blade laser cutting** out (2 days → Sun 6, so Mon 7). **Fan Bush cutting + drilling** out in one trip (1 day → Sat 5), QC → ready Mon 7 |
| Mon 7 | Fan Blade **drilling** 1.5 h (Test Production Employee) → QC → ready Tue 8 |
| Tue 8 | Fan **welding** 1 h (Test Worker Three) → QC |
| Wed 9 | Fan **grinding** 1 h (Test Worker Three again, he was on its last step) → QC |
| Thu 10 | Fan **coating** 2 h (1 person, the Fan's usual 1) → QC |
| Fri 11 | Fan **pre + post painting** out in one trip (2 days → Sun 13, so Mon 14) |
| Mon 14 | Fan ready → BP **assemble** 6 h ÷ 2 = 3 h (Rahul + Test Worker Two) → QC |
| Tue 15 | BP **pre + post painting** out in one trip (2 days → Thu 17), QC |
| Fri 18 | BP **coating** 2 h ÷ 2 = 1 h (Rahul, then Test Production Employee joins) → QC by the end of the day |
| Sat 19 | Ready → packing |
| **Mon 21 Dec** | **Dispatch** (Sunday off) |

**Expected:**
- **Likely:** Mon 21 Dec.
- **Buffer:** 25 working days × 15% = 3.75 → **4**.
- **Commit:** **Fri 25 Dec**. **Delivered by:** **Sun 27 Dec**.
- **Decided by:**
  - "ss sheet: to buy, usually 13 days (needed for laser cutting) — Fri 4 Dec"
  - Fan Blade laser cutting out Fri 4, back Sun 6, usable Mon 7
  - Fan pre painting + post painting out Fri 11, back Sun 13, usable Mon 14
  - Blower Pulverizer pre painting + post painting out Tue 15, back Thu 17
- **Counted on:** Team One (3 people) from Mon 7 Dec; Team Two (1 person) from Mon 14 Dec.
- **How sure:** Rough.
- **BOM warning:** only if R&D's design approval isn't complete (the BOM is locked).

**Script check:** likely Mon 21 Dec, 25 → 4, commit Fri 25 Dec, delivered by Sun 27 Dec; the 4 decided-by lines; counted on Team One (3) + Team Two (1); no warning ✓.

**Browser (21 Nov):** commit Fri 25 Dec, likely Mon 21 Dec + 4, delivered by Sun 27 Dec. The 4 decided-by lines, counted on Team One (3) from Mon 7 Dec and Team Two (1) from Mon 14 Dec, Rough, no BOM warning. **Run 6 PASSED.**

## Round 1: COMPLETE (21 Nov)
**All 6 runs** were worked by hand before pressing, and each matched in the browser line by line:

| Run | What it covered | Commit |
|---|---|---|
| 1 | Aata × 1, the full cascade with job work and QC | Sat 12 Dec |
| 2 | Aata × 5: one post-painting person, the cap shared across the order | Tue 15 Dec |
| 3 | A bought machine: not set → 7 days → together with the Aata machine | Tue 1 Dec / Sat 12 Dec |
| 4 | A machine in stock; × 2 with one built | Tue 24 Nov / Sat 12 Dec |
| 5 | A Child Part in stock | Thu 3 Dec |
| 6 | Blower Pulverizer: the shared Fan, an all-job-work Sub Child Part, a 13-day raw material | Fri 25 Dec |

- **Found and fixed on the way:** B1 attendance, B2 buying time from 3 receipts, B3 no place for days to buy (Purchase → Inventory + Job Work Time), B4 QC after job work, B5 the part sweeps (a reset gap). Wording: I3, I4, I5. D1: the cap stays per order.
- **Still open:** I6 (say "1 from stock, 1 to build"), Q1 (the wait between steps + Store's issue time), P1 (speed: 3.5–6 s an estimate).
- **Paused here (21 Nov)** for the client's changes from the 20 Nov meeting. **Next:** round 2 (seeded history).
- **Changed under round 1 (feature 19, built 21 Nov):** step hours now come from each step's **approved standard** (`client-features-2026-11/19-standard-hours-changes.md`, logic §8).
  - Each step's most people is its own people count.
  - An order's cap is its largest step count.
  - Without an approved standard, R&D's figures are counted as typed (Rough).
  - History is no longer used for step hours, and the part's "usual people" box is no longer read.
  - On test-1, 13 steps of 7 parts got their people count from that box (backup `test-1-clean-2026-11-21/std-crew-before.json`). They wait for the Company Admin's approval.
  - **Before round 2:**
    1. approve the Aata machine's (and the Blower Pulverizer's) standards
    2. re-work runs 1 and 2 by hand with the new numbers
    3. press again

## Round 1 redo: standards (from 1 Dec)
*Why redone: [05 § Revised 1 December](05-deep-test-plan.md). Round 1's step times used the old even split, so its dates no longer apply.*

**test-1 before starting (1 Dec):**
- **Still clean from the reset:** no open orders, reservations, step runs or seeded history; stock 0 (apart from one tool); the sweeps still off.
- **Standards:** only IHT's post painting is approved. CP-001 welding, FB-01 drilling and SCP-008 grinding were rejected in feature 19's test (27 Nov).
- **Removed:** feature 34's two test people ("Zz Store Helper" / "Zz Store Manager", in the Production department, so counted as Production people who can do any step) and its two Zz roles. That was the feature 34 roadmap's own last step, never done. Backup `D:\cs\db-backups\f34-leftovers-2026-12-01\`.
- **The item ROU-001 (round bar ms)** on the put-back list no longer exists. It was deleted through the app after 21 Nov, so there's nothing to put back.

**R&D's figures, set by script** (`kit/r1redo-set-standards.mjs`; the steps as they were: `D:\cs\db-backups\deep-test-r1-redo-2026-12-01\steps-before.json`, `--undo` puts them back). Each one is stamped as edited now, so all 13 wait on Company Admin → Standard Hours.

| Part | Step | Hours per piece with N people | N | Setup | More people faster? | p1 (1 person) | Hours with 1 / 2 / 3 |
|---|---|---|---|---|---|---|---|
| Aata machine | assemble | 2.2 | 2 | 0.5 | Yes (σ 0.1) | 4 | 4.5 / 2.7 |
| Aata machine | post painting | 1.5 | 1 | 0 | No | 1.5 | 1.5 |
| Chamber | coating | 1.6 | 3 | 0 | Partly (σ 0.3) | 3 | 3 / 1.95 / 1.6 |
| Chamber | pre painting | 1 | 1 | 0.25 | (no answer = Partly) | 1 | 1.25 |
| Chamber | post painting | 1 | 2 | 0 | No (σ 1) | 1 | 1 / 1 |
| Chamber frame | drilling | 0.5 | 1 | 0.5 | Yes | 0.5 | batch of 2: 1.5 |
| Motor Mount | grinding | 0.4 | 2 | 0 | Hardly (σ 0.6) | 0.5 | 0.5 / 0.4 |
| Blower Pulverizer | assemble | 3.25 | 2 | 1 | Partly | 5 | 6 / 4.25 |
| Blower Pulverizer | coating | 1 | 1 | 0 | No | 1 | 1 |
| Fan | welding | 1 | 1 | 0.5 | Yes | 1 | 1.5 |
| Fan | grinding | 0.55 | 2 | 0 | Yes | 1 | 1 / 0.55 |
| Fan | coating | 2 | 1 | 0 | Partly | 2 | 2 |
| Fan Blade | drilling | 0.25 | 1 | 0.5 | No | 0.25 | batch of 6: 2 |

*(Hours with k people = setup + pieces × p1 × (σ + (1 − σ) ÷ k). The work list built from test-1 gives exactly these tables.)*

**Unchanged from round 1:**
- **Job work:** laser cutting 2, welding 2, grinding 1, pre painting 2 days (typed).
- **Days to buy:** C channel 3, Test Sensor 4, Test Motor 5 (typed); NUT Bolts 2 and Tool-A 1 (history).
- **QC:** no history, so decided by the end of the day; the next step starts the next working morning.
- **People:** 6 Production people, 9 h a day, 100% (under 20 recorded days).
- **Skills:**
  - drilling: Test Production Employee, Rahul, Test Worker Two, Five
  - grinding: Test Production Employee, Test Worker Three
  - coating: Test Production Employee, Rahul, Test Worker Four, Five
  - pre painting: Test Production Employee, Rahul, Test Worker Four
  - post painting: Test Production Employee, Test Worker Two, Four
  - assemble: Rahul, Test Worker Two, Five

### Run 1 (redo): Aata machine × 1, worked by hand BEFORE the estimate (Tue 1 Dec)
| Day | What happens |
|---|---|
| Wed 2 / Thu 3 | Tool-A in / NUT Bolts in |
| **Fri 4** | C channel in → **Chamber frame laser cutting** out (2 days → Sun 6, so back Mon 7) |
| Sat 5 | Test Sensor in |
| **Mon 7** | Test Motor in (Sun 6) → **Motor Mount welding** out (→ Wed 9). Laser cutting back; QC by the end of the day |
| **Tue 8** | Chamber frame **drilling**: 0.5 setup + 2 × 0.5 = **1.5 h, 1 person** (Test Production Employee); QC |
| **Wed 9** | Chamber frame **welding + grinding** out in one trip (2 days → Fri 11). Motor Mount welding back; QC |
| **Thu 10** | Motor Mount **grinding**: 2 people (Hardly: 0.4 h, faster than 0.5 with 1), Test Production Employee + Test Worker Three; QC → ready Fri 11 |
| **Fri 11** | Chamber frames back; QC → ready Sat 12 |
| **Sat 12** | **Chamber welding + grinding** out (→ Mon 14) |
| **Mon 14** | Back; QC |
| **Tue 15** | Chamber **coating 1.6 h with 3 people** (the step's own 3; Test Production Employee, Rahul, Test Worker Four) → **pre painting 1.25 h** (1 person) → **post painting 1 h, 1 person** ("No": a second person doesn't make it faster, so none is added); QC |
| **Wed 16** | Aata **assemble 2.7 h with 2** (Rahul, Test Worker Two) → **pre painting** out (→ Fri 18) |
| **Fri 18** | Back → **post painting 1.5 h** (1 person) → final QC |
| Sat 19 | Ready → packing |
| **Mon 21 Dec** | **Dispatch** (Sunday off) |

**Expected:**
- **Dates:** likely **Mon 21 Dec**; 17 working days × 15% = 2.55 → **3**; commit **Thu 24 Dec**; delivered by **Sat 26 Dec**.
- **Decided by:** C channel (Fri 4) → the laser cutting trip, Chamber frame welding + grinding, Chamber welding + grinding, the machine's pre painting trip.
- **Counted on:** Team One (3 people) from Tue 8 Dec; Team Two (2 people) from Tue 15 Dec.
- **1A (not approved yet):** Rough. The 7 in-house steps are listed as R&D's typed figures (the "split" wording). BOM warning (the Aata machine's BOM isn't approved).
- **1B (after the Company Admin approves):** the same dates. The 7 steps count as standards and leave the typed list. **Still Rough:** 10 typed numbers (3 materials' days to buy, 7 job-work steps' days) outnumber 7 standards + 2 history. Good needs round 2's history.
- **Note:** the hours are small here, so the dates rest on trips and QC (as in round 1). **Run 2 (× 5) is the one that tests the new people rules.**

**Script check (1 Dec, before the browser):** likely Mon 21 Dec, 17 → 3, commit Thu 24 Dec, delivered by Sat 26 Dec. Every trip date, Team One 3 from 8 Dec and Team Two 2 from 15 Dec, Rough and the BOM warning **match** ✓. Took 1.2 s.

**Browser 1A (1 Dec):** commit Thu 24 Dec, likely Mon 21 + 3, delivered by Sat 26 Dec; the 5 decided-by lines; counted on as worked; Rough "…including step hours R&D typed that the Company Admin hasn't approved yet"; the BOM warning. **Passed.**

**Company Admin → Standard Hours:** all 13 were waiting, including the 3 rejected on 27 Nov, and were approved.
- **Found, B6:** five steps got **two identical approvals** 0.8 s apart: a quick second click on the same row. The page cleared its busy state before the waiting list had reloaded, and the server didn't check that a figure was still waiting.
- **Fixed:**
  - the server refuses (409 "… is already decided") an R&D figure that isn't waiting any more (`standardService.js` decide → `rdWaiting`)
  - the page keeps the row busy until the lists have reloaded (`StandardHours.jsx`)
  - `stdapprove` 35/35, with 2 new checks
- **Cleaned:** the 5 extra rows removed (backup `deep-test-r1-redo-2026-12-01/duplicate-approvals.json`).

**Browser 1B:** the same dates and lines; "Rough because" now lists only typed buying and job-work numbers, and the step-hours wording is gone. **Passed. Run 1 redo PASSED.**

### Run 2 (redo): Aata machine × 5, worked by hand BEFORE the estimate (Tue 1 Dec)
**Batches and limits:**
- **Chamber frames:** 10 in one batch, drilling 0.5 + 10 × 0.5 = **5.5 h**, 1 person.
- **Motor Mounts:** 5 in one batch, grinding **2.5 h** with 1 person or **2 h** with 2 (Hardly).
- **The Chamber order:** at most 3 people at once over all 5 units (the cap = its largest step count, coating's 3).
- **The Aata order:** at most 2 at once.

**Up to Mon 14 Dec it runs as in run 1:**
- drilling 5.5 h on Tue 8 (Test Production Employee)
- grinding with 2 people on Thu 10
- all 5 Chambers' welding + grinding out Sat 12, back Mon 14, QC

**Tue 15 (9 h days, the Chamber order's cap of 3):**

| Hour | What happens |
|---|---|
| 0 | Chamber 1 **coating with 3** (Test Production Employee, Rahul, Test Worker Four): 1.6 h. The cap is full, so Chambers 2–5 wait |
| 1.6 | Chamber 1 pre painting (Test Production Employee, 1.25 h); Chamber 2 coating with 2 (Rahul, Test Worker Four: 1.95 h). The third coater (Test Worker Five) can't join: the order's cap is 3 |
| 2.85 | Chamber 1 post painting (Test Production Employee, 1 h) |
| 3.55 | Chamber 2 pre painting (Rahul); Chamber 3 coating starts with Test Worker Four alone |
| 3.85 | Chamber 1 done, QC. Test Production Employee joins Chamber 3's coating (2 people from here) |
| 4.8 | Chamber 2 post painting: **Test Worker Two** (Rahul can't post-paint) |
| 5.6 | Chamber 3 pre painting (Test Worker Four); **Chamber 4 coating starts, after waiting 5.6 h for people** |
| 5.8 / 7.86 | Chamber 2 done / Chamber 3 done (QC) |
| 7.62 | Chamber 4 pre painting; Chamber 5 coating starts (Rahul, then Test Worker Four joins) |
| 9 | Day ends: Chamber 4 has 0.87 h of post painting left; Chamber 5 has 0.34 of its coating left |

**The days after:**

| Day | What happens |
|---|---|
| **Wed 16** | Chambers 4 and 5 finish (QC → usable Thu 17). Machines 1–3 **assemble 2.7 h each with 2 people** (Test Worker Two + Five, then Rahul + Test Worker Two twice), one after another because the order's cap is 2. Each machine's pre painting goes out as it's assembled (back Fri 18) |
| **Thu 17** | Machines 4–5 assemble (they waited for Chambers 4–5) → pre painting out (back Sat 19) |
| Fri 18 | Machines 1–3 post painting, 1.5 h each, 1 person each, 2 at a time (Test Worker Two, Test Production Employee); QC |
| **Sat 19** | Machines 4–5 post painting; QC → ready **Mon 21** (Sunday off) |
| **Tue 22 Dec** | **Dispatch** |

**Expected:**
- **Dates:** likely **Tue 22 Dec**; 18 working days × 15% = 2.7 → **3**; commit **Fri 25 Dec**; delivered by **Sun 27 Dec**.
- **Decided by:**
  - machine 4 waited for Chamber 4 (ready Thu 17)
  - Chamber coating waited about **5.6 h** on Tue 15 for people to be free
  - the trips: laser cutting, Chamber frame welding + grinding, Chamber welding + grinding, and the machines' pre painting (out Thu 17, back Sat 19)
- **Counted on:** Team One (3 people) from Tue 8 Dec; Team Two (3 people) from Tue 15 Dec.
- **How sure:** Rough (10 typed vs 7 standards + 2 history). BOM warning.

**What this run shows (the new rules):**
1. **Each step takes its own number of people:** coating 3, pre painting 1, post painting 1 ("No": a second person isn't faster, so none is added), assemble 2.
2. **The order's cap is its largest step count (3)**, shared by all its units. That's why the 4th coater waits and Chamber 4 starts 5.6 h in.
3. **Joining midway speeds up the rest:** Chamber 3's and Chamber 5's coating go from 1 person to 2 for the remaining work.

**Script check (1 Dec, before the browser):** ready Mon 21, likely Tue 22 Dec, 18 → 3, commit Fri 25 Dec, delivered by Sun 27 Dec. "Machine 4 waited for Chamber 4 (Thu 17)", "Chamber coating waited 5.6 h on Tue 15", every trip, Team One 3 from 8 Dec and Team Two 3 from 15 Dec, Rough **all match** ✓. Took 1.5 s.

**Browser (1 Dec):** commit Fri 25 Dec, likely Tue 22 + 3, delivered by Sun 27 Dec. All 7 decided-by lines (machine 4 waited for Chamber 4, Thu 17; coating waited 5.6 h on Tue 15; the trips), counted on Team One 3 from 8 Dec and Team Two 3 from 15 Dec, Rough, the BOM warning. **Run 2 redo PASSED.**

### Run 4 (redo): one Aata machine in stock
*Setup by script: Aata machine stock 0 → **1** (`setstock.mjs`). Set back to 0 after run 4.*
- **4a, × 1:** from stock, nothing to build (timing is unchanged from round 1, checked as a control).
  - Ready today → **likely Wed 2 Dec**; 1 working day → the minimum buffer **2** → **commit Fri 4 Dec**; delivered by **Sun 6 Dec**.
  - Good, no BOM warning, no "counted on".
- **4b, × 2:** 1 from stock, 1 built. The built one decides, exactly as run 1:
  - **likely Mon 21 Dec**, commit **Thu 24 Dec**, delivered by **Sat 26 Dec**
  - Team One 3 from Tue 8, Team Two 2 from Tue 15
  - Rough, the BOM warning
- **Script check:** both match ✓ (2.3–3.3 s: P1).
- **Browser (1 Dec):** 4a commit Fri 4 Dec, likely Wed 2 + 2, delivered by Sun 6, "in stock", Good, no warning. 4b as run 1 line by line. **Run 4 redo PASSED.**

### Run 5 (redo): a Chamber in stock, Aata machine × 1
*Setup by script: Aata machine back to **0**; Chamber (CP-002) 0 → **1**. Set back to 0 after run 5.*

| Day | What happens |
|---|---|
| **Mon 7 Dec** | Test Motor in (5 days → Sun 6) → **assemble 2.7 h with 2** (Rahul + Test Worker Two) → **pre painting** out (→ Wed 9) |
| **Wed 9** | Back → **post painting 1.5 h, 1 person**: Test Worker Two (who was on assemble and can post-paint, so first in line) → final QC |
| Thu 10 | Ready → packing |
| **Fri 11 Dec** | **Dispatch** |

**Expected:**
- **Dates:** likely **Fri 11 Dec**; 9 working days × 15% = 1.35 → the minimum **2**; commit **Mon 14 Dec**; delivered by **Wed 16 Dec**.
- **Decided by:** "Test Motor: to buy, Purchase's usual 5 days to buy (needed for assemble)"; pre painting out Mon 7, back Wed 9.
- **Counted on:** Team One (1 person) and Team Two (1 person), from Mon 7 Dec.
- **BOM warning:** yes.

**Script check:** every line above matches ✓. **How sure: Good**, where I had expected Rough.
- **That's the rule, not a bug:** 2 typed numbers (Test Motor's days to buy, pre painting's days) don't outnumber 2 approved standards (assemble, post painting) + 2 from history (NUT Bolts, Tool-A).
- **My hand-working missed it.**

**Browser (1 Dec):** commit Mon 14 Dec, likely Fri 11 + 2, delivered by Wed 16; both decided-by lines; Team One 1 + Team Two 1 from Mon 7; Good; the BOM warning. **Run 5 redo PASSED.** (Chamber stock set back to 0.)

### Run 6 (redo): Blower Pulverizer × 1, worked by hand BEFORE the estimate (Tue 1 Dec)
**Inputs:**
- **ss sheet:** "usually 13 days" (history), so in Mon 14 Dec.
- **Fan Bush:** all job work (cutting + drilling = one 1-day trip, QC).
- **Steps from the new standards:**
  - Fan Blade drilling, batch of 6: 0.5 + 6 × 0.25 = **2 h** ("No")
  - Fan welding 1.5 h (only Test Worker Three welds)
  - Fan grinding **0.55 h with 2** (Yes)
  - Fan coating 2 h
  - Blower Pulverizer assemble: 1 + 5 × 0.65 = **4.25 h with 2** (Partly)
  - Blower Pulverizer coating 1 h
- **The BOM is approved,** so no warning.

| Day | What happens |
|---|---|
| **Mon 14 Dec** | ss sheet in → Fan Blade **laser cutting** out (→ Wed 16); Fan Bush **cutting + drilling** out (→ Tue 15, QC → ready Wed 16) |
| **Wed 16** | Fan Blade **drilling 2 h** (Test Production Employee); QC |
| **Thu 17** | Fan **welding 1.5 h** (Test Worker Three); QC |
| **Fri 18** | Fan **grinding 0.55 h with 2** (Test Worker Three + Test Production Employee); QC |
| **Sat 19** | Fan **coating 2 h** (1 person); QC (Sunday off) |
| **Mon 21** | Fan **pre + post painting** out in one trip (→ Wed 23) |
| **Wed 23** | Blower Pulverizer **assemble 4.25 h with 2** (Rahul + Test Worker Two); QC |
| **Thu 24** | **pre + post painting** out (→ Sat 26); QC → usable Mon 28 |
| **Mon 28** | **coating 1 h**; QC |
| Tue 29 | Ready → packing |
| **Wed 30 Dec** | **Dispatch** |

**Expected:**
- **Dates:** likely **Wed 30 Dec**; 25 working days × 15% = 3.75 → **4**; commit **Mon 4 Jan 2027**; delivered by **Wed 6 Jan**.
- **Decided by:** "ss sheet: to buy, usually 13 days (needed for laser cutting)"; Fan Blade laser cutting out Mon 14, back Wed 16; Fan pre + post painting out Mon 21, back Wed 23; Blower Pulverizer pre + post painting out Thu 24, back Sat 26.
- **Counted on:** Team One (3 people) from Wed 16 Dec; Team Two (1 person) from Wed 23 Dec.
- **No BOM warning.**

**Script check:** every line above matches ✓. How sure: **Good** (7 typed vs 6 standards + 4 from history). Took 2 s.

**Browser (1 Dec):** commit Mon 4 Jan 2027, likely Wed 30 Dec + 4, delivered by Wed 6 Jan; all 4 decided-by lines; Team One 3 from 16 Dec, Team Two 1 from 23 Dec; Good; no warning. **Run 6 redo PASSED.**

## Round 1 redo: COMPLETE (1 Dec)
| Run | What it covered (new rules) | Commit |
|---|---|---|
| 1 | Aata × 1; 1A typed → 1B approved (wording, same dates) | Thu 24 Dec |
| 2 | Aata × 5: coating with 3, the order cap of 3 shared (a 5.6 h wait), "No" keeps post painting at 1, joining midway | Fri 25 Dec |
| 4 | a machine in stock (× 1 Good / × 2 one built) | Fri 4 Dec / Thu 24 Dec |
| 5 | a Chamber in stock | Mon 14 Dec |
| 6 | Blower Pulverizer: setup on batches, Partly with 2, all-job-work part | Mon 4 Jan 2027 |

- **Found and fixed:** B6, the double approval.
- **Cleaned:** feature 34's leftover test people (they were counted as Production people).
- **Stock:** all test stock is back to 0.
- **Speed:** 1.2–3.3 s per estimate (P1, still open).

## Round 2: history (from 1 Dec)
**The seed** (`kit/r2-seed.mjs --apply`, your OK; manifest `D:\cs\db-backups\deep-test-r2-seed-2026-12-01\manifest.json`; `--remove` takes out exactly these):
- **Made:** 9 purchase requests + 9 POs (₹0) + 9 Purchase QC passes; 7 completed made-up production orders `DT-SEED-01…07` carrying 21 job-work trips; 5 production QC jobs; 40 October attendance records.
- **One change not in the proposal:** Rahul joined on 6 Nov and Test Worker Three on 1 Nov, and days before someone joins don't count. So both joining dates were **moved to 1 Sep** while the seed is in. The old dates are in the manifest, and `--remove` puts them back.
- **What the estimate reads now (checked):**

| History | Now |
|---|---|
| Days to buy | C channel **2** · Test Motor **7** · Test Sensor **3** (4 receipts each: the 3 seeded + 1 real) |
| Job work | laser cutting **3** · welding **1** · grinding **1** · pre painting **3** · post painting **2** · cutting **1** · drilling **1** (all history) |
| QC wait | **2 working hours** (QC's day is 8 h; a wait that doesn't fit goes on to the next working day) |
| Attendance | Rahul **76.5% → 6.88 h** a day · Test Worker Three **90.5% → 8.14 h** · the other 4 not measured (100%) |

### Run 1 (round 2): Aata machine × 1, worked by hand BEFORE the estimate
| Day | What happens |
|---|---|
| **Thu 3 Dec** | C channel in (2 days) → laser cutting out (3 days → Sun 6, so Mon 7) |
| **Mon 7** | QC at 2 h → drilling 1.5 h → QC at 5.5 h → welding + grinding out **the same day** (1 day → Tue 8) |
| **Tue 8** | Test Motor in (7 days) → Motor Mount welding out (→ Wed 9). Chamber frames back, QC at 2 h → Chamber welding + grinding out (→ Wed 9) |
| **Wed 9** | Motor Mount QC at 2 h → grinding 0.4 h with 2 → QC at 4.4 h. The Chamber (QC at 2 h) **waits for the Motor Mount** → coating with 3 from 4.4 h → pre painting → post painting ends 8.25 h. That's past QC's 8 h day, so QC decides **Thu 10 at 2 h** |
| **Thu 10** | assemble 2.7 h with 2 (Rahul + Test Worker Two) → pre painting out (3 days → Sun 13, so Mon 14) |
| **Mon 14** | post painting 1.5 h → QC at 3.5 h. It finishes during the day, so it's **ready Tue 15** |
| **Wed 16 Dec** | **Dispatch** |

**Expected:**
- **Dates:** likely **Wed 16 Dec**; 13 working days → 1.95 → **2**; commit **Fri 18 Dec**; delivered by **Sun 20 Dec**.
- **Decided by:** "C channel: to buy, usually 2 days"; laser cutting out Thu 3, back Sun 6, usable Mon 7; Chamber frame welding + grinding out Mon 7, back Tue 8; "Test Motor: to buy, usually 7 days"; Motor Mount welding out Tue 8, back Wed 9; Chamber welding + grinding out Tue 8, back Wed 9; pre painting out Thu 10, back Sun 13, usable Mon 14.
- **Counted on:** Team One (3 people) from Mon 7; Team Two (2 people) from Wed 9.
- **How sure:** **Good** (nothing typed). Attendance "measured for 2 of 6 people". BOM warning.
- **Against round 1's redo:** a week earlier (commit Fri 18 vs Thu 24). The QC decisions now come 2 hours after a step, not the next morning.

**Script check:** all of the above ✓. My first working had "ready Mon 14", but a part finishing **during** a day packs from the next working day (`readyDate`). Corrected before pressing.

### Run 6 (round 2): Blower Pulverizer × 1, worked by hand BEFORE the estimate
| Day | What happens |
|---|---|
| **Mon 14 Dec** | ss sheet in (usually 13 days) → Fan Blade laser cutting out (3 days → Thu 17); Fan Bush cutting + drilling out (1 day → Tue 15, QC at 2 h) |
| **Thu 17** | Fan Blade drilling 2 h → QC at 4 h → Fan welding 1.5 h (Test Worker Three) → QC at 7.5 h → grinding 0.55 h with 2 ends 8.05 h → QC decides **Fri 18 at 2 h** |
| **Fri 18** | Fan coating 2 h → QC at 6 h → pre + post painting out (3 days → Mon 21) |
| **Mon 21** | assemble 4.25 h with 2 (Rahul + Test Worker Two) → QC at 6.25 h → pre + post painting out (→ Thu 24) |
| **Thu 24** | QC at 2 h → coating 1 h (Rahul) → QC at 5 h. During the day, so **ready Fri 25** |
| **Sat 26 Dec** | **Dispatch** |

**Expected:**
- **Dates:** likely **Sat 26 Dec**; 22 working days → 3.3 → **4**; commit **Thu 31 Dec**; delivered by **Sat 2 Jan 2027**.
- **Counted on:** Team One (3 people) from Thu 17; Team Two (1 person) from Mon 21.
- **How sure:** **Good**. No BOM warning.
- **Against the redo:** commit 4 days earlier (Thu 31 Dec vs Mon 4 Jan). The longer trips (laser cutting and painting now 3 days) are outweighed by same-day QC.

**Script check:** all of the above ✓ (1.8 s).

**Browser (1 Dec), runs 1 and 6:**
- **Run 1:** commit Fri 18 Dec, likely Wed 16 + 2, delivered by Sun 20; all 7 decided-by lines ("usually 2 days", "usually 7 days", the trips); Team One 3 from 7 Dec and Team Two 2 from 9 Dec; **Good**; "measured for 2 of 6 people"; the BOM warning.
- **Run 6:** commit Thu 31 Dec, likely Sat 26 + 4, delivered by Sat 2 Jan; the 4 lines; Team One 3 from 17 Dec and Team Two 1 from 21 Dec; Good.
- **Both PASSED.**

### Run 2 (round 2): Aata machine × 5, worked by hand BEFORE the estimate
*The run where attendance shows: Rahul's day is 6.88 h, Test Worker Three's 8.14 h.*

| When | What happens |
|---|---|
| **Mon 7** | QC at 2 h → drilling the 10 frames 5.5 h (2 → 7.5 h). QC needs 2 h but only 0.5 h is left in QC's day, so it decides **Tue 8 at 1.5 h** |
| **Tue 8** | frames' welding + grinding out (→ Wed 9); Test Motor in → Motor Mount welding out (→ Wed 9) |
| **Wed 9** | Motor Mounts: QC at 2 h, grinding 2 h with 2, QC at 6 h. Frames back (QC at 2 h) → all 5 Chambers' welding + grinding out (→ Thu 10) |
| **Thu 10** | From QC at 2 h, the Chambers go 3 people at a time: Chamber 1 coating with 3 (done 3.6) → pre → post, QC at 7.85 h. Chamber 2 with 2, then its post painting by Test Worker Two (QC goes on to Fri 11 at 1.8 h). Chamber 3 starts with 1 and gets a second person at 5.85. **Chamber 4's coating starts at 7.6 h (waited 5.6 h).** Machine 1's assembly starts at 7.85 h with Test Worker Two alone (Rahul's day ended at 6.88 h) |
| **Fri 11** | Rahul joins machine 1 (done at 2 h). Chambers 3 / 4 / 5 ready at 2.86 / 4.87 / 6.90 h. Machine 2 assembled 2.0–4.7 h (Rahul + Test Worker Two). Machine 3 from 4.7 h: Rahul leaves at 6.88 h, Test Worker Five takes his place, done 7.41 h. **Machine 4 waited 2.5 h** (ready 4.87, started 7.41) and is part done at the day's end. Machines 1–3's pre painting goes out the same day (3 days → Mon 14) |
| **Sat 12** | Machine 4 finishes (1.1 h), machine 5 assembled 1.1–3.8 h; both pre painting out (→ Tue 15) |
| **Mon 14** | Machines 1–3 post painting, 2 at a time (the order's cap) |
| **Tue 15** | Machines 4–5 post painting → QC at 3.5 h. During the day, so **ready Wed 16** |
| **Thu 17 Dec** | **Dispatch** |

**Expected:**
- **Dates:** likely **Thu 17 Dec**; 14 working days → 2.1 → **3**; commit **Mon 21 Dec**; delivered by **Wed 23 Dec**.
- **Decided by:**
  - machine 4 waited for Chamber 4 (ready Fri 11)
  - Chamber coating waited 5.6 h on Thu 10
  - assemble waited 2.5 h on Fri 11
  - the trips, with the frames' welding + grinding going out Tue 8 (after QC carried over from Mon 7)
- **Counted on:** Team One (3 people) from Mon 7; Team Two (3 people) from Thu 10.
- **How sure:** Good. BOM warning.

**Script check:** every line above matches ✓ (1.7 s).
- **Against the redo:** commit Mon 21 vs Fri 25 Dec.
- **The short days show:** a machine stops with one person when Rahul's 6.88 h day ends, and the next one waits 2.5 h.

**Browser (1 Dec):** commit Mon 21 Dec, likely Thu 17 + 3, delivered by Wed 23; all 9 decided-by lines (Chamber 4 Fri 11, 5.6 h on Thu 10, 2.5 h on Fri 11, frames' welding + grinding out Tue 8, …); Team One 3 from 7 Dec and Team Two 3 from 10 Dec; Good; measured for 2 of 6; the BOM warning. **Run 2 PASSED.**

## Round 2: COMPLETE (1 Dec)
- **Runs 1, 2 and 6** were worked by hand with the seeded history; the script and the browser matched line by line.
- **History replaces every typed number:** days to buy, job-work days, the QC wait, and attendance for the 2 measured people. So **How sure is Good** on all three.
- **The biggest effect is the QC wait:** 2 working hours instead of the next morning. It moves the commit dates 4–7 days earlier than the redo. A wait that runs past QC's 8 h day carries on to the next morning.
- **The seed was meant to stay in** for rounds 3–4 (the plan: real runs are compared against it, then it's removed). `r2-seed.mjs --remove` takes it out and also puts the two joining dates back.

## PAUSED at round 3 (1 Dec, your call)
**Why:**
- The client brought new changes in a meeting today.
- The client hasn't seen the delivery estimate yet. Rounds 3–5 are the costly ones, so it's best to show it first.

**Left as it is:**
- **The seed: REMOVED** (`r2-seed.mjs --remove`).
  - **Removed:** 9 purchase requests, 9 POs, 14 QC jobs, 7 `DT-SEED` orders and 40 attendance records.
  - **Joining dates:** back to 6 Nov (Rahul) and 1 Nov (Test Worker Three).
  - **Checked:** nothing left.
- **Round 3:** nothing was made. The start marker is `deep-test-r3-2026-12-01/start.json`; take a new one when resuming.
- **Kept:**
  - R&D's 13 step figures and today's approvals (`r1redo-set-standards.mjs --undo` reverts the figures)
  - the sweeps still off
  - all test stock at 0
- **The Aata machine's BOM:** you were about to lock and release it for round 3's lead. Nothing needs changing in it.

**To resume:**
1. Check this round's numbers still hold after the client's changes (re-run run 1 by script).
2. `r2-seed.mjs --apply` (a new manifest).
3. Round 3 step 1: the lead's card → Delivery → Estimate → Use this date → order form → submit.
| # | What | Found | Status |
|---|---|---|---|
| P1 | **Speed:** one estimate takes 1.7–5.5 s on an empty test-1 (2 s was measured on 18 Nov with 31 open orders). Likely sequential round-trips to the remote database | Round 0 | To look into |
| B1 (was S1) | **Attendance:** a working day with no record counted as absent. Test-1 has records on only 7 days, so rates were 5–53% and each person's day shrank to 0.4–4.8 h. **Your decision:** only days with a record count (the device writes its own Absent, so absences still count). A person is measured from 20 recorded working days; before that, 100% and "not measured yet" | Round 1 | **Fixed 19 Nov** (`history.js` peopleAndCalendar; estwork +3 checks) |
| B2 | **Buying time:** a single receipt replaced Purchase's typed lead time. Test-1's receipts are dev tests (minutes to 2 days). **Your decision:** history from 3+ receipts, like step times. The company-wide "raise → PO" time also needs 3+ | Round 1 | **Fixed 19 Nov** (`history.js` purchaseDaysFor, MIN_HISTORY; estwork +1 check) |
| B3 | **No way to type a lead time.** The estimate's last fallback for a material was the item's "Lead Time", but that box was removed from the item form at the client's request (8 Aug). The estimate's message pointed nowhere. **Your decision:** Purchase → Inventory gets a "Usual Days to Buy" column and a Job Work Time tab. R&D's job-work days box moves there (§13) | Round 1, step 3 | **Fixed 19 Nov** (purchdays 36 new) |
| B4 | **A job-work step's QC tick was ignored.** Production checks it when the work comes back (Store receives → QC → Production), but the estimate let the next step start straight away. The date came out 4 days early (5 Dec vs 9 Dec) | Round 1, run 1 | **Fixed 19 Nov** (`workList.js`: new order and work in hand; estplan +1) |
| B5 | **My reset missed the two part sweeps** (Child Part / Sub Child Part, every 30 minutes, for anything at or below its minimum stock). They raised ORD-2026-019 (Bracket × 5) and PR048 | Round 1, run 1 | **Done 19 Nov** (your choice: delete it and switch the part sweeps off for the test). Minimum stock → 0 on CP-004, CP-005, SCP-004, SCP-007 (originals in `b5.changed-before.items.json`). ORD-2026-019, its reservation and PR048 deleted (`b5.deleted.json`). Checked: nothing left |
| I3 | The decided-by line said "lead time 3 days (typed)". It now says "Purchase's usual 3 days to buy" | Round 1, run 1 | Done 19 Nov |
| I4 | A wait of a few hours on the same day reads oddly: "Chamber — coating: ready from Fri 4 Dec, but people are free only from Fri 4 Dec". Suggested wording: "Chamber — coating: waited a few hours on Fri 4 Dec for people (the order's usual 2 were busy)" | Round 1, run 2 | **Done 19 Nov** (your choice: say it was hours). The reason now carries the hours, e.g. "Chamber — coating: waited 7 h on Fri 4 Dec for people to be free". A wait that crosses days keeps its wording. `planner.js` explain (waitHours) + `DeliveryEstimatorModal.jsx`; estplan +1 |
| D1 | **The people cap stays per order** for bigger orders (decision N confirmed after run 2: 2 people at once on all 5 machines together) | Round 1, run 2 | Kept as decided |
| I5 | "Rough because" said "with the hours split evenly across people" for a bought machine, which has no hours. Now only when R&D's typed **step hours** are used (`typedHours` from the work list) | Round 1, run 3 | **Done 20 Nov** (estimate +1) |
| I6 | When part of an order comes from stock, the item line doesn't say so ("Aata machine × 2 — likely Wed 9 Dec"). Suggested: "(1 from stock, 1 to build)", so Sales can offer the one in stock now | Round 1, run 4 | Suggested, waiting on your view |
| Q1 | Your question: is counting work hours enough? It's a day-by-day plan with each person's shift × attendance. Still not counted: the **wait between steps** (people are assigned daily) and **Store's issue time** | Round 1 | Waiting on your choice: design now, or after round 1 |
| S2 | Two teams named "Team One" make "counted on" ambiguous | Plan | Round 1 (tidy) |
| S3 | `estwork` motor median gave 8 once | Plan | Round 2 |
