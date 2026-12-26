# 81. Marketing rework: campaigns, agencies, bills, Google search (logic note)

*From the client meeting on 26 December 2026. Written the same day. **The decisions A–U below are waiting for the user. No code yet, except the AI Bot webhook (Part 1, point 7), which the user asked for first: [what changed](77-ai-bot-webhook-1-2-changes.md).** It changes parts of features 47 (campaigns), 62 (agencies and their bills) and 66 / 67 (Google Ads and Meta); see "What happens to what is already built".*

*The set-up guide for the client: [81-ads-and-search-set-up-guide.html](81-ads-and-search-set-up-guide.html).*

## What the client asked for
| Point | What the client said | What it means for the ERP |
|---|---|---|
| **Campaigns** | Why do we make a campaign by hand, when the API can fetch it? The Ads tab still leaves manual work | Meta and Google campaigns appear by themselves, with nothing to link |
| **IndiaMART** | It's a subscription: we pay and get leads | Not a campaign, but a subscription with a cost per month |
| **Agencies** | Give them a login: the Marketing Head asks, the Company Admin approves, with all pages or only some. They upload media for approval, as our own people do. **Main aim: no data and no strategy is lost when an agency leaves** | A login of their own, and the strategy kept in the ERP |
| **Bills** | Accounts will pay them | After the approval a bill goes on to Accounts |
| **Google console** | For SEO, and to set up its API | Google Search Console: what people searched before they reached the website |

**Good to know:**
- The ad accounts and the Search Console are the client's own; agencies run them.
- Leads reach the ERP through the client's AI tool, which filters them first. IndiaMART sends its leads to that tool too. So the ERP's own lead connections stay off, or a lead would arrive twice.
- The client hasn't connected the ads accounts yet.

---

## Part 1. Campaigns come from Meta and Google
### Today
- A campaign is typed in (name, platform, product, region, dates, budget, sources, ad ids). Then the Meta / Google campaigns are linked to it by hand, so that their cost becomes its spend.
- A new lead finds its campaign by its source, and by an ad id where someone typed one in.
- The settings take one ad account per platform, and the first pull reads the last 90 days.

### The proposal
1. **The pull makes the campaign.** Every campaign in the Meta / Google account gets its own campaign in the ERP by itself, and stays the same as there.

   | From Meta / Google (not changeable in the ERP) | Filled in by Marketing, only if wanted |
   |---|---|
   | Name, status, start and end, budget, objective | Product and region (suggested from the name), owner, notes |

   - Deleted in Meta / Google: it shows as Ended here, and its figures stay. Running campaigns come first on the page; ended ones are behind a filter.
   - Two campaigns may have the same name; the platform's number is shown beside it.
   - A campaign linked by hand before keeps its link. No second one is made.
   - While a platform isn't connected, its campaigns can still be typed in, as now.
2. **The first pull reads three years back** (today 90 days). Meta and Google give daily figures for 37 months and nothing older. So everything the present agencies did in that time is saved from the first day.
   - **Cost for the books starts later:** cost entries are made only from a "count spend from" date on the settings page (suggested: the 1st of the month of connecting). Older cost is shown on the campaign's page, and doesn't change past months' expenses.
3. **By hand only where there is no API:** exhibition, website, SEO, other. A short form.
4. **What goes away for Meta and Google:** the campaign form, the link windows, the "Not linked" list, the ad id boxes, "Link past leads", and the "out of step" bell (it can't happen any more).
5. **When it refreshes:** every hour from 8 am to 8 pm, the full run each morning, and "Pull now".
6. **More than one ad account per platform:** a list instead of one box. Each has its own On / Off, test and last pull.
7. **Which campaign a lead belongs to,** in this order:
   1. the campaign, ad set or ad number the lead carries, whatever its source is called;
   2. else the campaign's exact name (from its own field, or the part after the dash in the source, if that turns out to be the campaign's name);
   3. else "Campaign not known". It can be picked by hand on the lead. The ERP doesn't guess from the source: a source can't tell two campaigns apart.
   - This needs the AI tool to send the numbers. **Built on 26 December:** the webhook has fields for them, and the tool's guide is version 1.2.
   - Leads already in the ERP carry no number and stay "not known", unless the tool sends them again with their ad (guide 1.2).
8. **Two costs side by side.** Example, one campaign in one month:

   | | | |
   |---|---|---|
   | Spend, before GST | ₹50,000 | |
   | Leads by Meta's own count | 200 | ₹250 each |
   | Leads that passed the AI tool and reached the ERP | 30 | ₹1,666.67 each |
   | Passed | 15% | |
   | Orders | 3 | ₹16,666.67 each |
   | Billed | ₹12,00,000 | ROAS 24× |

   - A low "passed" share says that the campaign brings the wrong people, even when Meta's own cost per lead looks good.
   - Until the AI tool sends the numbers, the ERP's side shows "–" and says why, not 0.
   - A campaign made for chats or calls counts what Meta itself calls its result, not form leads.
   - Billed and ROAS are seen by the same people as today.
