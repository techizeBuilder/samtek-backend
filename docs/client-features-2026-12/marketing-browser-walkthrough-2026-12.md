# Marketing: the browser walkthrough (19 Dec 2026)
*Why: the marketing work (features 47–67) was checked by test suites and by scripts through the server, but its screens were mostly never looked at in a browser. This walkthrough puts every remaining browser step together **page by page**, so each page is opened once. Each step says which feature it tests; the full wording is in that feature's test roadmap.*

- **Already passed in the browser (left out):** 47 slice 1 (all), 47 slice 2 parts 1–3, feature 49, feature 50.
- **On dev.** test-1 unless a step says Nexora. Reload the app before each part.
- **Logins:**
  - test-1: Company Admin rahulpramanik007007@gmail.com; Sales Head testsalesadmin@gmail.com; salespeople newtestsalesemployee@gmail.com, newtestsalesemployee2@gmail.com; Marketing Head testmarketinghead@gmail.com; **no Marketing Employee on test-1** (one is made for the steps that need it, Parts 3–5);
  - the Super Admin: admin@company.com;
  - Nexora (money steps): Company Admin deepankarjoshi22@gmail.com, Sales Head salesadmin@gmail.com.
- **Data Claude prepares** just before a part (and removes after): the ads sample data (Part 3), a short agency month (Part 5), back-dated tasks / bells (Parts 4, 6).
- **test-1 at the start (read 19 Dec):** Google and Meta reporting not set up, no ERP Google key, the lead rules at their defaults.
- **Write down** pass / fail per step (or send screenshots); fixes go into that feature's log as before.

