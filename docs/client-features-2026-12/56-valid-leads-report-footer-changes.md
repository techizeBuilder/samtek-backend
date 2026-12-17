# Feature 56: valid leads, the attribution note, the report footer (changes)
14 Dec 2026. Logic note and decisions A–F: [56-valid-leads-report-footer-logic.md](56-valid-leads-report-footer-logic.md). Plan: [56-valid-leads-report-footer-plan.md](56-valid-leads-report-footer-plan.md).

## What it does
- **Lead quality = qualified valid leads ÷ valid leads.** Leads now lost as Junk Enquiry, Duplicate Leads or Invalid Contact Number leave both numbers, also those that had reached Qualified.
  - **Where:** the Lead quality tile (with "315 of 723 valid leads (305 junk / duplicate / wrong number left out)"), the Dashboard tab's "Qualified" %, and a new "Lead quality" column in the Breakdown and its CSV.
  - **Past months change too,** because the figure is always worked out fresh. A junk lead that is reopened counts again.
  - **A source with only junk** shows "–".
- **Attribution in the ⓘ** of the Breakdown and the Campaigns table: "A lead's order and money count for the source and campaign the lead came with." Nothing changed in how it counts.
- **The report footer,** under the Funnel report and the Campaigns page, and as the last line of their CSV files (after an empty line): when the figures were loaded, the dates, the filters by name, the source of data. Not on the Dashboard tab.
- **Feature 55's "Lead quality" table is now called "Leads by label",** so the name means one thing on the page.

## What stays on all leads
Leads, qualified, contact rate, lead → order, cost per lead, qualified CPL, Hot %, and the month's "Qualified" target.

## Files
| What | Where |
|---|---|
| `NOT_VALID_REASONS`; `validLeads`, `validQualified`, `leadQuality` per row and in total | `services/salesFunnel/funnel.js` |
| **Client:** the footer (new) | `components/dashboard/ReportFooter.jsx` |
| **Client:** tile, column, texts, footer, CSV | `pages/sales/SalesFunnel.jsx` |
| **Client:** the Qualified ⓘ | `components/salesFunnel/FunnelDashboard.jsx` |
| **Client:** the ⓘ, footer, CSV | `pages/marketing/Campaigns.jsx` |

No database change, no script, no new setting: nothing extra to do at the deploy.

## Tests
- **f56-valid-leads: 13 passed** (hand-worked: IndiaMART 3 of 7, Website 2 of 4, only junk → no %, all 5 of 11; every breakdown adds up; the other figures unchanged; a reopened junk lead).
- **Regression:** f47-funnel 72, f47-funneldash 24, f47-campaigns 62, f54-nurture-groups 17, f55-first-label 36: all passed.
  - **f47-funnel and f47-funneldash were updated** for the new rule: 70% → 77.8% (7 of 9) and 42.9% → 50% (3 of 6). Each has one junk lead.
- **Real leads, test-1:** the same figures as the logic note. November 43.6% (IndiaMART 37.6%, Website 94.7%, YouTube 88.4%), October 44.2%.
- Client files compile (esbuild). Not browser-tested yet.
