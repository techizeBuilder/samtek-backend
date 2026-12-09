# Feature 47, slice 1: Lead discipline (logic)

*From the client's blueprint, slides 4, 5, 6, 7, 8, 11, 21 and 29 ("lead + follow-up first"). Research: [47-marketing-research.md](47-marketing-research.md). Decisions A–G taken 8 Dec; nothing is built yet.*

## How it works today
- **Status** holds two things: how warm an open lead is (New, Pending, Hot, Warm, Cold, Star Lead, Followup) and, after **Disqualify**, the lost reason itself (Junk Enquiry …). **Won** is also a status.
- **Stage** is the pipeline (Call Not Picked → … → Deal Won), set by the Company Admin.
- **Next follow-up date** is optional. Tabs show Today's / Pending / Upcoming follow-ups; **no bell** reminds anyone.
- Assigning a lead sends the salesperson a bell. **Nobody records** when they first contacted the customer, and a reassignment keeps no reason.
- Industry, capacity, budget and timeline are saved from the website form but **never shown**.

## The design

### 1. Result and lost reason (slides 7, 11)
Every lead gets a **Result**:

| Result | Meaning | Needs |
|---|---|---|
| **Open** | being worked | a next follow-up date (part 2) |
| **Won** | order taken | today's Deal Won flow, unchanged (payment verified by Accounts) |
| **Lost** | no order | a **lost reason** from the list. "Other" also needs a short explanation |
| **Nurture** | not buying now, maybe later | a "come back on" date |

- **Hot / Warm / Cold / Star Lead** stay as a label on open leads (how warm it is), no longer mixed with reasons.
- **Disqualify** becomes "Mark as Lost" (same button, same reason list).
- **Reopening** a Lost lead: the Sales Head, with a reason (e.g. the customer called back). Recorded.
- The Disqualified tab becomes **Lost**; a **Nurture** tab is added. Every report and count that reads "disqualified" today reads Lost.

### 2. Follow-up rules (slide 8)
- **An open lead with an owner must have a next follow-up date.** Saving it without one is refused.
- A follow-up date can't be in the past.
- Marking Lost or Nurture, or Won, ends the open follow-up.

### 3. First contact and response time (slides 8, 21)
- **Assigned at** is recorded on every assignment.
- **First contact** = the owner's first note, stage change, call (click-to-call or IVR), meeting, or result change after that assignment. Changing only the follow-up date is not contact.
- **Response time** = first contact − assigned, counted in **office hours on working days** (the company's calendar, as for attendance; office hours a setting, default 9:30–18:30).
- Shown on the lead ("contacted after 1 h 20 min") and per salesperson (part 5).

**Worked example (office 9:30–18:30, Sunday off):**
- Assigned Monday 17:30, first call Tuesday 10:15 → 1 h (Monday 17:30–18:30) + 45 min = **1 h 45 min**.
- Assigned Saturday 18:00, first note Monday 9:50 → 30 min (Saturday) + 20 min (Monday) = **50 min**.
- Assigned Tuesday 11:00, not contacted by Tuesday 15:00 with a 4-hour limit → **late**, the Sales Head is told.

### 4. Bells (slides 8, 21)
On working days, not on the person's leave day:
- **9:30, each salesperson:** follow-ups due today, overdue, open leads with no date, new leads not yet contacted.
- **9:30, the Sales Head:** overdue follow-ups per salesperson, leads unassigned for more than the limit, leads not contacted in time.
- **During the day:**
  - a lead not contacted within the **first-contact limit** (setting, default 4 office hours) → the Sales Head, once
  - an open lead with **no activity for N days** (setting, default 7) → its owner and the Sales Head, once
  - a Nurture lead's come-back date arrives → its owner

### 5. Reassigning (slide 8)
- Moving a lead from one person to another needs a **reason**. Who, when, from whom, to whom, why: kept on the lead.
- The first assignment of an unassigned lead needs no reason.
- **Team follow-ups** panel for the Sales Head: per salesperson, open leads, overdue, no date, not yet contacted, and this month's average response time.

### 6. Qualification on the lead (slides 5, 6)
Shown and editable on the lead, all optional (slide 29: keep the form short; fill these during the call):
- **Industry** (list in settings: Food, Masala, Chemical, Pharma, Agriculture, Other)
- **Capacity** + unit (kg/hr, ton/day), material to process, output / mesh
- **Machine material** (SS 304 / MS / Other), automation needed
- **Budget** (Decided, with range / Not decided), **purchase timeline** (0–30 / 31–90 / 90+ days)
- **Decision maker** (Owner / Purchase / Consultant), **project readiness** (Ready / In progress / Planning), **new plant or expansion**
- Installation city, state, PIN (already there)

**"Qualified"** (question 5, a setting): the Company Admin picks the stage that means qualified, default **Product Qualified**. Moving a lead to that stage or a later one needs **capacity and timeline** filled (slide 7: "requirement, capacity, timeline understood").

### 7. The old leads (question 3, waiting for the client)
A one-time step, built and tried on dev; on production **only with the client's yes**:
- status is one of the reject reasons → **Lost** + that reason
- status Won → **Won**
- anything else (New, Pending, Hot, Warm, Cold, Star Lead, Followup) → **Open**, the label kept
- Nothing is deleted; an undo puts every lead back.
- **If the client says no:** leads from the old import stay as they are, marked "from the old system", and are left out of the new bells and counts.

## Decisions (8 Dec, the user: "go with yours" = every recommendation)
| # | Question | Decided |
|---|---|---|
| A | Keep Hot / Warm / Cold / Star Lead as a label on open leads? | Yes |
| B | First-contact limit **4 office hours**; no activity for **7 days** = stale; office hours 9:30–18:30? | Yes, all three as settings |
| C | What counts as first contact: note, stage change, call, meeting, result change? | Yes, all five |
| D | Reopening a Lost lead: Sales Head only, with a reason? | Yes |
| E | Reassigning needs a reason (not the first assignment)? | Yes |
| F | Moving to "Qualified" or later needs capacity + timeline? | Yes |
| G | Nurture needs a come-back date, and is out of the overdue list until then? | Yes |

## Not in this slice
Reports by product / region / campaign and the dashboard (slice 2); campaigns and spend (slice 3).
