# Security check row 15: Complaint Agent (8 December 2026)

*A short check. Row 14 already covered the same server addresses against no login, other departments, the permission ticks and another company. **Findings first; nothing is fixed until the user says.***

## What was checked
- **The menu** (client `config/moduleRoutes.js`, `complaintAgentMenuItems`): Service Requests (the technician's workspace), Deal Verifications, Order Tracking, Delivery Confirmation, Installation Schedule, Feedback & Ratings, Expenses.
- **New here: technician against technician in the same company**, and whether a technician can act as the customer. Probe `sec-agent-probe`: one made-up company with technicians A and B (every complaint tick), plus a second company's item.
- The technician's visit pop-up also reads the item list (`GET /api/items`) and the serial number picker. Both route files were part of row 11.
- **Afterwards:** 7 records made, all removed. No email was sent.

## What held
- B can't open A's ticket, doesn't see it in their list, can't start or complete A's visit (a photo sent with the try is not left on disk), and can't edit or delete A's expense.
- Another company's item can't be used as a part.
- Control: A starts and completes their own visit; stock goes down by 1.

## Findings (all fixed the same day, see below)
| # | How serious | What |
|---|---|---|
| G1 | **High** | **A technician can answer for the customer.** The private code in the customer's approval link is sent to the technician with the ticket (their ticket page and ticket list). With it, the public link works with no login: tried "reject", the ticket went to Reopened and the history says the **customer** did it. "Approve" (closes the ticket as satisfied) is the same route; not tried, because it emails. |
| G2 | Medium | **A technician can rate their own installation as the customer.** The Feedback & Ratings list sends the private feedback code. Tried: rating 5 saved and marked **"Submitted by customer"**. |
| G3 | Low | **Any technician can download the service invoice of any ticket in the company** (customer name, address, phone, parts, prices), though opening that ticket is refused. They need the ticket's id. |
| G4 | Low | A negative parts quantity answers **500** instead of 400. Stock ends unchanged (it is put back). |

By the code, not tried: the Complaint Head is sent the same two codes, so G1 and G2 apply to the Head's login too.

## Notes (not findings)
- **Every technician sees all complaint expenses** of the company in the list (they can change only their own). Intended?
- By the code: any technician can update delivery confirmation, installation and feedback on any dispatched order of the company. These pages have no per-technician assignment, so it looks intended.

## Fixed (8 Dec, the user: "ok fix them")
| # | Fix |
|---|---|
| G1 | The approval code is never loaded from the database unless asked for (`select: false` in the ticket model), and the "send verification" reply drops it. No staff reply carries it. The customer's link works as before. |
| G2 | The same for the feedback code (`select: false` in the dispatch order model). This also covers Dispatch and Sales screens, which read the same records. The Feedback & Ratings list gets the word `sent` in the code's place, so "Feedback link sent" still shows. |
| G3 | A technician gets the invoice of their own ticket only (403 otherwise). The Head's download is unchanged. |
| G4 | A part quantity below 1 (or not a number) → 400 with a message. No quantity still counts as 1. |

**Files:** `models/ComplaintServiceModel.js`, `models/DispatchOrder.js`, `controllers/ComplaintServiceController.js`, `controllers/ServiceDispatchController.js`. Copies before: `D:\cs\db-backups\sec-g-agent-2026-12-08\`. **Deploy: backend only.** No data change needed.

**Not covered:** codes already seen by someone before the deploy stay valid until they expire (approval 48 hours, feedback 7 days) or are used.

**Tests:** new suite `sec-agent-fixes` **29/29**, with controls for the real customer flow (approval link sent, customer approves; installation completed, customer rates). Its mails went only to `.invalid` addresses.
**Re-runs:** `sec-agent-probe` 12/12 held; row 14 Part B 21/21. **Regression green:** sec-cmp-fixes 36, ordertrack 70, gc 40, nosel 46, people 123, s2d 11, warranty 39, sec-disp-fixes 59, dispatch-store-part1 24.

**Browser (yours, optional):** Support Management (send verification), the technician's visit with a part, Feedback & Ratings ("Feedback link sent" label). Nothing on screen should change.

**ROW 15 CLOSED.**

## Kit
Scratchpad `kit/`: `sec-agent-probe.mjs`, `sec-agent-fixes-test.mjs` (built by `_mk_agent_fixes.cjs` from `_agent_fixes_body.js`). Results: `sec-agent.json`, `sec-agent-fixes.json`.
