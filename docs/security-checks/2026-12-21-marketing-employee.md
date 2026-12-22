# Security check row 17: Marketing Employee (21 December 2026)

*Findings first; nothing is fixed until the user says. **No findings today.***

## What was checked
- **Row 16 (15 Dec) already ran the Marketing Employee** (its default ticks, view-only, view+add, view+edit, no ticks) against all 91 Marketing addresses of that day. Row 17 covers **what is new since then** for them:
  - **the Google / Meta ads addresses on Campaigns** (features 66 slices 2–3, 67 slice 2): ads overview, not-linked, reconciliation, a campaign's Google / Meta campaign lists, link / unlink, day by day;
  - **Ads reporting settings** `/api/ads-reporting` (66 slice 1, 67 slice 1): Google / Meta account, the ERP's Google key;
  - **today's campaign source counts** (`GET /api/campaigns/sources`);
  - **the locked Google / Meta spend entries** on Marketing Expenses (66 slice 2).
- **Part A** (probe `kit/sec-mkte-probe.mjs`): 17 addresses × 8 callers on a made-up company:
  - no login; the Marketing Head; a Marketing Employee with its default ticks (Campaigns view + add); a view-only and a no-ticks Marketing Employee; a Sales Employee; the Sales Head (with an old "campaigns" key under Sales); the Company Admin.
  - Writes sent `{}`.
- **Part B:**
  - **Another company's campaign**: 5 tries by id as the Marketing Head and the Company Admin; the ads overview checked for its name; the other company's source list.
  - **The Meta token:** the Company Admin saves a made-up token, then the save reply and the settings view are searched for it (whole, and any 12 characters of it). Marketing / Sales roles and another company's Company Admin read the settings.
- **Part C** (`kit/sec-mkte-partC.mjs`): a Google spend entry against a Marketing Employee with **every** Expenses tick: edit, then delete.
- **Not called:** Google / Meta **Test connection** and **Pull now** (they call Google / Meta), and **removing the ERP's Google key** (would remove the shared key). The code shows they have the same role guard as the reads tried (Company Admin; Super Admin for the ERP key).
- **Afterwards:** every record the runs made was in the made-up companies, and all were removed (users 0 left, the two saved settings removed).

## What held
- **No login:** 401 everywhere.
- **The ticks** on the new Campaigns addresses:
  - **viewing** ads data needs the Campaigns view tick: the Marketing Head, the default Marketing Employee, view-only and the Company Admin get 200;
  - **linking / unlinking** needs the edit tick: the default and view-only Marketing Employee get 403; the Marketing Head and Company Admin reach the checks (400 for an empty request);
  - a Marketing Employee **with no ticks**, a Sales Employee and the Sales Head get 403.
- **Ads reporting settings:** only the Company Admin (200); every Marketing and Sales role 403; the ERP's Google key: Super Admin only (the Company Admin too gets 403).
- **Another company:** all 10 tries by id → 404; X's ads overview doesn't name Y's campaign; Y's source list is empty (Y has no leads), with nothing of X's.
- **The Meta token is never sent back:** not in the save reply, not in the settings view (not even 12 characters of it). Marketing / Sales roles get 403 on the settings. Another company's Company Admin doesn't see X's ad account.
- **Locked spend entries:** a Marketing Employee with every Expenses tick can't edit or delete a Google spend entry ("From Google Ads: it changes with Google…", 400); the amount is unchanged.

## Notes (not findings)
- **A default Marketing Employee sees the ads figures** (cost, clicks, impressions, the reconciliation) through the Campaigns **view** tick. That's the tick's meaning; untick it to hide them.
- **The Sales Head's old "campaigns" key under the Sales module gives no Campaigns access:** Campaigns is checked on the Marketing module's tick (or the Company Admin). It matches walkthrough step 3.1 (the Sales Head has no Campaigns).
- **Not security, but live:** walkthrough **F5**. The Campaigns page crashed on opening since the 16 Dec push (very likely on the live site since 17 Dec). Fixed today, not pushed yet: [campaigns-page-crash-fix-2026-12-21.md](../client-features-2026-12/campaigns-page-crash-fix-2026-12-21.md).
