# Fix: the Leads list's filters (16 Dec 2026)
- **What was seen (the client):** they made a "YouTube" source, the same as their old leads', but filtering by it found nothing.
- **The user asked:** check every filter on `/sales/leads`.

## The check
Every filter was run against made-up leads (dev) and production's data was read (read only):
- **These work:** state, city, customer type, lead status, owner, "Unassigned".
- **These were broken:** source, the two date filters, search (3 problems, below).
- **Safe:** a salesperson filtering by someone else still sees only their own leads.

| Filter | What was wrong |
|---|---|
| **Source** | Matched exactly, capitals included. Production's source list says **"Youtube"** / **"IndiaMART"**; its leads say **"YouTube"** (260) / **"IndiaMart"** (12,759). The dropdown offered only the list, so leads from IVR (112), Instagram, WhatsApp or Google Ads couldn't be filtered at all. The Sales Funnel and campaigns already ignored case |
| **Enquiry date / follow-up date** | A picked day was read as 05:30 India time. One day (from = to) found **nothing**; a range dropped most of its last day |
| **Search** | Typed text was used as a pattern. **"+91…" or a bracket gave "Server error"** (500) |

## Fix
- **Source:**
  - matched with case and spaces ignored, as the Sales Funnel and campaigns do (`sourceKey`);
  - **the dropdown offers** the company's source list **plus every source written on its leads**, merged ignoring case (the list's spelling kept);
  - the server lists them (`GET /api/leads/sources-in-use`; a new index `companyId + source` keeps it fast);
  - **no lead data was changed.**
- **Dates:** whole days in India time: from 00:00, to 23:59:59. Both the enquiry and the follow-up date.
- **Search:** typed text is plain text. A mobile typed with +91 / spaces also finds the 10-digit number. State and city are escaped the same way.

## Files
| Where | What |
|---|---|
| `server/controllers/leadController.js` | getLeads' filters; getLeadSourcesInUse |
| `server/routes/leadRoutes.js` | the new route |
| `server/models/Lead.js` | the index |
| `client/src/api/leadService.js`, `client/src/pages/sales/Leads.jsx` | the Source choices |

## Tests
- **leadfilters: 18 passed** (it failed 7 before the fix):
  - "Youtube" finds "YouTube"; "IndiaMART" finds "IndiaMart"; "IVR" finds "  ivr ";
  - 10 Dec finds 03:00 / 15:40 / 23:30, not 11 Dec 00:10;
  - the follow-up date;
  - "+91…" and a bracket: no error; "+91 98765 00000" finds 9876500000;
  - the sources list is this company's only;
  - the other filters as before.
- **Regression:** f47-leads 58, sec-sales-fixes 55, f68-variants 39, f52-sourcelock 22, f51-repeat 35, sec-accounts-fixes 40. Full frontend build OK.

## At the deploy
- **Nothing to run.** The new index builds at start.
