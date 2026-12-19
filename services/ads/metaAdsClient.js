// Feature 67 slice 1 (19 Dec 2026): the Meta Marketing API, read only. docs/client-features-2026-12/67-meta-ads-slice1-plan.md
//   (batch F decisions N, O: 66-67-batch-f-ads-api-logic.md).
//   - graphGet(): a list (GET …/edge), every page followed (paging.next), the token as a Bearer header — never in the
//     address, so it's never in a log. graphObject(): one object.
//   - Every failure becomes a MetaAdsError with a code and a message in plain words (explain()).
// fetchImpl can be passed in: the tests answer with sample replies shaped as Meta's documented ones.

export const API_VERSION = 'v27.0'; // the latest on 19 Dec 2026 (4 Nov 2026); moving on is a yearly task (decision M)
const API = 'https://graph.facebook.com';
const MAX_PAGES = 50;

export class MetaAdsError extends Error {
  constructor(code, message, detail = '') { super(message); this.code = code; this.detail = String(detail || '').slice(0, 300); }
}

async function timed(fetchImpl, url, opts, ms) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try { return await fetchImpl(url, { ...opts, signal: ac.signal }); } catch (e) {
    throw new MetaAdsError('unreachable', 'Meta could not be reached (no answer in time). It will be tried again at the next pull.', e.message);
  } finally { clearTimeout(t); }
}

/** Meta's error reply → a MetaAdsError in plain words. */
export function explain(status, body, text = '') {
  const err = body?.error || {};
  const code = Number(err.code), sub = Number(err.error_subcode);
  const said = String(err.error_user_msg || err.message || text || `HTTP ${status}`).slice(0, 200);
  if ([190, 102, 463, 467].includes(code) || status === 401) return new MetaAdsError('token', 'Meta refused the token: it has expired, is wrong, or was removed. Make a new System User token (with ads_read) and save it.', said);
  if (code === 10 || (code >= 200 && code <= 299) || /does not have permission|not authorized|missing permission/i.test(said)) {
    return new MetaAdsError('permission', 'The System User has no access to this ad account, or its token lacks ads_read. In Business Settings, give the System User the ad account (view), and make the token with ads_read.', said);
  }
  if ((code === 100 && (sub === 33 || /does not exist|unknown path|cannot be loaded/i.test(said))) || code === 803 || status === 404) {
    return new MetaAdsError('notFound', 'No ad account with this id (or the System User can\'t see it). Check the number in Ads Manager (act_…).', said);
  }
  if ([4, 17, 32, 613].includes(code) || (code >= 80000 && code <= 80014) || status === 429) return new MetaAdsError('limit', 'Meta\'s limit for this account was reached: it will be tried again at the next pull.', said);
  return new MetaAdsError('meta', `Meta said: ${said}`, said);
}

async function getJson(url, token, fetchImpl) {
  const res = await timed(fetchImpl, url, { method: 'GET', headers: { Authorization: `Bearer ${token}` } }, 60000);
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = null; }
  if (!res.ok || body?.error) throw explain(res.status, body, text.slice(0, 200));
  return body || {};
}
const urlOf = (path, params = {}) => {
  const q = new URLSearchParams(Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v)])));
  return `${API}/${API_VERSION}/${path}${q.toString() ? `?${q}` : ''}`;
};
/** A page's "next" address without any token (Meta may add one; ours goes in the header). */
const cleanNext = (next) => { const u = new URL(next); u.searchParams.delete('access_token'); return u.toString(); };

/** One object → its fields. */
export const graphObject = (path, params, token, { fetchImpl = fetch } = {}) => getJson(urlOf(path, params), token, fetchImpl);

/** A list → every row of every page (at most 50 pages). */
export async function graphGet(path, params, token, { fetchImpl = fetch } = {}) {
  const rows = [];
  let url = urlOf(path, params);
  for (let page = 0; url && page < MAX_PAGES; page++) {
    const body = await getJson(url, token, fetchImpl);
    rows.push(...(Array.isArray(body.data) ? body.data : []));
    url = body.paging?.next ? cleanNext(body.paging.next) : null;
  }
  return rows;
}
