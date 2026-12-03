# Feature 42: The Company Admin's dashboard + the money rule (browser test)

*On dev, test-1. What changed: [42-company-admin-dashboard-changes.md](42-company-admin-dashboard-changes.md). Read-only: nothing to clean up, unless step 2's waiting item is created for the test.*

## 1. Accounts and MIS (the money rule)
1. **As test-1's Accounts Head:** open **Accounts → Dashboard**.
   - **Total Revenue:** about **₹35.0 L** this year (it showed about ₹73 L before).
   - **Net Profit** equals **Financial Summary → This Year**'s Net Profit.
2. **Financial Summary:** unchanged. The double-click on the profit still flips to Kaccha.
3. **Accounts Dashboard → Pending Transactions:** amounts are the billed amounts (an order not billed yet shows "—"), not the full deal values.
4. **As an MIS Admin** (if test-1 has one): **MIS → Finance Report** has no "Invoice Type (Pakka / Kachha)" box, and its totals are the Pakka ones.

## 2. The Company Admin's dashboard
1. **Log in as test-1's Company Admin.** The dashboard opens with:
   - "Welcome, name", the company and unit, Refresh, "updated just now", the shortcuts row
   - **no** "Manage" tiles, **no** Account Details
2. **Waiting for you:**
   - on test-1 today: **"1 thing is waiting for you"**, Vendor requests 1, the other cards grey
   - **click Vendor requests:** Purchase Approvals opens on New Vendors
   - *Optional:* have HR change someone to a Head role; Refresh: Head roles 1. Click it: Roles & Permissions opens with "Waiting for my approval" ticked.
3. **ⓘ on a card:** the explanation; switch English ↔ Hinglish; open another ⓘ: it remembers the choice.
4. **Today:** People (present / total, on leave, not in yet), Deliveries due, Money in today, In production.
5. **This month:**
   - the tiles with ▲ / ▼ (or "— vs before")
   - **switch the period to This year:** Billed about **₹35.0 L**, Orders, Leads, Received, Attendance rate fill in
   - **Customers owe and Late orders** say "today"
6. **We owe vendors:** the Purchase dashboard's figure (overdue in red); clicking it opens Purchase Approvals.
7. **The chart:**
   - Billed by month, 6 months
   - **hover a column:** the month and the amount
8. **Needs attention:** Late orders (probably none on test-1), Low stock (13 on test-1, the 5 furthest below), Vendor payments.

## 3. The hidden double-click
1. **This year, double-click "Billed":**
   - it becomes **"Billed + cash"** (about **₹39.4 L** on test-1)
   - the chart flips too
   - **"Cash still to collect"** appears (about ₹3.63 L, 10 orders)
2. **Double-click again:** back to Billed; the cash tile goes.
3. **Double-click the chart:** the same flip.
4. **Change the period while flipped:** it goes back to Billed (the cash is fetched again only on a new double-click).
5. **Nothing on the page** (labels, ⓘ texts) hints at the double-click before it's used.

## 4. Nobody else
1. **As HR or Accounts:** `/hrms/CompanyAdmin/dashboard` isn't theirs. The server refuses `/api/company-dashboard` and `/cash` (the suites check 403).

## Result
*(to fill in after the test)*
