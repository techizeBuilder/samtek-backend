# Feature 73: the Price List quotation from today's Product Master, "Without Motor", and power needs in the quotation (logic note)
17 Dec 2026.
- **The request (the client, through the user):**
  - **Product Master's own fields:** the Price List quotation type was built when R&D's product structure was different, so it still uses the specifications and application fields. Today's Product Master keeps several of those in their own fields.
  - **"Without Motor":** the old CRM's price list says "PRICE (WITHOUT MOTOR)". The client wants that label in every place it belongs. Today it isn't on any quotation, nor in the product picker.
  - **Power needs:** Product Master has a power requirement, but picking a product for a quotation doesn't show it. Show what power the machine needs, so the salesperson can pick a motor and make a with-motor or without-motor quotation.
- **Decisions:** round 2 decided 17 Dec (the user): **all as recommended, except C: Accessories are left out** (not in the client's old CRM). E's flag stays (it's a preview warning, not a shown field); E covers 3 production machines (Centrifugal Separator, a Blower Pulverizer, Vibro Sifter: maybe a built-in vibro motor, so the flag asks R&D to confirm).

## Today (code + production read 17 Dec)
- **The Price List quotation** (`client/src/pages/sales/Quotation.jsx`, `renderPriceListPreview`):
  - **What it lists:** the company's sellable products (Product Master machines + Motor Master motors, `services/sellableItemsService.js`), one list per **Sub Category**;
  - **its columns:** only the old **`specifications`** key / value list;
  - **the tick-list:** the first product's top-level `applications`; the top lines its `description`;
  - **the picture:** its image, else a fixed flour-mill picture;
  - **the header:** "18% GST EXTRA" and "PRICE (WITHOUT MOTOR)" for every list, **motors too** (a motor's price list saying "without motor" is wrong).
- **Today's Product Master keeps in its own fields:**
  - Variant, Production Rate (capacity);
  - **Power Requirements** (one or more: source Motor / Gas / Engine, phase, HP, KW, RPM);
  - Accessories, Model No.
- **Motor Master keeps:** HP, KW, RPM, pole, phase, motor type.
- **Production's products:**
  - **5 machines.**
    - Filled: Production Rate 5, Power Requirements 4, Accessories 4, Variant 5;
    - the old specifications on only 3, as hand-typed copies. The example "Centrifugal Separator 2X3": "POWER 1.49KW" while its power requirement says Motor 2 HP · 1.49 KW · 960 RPM, plus an empty row;
    - **none has an image; 1 has a price.**
  - **29 motors.** Their old specifications are filled (that's where the motor list's "CAPACITY: Foot / Motor / KW / RPM / PHASE / TYPE / 1440" columns come from), as are their own HP / KW / RPM / phase.
- **The normal quotations** (Customer / Dealer / PI): the product picker (Image, Category, Code, Price, Unit), the builder and the document (Product Details, Unit Price, Qty, GST, Amount).
  - **Not shown anywhere:** "without motor" or the machine's power need.
  - **What already works:** a salesperson can add a motor as its own line (motors are sellable), but nothing tells them which motor a machine needs.

## The user's direction (17 Dec, round 2)
- **Scope:** the **Price List** quotation type first; the other quotation types (Customer / Dealer / PI), the picker's power need and "Without Motor" on them come **after**.
- **Machine fields to show (Product Master):** Production (`machineDetails.productionRate`), Product Size (`size`), Metallurgy (`metrology`), Material Grade (`materialGrade`), Brand (`brand`).
  - **Power, Specification and Application** shown like the old CRM's tick box (Wheat, Maize, Bajra …).
- **Suggestions wanted on:**
  - machines: Accessories (`machineDetails.accessories`), Model Number (`machineDetails.modelNumber`), HSN Code (`hsn`);
  - motors: Motor Specifications (`motorDetails`: version, HP, KW, RPM, pole, phase, type), Brand, HSN, Model Number (`motorDetails.modelNumber`).
- **And whether to have a field panel with switches,** like BOM Management's "BOM Format & Modification".

## Production's fill (17 Dec)
- **Machines (7):** Production 7, Product Size 4, Metallurgy 7, Material Grade 7, Brand 5 (all "SAMTEK MACHINERY"), Model Number 2, HSN 5, Accessories 6, Applications 6, Power 6, old specifications 5.
- **Motors (29):** Motor Specifications 29 (pole / phase 26), Brand 28 ("CG" …), HSN 29, Model Number 18.
- **The motor in the accessories:** 2 machines list a motor in their Accessories ("MOTAR", "VIBRO MOTAR 0.5 HP"). For those, "without motor" contradicts the product's own record.

## Decisions (round 2)
| | Question | Decided (17 Dec) |
|---|---|---|
| **A** | Where each field goes (**CHANGED in the browser test, 17 Dec: every filled field is a column, as in the old CRM; nothing above the table**) | **A value that differs from product to product goes in the table (a column per field); a value that's the same for every product in the list is shown once, above the table** (e.g. "Metallurgy: Mild Steel · Brand: Samtek Machinery"), so the table isn't a column of repeats |
| **B** | Power, Specification, Application "like the image" | **Application: the tick box** (it describes the whole list: Wheat, Maize …). **Power: a column** ("Motor 2 HP · 960 RPM"), because it differs per product and a box can't say which product needs which; if it's the same for all, it moves to the box. **Specification: the same rule as A** (a common spec in the box, a differing one a column) |
| **C** | Machines: Accessories | **LEFT OUT** (the user: not in the client's old CRM) |
| **C2** | Machines: Model Number | **A column when any product has one** (it's how a buyer orders: TD212). Only 2 of 7 have one today |
| **C3** | Machines and motors: HSN Code | **Not on the price list.** It's a tax code for the invoice / quotation lines, not a buying detail |
| **D** | Motors | **Columns from Motor Specifications:** HP, KW, RPM, Pole, Phase, Type (+ Version), then Brand (CG …) and Model Number. HSN left out. Price header just **"PRICE"** |
| **E** | "Without Motor" | **On the price header of a machine list whose machines need a motor** (power = Motor). **A machine whose Accessories list a motor is flagged in the preview** ("accessories include a motor: check the price") so R&D fixes one or the other |
| **F** | A field panel with switches (your idea) | **Yes, like BOM Format:** a "Price List Format" panel on the Price List preview, two parts (Machine fields / Motor fields), a switch per field, **saved for the company** (everyone's price lists look the same). Defaults = the recommendations above. Changed by the Sales Head / Company Admin; salespeople see the saved format |
| **G** | The picture | **None when no product in the list has one** (not the fixed flour-mill picture) |

# Part 2: the Customer / Dealer / PI quotations (17 Dec)
## Today (code read 17 Dec)
- **Each product line's detail text** (`buildSpecUsageText` in `client/src/pages/sales/Quotation.jsx`, the builder and the document):
  - **made from:** the old **specifications** list (`key: value`) plus only the **first** application ("Usage: …");
  - **in the builder:** the salesperson can edit that text per line (`specUsageText`);
  - **in the document / PDF:** each piece is a "# …" line, like the old CRM's "# Capacity : 150 Kg/hr · # Motor (HP) : 0.5 HP …".
- **Not shown:** "Without motor" and the machine's power need, in the picker, the builder or the document.
- **What already works:** a motor can be added as its own line (motors are sellable).

## Decisions (part 2): ALL as recommended (the user, 17 Dec evening). **BUILT 19 Dec** (frontend only): [plan](73-part2-quotation-lines-motor-plan.md) · [changes](73-part2-quotation-lines-motor-changes.md) · [test](73-part2-quotation-lines-motor-test-roadmap.md)
| | Question | Decided |
|---|---|---|
| **P1** | A line's detail text | **From Product Master's own fields,** the same ones as the price list. Machines: Capacity (Production), Size, Metallurgy, Material Grade, Brand, Model No, Power ("Motor 0.5 HP · 0.37 KW · 1440 RPM · 3 phase"), any extra old specification that doesn't repeat those, "Usage:" **all** applications. Motors: HP, KW, RPM, Pole, Phase, Type, Version, Brand, Model No. Still editable per line as today. A quotation already saved keeps its text |
| **P2** | Which fields | **The same Price List Format switches** (one place for the Sales Head). One product per line, so no width problem here |
| **P3** | "Without motor" | **On a machine that needs a motor:** the picker's price ("₹80,000 · without motor"), the builder's line, and the document under the unit price ("Per Piece · Without Motor"). Not on motors or gas / engine machines |
| **P4** | No power need recorded | **No label;** the picker says "Power need not set" (for R&D) |
| **P5** | The power need when picking | **On the picker row and the builder line:** "Needs: Motor 0.5 HP · 1440 RPM" |
| **P6** | Picking the motor | **A "Matching motors" button** on that builder line: the picker opens on motors with the same HP (and RPM when set); adding one makes a with-motor quotation, and the document then says **"Motor included (0.5 HP motor, line 2)"** instead of "Without Motor" for that machine |
| **P7** | Orders / invoices | **Not now** (the quotation is where the price is offered) |
