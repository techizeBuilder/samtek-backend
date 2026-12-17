# Feature 47, slice 2: Sales Funnel: browser test roadmap

*What was built: [47-marketing-slice2-changes.md](47-marketing-slice2-changes.md). Server suites already pass (`f47-funnel` 67, `f47-funneldash` 24). These steps are for you in the browser. Restart the dev server first if it was running before 9 Dec (the one-time grant and the new indexes run on start).*

**Two companies:**
- **test-1:** volume and speed (13,417 old leads)
- **Nexora:** the money steps (its leads have orders, Pakka bills and payments; test-1's orders point to deleted leads)

## Part 1: who sees it
1. **Log in as test-1's Company Admin.** The menu has **Sales Funnel** under Dashboard. It opens on the **Funnel report** tab, "This month".
2. **As a Sales Head:** Sales menu → **Sales Funnel**. As a **Marketing Head:** Marketing menu → **Sales Funnel**.
3. **As a Sales Employee and a Marketing Employee:** no Sales Funnel in the menu. Typing `/sales/funnel` shows the page with an "Access denied" error in place of the figures.
4. **Company Admin → Roles & Permissions →** a Sales Head: the Sales module has **"Sales Funnel (report + dashboard)"** with View on. Untick it, log in as that head: the menu item is gone. Tick it back.
5. **Marketing → Reports** (Marketing Head): no "Sales Report" tab; the line at the top links to the Sales Funnel.

## Part 2: the report on test-1 (volume)
1. **Period "This financial year":** the page answers in about 2 seconds. Funnel about 9,185 → 3,812 → 2,686 → 897 → 3 (as on 9 Dec; it grows with new leads).
2. **Won is small on purpose:** the old system rarely set "Won", and its "Deal Won" stage doesn't count (only 1 of 59 such leads was really won). Hover the ⓘ on **Won** to read why.
3. **Breakdown → Product:** about 10 rows (Flour mill / Atta at the top, then Masala / Spice …, "Other" about 7%).
4. **Breakdown → Region:** clean state names (no "Delhi (NCT)" row; it's in Delhi). **Click Uttar Pradesh:** its cities open (Lucknow at the top).
5. **Breakdown → Capacity:** "Not given" is the largest row; the others come from the product names ("100 Kg/hr …").
6. **Download CSV** on any tab: the file opens in Excel with a Total row.
7. **Filters:**
   - Source "IndiaMart": the funnel shrinks to IndiaMART's leads
   - Product, State, Salesperson: each narrows it
   - **"Leave out old-system leads":** almost everything goes (all test-1 leads came from the old system)
   - **Clear** resets them
8. **Duplicate leads** (bottom): about 15% repeats, with the IndiaMART row first and a list of the most repeated numbers.
9. **From – to:** pick 1 Nov to 30 Nov: it works. Pick a range over 12 months: an error, not a blank page.
10. **Every ⓘ:** opens, English / Hinglish switch, remembered when you come back.

## Part 3: the money steps on Nexora
1. **Log in as Nexora's Company Admin**, Sales Funnel, **This financial year.**
2. **Leads 43 → Contacted 37 → Qualified 37 → Quotation 37 → Won 29 (lost 0, open 14); Billed ₹13,80,600 on 5 bills, Collected ₹4,20,000, Still to collect ₹13,10,600** (worked out from the dev DB on 10 Dec). The logic doc's "₹3.7 lakh" only counted payments on leads with an order; the report counts verified payments on all won leads, and one won lead with no order has ₹50,000 paid.
3. **Check one order by hand:** a won lead's Pakka bill in Accounts → Sales Invoices should be part of "Billed". **Its Kachha bill is not.**
4. **Breakdown → Salesperson:** each person's Billed adds up to the Total. Expected: Deepankar Sales won 23, billed ₹13,80,600, collected ₹3,00,000; Sales Employee won 4, collected ₹60,000; Sales won 1, collected ₹50,000; Manager won 1, collected ₹10,000; Not assigned 0.
5. **Double-click anything:** nothing flips. There is no cash on this page.

## Part 4: the dashboard
1. **Dashboard tab** (test-1 Sales Head): Today's tiles, This month, Team, Lost this month, the 6-month chart.
2. **"Overdue follow-ups":** click it (Sales Head): Leads opens on **Pending Follow-up** with the same count. "Follow-ups today" opens **Today's Follow-up**.
3. **As the Company Admin:** the same tiles are plain (no link: the Company Admin doesn't open Leads).
4. **"Billed (Pakka)" this month = the Company Admin dashboard's "Billed"** for this month.
5. **Make something happen and Refresh:**
   - add a lead: "New leads" +1
   - assign it to a salesperson: "Waiting for first contact" +1
   - add a note as that salesperson: −1
6. **Team table:** the person with the most overdue first; "Not assigned" last.

## Part 5: the settings
1. **Company Admin → Lead & Quotation Settings → the rules card → "Sales Funnel report":**
   - "Contacted" from stage = "Found by name (now: Contacted)"
   - "Quotation" from stage = "Found by name (now: Quatation Sent)"
2. **Product groups:** 9 rows. Add a group "Blender" with the word "blender", move it to the top, Save. Report → Product: a **Blender** row appears (the ribbon blenders that were "Other").
3. **Back to the built-in groups → Save:** the 9 groups are back.
4. **Pick "Quotation" from stage = "Visit Scheduled", Save:** the Quotation step gets smaller. Set it back to "Found by name".
5. **As the Sales Head,** the card is not shown (only the Company Admin edits it).

## Log
| Date | Part | Result | Notes |
|---|---|---|---|
| 9 Dec | 1, steps 1–5 | Passed | Company Admin and Sales Head see Sales Funnel; Sales Employee doesn't; the tick on Roles & Permissions works; Marketing → Reports has no Sales Report tab and links to the Sales Funnel |
| 9 Dec | 2, steps 1–2 | Passed, 2 fixes | FY 9,185 → 3,812 → 2,686 → 897 → 3 (lost 8,510, open 672) = the figures read from test-1; sources, lost reasons and duplicates (1,219 + 172 = 1,391, 15.1%) add up; the Won ⓘ. **Fixed:** percentages under 1% showed "0%" (lead → order 3 of 9,185): now two decimals (0.03%), server `pct` and the funnel bars; the Lost column read "7998 · Junk Enquiry": now "7,998 lost · top: Junk Enquiry (…)". Suites f47-funnel 72, f47-funneldash 24, f47-campaigns 62, f47-control 48 |
| 9 Dec | 2, steps 3–5 | Passed | This month (141 → 71 → 53 → 17 → 0, lost 58): Product (10 rows), Region (16, clean names, Not given without cities) and Capacity (6 ranges) each add up to the totals in every column; the new Lost wording shows |
| 9 Dec | 2, steps 6–7 | Passed | CSV (this FY, by product): 10 rows + Total, columns add up to 9,185, 0.03 / 0.04 / 0.09%. Filters: November IndiaMart 921 → 418 → 258 → 88 → 0 (212 open + 709 lost); + leave out old-system leads: none; 1 Nov → 9 Dec 1,042. Tidied: the "Of these, 0 open …" line is hidden when there are no leads |
| 9 Dec | 2, steps 8–9 | Passed | A range over 12 months shows the error; the ⓘ language stays after a reload. **Next: Part 3 (money steps on Nexora), Part 4 (dashboard)** |
| 10 Dec | 3, steps 1–2 | Passed | Nexora (Company Admin), this FY: 43 → 37 → 37 → 37 → 29 (lost 0, open 14), Billed ₹13,80,600 on 5 orders, Collected ₹4,20,000, Still to collect ₹13,10,600 = the figures read from the dev DB; Source breakdown adds up (Direct Visit ₹10,03,000 / ₹3,00,000, IndiaMART ₹3,77,600 / ₹70,000, Website – / ₹50,000). Checked: "Days to win 0" is right for this test data (18 of 28 orders were made the same day as their lead; median 0); Website ₹50,000 collected with no bill = a verified advance on a won lead that has no Pakka bill. Step 3 pair: LD-0030, Pakka INV-2026-325 ₹35,400 (counted), Kachha INV-2026-325 ₹55,400 (not) |
| 10 Dec | 3, step 3 | Passed | The user found both LD-0030 bills (INV-2026-325, Pakka ₹35,400 + Kachha ₹55,400) in Accounts → Sales Invoices. Checked in the dev DB with the report's own filter (`PAKKA_REAL`: Pakka, not a placeholder): the 5 counted bills are LD-0007 ₹3,77,600, LD-0012 ₹3,77,600, LD-0017 ₹1,06,200, LD-0030 Pakka ₹35,400, LD-0033 ₹4,83,800 = ₹13,80,600 = the report's Billed; LD-0030's Kachha and all 23 TEMP-ORD placeholders are left out |
| 10 Dec | 3, step 4 | Passed | Breakdown → Salesperson (Nexora, this FY): Deepankar Sales 28/27/27/27/23, ₹13,80,600 / ₹3,00,000; Sales Employee 6/4/4/4/4, – / ₹60,000; Not assigned 4/1/1/1/0; Sales 4/4/4/4/1, – / ₹50,000; Manager 1/1/1/1/1, – / ₹10,000. Every column adds up to the Total (43, 37, 37, 37, 29, ₹13,80,600, ₹4,20,000) and matches the dev-DB figures |
| 10 Dec | 3, step 5 | Passed | Double-clicking the money cards, the funnel and the Breakdown table changes nothing (no cash on this page). **Part 3 complete. Next: Part 4 (the Dashboard tab, test-1 Sales Head)** |
