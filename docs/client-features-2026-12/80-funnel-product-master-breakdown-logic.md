# Feature 80: the Sales Funnel by the real product picked on the lead (logic note)

*23 Dec 2026. The user, during walkthrough step 4.4: keep today's **Product** breakdown (keyword groups) and add a **second** one by the real product a salesperson picked on the lead. It carries out the deck review's slide 2 decision ("Product Master once a salesperson has set it, else the keyword group", 10 Dec), as its own tab rather than a fallback.*

## Today
- **Product (keyword groups, feature 47 decision D):** each lead's free-text "product required" is matched to the first group whose keywords appear in it ("Flour mill / Atta", "Masala / Spice", … "Other"). A Company Admin setting. **Stays as it is.**
- **The real product is saved on the lead since feature 68 (16 Dec):** `productPicks` = a list (up to 30) of `{ kind: Product | Plant, id, label }`, set by the product picker on Add Lead / Edit Lead Title. The label is the product with its variant ("TRAY DRYER 6 TRAY"), or a plant with its production.
- **How many leads have one** (read on 23 Dec): production **1 of 164** leads since 17 Dec (a Website lead); dev test-1 1 of 4. Leads that arrive by themselves (IndiaMART, Website, Facebook / Instagram, WhatsApp, AI Bot) bring text only; a pick is made only when a salesperson uses the picker.

## The new breakdown
A new **Breakdown** tab next to Product, with the same columns as every tab (leads, contacted, qualified, lead quality, quotation, won, lead → order, billed, collected, lost) and the "Leads by label" / "Lost by group" tables under it, in the same period and filters. One row per picked item; leads with no pick in one row of their own.

## Decisions
| # | Question | Options | Recommendation |
|---|---|---|---|
| **A** | A lead with **several** picks (e.g. a flour mill and a grader) | (1) counted under **each** product it picked; the Total row counts each lead **once**; a note under the table says so. (2) only under its **first** pick | **(1)**: a lead asking for two machines is real interest in both. The rows then add up to more than the total, which the note explains |
| **B** | Row level | (1) the **exact product and variant** ("TRAY DRYER 6 TRAY" and "TRAY DRYER 12 TRAY" apart). (2) the **product name** only (variants together). (3) by name, with the variants under it | **(1)**: telling sizes apart is the point (the same reason as the Purchase variant fix); the keyword tab already gives the broad view. (3) is nicer but heavier |
| **C** | Leads with no pick | (1) one row **"No product picked"**, so the gap shows. (2) leave them out | **(1)**: today it would be almost every lead; the row makes it plain how much is still unpicked |
| **D** | Plants (Plant Master picks) | (1) rows of their own, marked "Plant: …". (2) left out | **(1)**: a plant is what some buyers ask for |
| **E** | The tab's name | "Product picked", "Machine", "Product Master" | **"Product picked"**: says where it comes from |
| **F** | More picks (optional, separate) | (1) nothing now: only what salespeople pick. (2) **a reminder** when a lead reaches Product Qualified with no pick ("Pick the product, so the report shows it"; not compulsory). (3) **match on arrival**: when a door's product text fits exactly one Product Master product, pick it (as the AI Bot webhook already does) | **(2)**: cheap and keeps it the salesperson's choice; (3) can pick a wrong size from loose text (the four chakki sizes share a name), so leave it out |
| **G** | The Product filter at the top | (1) keep the keyword-group filter only. (2) add a "Product picked" filter too | **(1)** for now: the tab answers "which products"; a second filter can come later |

## Worked example (for the test)
Period 1–31 Dec, four leads:
- L1 picks **TRAY DRYER 6 TRAY** and **GRADER 2 HP**; qualified.
- L2 picks **TRAY DRYER 6 TRAY**; not qualified (Lost: Junk Enquiry).
- L3 picks the plant **Masala Plant – 200 kg/hr**; qualified.
- L4 no pick; qualified.

The tab (A1, B1, C1, D1):
| Row | Leads | Qualified |
|---|---|---|
| TRAY DRYER 6 TRAY | 2 (L1, L2) | 1 |
| GRADER 2 HP | 1 (L1) | 1 |
| Plant: Masala Plant – 200 kg/hr | 1 (L3) | 1 |
| No product picked | 1 (L4) | 1 |
| **Total (each lead once)** | **4** | **3** |
The rows add up to 5 leads, the total says 4: L1 is in two rows. The note: "A lead with several products counts under each; the total counts it once."

## How it works (server)
- In the funnel's period and filters, the leads with picks are unwound by their picks and grouped by `kind + id` (the label from the newest pick; a product renamed since shows its current name), with the same figures as the other tabs; plus one row for the leads with no pick. Bounded by the period, as every tab; no stored field, no backfill.
- Same money rule as the other tabs (Billed / Collected Pakka only; hidden where the funnel hides them).
- The CSV of the tab, as the others.

## Not in this feature
- Changing the keyword groups or the Product filter.
- Matching door leads to products automatically (F3), unless decided.

## The user's decisions (23 Dec 2026)
- **A (1):** a lead with several picks counts **under each** product; the Total row counts it once; a note says so.
- **B (1):** one row per **exact product and variant**.
- **C (1):** a **"No product picked"** row.
- **D (2): plants left out** (not ticked). A lead whose picks are only plants counts in "No product picked".
- **E:** the tab is **"Product picked"** (the recommendation; not asked).
- **F (2):** **a reminder** when a lead reaches Product Qualified with no product picked (not compulsory).
- **G (1):** the top Product filter stays the keyword groups (the recommendation; not asked).
- The worked example becomes (D2): TRAY DRYER 6 TRAY 2 · GRADER 2 HP 1 · **No product picked 2** (L3's plant-only pick, L4) · Total 4 leads (rows 5: L1 twice).
