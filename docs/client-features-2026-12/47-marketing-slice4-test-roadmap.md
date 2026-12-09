# Feature 47, slice 4: bells, budget approval, targets: browser test roadmap

*What was built: [47-marketing-slice4-changes.md](47-marketing-slice4-changes.md). The suite `f47-control` already passes (the morning bells are tested there with fixed dates, as a browser can't wait 7 days). Company: **test-1**.*

## Part 1: budget approval
1. **As the Marketing Head:** Campaigns → New campaign with a monthly budget of ₹20,000. The row shows budget "–" and **"₹20,000 waiting"**.
2. **As the Company Admin:**
   - the bell says "Campaign budget waiting for you"
   - the dashboard's "Waiting for you" has **Campaign budgets 1**; click it and the Campaigns page opens
   - **Approve:** budget ₹20,000
3. **As the Marketing Head:** the bell says "approved". Edit the campaign and set ₹30,000: "₹30,000 waiting"; the budget still shows ₹20,000. **Withdraw** it.
4. **Set ₹50,000 again;** as the Company Admin, **Reject** with a reason. The Marketing Head's bell shows the reason. The edit dialog shows the **Budget history**.
5. **As the Company Admin,** change the budget directly: it applies at once.

## Part 2: the budget bell
1. **On that campaign (budget ₹20,000),** Add spend ₹15,000 today: no bell.
2. **Add ₹5,000:** the Marketing Head and the Company Admin each get "Campaign budget used up … 100%".
3. **Add ₹1,000:** no second bell this month.
4. **Marketing Expenses → Add,** with a campaign whose budget this reaches: the bell rings too.

## Part 3: targets
1. **As the Company Admin:** Sales Funnel → Dashboard → **Targets**. Set this month's new leads, qualified, orders, billed and collected; Save.
2. **The "This month" tiles** show "x% of … · ahead / behind".
3. **As the Sales Head:** Targets shows the company figures greyed. Set two salespeople's orders and billed; Save.
   - The Team table shows "orders / target" and "billed / target" (green when reached).
4. **Next month** (or on the 1st): **Copy last month's targets.**

## Part 4: the settings
**Company Admin → Lead & Quotation Settings → "Campaign bells":** set the no-lead days to 3; save. (The next working morning, a campaign with no lead for 3 days rings.)

## Log
| Date | Part | Result | Notes |
|---|---|---|---|
| | | | |
