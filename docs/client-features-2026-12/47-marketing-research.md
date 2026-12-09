# Feature 47: Marketing and Sales blueprint — research

*The client's deck "Samtek Marketing & Sales ERP Developer Blueprint" (Hindi, 31 slides, December 2026). Research only: what we already have, what is worth building, what to drop. Like KRA (feature 25), the deck is a starting point, not a spec to copy.*

## What the deck asks for, in one line
One connected chain: **Marketing → Lead → Follow-up → Quotation → Order → Invoice → Cash**, with the source, owner, date and a report at every step. Its own advice (slide 29): get Lead + Follow-up + Quotation + Order right **first**; that is the foundation.

## What the data says (the 13,417 leads brought from the old system, 5 Dec; production holds the same)
| Fact | Number |
|---|---|
| From IndiaMART | 12,520 (93%) |
| Website / YouTube / IVR / Reference / other | 480 / 263 / 112 / 23 / 19 |
| From Meta or Google ads | none recorded as such |
| Reached "Deal Won" | 59 |
| Closed as Junk / Not responding / Dropped / Duplicate | 4,141 / 3,475 / 2,207 / 1,303 |
| Have a next follow-up date | 4,482 (33%) |

**What this means:**
- The biggest money question today is **IndiaMART lead quality and follow-up**, not ad-campaign machinery.
- The **Status** field holds two different things: where a lead is (Pending, Hot, Warm, Cold) and why it was lost (Junk Enquiry, Not Responding …). The reports can't separate "lost" from "open" cleanly until that is split.

## What we already have
| Deck asks | In the ERP today |
|---|---|
| Content library: photos, videos, brochures, approval (slides 3, 26 phase 1) | **Have.** Marketing Library, categories, upload, Sales requests content and Marketing sends it, share log, audit log |
| Lead capture from many sources, unique Lead ID (4, 5) | **Have.** Website, IndiaMART (pull and push), Google Ads and Meta lead forms, IVR calls, manual. Lead code per company |
| Duplicate check (4, 24) | **Partly.** A mobile / email check on the form. Webhooks don't skip duplicates (by design, as the old PHP did) |
| Qualification fields: industry, capacity, budget, timeline (5, 6) | **Stored, not shown.** The server saves them from the website form; the Leads page never shows them. No decision-maker / readiness |
| Pipeline statuses (7) | **Have, mixed.** 12 stages (Call Not Picked → Deal Won), set by the Company Admin. Status mixes open state and lost reason |
| Lost reasons, mandatory (11) | **Have.** 16 reject reasons in settings |
| Assignment, follow-up date, notes, history (8, 9) | **Have.** Assigned to, observer, next follow-up date, notes, full history, meetings, call logs, click-to-call |
| Follow-up overdue alerts (8, 21) | **Missing.** Only "Today's follow-up" tabs. No bell, no escalation, no first-response time |
| Quotation with versions, Won, order, payment (10) | **Have.** Quotation history, Deal Won with checklist, payment check, send to Accounts, order, invoice, collection (books per company since 4 Dec) |
| Campaigns, ad sets, spend, CPL (12, 13) | **Missing.** The Meta / Google payload carries the campaign name, but it only goes into a note |
| Marketing expenses (14) | **Have,** but not tied to a campaign or product |
| Reports by source (17, 20) | **Partly.** Marketing → Reports shows leads and won value per source. Nothing per product, region, industry or campaign; nothing to collection |
| Management dashboard, KPIs (18, 19) | **Missing** for marketing / sales funnel |
| Roles and permissions (22) | **Have.** Marketing Head / Employee, Sales Head / Employee, Company Admin, ticks per page |
| Backup, audit, security (24) | **Have.** Platform Backup (feature 40), daily security checks (row 16 is Marketing, not yet done) |
| Team tasks, deliverables, deadlines (14, 16) | **Have, in another place:** KRA tasks (features 25, 46). Marketing people can get KRAs, routine duties ("daily spend report", needs review) and one-time tasks ("fix landing page") |

## Recommendation: build in four slices
Each slice: logic doc → plan → build → test, as usual.

### Slice 1: Lead discipline (Sales side; the deck's own "first")
- **Split Status into two:** the outcome (**Open / Won / Lost / Nurture**) and, when Lost, the **reason** (the existing list, required). The stage stays as today.
- **Every open lead needs a next follow-up date.** No closing without a reason.
- **Alerts:** a morning bell to each salesperson with today's and overdue follow-ups; the Sales Head sees overdue per person. No contact X days after assignment → the head is told.
- **First response time:** assigned at → first call / note / stage change. Shown per salesperson.
- **Transfer history:** who moved a lead, when, why.
- **Show the qualification fields** on the lead (industry, capacity + unit, budget range, timeline 0–30 / 31–90 / 90+, decision maker, readiness, PIN). "Qualified" = the stage Product Qualified or later (to agree).
- **The old 13,417 leads:** a one-time move of their status into outcome + reason, with an undo, dev first.

