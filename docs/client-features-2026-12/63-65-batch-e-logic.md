# Batch E: features 63, 64, 65 (logic note)

*From the client's deck, slides 14, 19 and 6; agreed in the deck review on 11 Dec ([marketing-deck-2-review.md](marketing-deck-2-review.md)). The report footer (slide 19) was already built as feature 56. Written 15 Dec. **Decisions below are waiting for the user.***

| Feature | What | Size |
|---|---|---|
| **63** | Task number + management escalation (slide 14) | Small |
| **64** | Login log (slide 19), + the unused lead-delete route (security row 16) | Small |
| **65** | Lead import from Excel / CSV (slide 6) | Medium |

---

## Feature 63: task number and management escalation
### Today
- **KRA tasks have no number.** People refer to them by title, so two tasks named "Reels for Diwali" can't be told apart on a call.
- **Overdue bells go two steps:** at 9:30 the person ("2 overdue"), and the giver ("Tasks you gave — Overdue: 2"). Nobody above the giver hears about a task that stays overdue.
- **For every department:** KRA tasks are shared by all departments, so both changes apply everywhere.
- **Dev:** only 12 routine items on test-1, no given tasks.

### Proposal
- **A number per company:** T-0001, T-0002 …, shown on the task card and its page, found by the task search ("T-42" or "42").
  - **Existing tasks are numbered once, oldest first.**
- **The third step:** a task still open and overdue for **N working days** (a setting on the task settings card, default 3) sends **one bell** to management:
  - **To:** the department head of the person, and the Company Admin. Never the person or the giver again (they already get the daily bells). If the giver is the department head, the Company Admin only.
  - **Counting:** company working days (holidays and weekly offs left out), and **days the person was on approved leave don't count.**
  - **Once per task:** marked "Escalated on …" on the task. A new due date (changed with a reason, as today) starts the count again.
  - **Runs with the 9:30 bells.**

### Decisions
| | Question | Recommendation |
|---|---|---|
| **A** | Which tasks get a number | **Given tasks only;** routine items (a daily duty, made by the system each day) don't, else numbers run up by the hundred every day |
| **B** | Escalate after | **3 working days overdue** (a setting), leave days not counted |
| **C** | To whom | **The person's department head and the Company Admin** (the Company Admin only when the giver is the head) |
| **D** | How often | **Once per task;** again only after the due date is changed |

---

## Feature 64: login log
### Today
- **Nothing is recorded when someone signs in, or fails to.** `User.lastLogin` exists but is never set.
- **A sign-in ends one of 5 ways:** success, unknown login, wrong password, login not allowed (Manpower), account disabled / waiting for approval.

### Proposal
- **Every sign-in attempt is kept for 180 days:**
  - **What:** when, the person (when the login name is known), the login name typed, the result, the IP address and the device (browser and system, e.g. "Chrome · Windows").
  - **The IP:** the server sits behind a proxy, so the address the proxy passes on is used.
- **The Company Admin sees it:** Company Admin → **Login log**, newest first, 50 a page; filter by person, by result ("Failed only"), by dates.
  - **On a person:** "Last signed in …" next to them.
- **Five failed attempts on one account within 15 minutes:** one bell to the Company Admin ("5 failed sign-ins for … from …"), at most once a day per account.
- **A successful sign-in sets `lastLogin`.**
- **An unknown login name belongs to no company,** so only a Super Admin sees those attempts.

### The lead-delete route (security row 16, noted 11 Dec, not fixed)
- `DELETE /api/leads/:id` removes a lead completely, with no record. Only the Leads Delete tick guards it. **No screen uses it**; the client's `leadApi.delete` has no caller.
- **Proposal:** remove the route and the unused client function. A lead can then only be marked Lost (as today on every screen), never deleted.

### Decisions
| | Question | Recommendation |
|---|---|---|
| **E** | What is recorded | **Every attempt** (success and the 4 kinds of failure), 180 days |
| **F** | Who sees it | **The Company Admin** (their company's people); a Super Admin all |
| **G** | The failed-attempts bell | **Yes:** 5 within 15 minutes, once a day per account |
| **H** | The lead-delete route | **Remove it** (and the unused client function) |

---

## Feature 65: lead import from Excel / CSV
### Today
- **Leads come by webhook / API, or by hand one at a time.** An exhibition list or a dealer's list of 300 enquiries has to be typed in.
- **Feature 45's PHP import was a one-off script,** not a screen.
- **R&D and HR already have imports** (Excel template → check → import, the same file twice, nothing kept in between: `services/bulkImport/`). The lead import follows it.

### Proposal
- **Leads → "Import leads"** (Sales Head, Marketing Head, Company Admin):
  1. **Download the template**, an Excel file with a "How to fill" sheet. A CSV with the same columns works too.
  2. **For the whole file:** the source (from Lead Settings' list, e.g. "Exhibition"), and a note ("Pune Agri Expo Dec 2026").
  3. **Check:** every row is read and checked; nothing is saved. You see how many will be made, how many are repeat buyers, and every problem with its row and reason.
  4. **Import:** the good rows only. A report lists the skipped rows and why.
- **Columns:**
  - **Required:** contact name, mobile (or email), product needed.
  - **Optional:** company name, email, city, state, requirement, lead date (default: today), assigned to (a salesperson's email).
- **Each lead is saved as a hand-entered one would be:**
  - **Clean:** mobile cleaned (+91, spaces), email in lower case.
  - **Repeat buyers linked** (rule 1; the earlier lead shows "Came again").
  - **Campaign:** the campaign matched by source.
  - **Owner:** the "assigned to" column, else auto-assign (feature 49) when it is on, else unassigned.
  - **History:** "Imported from <file> by <name>".
- **Refused rows:** no mobile and no email; a wrong mobile; no product; an unknown salesperson; a future date. **The same number twice in the file:** the second row is skipped as "repeated in the file".
- **Bounded:** at most 1,000 rows a file, 5 MB.
- **Each import is recorded** (who, when, the file's name, source, made / skipped), and the leads carry its id, so the Leads list can filter "this import".
- **Bells:** one summary bell per salesperson ("12 imported leads were given to you"), not one per lead.

### Decisions
| | Question | Recommendation |
|---|---|---|
| **I** | Who imports | **The Sales Head, the Marketing Head and the Company Admin** |
| **J** | The file | **The Excel template, or a CSV with the same columns** |
| **K** | Source | **One for the whole file,** from Lead Settings' list |
| **L** | Owner | **The "assigned to" column, else auto-assign when on** |
| **M** | Same number twice in the file | **Skip the second, with the reason** |
| **N** | Undo | **No undo** (leads are never deleted): the check step shows everything first; the import's id lets you find its leads and mark them Lost if needed |
| **O** | Bells | **One summary bell per salesperson** |

---

## Build order
**63, then 64, then 65,** each with its own plan, test and browser steps.
