# Feature 67 slice 1: browser test steps
- **Reload the app first. On dev test-1, as the Company Admin** (rahulpramanik007007@gmail.com).
- **No real Meta access yet.** A made-up token makes Meta itself refuse it. That proves the real call and our wording; the figures are tested with sample replies (f67-meta-connect).

| # | Do | You should see |
|---|---|---|
| 1 | Company Settings → Integrations → **Meta ads reporting** | The card: the note on what to do in Meta, On / Off, Ad account id, System User token ("No token saved yet"), Test connection / Pull now greyed |
| 2 | Switch on, type `act_1234567890`, no token → Save | Refused: "fill in the ad account id and the System User token" |
| 3 | Paste a made-up token (e.g. `EAAZzMadeUpToken1234567890abcdef`) → Save | Saved; the id shows as 1234567890; the token box: "Saved <time>: type a new one to replace it"; the token is never shown |
| 4 | Reload the page | The token still "saved", never shown |
| 5 | **Test connection** | Red: "Meta refused the token: it has expired, is wrong, or was removed…" (Meta's real answer to a made-up token) |
| 6 | **Pull now** | Red, the same reason. Integration health card: "Meta ads reporting" failed, with that reason (no leads column) |
| 7 | Pull now again at once | "A pull ran less than 10 minutes ago…" |
| 8 | Token → **Remove** → Save | Switched off, "No token saved yet" |
| 9 | (When the client gives access) their ad account id + System User token → Test connection | "Connected: <their account>"; Pull now brings the campaigns / ad sets / ads |

## Log
- 19 Dec: built. f67-meta-connect 53, full build OK. Regression: f66-google-connect 51, f66-google-use 63, f66-alerts 36, f50-health 45, all passed. Browser test next.
