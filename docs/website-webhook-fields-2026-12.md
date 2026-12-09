# Website webhook — full field list (3 Dec 2026)

Plain-language reference for the webhook the company's website inquiry form posts to. Written so
whoever maintains the website form knows exactly what to send, and so anyone reading the Lead
later knows where each value came from. The endpoint itself and its auth were already live; this
note adds five new fields the website can now send.

---

## 1. The endpoint

```
POST /api/leads/website-webhook?q=<website API key>
```

- **No login required** — the website's server calls this directly. It authenticates instead with
  the `q` query-param key (a copy-paste value shown in **Company Settings → Integrations → Website**,
  on the "Webhook URL" line).
- The same key can be saved by more than one company; a single form submission then creates one
  Lead **per company** that saved it (see `fanOutLeadToCompanies` in `leadController.js`).
- **Every submission creates a new Lead** — there is no dedup against a repeat visitor. That matches
  how the old PHP website worked.
- **Response shape:** `{ success, message, leads: [{ leadId, companyId, leadCode }, ...] }` — not a
  single top-level `leadId`/`leadCode`.

Code: `receiveWebsiteWebhook` in `server/controllers/leadController.js`.

---

## 2. Fields the form can send

Each field can be sent either as a plain key (e.g. `"name"`) or, for compatibility with the old
PHP form's field naming, as `"form_field-name"`. Either works; plain keys are the ones to use for
anything new.

| Field to send | Alternate key | Required? | Lands on the Lead as | Notes |
|---|---|---|---|---|
| `name` | `form_field-name` | one of name/mobile/email | `contactPerson`, and `companyName` if `company_name` is blank | Person filling the form |
| `mobile` | `form_field-mobile` | mobile or email needed | `mobile` | |
| `email` | `form_field-email` | mobile or email needed | `email` | |
| `product_service` | `form_field-product_service` | no (defaults to "General Enquiry") | `productRequired` | |
| `describe_requirement` | `form_field-describe_requirement` | no | `describeRequirements` | Free-text message |
| `city` | `form_field-city` | no | `city` | |
| `state` | `form_field-state` | no | `state` | |
| `country` | — | no (defaults to "India") | `country` | |
| **`company_name`** | `form_field-company_name` | no | `companyName` | **New.** The client's company name. Falls back to `name` if left blank. |
| **`industry`** | `form_field-industry` | no | `industry` | **New.** Which industry the client is in. |
| **`capacity`** | `form_field-capacity` | no | `capacity` | **New.** The capacity they need, e.g. `"50kg/hr"`. Free text, not a number — units vary by product. |
| **`budget`** | `form_field-budget` | no | `budget` | **New.** What they're looking to spend. Free text. |
| **`purchase_timeline`** | `form_field-purchase_timeline` | no | `purchaseTimeline` | **New.** When they plan to buy, e.g. `"1-3 months"`. Free text. |
| **`source`** | `form_field-source` | no | `source` | **New (9 Dec 2026).** Where the lead came from, e.g. `"Google Ads"`, `"Facebook"`, `"Organic"`. Free text. Defaults to `"Website"` if left blank. |

At least one of `mobile` / `email` must be sent — the webhook rejects the request with a 400 if
both are blank. Every other field, including `source` and the five fields added 3 Dec 2026, is
optional: if the website doesn't collect a value yet, just don't send that key (or send it blank).

---

## 3. Example payload

```json
{
  "name": "Rakesh Sharma",
  "mobile": "9876543210",
  "email": "rakesh@example.com",
  "company_name": "Sharma Foods Pvt Ltd",
  "industry": "Food Processing",
  "product_service": "Packaging Machine",
  "capacity": "50kg/hr",
  "budget": "15-20 Lakh",
  "purchase_timeline": "1-3 months",
  "describe_requirement": "Need an automatic pouch packing line for namkeen.",
  "city": "Indore",
  "state": "Madhya Pradesh",
  "source": "Google Ads"
}
```

---

## 4. Where this is used today

The five fields added 3 Dec 2026 are stored on the Lead record only — `industry`, `capacity`,
`budget`, `purchaseTimeline` in `server/models/Lead.js`. They are **not shown anywhere on the
Leads / Sales screens yet**; that's deliberate, for a later change once it's decided how they
should appear there.

`source` (added 9 Dec 2026) is different: it's an existing Lead field already shown and
filterable on the Leads screen (`Leads.jsx`), so a value sent here is visible immediately —
no UI work needed. If the website doesn't send `source`, the lead still shows up as `"Website"`,
same as before this field existed.
