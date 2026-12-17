# Feature 56: valid leads + report footer, browser test steps (dev test-1)
Start the backend and frontend, reload the app, sign in as the Company Admin (rahulpramanik007007@gmail.com).

| # | Do | You should see |
|---|---|---|
| 1 | Sales Funnel, From – to 1–30 Nov 2026 | Lead quality tile: **43.6%**, "315 of 723 valid leads (305 junk / duplicate / wrong number left out)" |
| 2 | Its ⓘ, then Hinglish | The new rule in both languages |
| 3 | Breakdown → Source | A "Lead quality" column: IndiaMART 37.6%, Website 94.7%, YouTube 88.4%, Total 43.6%; hover: "240 of 639 valid leads" |
| 4 | The table below it | Now called "Leads by label" |
| 5 | The Breakdown's ⓘ | Ends with "A lead's order and money count for the source and campaign the lead came with." |
| 6 | The bottom of the page | "Generated … IST · Period: 1 Nov 2026 – 30 Nov 2026 · Filters: none · Source of data: ERP leads" |
| 7 | Pick a Source, a Salesperson and "Leave out old-system leads" | The footer names all three |
| 8 | Download CSV (Breakdown) | "Valid leads" and "Lead quality %" columns; the footer as the last line, after an empty one |
| 9 | Dashboard tab | "Qualified" % by the new rule; its ⓘ says so |
| 10 | Marketing → Campaigns | The footer at the bottom; pick an Owner: it is named; the CSV ends with the line |

Steps 1 and 3 assume no November lead was changed since 14 Dec.

## Log
- **15 Dec, by script on the user's word** (`_f56_steps.mjs` in the kit), through the running server on test-1, read-only. **All passed.** Steps 2, 4, 5, 8 and the footer's wording (ⓘ texts, table name, CSV) are made in the page: browser test later.
  - **1:** 1–30 Nov: 43.6%, 315 of 723 valid leads, 305 left out.
  - **3:** IndiaMart 37.6% (240 / 639), Website 94.7% (36 / 38), YouTube 88.4% (38 / 43); every breakdown (source, product, capacity, region, industry, salesperson, campaign, platform, IndiaMART type) adds up to the total.
  - **6:** the server sends the generated time and the period (1–30 Nov).
  - **7:** Source + Salesperson + Leave out old-system leads together: answered (0 leads for that mix).
  - **9:** the Dashboard's "Qualified" this month 38.3% = the report's lead quality; last month's 38.3% too, checked by hand: 1–15 Nov 131 / 342 and 1–15 Dec 54 / 141 are both 38.3% (a coincidence).
  - **10:** the Campaigns page stamps its footer with the time it fetched the data (in the page), so the server sends no time; its period comes from the server.
