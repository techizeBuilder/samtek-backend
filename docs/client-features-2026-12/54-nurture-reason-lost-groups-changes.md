# Feature 54: Nurture reason + lost-reason groups (changes)
12 Dec 2026. Logic note and decisions A–F: [54-nurture-reason-lost-groups-logic.md](54-nurture-reason-lost-groups-logic.md). Plan: [54-nurture-reason-lost-groups-plan.md](54-nurture-reason-lost-groups-plan.md).

## What it does
- **Moving a lead to Nurture needs a reason,** picked from the company's list: Project on hold / Budget next year / Waiting for land / licence / loan, or **Other** with a short note. This replaces the optional free-text box.
  - Saved on the lead (`nurtureReason`, `nurtureNote`).
  - The history line reads "Nurture until 2027-03-15: Budget next year".
  - Leaving Nurture (Lost / reopened) clears it.
  - Leads parked before 12 Dec show **"Not given"**.
- **The Company Admin's lead rules card,** a "Nurture and lost reasons" block:
  - **Nurture reasons:** comma separated (up to 15; "Other" is always there), with a reset to the defaults.
  - **Lost reason groups:** every lost reason with one of **Not qualified / No response / Lost to price / terms / Other**, with a reset to the defaults.
    - **Starting map:** as in the logic note.
    - **A reason not grouped** (the company's own, a new one, "Other") counts as **Other**.
    - **Salespeople never see the groups;** marking Lost is unchanged.
- **The Sales Funnel:**
  - **Lost reasons:** the 4 groups as bars (count, %) above the per-reason list.
  - **Lost by group:** under the Breakdown table, for whatever breakdown is chosen (source, campaign, product, IndiaMART type, salesperson …), each row's lost leads split into the 4 groups as %. That's rule 6's lead-quality signal per channel / campaign.
  - **Nurture reasons:** the period's leads now in Nurture, per reason.
  - An ⓘ (English / Hinglish) on each.

## Rules worth knowing
- **The settings save accepts the lost groups** as a list `[{ reason, group }]` or as the `{ reason: group }` map that the GET returns. A caller sending the settings back as read keeps working (a safety measure; the Company Admin's card sends only a list).
- **Reset** to the defaults clears the saved list / map (`$unset`).

## Files
| What | Where |
|---|---|
| `DEFAULT_NURTURE_REASONS`, `LOST_GROUPS`, `DEFAULT_LOST_GROUPS`, `groupOfReason`; the settings in `disciplineContext`; the required Nurture reason in `setLeadResult`; cleared on leaving Nurture | `services/leads/leadDiscipline.js` |
| `nurtureReason`, `nurtureNote` | `models/Lead.js` |
| `leadDiscipline.nurtureReasons`, `leadDiscipline.lostGroups` | `models/AdminSettings.js` |
| Save + validation (list or map; null = defaults) | `controllers/leadController.js` (`saveLeadDiscipline`) |
| `lostGroups`, per-row `lostGroups`, `nurtureReasons`; each lost reason's group | `services/salesFunnel/funnel.js` |
| **Client:** Nurture reasons in "Mark as Lost / Nurture"; the card's lists and groups | `components/leads/leadDiscipline.jsx` |
| **Client:** group bars, Lost by group, Nurture reasons | `pages/sales/SalesFunnel.jsx` |

## Tests
- **f54-nurture-groups: 17 passed.**
  - **Nurture:** no reason / not on the list / "Other" without a note → refused; listed → saved + line; "Other" + note → saved.
  - **Settings:** the CA's list ("Other" and repeats dropped); a removed reason refused; a bad group refused; a salesperson refused; null → defaults.
  - **Leaving Nurture** clears the reason.
  - **The funnel** (hand-worked): groups 2 / 1 / 1 / 1, per source, Nurture reasons incl. "Not given"; regrouping Junk → Other moves the report.
- **Regression:**
  - **f47-leads:** updated, because its Nurture step now gives a reason (decision A).
  - **f47-funnel:** caught a slip in this build. The two new "reset" lines had been put between the product-groups `if` and its `else`, so resetting the product groups was checked as a group list (400). Fixed before anything was used; f47-funnel passes again.
  - **Also run:** f47-funneldash 24, f47-control 48, f52-sourcelock 22, f50-health 42.
- Client files compile (esbuild).