9. **Money control: one monthly limit per platform,** set by the Company Admin. A change asked for by the Marketing Head waits for approval.
   - Bells at 80% and at 100%. Example: a limit of ₹60,000 rings at ₹48,000 and at ₹60,000 (before GST).
   - It takes the place of the monthly budget per campaign for Meta and Google. Hand-made campaigns keep theirs.
   - **The ERP only reads, so it can't stop an ad.** Meta has its own spending limit on the account that does.
10. **Bells:**
    - new: Meta / Google counts leads, but none of them reached the ERP;
    - "no new leads" now goes by the platform's own count, and only for campaigns made for leads;
    - as today: cost per lead jumped, an ad was refused, delivery dropped.

## Part 2. The strategy is kept
**The worry:** an agency improves a campaign for a year, then leaves, and the next one starts from zero. Three things prevent it:

1. **The account is the client's.** Its campaigns, audiences, ads and what Meta / Google have learned stay there when the agency's access is removed. The next agency gets access to the same account. That's why the client's guide starts with checking who owns each account.
2. **The ERP's own copy, every day,** in case something is changed or deleted there:

   | | Meta | Google |
   |---|---|---|
   | Set-up | Audience (places, ages, interests, the names of saved audiences), placements, budget, bidding, goal | Type, places, times, budget, bidding |
   | Words | The ad's texts, headline, button, link | Keywords, excluded keywords, what people really typed, ad texts |
   | Pictures | Downloaded and kept | Kept where Google gives them |
   | Results | Per day; per month by age, gender, state and placement | Per day; per keyword |
   | Who changed what | From Meta's activity list | From Google's change list, which goes only 30 days back: it is read every day |

   - **A new version is kept only when something changed,** so the campaign's page shows how it grew. Beside each change stand the 14 days before and after. Example: "12 March: daily budget ₹1,000 → ₹1,500, Gujarat added. Cost per lead before ₹310, after ₹240."
   - **Kept for good.** Today the daily figures are removed after 25 months.
   - **Meta and Google don't give:** the people inside an audience, the original video files (the agency uploads those to the library), and the reasons for a change.
3. **The agency's monthly note:** what was changed, why, and what comes next (Part 3).

## Part 3. Agencies get a login
### Today
An agency has a page (details, promised and delivered work per month, what was given to it, bills, exit), but no login. That was the client's answer on 9 December; it has changed now.

### The proposal
1. **One login per person,** not one shared by the whole agency. The Marketing Head fills in the name, email, first password and pages; the login works once the Company Admin approves it ("Waiting for you").
   - More pages later need the approval again. Fewer pages, or stopping a login, work at once.
   - **Kept apart from the staff's logins:** an agency's person never appears in HR, attendance, tasks or any staff list, and no staff page opens for them. They use the same login screen and get their own short menu.
2. **Pages, ticked per agency:**

   | Page | What the agency does there | At first |
   |---|---|---|
   | Campaigns | Sees the campaigns it runs: spend, the platform's leads, cost per lead, versions | On |
   | Plan and notes | Writes the monthly note, answers questions | On |
   | Library | Uploads (waits for approval, as today), sees its own files and the approved ones | On |
   | Monthly work | Sees promised and delivered | On |
   | Bills | Uploads its bill, sees where it stands | On |
   | Google search | Words, clicks and pages of the website | SEO agency only |
   | Lead quality | Numbers only: how many passed, were Hot, were lost and why | Off |

   - **"All of marketing" means these seven pages.** Never shown to an agency: buyers' names and phone numbers, other agencies, orders and billed money, staff pages.
3. **Which agency runs what is set on the ad account, with dates.** Every campaign follows its account; one campaign can be given to another agency.
   - The past stays with the agency that ran it. Example: one campaign spent ₹30,000 in March under agency A and ₹20,000 in April under agency B. A's page shows ₹30,000 and B's ₹20,000.
   - So a change of agency is one date on the account, and no campaign has to be touched.
4. **The monthly note** has three questions: what did you change, why, what comes next. The Marketing Head marks it read, or asks back. The month's bill can be sent only when its note is in.
5. **When an agency leaves:**
   - "Exit" stops all its logins at once. Its files, notes, figures and bills stay.
   - The list of what was given to it stays as today. For Meta the ERP can also check whether the agency still has access to the ad account; for Google that is checked by hand.
   - The page reminds of two things before the access is removed: if Google Ads is billed through the agency's own manager account, the billing is changed first, or the ads stop; and the company's own login must be a verified owner in Search Console, or everybody else loses access there too.
   - **A hand-over page** is made for the next agency: its predecessor's campaigns with results, the audiences, keywords and ads that worked best, the changes that helped, all monthly notes and the approved media. The next agency sees it only when the Marketing Head or the Company Admin opens it to them.

