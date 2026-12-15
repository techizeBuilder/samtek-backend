# Feature 56: valid leads, the attribution note, the report footer (plan)

## Context
- **Where it comes from:** the client's deck, slides 15 (KPIs) and 19 (reports). Batch B, third piece.
- **The problems today:**
  - "Lead quality" is qualified ÷ all leads, so junk, duplicates and wrong numbers pull it down (34.0% for November on test-1; 43.6% on valid leads).
  - The Breakdown has no quality % per source / campaign.
  - Nothing says which source gets the credit for an order, or when and for what a downloaded file was made.
- **Logic note:** `server/docs/client-features-2026-12/56-valid-leads-report-footer-logic.md`. **Decided 14 Dec: A–F as recommended.**
- **Nothing else changes:** no database change, no script, no new setting, no new permission. Auto-assign and its known bug are not touched.

## Files that will change (5, and 1 new)
| File | Change |
|---|---|
| `server/services/salesFunnel/funnel.js` | The new figure |
| `client/src/components/dashboard/ReportFooter.jsx` (new) | The footer text, shared by the two pages |
| `client/src/pages/sales/SalesFunnel.jsx` | Tile, column, texts, footer, CSV |
| `client/src/components/salesFunnel/FunnelDashboard.jsx` | One ⓘ text |
| `client/src/pages/marketing/Campaigns.jsx` | One ⓘ text, footer, CSV |
| `server/docs/…` | Docs |

## Backend: `services/salesFunnel/funnel.js`
- **`NOT_VALID_REASONS`** = Junk Enquiry, Duplicate Leads, Invalid Contact Number (fixed, decision A).
- **`flagStages`:** add `notValid` = lost now, for one of the three. It works like feature 55's `notQual`, next to it.
- **`SUMS`:** two more counts: not valid, and not valid but qualified. They go through the same per-row adding-up that feature 55's counts use, so Platform rows work too.
- **Each breakdown row and the total get:**
  - `validLeads` = leads − not valid
  - `validQualified` = qualified − (not valid and qualified) (decision B)
  - `leadQuality` = `validQualified` ÷ `validLeads` (the existing `pct`; null with no valid lead)
- **`kpis.leadQuality`** uses the new rule. `services/salesFunnel/dashboard.js` already reads it, so the Dashboard tab follows with no change there.
- **Unchanged (decision D):** leads, qualified, contact rate, lead → order, CPL, qualified CPL, Hot %, and the month's "Qualified" target, which is a count of leads.
- **Speed:** the same single query, two more counts.

## Frontend
- **Lead quality tile:** the new %, and under it "315 of 723 valid leads (305 junk / duplicate / wrong number left out)".
- **Breakdown table:** a "Lead quality" column after Qualified, with the count on hover and in the Total row. The CSV gets "Valid leads" and "Lead quality %".
- **Rename feature 55's table** from "Lead quality" to **"Leads by label"**. Otherwise two different things on one page would have the same name.
- **ⓘ texts, English / Hinglish:**
  - Lead quality and the Dashboard tab's Qualified: the new rule
  - the Breakdown, and the Campaigns table: "A lead's order and money count for the source and campaign the lead came with."
- **`ReportFooter.jsx`:** one function that builds the line, and the small grey text that shows it.
  - *Generated 14 Dec 2026, 12:30 pm IST · Period: 1–30 Nov 2026 · Filters: Source IndiaMART · Source of data: ERP leads*
  - **Generated:** when the figures on screen were loaded.
  - **Period:** the real dates the server used (it already sends them).
  - **Filters:** by name, not id (salesperson, campaign), or "none". On Campaigns: the Owner filter.
- **Where:** the Funnel report tab, the Campaigns page, and the last line of both CSV files, after an empty line. Not on the Dashboard tab, which is always "now".

## Verification
- **New suite `f56-valid-leads`** (test kit, a made-up company, removed after), worked out by hand:
  - **IndiaMART, 10 leads:** 3 junk / duplicate / wrong number, 1 of them qualified; of the other 7, 3 qualified → 3 of 7 = 42.9% (old rule: 40%)
  - **Website, 4 leads:** 1 Irrelevant Product Enquiry stays in; 2 qualified → 2 of 4 = 50%
  - **A source with only junk:** no valid lead → "–", never an error
  - **All: 5 of 11 = 45.5%**, and the rows add up to the total in every breakdown
  - a junk lead that is reopened counts again; a won lead is always valid
  - CPL, contact rate, lead → order and Hot % stay the same as before
- **Suites whose expected figures change by this rule:** `f47-funnel` (70% → 7 of 9 = 77.8%) and `f47-funneldash` (42.9% → 3 of 6 = 50%). Each has one junk lead.
- **Regression:** `f47-funnel`, `f47-funneldash`, `f47-campaigns`, `f54-nurture-groups`, `f55-first-label`. The lead-saving suites are skipped, because no lead code changes.
- **Real data, read-only:** November on test-1 must give the logic note's table (IndiaMART 37.6%, Website 94.7%, all 43.6%).
- **Checks:** syntax check of `funnel.js`, esbuild for the client files.
- **Browser test steps** for you: the tile, the column, the ⓘ texts, the footer with and without filters, both CSV files.

## Docs
- `56-valid-leads-report-footer-{plan,changes,test-roadmap}.md`, the README row, the table's new name in feature 55's docs, the daily report, memory.
