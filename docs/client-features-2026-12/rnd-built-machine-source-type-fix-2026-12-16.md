# R&D fix: a built machine no longer depends on the Source Type text (16 Dec 2026)

## The problem
- **The client's Source Types on production** are their own words: "INHOUSE MANUFACTURING", "OUTSOURCE MANUFACTURING", "PURCHASE MACHINE".
- **The code recognised a machine we build** only by the exact text "In House Manufacturing" or "Out Source Manufactured".
- **So a machine the client builds looked bought:**
  - **BOM Management** didn't list it, and the server refused its BOM ("P-Source Type must be In House or Out Source");
  - **Product Master QC** didn't treat it as manufactured;
  - **a production job's QC** didn't wait for Production's Final checklist, and its part checks weren't set up.
- **Already hit on production:** CSM23 "CENTRIFUGAL SEPARATOR 2X3" (INHOUSE MANUFACTURING, Internal Manufacturing chosen) couldn't get a BOM.

## What decides it now
**A machine is built by us when any of these holds:**
1. **Internal Manufacturing** is chosen (the make / buy choice on Product Master);
2. **"Forward to Design & Prototype"** is ticked. The approval flow already calls a machine without it a Purchase Machine, with no Design or BOM stage;
3. **its Source Type is one of the old texts,** in any case or spacing ("INHOUSE MANUFACTURING", "In House Manufacturing", "OUTSOURCE MANUFACTURING", "Out Source Manufactured"). So nothing that worked before changes.

- **Bought machines are unchanged:** Purchasable, not forwarded, a purchase Source Type.
- **Motors keep their own rule** (their make choice).

## What changed on dev
- **One product's answer changed:** test-1's PRO-0014 ("Purchase Machine" but forwarded to Design). It now counts as built, which is what the approval flow already said: it can have a BOM.
- **The other 33 machines** answer the same as before.

## Files
| What | Where |
|---|---|
| The rule | `server/utils/machineSource.js`, `client/src/lib/machineSource.js` (new, the same rule) |
| BOM create | `server/controllers/machineBOMController.js` (the message now says what to change) |
| Production QC gates | `server/services/qcChecklistPullService.js` (`waitsForProductionFinal`, `ensurePartChecksStructure`) |
| Product Master QC answer (`built`) | `server/controllers/qcChecklistController.js` |
| BOM tab's machine list; Product Master QC page | `client/.../BOMManagement/MachineBOMTab.jsx`, `client/.../ProductMasterQC.jsx` |

**Backups before the change:** the scratchpad's `pre87/`.

## Tests
- **srctype: 17 passed.**
  - **The rule** (server and client agree): the client's 4 real shapes, the old texts, any text + Internal Manufacturing, forwarded, bought, nothing set, a motor.
  - **Production QC waits** only for a built machine's production job.
  - **The routes:** BOM created for an "INHOUSE MANUFACTURING" machine (was refused); refused for a bought one, in plain words; the BOM tab's list shows the built one only; Product Master QC answers `built` true / false.
- **Regression, all passed:** qcgate 34, sec-rd-fixes 13, ba 23, bomunlock 23, labour 34, slice4-cost 30, stdapprove 35, stdflaghist 7.

## At the deploy
- **Nothing to run.**
- **On production,** CSM23 can get its BOM as soon as this is deployed.