## Part 4. Bills go to Accounts
### Today
Marketing types an agency's bill, the Company Admin approves it, and it ends there. The payment is outside the ERP.

### The proposal
1. **An agency's bill:** agency uploads → Marketing Head checks → Company Admin approves → Accounts pays.
   - The bill has its number, date, month, amount, GST and the PDF. The same number can't be entered twice for one agency.
   - Each of the three can send it back with a reason.
   - Promised and delivered work of the month stand beside it, as today.
   - For an agency without a login the Marketing Head enters the bill. Where there is no Marketing Head, the Company Admin does that step.
2. **In Accounts:** a page "Marketing bills" next to Vendor Payments, with a bell. The payment window is the vendors' one: date, bank account, mode, reference, slip. Part payments are possible. A payment above the bank's balance in the ERP is refused, as for vendors.
   - Example: fee ₹40,000 + GST ₹7,200 = ₹47,200 to pay. The marketing cost is ₹40,000, counted once. The GST also shows on the GST & TDS page.
   - **TDS:** on purchases the client wants none (12 October). An agency's fee is a service, so the window has a TDS box that Accounts may leave empty. With ₹800 typed there, ₹46,400 is paid and the bill is closed.
3. **Meta and Google: money put into the account.** There is no bill to approve; the Company Admin's monthly limit is the OK.
   - Accounts records each payment with date, bank, amount and receipt. **It isn't counted as a cost again:** the cost is the daily spend the ERP already reads.
   - **The ERP shows the money left** (paid minus spent, with GST). Example: paid ₹59,000 (₹50,000 + 18% GST); spent ₹42,000, which is ₹49,560 with GST; left ₹9,440, enough for ₹8,000 of ads. At ₹2,100 a day that lasts about 3.8 days. Accounts gets a bell when less than 3 days are left.
   - Each month the platform's invoice is compared with what the ERP read. A difference above ₹100 or 1% is shown.
4. **Subscriptions** (IndiaMART, TradeIndia, tools): a list with plan, start, end, amount, GST. The Marketing Head enters one, the Company Admin approves, Accounts pays once.
   - The cost is spread over its months. Example: ₹1,20,000 a year → ₹10,000 a month. Divided by the month's leads from that source it gives their cost per lead.
   - Bells 30 and 7 days before the end.
5. **Small costs** (shooting, printing) stay in Marketing Expenses as today.

## Part 5. Google search (SEO)
- **A new page in Marketing:** clicks, times shown and average position; the words people typed; the pages they landed on; words gained and lost; searches for the company's own name apart from the rest. Beside them stands the SEO agency's monthly fee.
- **Read every morning,** with the same Google key as Google Ads, read only. Google's figures come 2–3 days late. The first time all 16 months that Google keeps are read; after that the ERP keeps them for good.
- **Seen by** the Company Admin and whoever has the page's tick in Marketing; the SEO agency through its own page.
- **Google hides rare searches,** so the words add up to less than the total. The page says so.
- **Not possible with this API:** links from other websites, page speed, penalties.

---

## What happens to what is already built
| Built | From now on |
|---|---|
| Campaigns page | Stays. Meta and Google campaigns appear by themselves; the form is only for the rest |
| Ads tab, link windows, "Not linked" list | The figures move into the Campaigns page. The windows and the list go |
| Daily cost entries ("Ads Cost", locked) | Stay as they are, so every report that reads spend goes on working |
| Budget per campaign with approval | Stays for hand-made campaigns. One limit per platform for Meta and Google |
| Agencies: page, monthly work, given / taken back | Stay |
| Agency bills with the Company Admin's approval | Stay. The Marketing Head's check comes before, Accounts' payment after |
| Library and its approval | Stay. The agency's uploads go the same way |
| Marketing Expenses | Stay, for small costs |
| Walkthrough steps 5.40–5.46 | Not done now. This feature gets its own test |

