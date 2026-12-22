# A campaign's lead sources: several, picked from a list (logic note)

*From the marketing walkthrough, Part 3 (21 Dec). The user, after an explanation of how campaigns work: a campaign should be able to hold **several sources**, and Marketing should **pick them from a list** (with counts) or type a new one with a warning. Written 21 Dec. **Decided 21 Dec (the user): A, B, G as asked; C ("only on dev, no worry": the code still reads an old single source as a list of one, nothing to run); D, E, F as recommended.***

## What happens today (feature 47 slice 3)
- **A campaign gets its leads by one rule:**
  - the lead's **Source** equals the campaign's **"Its leads come with source"** (case and extra spaces ignored);
  - the lead was made within the campaign's dates;
  - if the campaign lists **ad ids**, the lead carries one of them (Google / Facebook only).
  - Exactly one fitting campaign → the lead is linked automatically. None, or two fitting equally → "No campaign" (a head can pick by hand).
- **The source is typed by hand** (`match.source`, one text), with suggestions:
  - the company's source list (Lead & Quotation Settings);
  - plus the sources used on leads in the last 12 months.
- **The Platform** (Meta, Google Ads, IndiaMART…) only names the campaign and opens the Google / Meta linking. It doesn't decide which leads belong.
- **Where lead sources come from:**
  - IndiaMART, Google Ads, Facebook, IVR, AI Bot: fixed by our code ("IndiaMart", "Google Ads", "Facebook Ads", …);
  - **the website form sends its own `source`** (a field in the website's code; "Website" when none). The ERP's website settings have no source field. So several landing pages = several sources whose names the web developer chose;
  - Add Lead / lead import: from the company's list.
- **Problems:**
  - **A typo** in the campaign's source silently gives it 0 leads.
  - **One effort, several sources:** a Meta campaign brings "Facebook Ads" and "Instagram"; test-1's list has "IndiaMART" and "Indiamart Direct Enquiries". The leads of the second source fall into "No campaign".
- **IndiaMART accounts:** Integrations allows several. Each lead names its account only inside its requirement text. **The client pays for one account, so one IndiaMART campaign is right; nothing changes here.**

## The proposal
1. **A campaign holds one or more sources** (`match.sources`, a list).
   - A lead fits when its source is **any** of them, within the dates (and an ad id when the campaign has ad ids).
   - The rest of the rule is unchanged.
2. **Picking the sources** (New / Edit campaign):
   - **A list of the sources leads really came with in the last 12 months, each with its count**, plus the company's list. For example: "IndiaMart · 12,537", "Website · 480", "YouTube · 263", "Indiamart Direct Enquiries · 0". Marketing ticks one or more.
   - **"Add a source not in the list"**, for a landing page not live yet, shows "No lead has come with this source yet: check it's exactly what the website sends."
   - At least one source is needed.
3. **A warning when two campaigns would share a lead.** Saving a campaign whose source and dates overlap another campaign, with neither having ad ids, shows "These leads fit both campaigns, so they'd go to No campaign: give one an end date or ad ids." The save still goes through.
4. **Everywhere the source shows:**
   - the campaign line: `source "IndiaMart", "Indiamart Direct Enquiries"`;
   - the edit history: `Sources: IndiaMart → IndiaMart, Indiamart Direct Enquiries`;
   - the CSV.
5. **A note and a warning against a wrong source** (decision G):
   - the note under the field: "Several sources = one effort on this platform. For another platform, make its own campaign.";
   - picking a **known source of another platform** (e.g. Facebook Ads / Instagram on an IndiaMART campaign) shows a warning; the save is still allowed;
   - unknown sources (websites, landing pages, the company's own list) never warn. TradeIndia, Event and Other accept anything.
6. **The two other places that read a campaign's source:**
   - **"Link past leads"** looks at all its sources.
   - **Feature 58's low-quality bell**, which doesn't ring for a source when its campaign already rang, compares with all its sources.

## Decisions
| | Question | Recommendation | Why |
|---|---|---|---|
| **A** | Several sources per campaign | **Yes** (decided by the user) | One effort often brings leads under more than one source |
| **B** | How they're chosen | **Pick from the list with counts + type a new one with a warning** (decided by the user) | No typos; website sources are written by the web developer |
| **C** | Existing campaigns (one `source`) | **Read as a list of one; no script.** The first save writes the list | Nothing to run on production; old campaigns work unchanged |
| **D** | The list's counts | **Leads made in the last 12 months**, the same window the suggestions already use | Bounded and current; an old, unused source still shows (from the company's list) with 0 |
| **E** | Two campaigns sharing a source and dates, no ad ids | **Warn on save, don't block** | Overlap is sometimes deliberate (ending one, starting another) |
| **G** | A source from another platform (Facebook Ads on an IndiaMART campaign) | **A note + a warning for known mismatches, still saveable** (decided by the user) | Sources are free text, so a hard block would stop real cases (a landing page promoted on Facebook) |
| **F** | The walkthrough | **Pause Part 3 until this is built**, then continue from 3.1 with the new form | Part 3 tests the campaign form itself |

## Worked example (test-1, after the change)
- **New campaign:** IndiaMART, sources ✓ IndiaMart (12,537) ✓ Indiamart Direct Enquiries (0), from 2026-04-01.
- **Link past leads:** every lead with either source made since 1 Apr links to it.
- **Then a Meta campaign:** sources ✓ Facebook Ads ✓ Instagram (5), ad id 1234.
  - An Instagram lead without that ad id → No campaign.
  - With it → the Meta campaign.
- **A second IndiaMART campaign** from 2026-10-01, with no ad ids → on save: "These leads fit both campaigns…".

## Next
Your answers to C–F → plan mode → build → tests → back to the walkthrough at 3.1.
