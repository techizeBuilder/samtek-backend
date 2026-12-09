# Feature 47, slice 3: Campaigns and spend: browser test roadmap

*What was built: [47-marketing-slice3-changes.md](47-marketing-slice3-changes.md). The suite `f47-campaigns` already passes. Restart the dev server first (the one-time grant and the new indexes run on start). Company: **test-1** (13,417 IndiaMART-heavy leads).*

## Part 1: who sees it
1. **Marketing Head:** Marketing menu → **Campaigns**. **Company Admin:** their menu → **Campaigns**.
2. **Sales Head / Sales Employee / Marketing Employee:** no Campaigns item; typing `/marketing/campaigns` shows "Access denied" in place of the figures.
3. **Roles & Permissions → a Marketing Head:** the Marketing module has **"Campaigns (register, spend, results)"** with every action on.

## Part 2: the IndiaMART campaign (the most useful figure)
1. **New campaign:**
   - platform **IndiaMART**, product **All products**, region **All India**, objective **Leads**
   - starts **2026-04-01**, no end
   - source **IndiaMart** (as test-1's leads spell it)
   - Save: the name is `INDIAMART_ALL-PRODUCTS_ALL-INDIA_LEADS_APR-2026`, status Live.
2. **Add spend → "Spread over months":** ₹1,20,000, category *Marketing Platform Cost*, April 2026 → March 2027. The toast says 12 expenses, ₹1,20,000. **Spend list:** 12 × ₹10,000.
3. **Link past leads:** the toast says about 9,000 linked (this year's IndiaMART leads).
4. **Period "This financial year":**
   - Spend ₹90,000 (April–December), its leads, Won and the cost per lead / cost per order
   - **ROAS** is low or "0×", as test-1's orders point to deleted leads
5. **Marketing → Marketing Expenses:** the 12 entries show with the campaign's name; their **Notes** say "spread 2026-04 – 2027-03".

## Part 3: a Meta campaign with a form id
1. **New campaign:**
   - **Meta**, product **Masala / Spice**, region **Uttar Pradesh**
   - starts today, monthly budget ₹20,000
   - source **Facebook Ads**, ad ids **1234**
   - Name `META_MASALA-SPICE_UP_LEADS_DEC-2026`.
2. **Add spend:** ₹15,000 today (Ads Cost). Budget used = 75% this month.
3. **Leads → add a lead** with source "Reference". On its card: "Campaign: none".
   - **As the Sales Head,** click **change**, pick the Meta campaign: "(by hand)".
   - **As a Sales Employee,** there is no "change".
4. **Campaigns:** the Meta row now has 1 lead and CPL ₹15,000.

## Part 4: the Sales Funnel
1. **Sales Funnel → Breakdown → Campaign / Platform:**
   - rows with Spend, CPL, Cost / order, ROAS
   - "No campaign" for the rest
2. **The spend tiles** appear above the breakdown.
3. **Filter Campaign = the IndiaMART one:** the spend tiles show only its spend.
4. **Filter Source = IndiaMart instead:** the spend tiles go and an amber note explains why.

## Part 5: expenses and deleting
1. **Marketing Expenses → Add:** pick the Meta campaign in the new **Campaign** field. Campaigns: its spend goes up.
2. **Delete the IndiaMART campaign:** refused ("has spend: give it an end date").
   - **A new campaign with no spend** deletes, and its leads lose the link.
3. **Edit the IndiaMART campaign's end date** to 2026-10-31, then Link past leads: November / December IndiaMART leads leave it.

## Log
| Date | Part | Result | Notes |
|---|---|---|---|
| | | | |
