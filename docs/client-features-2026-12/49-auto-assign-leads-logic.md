# Feature 49: auto-assign new leads (logic note)
10 Dec 2026. The client (meeting, 10 Dec): the Sales Head should be able to have new leads assigned automatically, in 4 ways:
1. **equally**
2. **sales cruncher**
3. **source wise**
4. **product wise**

The user's reading: e.g. IndiaMART has 3 salespeople; 6 leads come in → 2 each.

## What happens today
- **No new lead gets an owner.** IndiaMART leads are left unassigned on purpose ("Cruncher flow": a Cruncher hands them out by hand). The Sales Head or a Cruncher assigns each one on the Leads page.
- **A "Cruncher"** = a Sales Employee whose designation is *Cruncher*. They see every lead (not only their own) and can assign to Sales Employees. **Production has none today.**
- **Company Admin → Integrations** has a "people" list per source (Website, Google Ads, Facebook, IVR). A lead from that source goes to one of them **at random**. The IndiaMART list is never used. **On production all these lists are empty.**
- **Leads arrive by 7 doors:**
  - IndiaMART: pull every few minutes, the Sync button, push
  - Website webhook
  - Google Ads
  - Facebook
  - IVR
  - Add Lead by hand

### Production facts (read-only, 10 Dec, SAMTEK MACHINERY)
| | |
|---|---|
| New leads | **~20–25 a day** (173 in the last 30 days; 14–48 a day since 4 Dec) |
| Sources | **IndiaMart 141 (82%), Website 32 (18%)** |
| When | Peaks 10–11 and 14–17; **~15% outside office hours** (night / early morning) |
| Product text | Free text from the buyer: "buyer call" 15, "general enquiry" 10, "haldi grinding machine", "100 kg/hr flour mill plant", … |
| People | Sales Head Sumit Verma; Sales Employees Amit Yadav, Anjali maurya, Divya, vipul yadav; no Cruncher |

## The proposal
**One setting for the company, on the Sales Head's Lead Settings (the Company Admin sees it too):** "Auto-assign new leads": **Off** / **Equally** / **By source** / **By product**. **Every row picks who gets its leads: a team of salespeople (in turn) or the crunchers (in turn)** (the user, 10 Dec: e.g. IndiaMART → a team, Facebook → the crunchers). "Equally" is one row for all leads.

Every new lead that arrives **without an owner** goes through it, whichever door it came by. A lead someone adds by hand *with* an owner keeps that owner.

### The four ways
| Way | Who gets a lead | Example |
|---|---|---|
| **Equally** | The people the Sales Head ticks (all Sales Employees by default), **in turn** | 6 leads, 3 people → 2 each: A, B, C, A, B, C |
| **The crunchers (on any row)** | The Cruncher(s), in turn. The cruncher calls, qualifies and **passes the lead on** to a salesperson by hand | Facebook → crunchers; or Equally → crunchers = every new lead lands on a cruncher first |
| **By source** | A team per source (IndiaMART: Amit, Anjali, Divya; Website: vipul), in turn **within the team** | 6 IndiaMART leads → Amit 2, Anjali 2, Divya 2; a Website lead → vipul |
| **By product** | A team per **product group** (the Besan / Flour mill / Masala … groups, matched by words in the product text), in turn within the team | "haldi grinding machine" → Masala / Spice team |

**"In turn"** means a queue per team that remembers who got the last lead, so it stays even across days and server restarts. With 2 people, leads go A, B, A, B, …

### Worked example (By source)
IndiaMART team: Amit, Anjali, Divya. Website team: vipul. **Divya is on approved leave today.**
| Lead | Source | Goes to | Why |
|---|---|---|---|
| 1 | IndiaMART | Amit | first in the IndiaMART turn |
| 2 | IndiaMART | Anjali | next |
| 3 | Website | vipul | Website team |
| 4 | IndiaMART | Amit | Divya on leave → skipped, back to Amit |
| 5 | IndiaMART | Anjali | |
| 6 | Google Ads | **"Everyone else" team** | no Google Ads team set → the fallback |
After 6: Amit 2, Anjali 2, vipul 1. Divya's turn comes back the day she returns.

## Decisions for you (my recommendation first)
| | Question | Recommendation |
|---|---|---|
| **A** | One way at a time, or rules combined ("IndiaMART + Masala → Amit")? | **One way at a time** (Equally / By source / By product), **each row → a team or the crunchers** (agreed with the user 10 Dec). Source + product together can come later |
| **B** | "Equally" = equal **count of new leads** in turn, or equal **workload** (fewest open leads gets the next)? | **In turn** (simple, what the client described). Workload balance can be a tick later |
| **C** | What "sales cruncher" means | **Confirmed with the user 10 Dec: a row's leads go to the Cruncher(s) first**; they qualify and pass them on by hand (today's Cruncher flow, but the lead lands on their name, so their first-contact clock and bells work). *Ask the client if they meant something else.* Production needs a Cruncher set up (designation) before this way can be chosen |
| **D** | A source / product group with no team | **The "Everyone else" team** (default: all Sales Employees, in turn). If that's empty too: unassigned + a bell to the Sales Head |
| **E** | Product groups | **A new lead has only the buyer's text, never a real product, so "By product" = the product GROUP read from the text** (confirmed with the user 10 Dec). **The Sales Funnel's product groups** (keyword list, Company Admin setting from feature 47 slice 2): one list for both. "Buyer call" / "general enquiry" (25 of 173) match no group → "Everyone else" |
| **F** | People away | **Skip** anyone inactive or on **approved leave today** (the KRA calendar). If the whole team is away → "Everyone else" |
| **G** | Leads at night (~15%) | **Assign at once.** The first-contact clock counts office hours only, so a 2 a.m. lead's 4 hours start at 9:30 |
| **H** | A repeat enquiry (same mobile as an open lead in the last 60 days) | **To the person who has the earlier lead** (one customer, one salesperson), outside the turn |
| **I** | Leads already unassigned when it's switched on (e.g. Priya Verma's 6) | **Untouched.** Only new arrivals. A button "Assign the waiting ones now" can come later |
| **J** | The old Integrations "people" lists (random, all empty on production) | **Retired:** the new setting replaces them (hidden on the Integrations page). Dev/test companies that use them keep working until the Sales Head turns auto-assign on |
| **K** | Bells | The salesperson gets the usual "New Lead Assigned" bell. The history line reads "Auto-assigned (by source: IndiaMART team)". No extra bell to the head |
| **L** | Who changes the setting | **Sales Head and Company Admin.** Each change is kept in a short history (who, when, from → to) |

**Decided (the user, 10 Dec): A–L as recommended** (A and C as changed above: each row → a team or the crunchers; E = the product group from the text).

## Not in this feature (noted for later)
- **Marketing correction (the client, 10 Dec):** the Sales Funnel's "Product" breakdown / filter groups the free product **text** by keywords. The client wants it to follow the **Product Master**, because the salesperson changes a lead's title to real machines / plants (Edit Lead Title: Machine / Plant picker). Today the picks are saved as product-master **names** joined in `productRequired` (no ids), so they can be matched back to the master. To be designed after feature 49: leads still holding raw buyer text vs leads already set to real products.
- Combined rules, workload balance, "assign the waiting ones now".
