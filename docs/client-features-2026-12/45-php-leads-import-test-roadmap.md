# Feature 45: The old PHP leads: browser test (dev, test-1)

*test-1 now holds the client's 13,417 old leads (its own 177 test leads were removed, backup kept). Log in as test-1's Sales Head or Cruncher.*

## Steps
1. [ ] **Sales → Leads, "All Active Leads":** about **722** leads; none shows a disqualify reason as its status. Newest first (5 Dec 2026).
2. [x] **"Disqualified" tab:** about **12,695**; statuses are the old regret reasons (Junk Enquiry, Client Is Not Responding …).
3. [ ] **"Unassigned Leads":** the same ~722 (everything is unassigned; disqualified ones not here).
4. [ ] **Follow-up tabs:** Today's / Pending / Upcoming show only open leads with those dates.
5. [x] **Open an old lead** (e.g. LD-12975, old #13069, Hot / Product Qualified):
   - the card: product, requirement ("View full"), contact, city, source
   - **Lead History:** the first line "Imported from the old system · Old lead #13069 · source Website · assigned to Amit Yadav · …", then the old stage / status / follow-up changes with "by <name>" and their old dates
   - its **notes** (the old comments) with "(old system)" names and dates
6. [x] **Search:** by a mobile number (finds a disqualified lead too), by an **old lead number** (e.g. 13069), by a company name.
7. [x] **Sales Dashboard → Leads Overview:** "Active Leads" ≈ 722 and opens All Active; Disqualified ≈ 12,695; Won 5.
8. [x] **Speed:** the Leads page and its tabs open without a long wait (13,417 leads).
9. [x] **Everyday actions on an old open lead:** assign it, change status / stage, add a note, set a follow-up: all save as usual.

## After your check
Production runs with the same script (`45-php-leads-import-changes.md`, "Production"): a dry run first, then the real run; deploy the server and client first.

## Log
| Step | Result | Notes |
|---|---|---|
| 7 | **Passed** (5 Dec, localhost) | Active Leads 722, Won 5, Disqualified 12,695, Today's Follow-up 87. First looked at on samtek.techizebuilder.com, which runs the older code on the same dev database (showed Total 13,417 / 99): today's changes need deploying there |
| 1, 5 (seen) | Looks right | All Active opens on LD-13417 (Pending / Sent Marketing Data, Website, unassigned, 5 Dec 11:59:10). Seen: "Location: , , India" when an old lead has no city / state |
| 8 | **Passed** (5 Dec, me, local server) | Every tab 0.6–1.3 s with 13,417 leads (Won, 5 leads, 0.56 s: mostly the trip to the dev database); page 300 of Disqualified 1.3 s; search by mobile / old number / word 0.9–1.2 s; dashboard cards 0.4 s |
| 9 | **Passed** (5 Dec, me, real route) | LD-13415 (old #13509): status / stage / follow-up / assign saved (200), old number + import mark + notes + history kept, opens; then put back exactly as it was |
| — | Fixed 5 Dec | "Location: , , India" → only the parts given ("Location: India"), "N/A" when none |
| 2, 5, 6 | **Passed** (5 Dec, you, localhost) | Tab counts shown (Disqualified 12,695 …); LD-12975 found by searching its number; LD-13413 history: "Imported from the old system" + old lines with "Updated By: Divya Maurya (old system)", no IP; notes "Divya Maurya (old system) wrote … 5-Dec-2026 11:33 AM" |
