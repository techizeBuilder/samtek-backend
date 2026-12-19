# Feature 77: browser test steps
- **Reload the app first. On dev test-1.** Company Admin: rahulpramanik007007@gmail.com; Sales Head: testsalesadmin@gmail.com.
- **Sending a test lead** (instead of the bot), from a terminal; put the key from step 2 in place of `KEY`:
  ```
  curl -X POST http://localhost:5000/api/leads/ai-bot-webhook -H "Content-Type: application/json" -H "X-Api-Key: KEY" -d "{\"botLeadId\":\"test-1\",\"contactPerson\":\"Test Buyer\",\"mobile\":\"9811122233\",\"productRequired\":\"Aata Chakki\",\"source\":\"IndiaMART\",\"label\":\"Hot\",\"summary\":\"Wants a chakki before Holi.\"}"
  ```

| # | Who | Do | You should see |
|---|---|---|---|
| 1 | Company Admin | Company Settings → Integrations | A new **AI Bot** tab |
| 2 | Company Admin | AI Bot → switch on, **Generate**, Save → **Show URL** | Saved; a green dot on the tab; the URL ends `/api/leads/ai-bot-webhook?q=…` |
| 3 | — | Send the curl above | `{"success":true,"results":[{"botLeadId":"test-1","result":"created","leadCode":"…"}]}` |
| 4 | — | Send it again | `"result":"exists"` with the same lead code |
| 5 | Sales Head | Leads | The lead: Source "IndiaMART · via AI Bot", an **AI: Hot** chip, status **New** |
| 6 | Sales Head | Open it | The chip beside the code; the note "Wants a chakki…" by AI Bot; the history "Created by the AI Bot" |
| 7 | Sales Head | Filters → **AI label** → AI: Hot | Only the bot's Hot leads; "Any AI Bot lead" shows all of them |
| 8 | Sales Head | Auto-assign → By source → **AI Bot** → a salesperson; send a new lead (`botLeadId` test-2) | That salesperson gets it |
| 9 | Company Admin | Integrations → the health card | **AI Bot**: Working, leads today counted |
| 10 | — | Send `{"botLeadId":"test-3"}` | `"result":"failed"`, "Mobile or email is required" |
| 11 | Company Admin | Switch AI Bot off, Save; send again | HTTP 401 "Invalid or switched-off AI Bot key" |

## Log
- 18 Dec: built. f77-aibot 42, regression (f50-retry, f50-health, f49-autoassign, f49-doors, f51-repeat) green, full build OK. Browser test next.
