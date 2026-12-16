// Feature 66 (15 Dec 2026): the Google Ads API, read only. docs/client-features-2026-12/66-google-ads-slice1-plan.md
//   - accessToken(): the ERP's service account signs a JWT (RS256) and trades it for an access token at Google's token
//     address; kept until 5 minutes before it runs out.
//   - searchStream(): one GAQL report (POST /vNN/customers/{id}/googleAds:searchStream); the manager account, when one is
//     used, goes in login-customer-id. No developer token: Google retired them on 9 Sep 2026 (access is the Cloud
//     project's level now; a token sent is ignored).
//   - Every failure becomes a GoogleAdsError with a code and a message in plain words (explain()).
// fetchImpl can be passed in: the tests answer with sample replies shaped as Google's documented ones.
import jwt from 'jsonwebtoken';

export const API_VERSION = 'v26'; // the latest on 15 Dec 2026 (works until about Nov 2027); moving on is a yearly task (decision M)
const API = 'https://googleads.googleapis.com';
const SCOPE = 'https://www.googleapis.com/auth/adwords';

export class GoogleAdsError extends Error {
  constructor(code, message, detail = '') { super(message); this.code = code; this.detail = String(detail || '').slice(0, 300); }
}

const tokens = new Map(); // client email → { token, until }
export const clearTokenCache = () => tokens.clear();

async function timed(fetchImpl, url, opts, ms) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try { return await fetchImpl(url, { ...opts, signal: ac.signal }); } catch (e) {
    throw new GoogleAdsError('unreachable', 'Google could not be reached (no answer in time). It will be tried again at the next pull.', e.message);
  } finally { clearTimeout(t); }
}

/** An access token for the ERP's service account (cached). */
export async function accessToken(key, { fetchImpl = fetch, now = Date.now() } = {}) {
  const hit = tokens.get(key.client_email);
  if (hit && hit.until > now) return hit.token;
  const iat = Math.floor(now / 1000);
  let assertion;
  try {
    assertion = jwt.sign({ iss: key.client_email, scope: SCOPE, aud: key.token_uri, iat, exp: iat + 3600 }, key.private_key, { algorithm: 'RS256', ...(key.private_key_id ? { keyid: key.private_key_id } : {}) });
  } catch (e) { throw new GoogleAdsError('key', 'The ERP\'s Google key can\'t sign in (Super Admin: paste the key file again).', e.message); }
  const res = await timed(fetchImpl, key.token_uri, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
  }, 30000);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) {
    throw new GoogleAdsError('key', 'Google refused the ERP\'s key (Super Admin: check the key, or make a new one).', body.error_description || body.error || `HTTP ${res.status}`);
  }
  tokens.set(key.client_email, { token: body.access_token, until: now + Math.max(60, (Number(body.expires_in) || 3600) - 300) * 1000 });
  return body.access_token;
}

/** Google's error reply → a GoogleAdsError in plain words. */
export function explain(status, body, text = '') {
  const err = (Array.isArray(body) ? body[0]?.error : body?.error) || {};
  const codes = [];
  for (const d of err.details || []) for (const e of d.errors || []) for (const [k, v] of Object.entries(e.errorCode || {})) codes.push(`${k}.${v}`);
  const has = (s) => codes.some((c) => c.endsWith(`.${s}`));
  const said = String((err.details || []).flatMap((d) => (d.errors || []).map((e) => e.message)).find(Boolean) || err.message || text || `HTTP ${status}`).slice(0, 200);
  if (has('USER_PERMISSION_DENIED')) return new GoogleAdsError('permission', 'Our email is not added to this Google Ads account yet (or not through that manager account). Ask its admin to add it as a Read-only user.', said);
  if (has('CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION') || has('DEVELOPER_TOKEN_NOT_APPROVED')) return new GoogleAdsError('notApproved', 'The ERP\'s Google project is not approved for real accounts yet (Explorer access is pending). Test accounts work meanwhile.', said);
  if (has('CUSTOMER_NOT_FOUND') || has('INVALID_CUSTOMER_ID') || status === 404) return new GoogleAdsError('notFound', 'No Google Ads account with this number.', said);
  if (has('CUSTOMER_NOT_ENABLED')) return new GoogleAdsError('disabled', 'This Google Ads account is not active (cancelled, or its setup was never finished).', said);
  if (has('REQUESTED_METRICS_FOR_MANAGER')) return new GoogleAdsError('manager', 'This is a manager account: give the number of the advertiser account under it, and this one as the manager number.', said);
  if (codes.some((c) => c.startsWith('authenticationError.')) || status === 401) return new GoogleAdsError('key', 'Google refused the ERP\'s sign-in (Super Admin: check the key).', said);
  if (status === 429 || err.status === 'RESOURCE_EXHAUSTED' || codes.some((c) => c.startsWith('quotaError.'))) return new GoogleAdsError('limit', 'Google\'s daily limit for the ERP was reached: it will be tried again at the next pull.', said);
  return new GoogleAdsError('google', `Google said: ${said}`, said);
}

/** One GAQL report → its rows (every batch of the stream together). */
export async function searchStream(key, customerId, query, { managerId = '', fetchImpl = fetch } = {}) {
  const token = await accessToken(key, { fetchImpl });
  const res = await timed(fetchImpl, `${API}/${API_VERSION}/customers/${customerId}/googleAds:searchStream`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(managerId ? { 'login-customer-id': managerId } : {}) },
    body: JSON.stringify({ query }),
  }, 60000);
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = null; }
  if (!res.ok) throw explain(res.status, body, text.slice(0, 200));
  const batches = Array.isArray(body) ? body : body ? [body] : [];
  return batches.flatMap((b) => b?.results || []);
}
