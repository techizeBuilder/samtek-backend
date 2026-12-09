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
2. **Won ≈ 29, Billed ≈ ₹13.8 lakh, Collected ≈ ₹3.7 lakh** (as on 9 Dec).
3. **Check one order by hand:** a won lead's Pakka bill in Accounts → Sales Invoices should be part of "Billed". **Its Kachha bill is not.**
4. **Breakdown → Salesperson:** each person's Billed adds up to the Total.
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
| | | | |
