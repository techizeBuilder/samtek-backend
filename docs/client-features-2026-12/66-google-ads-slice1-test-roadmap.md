# Feature 66 slice 1: Google Ads reporting, browser test steps
Before you start, reload the app. **Part A** can be done now on dev. **Part B** needs a Google Cloud project (ours); **Part C** needs the client's access.

## Part A: the screens (dev, now)
| # | Sign in as | Do | You should see |
|---|---|---|---|
| 1 | The Company Admin (test-1) | Company Settings → Integrations → "Google Ads reporting" | "Not set up for the ERP yet (Super Admin)"; the form; Test connection / Pull now greyed until saved |
| 2 | Same | Type 123-456-789, switch on, Save | "has 10 digits" |
| 3 | Same | Type 123-456-7890, switch on, Save; then Test connection | Saved; Test: "not set up for the ERP yet … the Super Admin saves the ERP's Google key" |
| 4 | The Super Admin | Settings → "Ads reporting" | "Not saved yet", the upload / paste box, the steps |
| 5 | Same | Paste `{"type":"x"}`, Save key | "This is not a service account's key file" |
| 6 | The Company Admin | Pull now; then the health card at the top | Pull now: "not set up for the ERP yet …"; the card's "Google Ads reporting" row: "Failed once" with that message; its leads columns "–" |
| 7 | Same | Switch it off, Save | The health row goes "off" |

## Part B: with Google (when you make the Cloud project)
| # | Who | Do | You should see |
|---|---|---|---|
| 1 | You | Make the Cloud project, turn on the Google Ads API, make a service account and download its JSON key | – |
| 2 | The Super Admin | Settings → Ads reporting → upload the key, Save | "Saved", the service account's email |
| 3 | You | Make a Google Ads **test** manager account with a test account under it, and add the service account's email to the test account | – |
| 4 | The Company Admin | Enter the test account's number, Save, Test connection | "Connected: … (a test account: no real figures)" |
| 5 | Same | Pull now | "16 Sep – 14 Dec: N campaigns …" (figures zero: test accounts serve no ads) |
| 6 | Same | Pull now again at once | "wait a little" (10 minutes) |

## Part C: the client's account (when they add the email)
| # | Who | Do | You should see |
|---|---|---|---|
| 1 | You | Apply for **Explorer** on the project's Google Ads API page | Approved (usually automatic) |
| 2 | The client's Google Ads admin | Add the service account's email as **Read only** | – |
| 3 | The client's Company Admin | Their account number (and the agency's manager number, if they reach it through one); Save; Test connection | "Connected: <their account name>", INR |
| 4 | Same | Pull now; next morning after 6:30, the tab again | Campaigns / ads counted; yesterday's spend matches Google Ads (before GST) |

## Log
- (empty)