## Decisions for you (my recommendation first)
| | Question | Recommendation |
|---|---|---|
| **A** | Meta / Google campaigns | **Made and updated by the pull; nobody types or links them** |
| **B** | What Marketing can fill in on them | **Product, region, owner, notes.** The rest comes from the platform |
| **C** | Campaigns by hand | **Only exhibition, website, SEO, other.** IndiaMART and TradeIndia become subscriptions |
| **D** | How far back the first time | **Three years of figures;** cost entries only from the "count spend from" date |
| **E** | A lead's campaign | **By its number, then the exact name, else "not known".** Not guessed from the source |
| **F** | Cost per lead | **Both: the platform's count and the ERP's, with the share that passed** |
| **G** | Money control | **One monthly limit per platform by the Company Admin,** bells at 80% and 100% |
| **H** | Refresh | **Hourly 8 am to 8 pm, plus the morning run** |
| **I** | Ad accounts | **Several per platform** |
| **J** | The strategy copy | **As listed in Part 2, a new version only when something changed, kept for good** |
| **K** | An agency's login | **Kept apart from the staff's; one per person** |
| **L** | Who gives it | **The Marketing Head asks, the Company Admin approves;** more pages need the approval again |
| **M** | "All of marketing" | **The seven pages above.** Never buyers' details, orders, billed money, other agencies or staff pages |
| **N** | Which agency runs what | **On the ad account, with from and to dates;** a single campaign can differ |
| **O** | The monthly note | **Three questions, and needed before the month's bill** |
| **P** | An agency leaves | **Exit stops the logins at once; a hand-over page for the next one** |
| **Q** | A bill's way | **Agency → Marketing Head → Company Admin → Accounts** |
| **R** | Paying it | **"Marketing bills" in Accounts, part payments, a TDS box that may stay empty** |
| **S** | Meta / Google payments | **Recorded by Accounts, not counted as cost again; money left, and a bell at 3 days** |
| **T** | Subscriptions | **Own list, cost spread per month, bells 30 and 7 days before the end** |
| **U** | The order of building | **The five slices below** |

## The slices
| | What | Size |
|---|---|---|
| **1** | Campaigns from Meta and Google, several accounts, three years back, the lead's campaign (webhook + guide 1.2), two costs, limits, bells | Large |
| **2** | The strategy copy and its versions. Soon after 1, because Google's change list goes only 30 days back | Medium |
| **3** | Agencies: logins, pages, dates on the accounts, notes, exit, hand-over | Large |
| **4** | Bills to Accounts, Meta / Google payments, subscriptions | Large |
| **5** | Google search | Medium |

**It can start before the client connects the accounts:** built and tested with sample replies, as features 66 and 67 were, then a short real test when the access is there.

## Not in this
- Making, changing or stopping an ad from the ERP: it only reads.
- Buyers' details from Meta's or Google's lead forms: leads come through the AI tool.
- Other platforms' APIs (LinkedIn, YouTube's own figures).

## To ask the client (facts only; the first slice doesn't wait for them)
1. Which ad accounts there are on Meta and Google, which agency runs each, and since when.
2. **Who pays Meta and Google today:** the client by card or top-up, or the agency? If an agency pays and puts it on its bill, that part must not be counted a second time.
3. IndiaMART and TradeIndia: plan, start, end, amount.
4. Should an agency see how many orders came from its leads? My recommendation: no.
5. Does Accounts deduct TDS from an agency's fee?

**For the AI tool's developer:** [guide 1.2](77-ai-bot-webhook-guide.html) asks for the ad's number with each lead, and for the name after the dash in the source to be sent in its own field.

## Our own part, before Google can be connected
1. A Google Cloud project with the **Google Ads API** and the **Google Search Console API** turned on.
2. "Apply for access" (Explorer) on the project's Google Ads API page.
3. A service account with a JSON key. A Google organization made after 3 May 2024 blocks such keys by default, so a plain Google account is easier.
4. The Super Admin saves the key in the ERP (Settings → Ads reporting). From then on the client sees the address to add, as the guide says.

## Found while reading the code (for the plan)
| Finding | What it means |
|---|---|
| A campaign's name must be unique in the company | Must be loosened for campaigns made by the pull |
| The settings hold one account per platform, but every stored figure already carries its account | Several accounts need a new settings form, and no change to the stored figures |
| Meta's leads are counted from form and website leads only | Campaigns made for chats or calls would show 0: use Meta's own "results" |
| The AI tool's extra fields were ignored | Done on 26 December: the webhook saves the ad (guide 1.2) |
| A purchase bill without an order exists, but it needs an item from the Item Master and counts as a purchase | An agency's fee is neither, and agencies would turn up in the vendor lists. So marketing bills are their own record, with the vendors' payment window |
| The profit figures count marketing expenses, not purchase bills or payments | The cost stays the one marketing expense it is today; paying it adds nothing |

*Facts checked on the platforms' own pages on 26 December 2026: [Meta, 37 months](https://developers.facebook.com/documentation/ads-commerce/marketing-api/reference/ad-campaign/insights), [Google Ads, 37 months](https://support.google.com/google-ads/answer/15188209?hl=en), [Google's change list, 30 days](https://developers.google.com/google-ads/api/docs/change-event), [Search Console API](https://developers.google.com/webmaster-tools/v1/searchanalytics/query).*