### Slice 2: Funnel report and management dashboard
- One report, filtered by date, source, product, region (state / city), industry, salesperson:
  **Leads → Qualified → Quotation → Won → Order value → Invoiced → Collected**.
- KPIs from the deck that need no ad spend: lead quality %, lead-to-order %, quotation-to-order %, response time, follow-ups overdue, lost reasons share.
- A management dashboard (today / this month).
- Logic doc with hand-worked numbers and the EN / Hinglish explanation, as for the scorecard.

### Slice 3: Campaigns and spend (light)
- A **campaign register**: platform (Meta, Google, YouTube, IndiaMART, TradeIndia, SEO, Event …), product, region, objective, month, budget. The name is built for you in the deck's format: `META_SPICE-PLANT_UP_LEAD_DEC-2026`.
- **Spend:** entered per campaign per month (or day), or a CSV from the ad account. **IndiaMART counts as a campaign** with its subscription cost, which is where most of the money and leads are.
- **A lead knows its campaign:** from the Meta / Google payload (already received), from UTM on the website form, or picked by hand.
- Adds the spend KPIs to slice 2: CPL, qualified CPL, cost per order, ROAS (revenue from won orders ÷ spend).
- Marketing expenses can be tied to a campaign.

### Slice 4: Marketing team control and alerts
- Agency / employee deliverables and SEO work through **KRA tasks**, not a new module.
- A budget change on a campaign needs approval (Marketing Head → Company Admin).
- Alerts: monthly spend over budget; a live campaign with no lead for N days; CPL jumps.

## Later, or dropped
| Deck item | Why |
|---|---|
| Live API sync of Meta / Google Ads spend, GA4, Search Console | Each needs the client's ad accounts, API approval and upkeep. CSV first (the deck itself allows it, slide 12). Later if spend grows |
| Landing page visitors, speed, form errors, A/B tests | Google Analytics already does this; copying it into the ERP adds little |
| SEO keyword ranking history | Same: Search Console's job. SEO **tasks** go through KRA |
| WhatsApp / email message logging | No official integration in place; a salesperson's note covers it |
| Call recording / duration | Only where the IVR gives it; no new call system |
| Gross margin per product | Needs product costing from Finance first |
| Agency login role | Only if an agency will really work inside the ERP |
| Developer handover, ER diagram, UAT sign-off, backup / timezone rules (slides 24–28) | Process items, not features. Already our way of working (docs, tests, backup, IST) |

## Questions, where each comes from, and what is already settled (8 Dec)
| # | Question | From the deck | Settled? |
|---|---|---|---|
| 1 | How much is spent per month (Meta, Google, IndiaMART, agency)? | Slides 12, 18, 19: daily spend, CPL, cost per order, ROAS all divide by spend | **Settled (the user):** the Company Admin or Marketing Head enters spend by hand. The amounts are only needed to fill it in |
| 2 | Does an agency need its own login? | Slide 14 (agency reports, access, ownership of data) and slide 22 ("Agency User: only assigned campaigns") | **Ask the client** |
| 3 | May the old leads' status be split into outcome + lost reason (with an undo)? | Slide 7 (one status list for everyone), slide 11 (lost reason required), slide 20 (lost reason report). Ours mixes them | **Ask the client** (it changes their live data) |
| 4 | Who edits the website / landing page form to send campaign and UTM? | Slide 4 (save source / campaign / landing page), slide 12 (UTM on every link), slide 15 (form captures UTM, campaign ID, page URL) | **Ask the client** |
| 5 | Which stage counts as "Qualified"? | Slide 6 (qualification checks), slide 7 ("Qualified = requirement, capacity, timeline understood"), slide 19 (Qualified CPL, Lead Quality %) | **Not blocking:** a Company Admin setting, default "Product Qualified" (slide 7's meaning) |
| 6 | Order of slices | Slide 26 (phases), slide 29 ("lead + follow-up first") | **Ours to decide:** the deck's own order = 1 → 2 → 3 → 4 |
| 7 | Security row 16 first? | Not the client's; our daily checks | **Decided (the user, 8 Dec):** after the Marketing work is complete |

### What can be built before the answers
- **Slice 1** whole, except running the conversion on production's old leads (question 3): it is built and tried on dev, and run on production only with the client's yes.
- **Slice 2** whole ("Qualified" is a setting).
- **Slice 3** whole, with spend entered by the Company Admin / Marketing Head. Campaigns come from the Meta / Google lead forms (already received) and by hand; from the website only once question 4 is answered.
- **Slice 4** except an agency login (question 2).