## Part 1: Company Admin set-up (settings and connections)
| # | Who | Do | You should see | Feature |
|---|---|---|---|---|
| 1.1 | Company Admin | Lead & Quotation Settings → the lead rules card → **Campaign bells** | No-lead days 7, CPL jump 50 / 5, Low lead quality 15 / 25 / 20, **Google Ads delivery dropped 50 / 100** | 47s4, 58, 66s3 |
| 1.2 | Company Admin | Set no-lead days 3, quality floor 30, Google Ads 60 / 150 → Save → reload | All kept | 47s4, 58, 66s3 |
| 1.3 | Company Admin | Type 95 in "good leads below", Save; then 95 in "Google Ads delivery dropped", Save | Refused each time with its range ("good leads below 1–90% …", "Google Ads delivery dropped: below 10–90% …") | 58, 66s3 |
| 1.4 | Company Admin | Put back 7 / 15 / 50 / 100, Save | Saved | — |
| 1.5 | Company Admin | Same card → **Nurture and lost reasons** | The Nurture list (Project on hold, Budget next year, Waiting for land / licence / loan) and every lost reason with its group | 54 |
| 1.6 | Company Admin | Add "Seasonal" to Nurture, move "Junk Enquiry" to group Other, Save, reload | Kept | 54 |
| 1.7 | Company Admin | Reset both, Save | Back to the defaults | 54 |
| 1.8 | Company Admin | Same card → **Sales Funnel report**: "Contacted" / "Quotation" from stage | "Found by name (now: Contacted)" / "(now: Quatation Sent)" | 47s2 p5 |
| 1.9 | Company Admin | Product groups: add "Blender" with the word "blender", move it to the top, Save | Saved (Part 4 checks the report) | 47s2 p5 |
| 1.10 | Company Admin | **Back to the built-in groups**, Save | The 9 groups back | 47s2 p5 |
| 1.11 | Sales Head | Lead & Quotation Settings | The rules card isn't there (only the Company Admin edits it) | 47s2 p5 |
| 1.12 | Company Admin | Company Settings → Integrations → **Google Ads reporting** | "Not set up for the ERP yet (Super Admin)"; the form; Test connection / Pull now greyed | 66s1 A1 |
| 1.13 | Company Admin | Type 123-456-789, switch on, Save | "has 10 digits" | 66s1 A2 |
| 1.14 | Company Admin | Type 123-456-7890, switch on, Save; then **Test connection** | Saved; Test: "not set up for the ERP yet … the Super Admin saves the ERP's Google key" | 66s1 A3 |
| 1.15 | Super Admin | Settings → **Ads reporting** | "Not saved yet", the paste box, the steps | 66s1 A4 |
| 1.16 | Super Admin | Paste `{"type":"x"}`, Save key | "This is not a service account's key file" | 66s1 A5 |
| 1.17 | Company Admin | Google card → **Pull now**; then the **Integration health** card on top | Pull now: "not set up for the ERP yet …"; the health row "Google Ads reporting": failed, with that message; its leads columns "–" | 66s1 A6 |
| 1.18 | Company Admin | Google card: switch off, Save | The health row goes "off" | 66s1 A7 |
| 1.19 | Company Admin | Integrations → **Meta ads reporting** | The card: the note on what to do in Meta, On / Off, Ad account id, System User token ("No token saved yet"); Test connection / Pull now greyed | 67s1 1 |
| 1.20 | Company Admin | Switch on, type `act_1234567890`, no token → Save | Refused: "fill in the ad account id and the System User token" | 67s1 2 |
| 1.21 | Company Admin | Paste a made-up token `EAAZzMadeUpToken1234567890abcdef` → Save | Saved; the id shows as 1234567890; "Saved <time>: type a new one to replace it"; the token never shown | 67s1 3 |
| 1.22 | Company Admin | Reload | The token still "saved", never shown | 67s1 4 |
| 1.23 | Company Admin | **Test connection** | Red: "Meta refused the token: it has expired, is wrong, or was removed…" (Meta's real answer to a made-up token) | 67s1 5 |
| 1.24 | Company Admin | **Pull now**; the health card | Red, the same reason; the health row "Meta ads reporting" failed, no leads column | 67s1 6 |
| 1.25 | Company Admin | Pull now again at once | "A pull ran less than 10 minutes ago…" | 67s1 7 |
| 1.26 | Company Admin | Token → **Remove** → Save | Switched off, "No token saved yet" (also clears the made-up settings before Part 3's sample data) | 67s1 8 |

## Part 2: the Leads page (Sales)
| # | Who | Do | You should see | Feature |
|---|---|---|---|---|
| 2.1 | Sales Head | Leads, All Active | Some leads show an amber **"Repeat N"** and / or a blue **"Came again N"** | 51 |
| 2.2 | Sales Head | Click a badge, then **Show** on one | "Same buyer: #LD-…" with earlier / later leads; Show closes it and searches that lead | 51 |
| 2.3 | Sales Head | Add Lead → an existing lead's mobile → Save & Proceed → **Add a new enquiry** → save | "This buyer has N earlier leads"; the new lead shows "Repeat N", the earlier one "Came again" | 51 |
| 2.4 | Salesperson 1 | Add Lead with a number that has a lead of salesperson 2 | That lead listed as "not yours" (no Show) | 51 |
| 2.5 | Salesperson | Edit Buyer on your lead | No Source / Lead date fields | 52 |
| 2.6 | Sales Head | Edit Buyer on a Website lead → source IndiaMart, lead date 2 days back → save; then a future date | Saved with History "Source corrected …", "Lead date corrected …"; a future date refused | 52 |
| 2.7 | Sales Head | An IndiaMART lead | Source "IndiaMart · Buy-lead" (or Direct enquiry / Call (PNS)) | 52 |
| 2.8 | Salesperson | Edit Buyer: mobile "+91 9…" with spaces, the city → save; again with no change; then the address | History "Details Edited: Mobile …; City …"; no new line for no change; "Address edited" | 53 |
| 2.9 | Salesperson | A lead → Mark as Lost / Nurture → **Nurture** → Other (needs 3+ letters) → then "Budget next year" | A reason is required; History "Nurture until …: Budget next year" | 54 |
| 2.10 | Salesperson | A lead never labelled, with a follow-up date → Change Stage → **Call Not Picked**; then **Contacted** | No question; then "How is this lead?" Hot / Warm / Cold (Submit off until picked) | 55 |
| 2.11 | Salesperson | Pick Warm, Submit; another stage | Stage + status change, a History line each; not asked again | 55 |
| 2.12 | Salesperson / Sales Head | Star → Hot, mark Lost (Quoted Price Is High); Sales Head reopens it | Status Hot after reopening, not Pending | 55 |
| 2.13 | Sales Head (Nexora) | Leads → search LD-0030, then LD-0031 | The money strip: Quotation sent → Order ORD-0065 · ₹35,400 → Billed ₹35,400 → Collected ₹10,000 · ₹25,400 to collect; LD-0031: no amount, "Not billed" | 57 |
| 2.14 | Sales Head (Nexora) | The strip's ⓘ → Hinglish; a lead with no quotation; a narrow window | Both languages; no strip; the line wraps | 57 |
| 2.15 | Sales Head | Leads → **Import leads** → Download the template | .xlsx with Leads, How to fill, Salespeople | 65 |
| 2.16 | Sales Head | Fill 5 rows (one "+91 98xxx-xxxxx", one email only, one with a salesperson's email, one with no product, one repeating a mobile) → Check → Import | 3 to make, 2 skipped with reasons; Done: 3 made with LD-numbers and owners | 65 |
| 2.17 | Sales Head | "See in Leads"; open one → History | Only those 3, "Showing one import's leads"; "Imported from <file> by <you>" | 65 |
| 2.18 | That salesperson | The bell | "1 imported lead was given to you …"; opens Leads filtered to the import | 65 |
| 2.19 | Sales Head / Marketing Head / Company Admin | Check the same file again; Marketing Head and Company Admin menus → Import leads | "A file with this name was imported on …"; the past import listed | 65 |
| 2.20 | Salesperson | Open `/sales/lead-import` | Not allowed | 65 |
| 2.21 | Sales Head | Mark the 3 test leads Lost | — | 65 |

## Part 3: Campaigns, spend and ads
*Claude prepares sample ads data for 3.20 onwards, one set at a time, and removes it after.*

| # | Who | Do | You should see | Feature |
|---|---|---|---|---|
| 3.1 | Marketing Head / Company Admin / Sales Head | Find **Campaigns** in the menu | Marketing Head and Company Admin have it; Sales Head / Sales Employee / Marketing Employee don't (typing `/marketing/campaigns` shows "Access denied") | 47s3 p1 |
| 3.2 | Company Admin | Campaigns → New campaign: IndiaMART, All products, All India, Leads, from 2026-04-01, source IndiaMart, an **Owner** | Name `INDIAMART_ALL-PRODUCTS_ALL-INDIA_LEADS_APR-2026`, Live, "Owner: …" | 47s3 p2, 53 |
| 3.3 | Company Admin | Add spend → Spread ₹1,20,000, Marketing Platform Cost, Apr 2026 → Mar 2027; Spend list | 12 × ₹10,000 | 47s3 p2 |
| 3.4 | Company Admin | **Link past leads**; period This financial year | About 9,000 linked; spend ₹90,000, CPL, ROAS | 47s3 p2 |
| 3.5 | Company Admin | Edit it: tick Paused, save; untick + an end date, save | Edit history: "Paused", then "Resumed; End: – → …" | 53 |
| 3.6 | Company Admin | Owner filter Mine / a person; CSV | Only those; CSV with Owner; the report footer at the bottom | 53, 56 |
| 3.7 | Company Admin | Hot % column, its hover and ⓘ | "… Hot of … leads, … labelled"; Hinglish | 55 |
| 3.8 | Marketing Head | New campaign: Meta, Masala / Spice, Uttar Pradesh, today, budget ₹20,000, source Facebook Ads, ad ids 1234 | Budget "–" and **"₹20,000 waiting"** | 47s3 p3, 47s4 p1 |
| 3.9 | Company Admin | The bell / Dashboard "Waiting for you" → Campaign budgets → **Approve** | Budget ₹20,000; the Head's bell "approved" | 47s4 p1 |
| 3.10 | Marketing Head | Edit to ₹30,000 → **Withdraw**; then ₹50,000 → Company Admin **Rejects** with a reason | Waiting then withdrawn; the reason in the bell; Budget history in the edit dialog | 47s4 p1 |
| 3.11 | Marketing Head | Add spend ₹15,000 today (Ads Cost); then ₹5,000; then ₹1,000 | 75% used; at 100% the Head + Company Admin get "Campaign budget used up"; no second bell | 47s3 p3, 47s4 p2 |
| 3.12 | Sales Head | Leads → a lead with source "Reference" → Campaign "change" → the Meta campaign | "(by hand)"; a Sales Employee has no "change"; Campaigns: 1 lead, CPL | 47s3 p3 |
| 3.13 | Marketing Head | Marketing Expenses → Add with the Meta campaign | Its spend goes up (and the budget bell if it reaches the budget) | 47s3 p5, 47s4 p2 |
| 3.14 | Company Admin | Delete the IndiaMART campaign; delete a new campaign with no spend | Refused ("has spend: give it an end date"); the empty one deletes | 47s3 p5 |
| 3.15 | Company Admin | IndiaMART campaign end date 2026-10-31 → Link past leads | Nov / Dec leads leave it | 47s3 p5 |
| 3.20 | (Claude: Google sample set 1) Marketing Head | New campaign Google Ads, ad ids `880001` → the **globe** button → Link "Atta Chakki Search" | "Google: 1 linked"; spend up; the new columns Impr. / Clicks / CTR / CPC / Conv. | 66s2 A1–3 |
| 3.21 | Marketing Head | Spend list; Marketing Expenses; add a hand Ads Cost yesterday; Graphics Cost yesterday | "Google Ads, before GST", no Edit / Delete; Ads Cost refused "Google Ads brings …"; Graphics saved | 66s2 A4–8 |
| 3.22 | Marketing Head | The calendar button | 30 days; Ad groups (1); Ads (2), one Disapproved | 66s2 A9 |
| 3.23 | Marketing Head | A YouTube campaign → Move here; move back; link "PMax All Products" too | Moved with its spend; "Google: 2 linked" | 66s2 A10–11 |
| 3.24 | Marketing Head | **Ads** tab: cards, ⓘ, charts, filters, Not linked → Link to the YouTube one, Reconciliation | As 66s2 A12–15 | 66s2 A12–15 |
| 3.25 | Marketing Head | Edit the first campaign's platform to Meta; Unlink "PMax All Products" | Refused "unlink them first"; unlinked, back in Not linked | 66s2 A16–17 |
| 3.26 | Company Admin | Dashboard / Financial Summary | Marketing Expenses include the Google entries | 66s2 A18 |
| 3.27 | A Marketing Employee with Campaigns view only | Globe and calendar buttons | Lists open; no Link / Unlink / Move | 66s2 A19 |
| 3.30 | (Claude: Google sample set 2) Marketing Head | The bell; Marketing Dashboard; Open Ads | 4 Google bells (out of step ×2, ad disapproved, delivery dropped); "Yesterday on Google Ads: ₹500 · 12 clicks · 310 impressions · 0 leads"; the Google lines in Needs attention; Ads tab opens | 66s3 3–7 |
| 3.40 | (Claude: Meta sample set) Marketing Head | The bell | "Meta campaign out of step", "Meta ad disapproved", "Meta ad with issues", "Meta delivery dropped" | 67s2 1 |
| 3.41 | Marketing Head | Campaigns → ZZ F67S2 FB Leads → the orange globe → Link Sample Retargeting | "Meta: 2 linked"; 8 days of Meta cost | 67s2 2–4 |
| 3.42 | Marketing Head | Spend list; Add spend Ads Cost yesterday | "Meta, before GST"; refused "Meta brings …" | 67s2 5–6 |
| 3.43 | Marketing Head | Ads tab: Meta; Google + Meta; Reconciliation | Meta's words, orange spend; stacked by platform; a Meta block | 67s2 7–9 |
| 3.44 | Marketing Head | Marketing Expenses; Dashboard; the calendar button | "From Meta, before GST"; "Yesterday on Meta: ₹710 · 28 clicks · 2,400 impressions · 3 Meta leads"; "Meta, day by day", "Ad sets" | 67s2 10–12 |
| 3.45 | Marketing Head | Unlink Sample Retargeting | Its entries gone; back in Not linked | 67s2 13 |

## Part 4: Sales Funnel and the dashboards
| # | Who | Do | You should see | Feature |
|---|---|---|---|---|
| 4.1 | Company Admin | Sales Funnel, This month | Under the funnel: "N leads · M buyers (…)"; ⓘ → Hinglish; Duplicates without "0000000000" | 51 |
| 4.2 | Company Admin | From – to 1–30 Nov 2026 | Lead quality tile **43.6%** ("315 of 723 valid leads …"); its ⓘ | 56 |
| 4.3 | Company Admin | Breakdown → Source | Lead quality column (IndiaMART 37.6%, Website 94.7%, YouTube 88.4%); "Leads by label" (Not qualified 31.3%, Hot 0%, Warm 0.29%, Cold 4.2%, Not labelled 64.2%); Current label: Hot 0.29% …; "Lost by group" | 55, 56, 54 |
| 4.4 | Company Admin | Breakdown → IndiaMART type; Campaign / Platform; Product; CSV | Rows per type; spend / CPL / ROAS; the Blender group if added in Part 1 (else 9 groups); CSV with label counts, valid leads, the footer | 52, 47s3 p4, 55, 56 |
| 4.5 | Company Admin | Lost reasons; Nurture reasons | 4 group bars; per-reason Nurture counts | 54 |
| 4.6 | Company Admin | Filters Source / Salesperson / Leave out old; the footer; Campaign = the IndiaMART one; Source = IndiaMart | The footer names them; spend tiles follow the campaign; an amber note for the source | 56, 47s3 p4 |
| 4.7 | Sales Head (test-1) | Sales Funnel → **Dashboard** tab | Today's tiles, This month, Team, Lost this month, 6-month chart; "Overdue follow-ups" opens Leads on Pending Follow-up; Qualified % by the valid rule | 47s2 p4, 56 |
| 4.8 | Company Admin | Dashboard tab | Plain tiles (no links); Billed (Pakka) = the Company Admin dashboard's Billed | 47s2 p4 |
| 4.9 | Sales Head | Add a lead, assign it, add a note; Refresh | New leads +1; Waiting for first contact +1 then −1; Team table order | 47s2 p4 |
| 4.10 | Company Admin / Sales Head | Dashboard → **Targets**: company targets; two salespeople's targets | "x% of … · ahead / behind"; "orders / target" green when reached; Copy last month | 47s4 p3 |
| 4.11 | Sales Head | (Claude rings the July low-quality bell) the bell | "Low lead quality in July 2026"; opens the Funnel on 1–31 Jul; Website 54 leads, "18 of 24 valid leads" | 58 |
| 4.12 | Marketing Head | Sign in → Marketing Dashboard | This month, Needs attention, Leads by source, Complaints by machine, My work; same figures as the Funnel; no Billed / Collected / ROAS | 59 |
| 4.13 | Marketing Head | Add spend today; a budget below spend | Spend / CPL follow; "… has used …%" in Needs attention, opens Campaigns | 59 |
| 4.14 | Marketing Employee | Sign in | "My dashboard" with My work; a task due today and an owned campaign show; with the Funnel tick, the figures too | 59 |
| 4.15 | Company Admin | Dashboard, another period | The Marketing card follows the period; "Open the Sales Funnel" | 59 |
| 4.16 | Sales Head | Open `/marketing/dashboard` | Not allowed | 59 |

## Part 5: Library and Agencies
| # | Who | Do | You should see | Feature |
|---|---|---|---|---|
| 5.1–5.11 | Marketing Head | Library slice 1: By product → Aata machine; add photos; main photo; brochure; YouTube video; General certificate; delete the main photo; Product Master photo change; edit a file | As 60 steps 1–11 | 60 s1 |
| 5.12–5.20 | Marketing Employee / Head / Company Admin | Approval: employee's photo waits; Head sends back / approves; brochure waits for the Company Admin; "Also need your approval"; Mark as posted | As 60 steps 12–20 | 60 s2 |
| 5.21–5.30 | Salesperson / Marketing Head | Leads → **Material**: suggested files, WhatsApp / Email send, "Ask Marketing", Sales Requests, Marketing Content | As 60 steps 21–30 | 60 s3 |
| 5.31–5.38 | Marketing Head / Salesperson / Employee | **Happy customers**: Asked, Got it (agreement tick), testimonials in Material, Undo, the Dashboard lines | As 60 steps 31–38 | 60 s4 |
| 5.40 | Marketing Head | Marketing → **Agencies** → New agency; a campaign's Agency | Its page lists the campaign with leads, quality, Hot %, spend, CPL | 62 1–2 |
| 5.41 | Marketing Head | Scope lines (Reels × 3 from the library; Google Ads management × 1 by hand); a library photo "Made by agency / Delivers Reels"; next month Copy | Reels 1 of 3; lines copied | 62 3–5 |
| 5.42 | Marketing Head | Given to the agency → Exit; Taken back → Exit; Reopen | Exit asks why; works after "Taken back" | 62 6 |
| 5.43 | Company Admin | Company Admin → Agencies | The same page, editable | 62 7 |
| 5.44 | Marketing Head | (Claude adds a short last-month line) Dashboard | "<agency>: 1 of 4 … in <last month>." | 62 8 |
| 5.45 | Marketing Head / Company Admin | Bills: add → Waiting; Company Admin decides (Approve with a note on a short month; Send back with a reason → Send again) | The month's delivery beside it; approved bills in the campaign's spend and Marketing Expenses, no edit / delete | 62 9–13 |
| 5.46 | A Marketing user without the Expenses tick | Marketing Expenses | Not allowed | 62 14 |

## Part 6: the smaller items
| # | Who | Do | You should see | Feature |
|---|---|---|---|---|
| 6.1 | Sales Head | Task Management → give a task; a shared task to 2; search "T-1" | "T-0001" by the title (also in My tasks); one number for both; found | 63 1–3 |
| 6.2 | HR / Company Admin | The task settings card (KRA page) | "Tell management after 3 working days overdue"; 2 → kept → back to 3 | 63 4 |
| 6.3 | — / the giver | (Claude back-dates a test task and runs the 9:35 job); then move its due date | Head + Company Admin get "Task overdue 3+ working days" with the number; "Told management" cleared after the move | 63 5–6 |
| 6.4 | Company Admin | Sidebar → **Login log** | Sign-ins with Success, IP, device | 64 1–2 |
| 6.5 | An employee / Company Admin | A wrong password once → Login log "Failed only"; an unknown login | "Wrong password" with the name; the unknown one not in the Company Admin's list | 64 3–6 |
| 6.6 | Super Admin | Login log → Company "Unknown logins" | The unknown attempt | 64 7 |
| 6.7 | Employee / Company Admin | 5 wrong passwords within 15 minutes; the bell; a 6th | "5 failed sign-ins for <name> …"; no second bell | 64 8–9 |
| 6.8 | Company Admin | "Last sign-in per person"; filters; paging | Never-used first; the list follows; 50 a page | 64 10–11 |
| 6.9 | Salesperson / Sales Head | `/hrms/CompanyAdmin/login-log`; Leads | "Only the Company Admin sees the login log."; no delete on leads | 64 12–13 |

## Fix list (after the walkthrough)
*Things found during the walkthrough that are not part of the feature being tested; fixed after it, on the user's word.*
| # | Found at | What | The fix (proposed) | State |
|---|---|---|---|---|
| F1 | 2.3 | Add Lead saves the lead date as a day only (midnight UTC), so a lead made at 5:25 PM shows "5:30:00 AM" | Keep the real time when the date picked is today (a past day keeps 12:00 India time, not 5:30) | **Fixed 19 Dec** ([note](lead-date-time-fix-2026-12-19.md); f1-leaddate 8; a future / impossible day refused too). Browser check next |
| F2 | 2.7 | Fake mobile numbers: our code fills `0000000000` when a lead comes with none (IndiaMART, website form, Google Ads, Facebook, AI Bot, lead import, old-system import: the Lead record requires a mobile); the old system's data has `9999999999` (LD-0001, LD-10725 on test-1), which feature 51 links as one buyer ("Came again"). Replaces the open feature 51 "9999 placeholder" question | **The user's way (19 Dec):** a lead that came with no number keeps its mobile **empty** (no fake number Sales could take as real). The mobile becomes optional for automatic doors; screens say "No number" and hide call / WhatsApp; repeat links, Add Lead's warning, buyers and Duplicates skip empty; a clean-up empties existing 0000000000 (dev, then a production deploy step, with backup + undo). **To decide in its logic note:** Add Lead by hand still needs a mobile? old-system 9999999999-style numbers emptied too? the sweep of everything that uses a lead's mobile | [Logic note](lead-no-number-logic-2026-12-21.md) A–E as recommended; **Built 21 Dec** ([changes](lead-no-number-changes.md), f2-nonumber 51). **Browser-PASSED 21 Dec** ([steps](lead-no-number-test-roadmap.md)) |
| F3 | 2.8 | Location typed by hand in **Edit Buyer** (City, State free text) and in the lead's **Add contact** form, while **Add Lead** picks Country → State → City from lists (and the Leads filter too). Free text makes spellings differ ("Bhopal" / " Bhopal" / "bhopal": the city was saved with a leading space), which splits the Sales Funnel's Region rows | Edit Buyer (and Add contact) use the same Country → State → City pickers as Add Lead; a value already on an old lead that isn't in the lists is kept and shown as it is; spaces trimmed on save | **Fixed 19 Dec** ([note](lead-location-pickers-fix-2026-12-19.md); client only, build OK). **Browser-PASSED 21 Dec** |
| F4 | 2.9 | Mark as Lost / Nurture: text typed under **Other** is kept when a reason from the list is then picked. The box hides, but the text is still sent and saved (LD-13438: History "Nurture until 2027-01-20: Budget next year (ab)"). The same for Lost (lostNote) | Picking a list reason clears the Other text; the server keeps a note only with Other | Reported 21 Dec; fix on the user's word |
| F5 | 3.1 | **The Campaigns page crashed on opening** ("Cannot read properties of undefined (reading 'totals')", CampaignAdsDialog.jsx): the closed Google / Meta day-by-day window read figures it didn't have. In the code since the 16 Dec push, so very likely broken on the live site since 17 Dec | Draw the figures only with data | **Fixed 21 Dec** ([note](campaigns-page-crash-fix-2026-12-21.md)); goes live with the next push |
| F6 | 3.2 | **The New / Edit campaign window can't scroll**: taller than the screen (the new source list + its warnings), its bottom (Owner, Save) is cut off; the user saved with the browser zoomed out | Stop the window at 90% of the screen and scroll inside, like the other Marketing windows | **Fixed 22 Dec** ([note](campaign-form-scroll-fix-2026-12-22.md); one line, client only, compiles). **Browser-PASSED 22 Dec** (Edit at normal zoom scrolls to Save) |
| F7 | 3.6 | **The Owner filter shows names only**: test-1 lists "rahul" twice (the Sales Head and the Marketing Head), which can't be told apart; real staff can share a name too | Show the role in the filter as the campaign form's owner picker already does: "rahul (Sales Head)", "rahul (Marketing Head)" (one line, client only) | **Fixed 22 Dec** (client only, `Campaigns.jsx`: the filter options and the report footer's Owner show "name (role)"; compiles). **Browser-PASSED 22 Dec** (the filter lists "Rahul Pramanik (Company Admin)", "rahul (Sales Head)", "rahul (Marketing Head)") |
| F8 | 3.9 | **The budget decision bell says ₹0**: "META_MASALA-SPICE_UP_LEADS_DEC-2026: ₹0 a month approved by Rahul Pramanik." The budget (₹20,000) and its history are right; the bell is written after the request is cleared, and the saved request object is the same one, so its amount is already empty. Rejections the same ("₹0 a month not approved"). Live since 9 Dec | Copy the request's amount / asker before clearing it (`routes/campaign.routes.js` `decide`) | **Fixed 22 Dec** ([note](budget-bell-amount-fix-2026-12-22.md); f8-budget-bell 11, f47-control 48). **Browser-PASSED 22 Dec** at 3.10 |
| F9 | 3.13 | **Marketing Expenses: the note hidden behind the campaign tag**; and Add spend saved an empty note as the campaign's name (shown twice) | Tags on their own line, the note under it; a note that is only the campaign name not shown again; the server keeps an empty note empty (a spread: "Spread … – …") | **Fixed 22 Dec** ([note](expense-notes-display-fix-2026-12-22.md); f8-budget-bell 15, f47-campaigns 62). **Browser-PASSED 22 Dec** at 3.13 |
| F10 | 3.13 | **Marketing Expenses: a new entry below older ones of the same day**: Add spend saves the day at 12:00 India, Add Expense at 00:00 UTC, so "date, then added" didn't keep a day together | **The user's choice: by expense day.** Order by the India day, then newest added (Marketing Expenses and the campaign's Spend list); Add Expense saves 12:00 India like Add spend | **Fixed 22 Dec** ([note](expense-day-order-fix-2026-12-22.md); f10-expense-order 11; f62-bills 36, f47-campaigns 62, f66 63, f67 33). **Browser-PASSED 22 Dec** (Graphics ₹2,000 added 6:15 pm first among the 22/12 rows) |
| F11 | 3.14 | **Campaigns table wider than the page at 100%**: the actions cell kept 5–7 full-size icon buttons on one line, pushing Delete off the right edge (a sideways scroll) | First try (rows of 3 small buttons) looked worse (overlapping) and was **undone**. **Now:** one **"⋯" button** per line opens a menu of the actions **with their names** (Add spend, Spend list, Link past leads, Google / Meta campaigns, Ads day by day, Edit, Delete; same conditions as before); the menu is non-modal so a dialog opened from it leaves the page clickable (`Campaigns.jsx`, client only) | **Fixed 22 Dec** (compiles). **Browser-PASSED 22 Dec** (fits at 100%; "⋯" lists Add spend, Spend list, Link past leads, Edit, Delete) |

## Log
| Date | Steps | Result | Notes |
|---|---|---|---|
| 19 Dec | 1.1 | Passed | Campaign bells: 7, 50 / 5, Google Ads 50 / 100, Low lead quality 15 / 25 / 20 (screenshot). The lost-reason groups (1.5) shown at their defaults; the user asked what the settings and groups mean: explained |
| 19 Dec | 1.2 | Passed | 3 / 30 / 60 / 150 kept after a reload (screenshot); the database holds them too |
| 19 Dec | 1.3 | Passed | 95 refused for both, "Not saved" with each range (screenshots) |
| 19 Dec | 1.4 | Passed | 7 / 15 / 50 / 100 back (database) |
| 19 Dec | 1.5 | Passed | Seen in the 1.1 screenshot: the Nurture list and the 16 reasons with their default groups |
| 19 Dec | 1.6 | Passed | "Seasonal" added, Junk Enquiry → Other, kept after a reload (screenshot + database) |
| 19 Dec | 1.6 (check) | Passed | The salesperson's Nurture window offers Seasonal (screenshot) |
| 19 Dec | 1.7 | Passed, 1 issue | Both reset after Save. **Found (the user):** "Reset the groups to the defaults" doesn't change the dropdowns on screen until Save + reload (the Nurture reset does). Cause: the button only marks the reset (`lostReset`), it doesn't put the default groups in the dropdowns |
| 19 Dec | 1.7 (fix) | Fixed | The button now fills the dropdowns with the defaults at once ([fix note](lost-groups-reset-fix-2026-12-19.md)); re-check in the browser |
| 19 Dec | 1.8 | Passed | "Found by name (now: Contacted)" / "(now: Quatation Sent)", test-1's own spelling of the stage |
| 19 Dec | 1.9 | Passed | Blender added and moved to the top; saved (10 groups, "Back to the built-in groups" shown) (screenshots + database). The user asked what the Sales Funnel report settings are for: explained |
| 19 Dec | 1.10 | Passed (by Claude, the user's word) | Through the app's save route as test-1's Company Admin (`kit/_reset-groups.mjs`): saved 200, back to the 9 built-in groups; every other rule unchanged (4 h, 7 days, 9:30–18:30, Product Qualified, bells 7 / 50, Nurture and lost groups at their defaults) |
| 19 Dec | 1.11 | Passed | The Sales Head's Lead & Quotation Settings (propose-for-approval): Lead Stage, Source, Business Type, Document Type, Reject Reason, Sales Checklist, Auto-assign + quotation settings; no lead rules card (screenshot) |
| 19 Dec | 1.12–1.18 | **Waiting (client)** | The user, 19 Dec: whose Google key reads a company's Google Ads stays OPEN, to ask the client (likely: each company its own key, set by its Company Admin, as IndiaMART). Built today: one ERP key by the Super Admin + each company's account number (decision B). The card may change, so section B is tested after the answer |
| 21 Dec | F3 check 1–2 | Passed | Edit Buyer on LD-13418: no state → the old city kept in a typed box; Country list full; State Madhya Pradesh → City picker Bhopal; saved (card "Bhopal, Madhya Pradesh, India"). Database: city "Bhopal" (leading space gone), state Madhya Pradesh; history "State: – → Madhya Pradesh" (the space-only city change isn't a history line: feature 53 ignores spaces) |
| 21 Dec | F3 check 3 | Passed | Add contact on LD-13418: Country / State / City pickers (India → Madhya Pradesh → Bhopal); saved: the contact "rahul" in the lead's contacts list with country India, state Madhya Pradesh, city Bhopal; the buyer's own fields unchanged (mobile 9843762892). The user asked why Edit Buyer and Add contact have the same fields: explained (the buyer vs extra people at the buyer). Test contact to remove after the check |
| 21 Dec | F2 check 4 | Passed | LD-0004 (was 0000000000, emptied by the dev clean-up): card "Mobile: No number" (grey); the row's buttons only Email + Meeting (no Call / WhatsApp). Edit Buyer opens with the Mobile box empty |
| 21 Dec | F2 check 5 | Passed | LD-0004 details (eye icon, Company Details): Mobile *No number* |
| 21 Dec | F2 check 6 | Passed | LD-0001 and LD-10725 (were 9999999999): both "Mobile: No number", only Email + Meeting buttons, no Repeat / Came again badge (feature 51 links by mobile only, so their shared email does not link them) |
| 21 Dec | F2 check 7 | Passed | LD-99901 (test lead, no number) → Check Payment → "Upload Error: Add the buyer's mobile number first (Edit Buyer)…". Database: paymentCheckStatus still Not Requested, no payment, no documents, no file left in uploads/lead-documents. (The user also sent a quotation to it on the way, to the made-up ld-99901@noemail.com) |
| 21 Dec | F2 check 8 | Passed | LD-99902 (test lead, no number, payment verified) → Deal Won → checklist → Save & Mark as Won → "Error: Add the buyer's mobile number first (Edit Buyer)…". Database: still Hot / Open, no order, no customer made |
| 21 Dec | F2 check 9–12 | Passed | LD-99901 Edit Buyer: saved with the mobile empty → "Buyer details updated", still *No number* (no history line: nothing changed); 9999999999 → "This isn't a real mobile number…"; 9123400001 → saved, card shows it with Call / WhatsApp back (database: mobile + buyer key 9123400001, history "Mobile: – → 9123400001"); emptied again → "A lead's mobile number can be changed, not removed." (database: number kept) |
| 21 Dec | F2 check 13–14 | Passed | Add Lead with 1111111111 → "This isn't a real mobile number…" (database: no lead with it); LD-99902 quotation preview: no Mobile line (the user). **F2 + F3 browser check COMPLETE.** Test data removed: LD-99901 / LD-99902 with LD-99901's quotation history + draft, the contact "rahul" on LD-13418 |
| 21 Dec | 2.9 | Passed (one finding: F4) | LD-13438 → Nurture until 20 Jan, reason "Budget next year" (database: result Nurture, nurtureReason Budget next year). The "ab" typed under Other first came along: History "…: Budget next year (ab)" → fix list F4 |
| 21 Dec | 2.10 | Passed | Done on LD-13438 (never labelled, follow-up 20 Jan) instead of LD-13427: Call Not Picked → no question (database: stage Call Not Picked, no label); Contacted → "How is this lead? (asked once)" Hot / Warm / Cold, Submit off until picked (screenshot) |
| 21 Dec | 2.11 | Passed | LD-13438: Warm → Submit (database: status Warm, first label Warm; History "status New → Warm" + "stage Call Not Picked → Contacted"); then Product Qualified with no question (screenshot), History "stage Contacted → Product Qualified" |
| 21 Dec | 2.12 | Passed | LD-13432: star → Change status → Hot; Mark as Lost → Quoted Price Is High; the Sales Head reopened it ("open with new pricing", follow-up 25 Dec) → Open, status **Hot** (not Pending). Database: status Hot, first label Hot, result Open; History New → Hot, "Lost: Quoted Price Is High", "Reopened: open with new pricing" |
| 21 Dec | 2.13 | Passed | Nexora Sales Head. LD-0030: "Quotation sent → Order ORD-0065 · ₹35,400 → Billed ₹35,400 → Collected ₹10,000 · ₹25,400 to collect" (exact). LD-0031: "Quotation sent → Order ORD-0066 → Billed Not billed → Collected ₹10,000": no amount because ORD-0066 has no submitted Order Form (the strip's order value comes from it) and no bill; ₹10,000 = its one Verified lead payment (database) |
| 21 Dec | 2.14 | Passed | Nexora: the strip's ⓘ in English and Hinglish (screenshot); LD-0043 (no quotation): no strip; a narrow window (Windows + Left, and narrower): LD-0030's strip wraps "· ₹25,400 to collect ⓘ" onto a second line, nothing cut off |
| 21 Dec | 2.15 | Passed | test-1 Sales Head: Import leads → Download the template → lead-import-template.xlsx: Leads (10 headers), How to fill (15 rows), Salespeople (6 people with email + login name) |
| 21 Dec | 2.16 | Passed | lead-import-walkthrough.xlsx (5 rows, filled by Claude from the template), source Reference. Check: 5 rows, 3 to make, 2 skipped (row 5 "No product needed", row 6 "Repeated in the file (row 2)"), owners 1 from the file + 2 none (auto-assign off); "+91 98760-11221" shown as 9876011221. Import → Done: LD-13449 / LD-13450 / LD-13451, Import Three → testsales employee. Database: all Reference, history "Imported from lead-import-walkthrough.xlsx by rahul"; LD-13450 (email only) has **no mobile** and no buyer key (F2: not 0000000000) |
| 21 Dec | 2.17 | Passed | See in Leads: only LD-13451 / LD-13450 / LD-13449 listed; LD-13451 History "Lead Created · Source Reference · Imported from lead-import-walkthrough.xlsx by rahul". LD-13450 (email only) shows "Mobile: No number" and only Email + Meeting buttons (F2) |
| 21 Dec | 2.18 | Passed | Salesperson 1's bell: "Imported leads: 1 imported lead was given to you (lead-import-walkthrough.xlsx, source Reference)"; clicking it opens Leads with only LD-13451 |
| 21 Dec | 2.19 | Passed | Sales Head: the same file → Check → "A file with this name was imported on 21 Dec 2026 by rahul (3 leads). Importing it again makes those leads again, as repeat buyers."; the preview now counts 2 repeat buyers (rows 2 and 4; row 3 is email-only, buyers match by mobile). Not imported again (database: 1 import, 3 leads). Marketing Head and Company Admin: Import leads opens, Past imports lists today's import (3 made, 2 skipped, Done). **Part 2 COMPLETE** |
| 21 Dec | 3.1 (part) | Sales Head: no Campaigns (no permission on the page). Company Admin: the page **crashed** → fix list F5, fixed; 3.1 to be finished after a reload |
| 21 Dec | 3.1 | Passed (Company Admin) | After the F5 fix the Campaigns page opens for the Company Admin (the GOOGLE_MASALA-SPICE… campaign with "₹10,000 waiting"; No campaign row 175 leads). Marketing Head check still to do. The user asked how campaigns work: explained before 3.2 |
| 21 Dec | Part 3 (paused) | — | The user asked how campaigns work (explained); decided campaign **sources** A–G ([logic](campaign-sources-logic-2026-12-21.md)): several per campaign, picked from a list. **Built 21 Dec** (campaign-sources 20 + 6 regression suites). Part 3 resumes at 3.1 with the new picker |
| 22 Dec | 3.1 | Passed (Marketing Head) | testmarketinghead@gmail.com: Campaigns in the menu and the page opens. With 21 Dec (Sales Head refused, Company Admin opens) **3.1 complete**. Next 3.2 with the new source picker |
| 22 Dec | 3.2 (part) | Saved, recheck by Edit | Source picker: counts (IndiaMART 11,771, Website 468, YouTube 244, Reference 26, Direct Visit 15, IVR 13), ticked go to the top, "No lead has come with…" for Indiamart Direct Enquiries / Facebook Ads / Landing Page 2, "Facebook Ads usually comes from Meta campaigns" (sources roadmap 1–4 passed). The window could not scroll → **F6**, fixed. Saved with Ctrl −: database INDIAMART_ALL-PRODUCTS_ALL-INDIA_LEADS_APR-2026, owner Rahul Pramanik, but start **26 Apr** and all 4 sources (Facebook Ads, Landing Page 2 left ticked) → to correct by Edit (start 1 Apr, untick 2), which also tests the edit history |
| 22 Dec | 3.2 | Passed | Corrected by Edit at normal zoom (F6 passed: the window scrolls). Database: start 1 Apr 2026, sources IndiaMART + Indiamart Direct Enquiries, owner Rahul Pramanik, no end; edit history (Rahul Pramanik) "Start: 26 Apr 2026 → 1 Apr 2026" and "Sources: IndiaMART, Indiamart Direct Enquiries, Facebook Ads, Landing Page 2 → IndiaMART, Indiamart Direct Enquiries" (sources roadmap step 5 passed) |
| 22 Dec | 3.3 | Passed | Add spend ₹1,20,000, Marketing Platform Cost, spread Apr 2026 → Mar 2027, note "IndiaMART yearly subscription". Database: 12 marketing expenses of ₹10,000 on the campaign (one spread group), dated the 1st of each month India time (1 Apr 2026 … 1 Mar 2027), total ₹1,20,000. The campaign line shows Spend ₹10,000 with the period on this month (December's share): right. (Earlier steps had the button names swapped: wallet = Add spend, receipt = Spend list.) |
| 22 Dec | 3.4 | Passed | Link past leads → "8513 linked". Database: 8,513 leads on the campaign (all auto) = every IndiaMart lead since 1 Apr 2026 (0 left, 0 on another campaign, 0 by hand); per month Apr 672 · May 994 · Jun 1,141 · Jul 1,252 · Aug 1,084 · Sep 1,138 · Oct 1,173 · Nov 921 · Dec 138. The 3,246 IndiaMart leads of Dec 2025–Mar 2026 stay out (before the start): why it is less than the picker's 12-month 11,771. Leads are saved as "IndiaMart", the campaign says "IndiaMART": matching ignores case |
| 22 Dec | 3.4 (figures) | Passed | Period This financial year (1 Apr – 22 Dec): Spend ₹90,000 (Apr–Dec, the 3 future months not counted: the FY period ends today), Leads 8,513, Qualified 2,171, Hot % 0.11%, Won 0, CPL ₹11 (90,000 ÷ 8,513), Qualified CPL ₹41 (90,000 ÷ 2,171), ROAS 0×; No campaign now 706 leads. Spend list: 12 entries, ₹1,20,000 in all, 2026-04-01 … 2027-03-01, "Change or delete them on Marketing Expenses" |
| 22 Dec | 3.5 | Passed | Edit → Paused: the line shows Paused; database paused true, history "Paused". Edit → unticked + Ends on 31-03-2027: Live, "2026-04-01 → 2027-03-31"; Edit history (newest first): "Resumed; End: – → 31 Mar 2027", "Paused", "Start: 26 Apr 2026 → 1 Apr 2026; Sources: …" |
| 22 Dec | 3.6 | Passed | Owner filter (after F7): Mine / rahul (Marketing Head) / rahul (Sales Head). The Google campaign has no owner saved: owner = its creator (the Marketing Head), the same rule for the line and the filter. CSV with Mine (period This month after a reload): only the IndiaMART row; columns Campaign, Sources, Owner, Agency, Platform, Status, Starts, Ends, Monthly budget, Spend, Budget used %, Leads, Qualified, Hot %, Hot leads, Labelled leads, Won, Billed (Pakka), CPL, Qualified CPL, Cost per order, ROAS; values Dec: spend 10000, leads 138, qualified 38, hot 0 of 4 labelled, CPL 72.46, Qualified CPL 263.16; footer "Generated 22 Dec 2026, 4:00 pm IST · Period: 1 Dec 2026 – 22 Dec 2026 · Filters: Owner Rahul Pramanik · Source of data: ERP leads" |
| 22 Dec | 3.7 | Passed | Hot % 0.11%, hover "9 Hot of 8513 leads, 409 labelled"; ⓘ in English and Hinglish (screenshots). Database: 409 with a first label (368 Cold, 26 Warm, 15 Hot); of the 15 first-Hot, 6 ended as not-qualified losses (old-system status Junk Enquiry ×2, Not Potential ×3, Duplicate Leads ×1) and don't count: 9 = 4 still Hot + 5 Client Is Not Responding |
| 22 Dec | 3.8 | Passed | Marketing Head: Meta, Masala / Spice, Uttar Pradesh, Leads, from 22-12-2026, budget 20000, source Facebook Ads (only the "no lead in 12 months" warning; no Meta warning since the platform is Meta), ad ids 1234 → META_MASALA-SPICE_UP_LEADS_DEC-2026, Live, Owner rahul, Budget "–" + "₹20,000 waiting" + Withdraw. Database: monthlyBudget 0, budgetRequest 20000 pending by rahul; sources [Facebook Ads], adIds [1234]; owner = the Marketing Head; 1 personal bell "Campaign budget waiting for you" (to the Company Admin) |
| 22 Dec | 3.9 | Passed (bell text wrong → F8) | Company Admin approved: the Meta line shows Budget / month ₹20,000; database monthlyBudget 20000, request cleared, budget history "20000 from 0 approved, asked by rahul, decided by Rahul Pramanik". The Marketing Head's bell "Campaign budget approved" says **₹0** a month → fix list F8 |
| 22 Dec | 3.10 | Passed | Meta campaign: Head asks ₹30,000 → withdrawn; asks ₹50,000 → Company Admin rejects "Too much for December" → budget stays ₹20,000. Head's bell "₹50,000 a month not approved (Too much for December)…" (**F8 browser-passed**; the bell from before the fix still says ₹0). Budget history: ₹50,000 (was ₹20,000) rejected · reason · asked by rahul, decided by Rahul Pramanik; ₹30,000 (was ₹20,000) withdrawn · asked by rahul, decided by rahul; ₹20,000 (was ₹0) approved |
| 22 Dec | 3.11 | Passed | Marketing Head, Meta campaign (budget ₹20,000), Ads Cost by hand (not linked to Meta, so allowed): ₹15,000 → 75%, no bell; +₹5,000 → 100%, "Campaign budget used up" to the Marketing Head and the Company Admin ("… has used 100% of its ₹20,000 December 2026 budget (₹20,000 spent)"); +₹1,000 → 105% in red, no second bell. Database: 3 entries 15000 / 5000 / 1000 Ads Cost; alerts.budgetMonths ["2026-12"]; exactly 2 "used up" bells |
| 22 Dec | 3.12 | Passed | Sales Head: LD-13451 (source Reference) → Campaign change → META_MASALA-SPICE_UP_LEADS_DEC-2026 "(by hand)" with "change"; salesperson 1 (its owner) sees the campaign, no "change". Campaigns (This month): Meta line Leads 1, CPL ₹21,000, Hot % 0%; tiles Spend ₹31,000 (IndiaMART 10,000 + Meta 21,000), Cost per lead ₹177 (31,000 ÷ 175 leads this month) |
| 22 Dec | 3.13 | Passed | Marketing Head: Marketing Expenses → Add Graphics Cost ₹2,000 today, note "Ad creatives for Meta", campaign Meta → the row shows the tag and the note under it (**F9 browser-passed**: IndiaMART rows show "IndiaMART yearly subscription" under the tag; old Meta rows "—"). Totals ₹1,43,000 / 16 entries (Platform 1,20,000 · Ads 21,000 · Graphics 2,000). Database: Meta December spend ₹23,000. **Found:** the new entry sits below the day's older ones: Add spend (Campaigns) saves the date at 12:00 India time, Add Expense at 00:00 UTC (5:30 India), so "date, then added time" doesn't group them as one day → F10 |
| 22 Dec | 3.13 (Campaigns) | Passed | Meta line after the Graphics expense: Spend ₹23,000, Budget used 115%, CPL ₹23,000; IndiaMART (This month) ₹10,000, 138 leads, 38 qualified, CPL ₹72, Qualified CPL ₹263 |
| 22 Dec | Part 3 (paused) | — | Paused before 3.14 (the user moved to an HR fix). Resume at 3.14 through the new "⋯" menu: IndiaMART → Delete refused (has spend); a 2nd IndiaMART campaign from 01-10-2026 → amber overlap warning; delete it |
