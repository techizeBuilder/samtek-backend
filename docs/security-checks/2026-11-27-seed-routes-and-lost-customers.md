# Security, 27 Nov 2026: old seed routes, and the lost customers

*Found at the start of feature 26's browser test. The dev DB had **0 customers**; on 24 Nov it had 117 (test-1 84, Nexora 33).*

## What happened
- **Old "development only" seed routes were still live,** on dev and on the client's live server: "development only" was a comment, not a check. Several needed **no login**.
- **The customer seed deletes every customer of every company,** then inserts 15 samples. Customers now require a company and the samples have none, so the insert fails and **nothing is left**. That matches the empty collection.
- **Who or what called it isn't known.** No screen and no kit script calls these routes. One was a plain GET (`/api/seed-customers-now`), so opening the address is enough.

## Findings
| # | Route | Login | What it did | Now |
|---|---|---|---|---|
| C1 | `GET /api/seed-customers-now`, `POST /api/seed/seed-customers`, `POST /api/direct-seed-customers` | none | deleted all customers of all companies | **Removed** |
| C2 | `POST /api/seed-orders` | none | deleted all orders of all companies | **Removed** |
| C3 | `POST /api/seed-qc-user` | none | created a QC Head login `qchead@gmail.com` / `123456` | **Removed** |
| C4 | `POST /api/seed-rd-production`, `POST /api/seed-packaging-dispatch` | none | deleted the first company's R&D / production / packing / dispatch records | **Removed** |
| C5 | `GET /api/fix-sales-permissions`, `GET /api/fix-production-permissions` | none | overwrote users' permissions | **Removed** |
| C6 | `POST /api/seed-bank-accounts` | none | deleted all bank accounts and added samples | **Removed** |
| C7 | `POST /api/customers/reset-collection`, `POST /api/customers/seed` | any | dropped the customers collection | **Removed** |

**Files:** `index.js` (three blocks; a note marks each spot), `routes/customerRoutes.js`. The seed files stay but nothing calls them. **Suite `seedroutes` 14/14:** every route answers 404 with no login and as the Super Admin; orders / users / accounts counts unchanged; `GET /api/customers` still works.

## Found while doing this: F1–F4 (the user: fix as recommended, all done 27 Nov)
- **F1, `GET /api/test-smtp` (no login):** sends the installation email, through the company's SMTP, to any address given. Anyone can make the server send mail.
- **F2, `GET /api/customers/recalc-balances` (any login):** rewrites the outstanding balance of every customer of every company, one by one.
- **F3, user `qchead@gmail.com` (QC Head, Nexora, active since 10 May 2026)** has the seed's known password `123456`. The live DB couldn't be checked from here.
- **F4, `GET /test-profile` (no login):** serves a leftover test page.

**Fixed:** F1, F2 and F4 removed (`index.js`, `routes/customerRoutes.js`; nothing used them). F3: the user switched off (`isActive: false`; record before at `D:\cs\db-backups\customer-rebuild-2026-11-27\qchead-before.json`), so login refuses it (401). Suite `seedroutes` now **19/19**.

**On the live server:** the code fixes reach it with the next deploy. Check the live DB for a `qchead@gmail.com` user, and switch it off if it exists.

## The customers, rebuilt (the user chose "rebuild from records")
**No backup held them.** Rebuilt with their **old ids** (`kit/cust-rebuild.mjs`; undo list `D:\cs\db-backups\customer-rebuild-2026-11-27\created.json`). Each id was traced to its lead:
- `order.leadId`
- the order's note "Order generated from Lead …"
- the lead's history naming the order code

The ids came from today's orders, sales and payments, plus the orders the 19 / 21 Nov resets deleted. Each customer got the fields that Deal Won copies from the lead. Balances are sales − payments (the app's own recalc formula); the advance comes from the lead.

**Result: 125 customers.**
- **Nexora 33:** the same as 24 Nov.
- **test-1 92:** 84 on 24 Nov. Which 8 were already gone before can't be told.
- **Every id still used is back:** 62 traced to a lead, plus **12 placeholders** named "Customer …… (restored, details lost)" (no lead found; email `…@unknown.invalid`, mobile 0000000000).
- **Ids only the backups name:** one per lead, the newest. 7 duplicates were left out.
- **No order, sale or payment points at a missing customer now** (0 missing).
