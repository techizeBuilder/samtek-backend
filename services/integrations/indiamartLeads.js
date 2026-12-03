// IndiaMART leads (2 Dec 2026): one place for the Pull API call and for turning an IndiaMART lead
// into our Lead fields. Used by the Sync button (syncIndiamartLeads), the 10-minute background
// sync (runBackgroundApiSync) and the Push webhook (receiveIndiamartWebhook), so all three save a
// lead the same way.
//
// The old "enquiry/listing" address (GLUSR_MOBILE + GLUSR_MOBILE_KEY) no longer answers: IndiaMART's
// front server drops it ("unconditional drop overload"). The current Pull API is crmListing/v2 with
// the account's CRM key (seller panel → Lead Manager → ⋮ → Import/Export Leads → IM Leads API → Pull API).
// IndiaMART's rules: at most one call per key every 5 minutes (more than 5 in a minute blocks the
// key for 15 minutes), a date window of at most 7 days, and the key expires after 7 days unused.
// Docs: https://help.indiamart.com/knowledge-base/lms-crm-integration-v2

const PULL_URL = 'https://mapi.indiamart.com/wservce/crm/crmListing/v2/';
const DAYS_BACK = 3; // the window each pull asks for (IndiaMART allows 7)

/** DD-Mon-YYYY in India time, e.g. 02-Dec-2026 (IndiaMART reads the dates as IST). */
export function indiamartDate(d) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  return `${get('day')}-${get('month')}-${get('year')}`;
}

/** The Pull API address for one CRM key (the key is encoded: it can contain "+"). */
export function indiamartPullUrl(crmKey, now = new Date()) {
  const start = new Date(now.getTime() - DAYS_BACK * 24 * 60 * 60 * 1000);
  return `${PULL_URL}?glusr_crm_key=${encodeURIComponent(crmKey)}&start_time=${indiamartDate(start)}&end_time=${indiamartDate(now)}`;
}

/**
 * Pulls one account's recent leads.
 * → { ok: true, leads: [...] } (CODE 200, or 204 = no leads in the window)
 * → { ok: false, message } for anything else (wrong/expired key, too soon, IndiaMART down).
 */
export async function fetchIndiamartLeads(crmKey, label = 'account') {
  const response = await fetch(indiamartPullUrl(crmKey), { signal: AbortSignal.timeout(15000) });
  const raw = await response.text();
  let data;
  try { data = JSON.parse(raw); } catch {
    console.log(`[IndiaMART - ${label}] HTTP ${response.status}, not JSON: ${raw.slice(0, 120).replace(/\s+/g, ' ')}`);
    return { ok: false, message: `IndiaMART did not answer properly (HTTP ${response.status}). Try again in a few minutes.` };
  }
  const code = Number(data?.CODE);
  if (code === 200 || code === 204) {
    const leads = Array.isArray(data.RESPONSE) ? data.RESPONSE : [];
    console.log(`[IndiaMART - ${label}] CODE ${code}, ${leads.length} lead(s)`);
    return { ok: true, leads };
  }
  console.log(`[IndiaMART - ${label}] CODE ${data?.CODE}: ${data?.MESSAGE || ''}`);
  return { ok: false, message: `IndiaMART ${data?.CODE || response.status}: ${data?.MESSAGE || 'request refused'}` };
}

/** The lead's IndiaMART id (UNIQUE_QUERY_ID now; QUERY_ID on the old API). */
export const indiamartQueryIdOf = (item) => String(item?.UNIQUE_QUERY_ID || item?.QUERY_ID || '').trim();

const cleanNum = (n) => (n ? String(n).replace(/\D/g, '').slice(-10) : '');

/** IndiaMART's QUERY_TIME ("2026-12-02 17:25:59") is India time. */
export function indiamartTime(v) {
  const m = typeof v === 'string' && v.trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)$/);
  const d = m ? new Date(`${m[1]}T${m[2]}+05:30`) : (v ? new Date(v) : null);
  return d && !Number.isNaN(d.getTime()) ? d : new Date();
}

/** QUERY_MESSAGE comes with <br> line breaks: keep them as new lines, drop any other tags. */
export const indiamartMessage = (v) => String(v || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '').replace(/\n{3,}/g, '\n\n').trim();

const QUERY_TYPES = { W: 'Direct enquiry', B: 'Buy-lead', P: 'Call (PNS)', BIZ: 'Catalog view', WA: 'WhatsApp enquiry' };

/**
 * Our Lead fields for one IndiaMART lead (pull or push). Always unassigned (Cruncher flow).
 * `via` goes into the history note ("Sync IndiaMart", "background sync", "IndiaMART webhook").
 */
export function indiamartLeadFields(item, { apiName = 'Default', via, performedBy = null } = {}) {
  const queryId = indiamartQueryIdOf(item);
  const senderName = item.SENDER_NAME || item.SUBJECT || 'IndiaMART Lead';
  const type = item.QUERY_TYPE ? `${QUERY_TYPES[item.QUERY_TYPE] || item.QUERY_TYPE}` : '';
  const iso = String(item.SENDER_COUNTRY_ISO || '').trim();
  return {
    source: 'IndiaMart',
    status: 'New',
    stage: 'N/A',
    productRequired: item.QUERY_PRODUCT_NAME || item.PRODUCT_NAME || item.SUBJECT || 'Unknown',
    describeRequirements: `${indiamartMessage(item.QUERY_MESSAGE)} [QueryID:${queryId}] (Account: ${apiName})`,
    indiamartQueryId: queryId,
    companyName: item.SENDER_COMPANY || senderName,
    contactPerson: senderName,
    designation: item.DESIGNATION || '',
    mobile: cleanNum(item.SENDER_MOBILE) || cleanNum(item.SENDER_MOBILE_ALT) || '0000000000',
    alternateMobile: cleanNum(item.SENDER_MOBILE_ALT),
    email: item.SENDER_EMAIL || `indiamartlead_${queryId}@noemail.com`,
    alternateEmail: item.SENDER_EMAIL_ALT || '',
    address: item.SENDER_ADDRESS || '',
    city: item.SENDER_CITY || '',
    state: item.SENDER_STATE || '',
    country: !iso || iso === 'IN' ? 'India' : iso,
    pincode: item.SENDER_PINCODE || '',
    leadDate: indiamartTime(item.QUERY_TIME),
    assignedTo: null,
    history: [{
      action: 'Lead Created',
      notes: `Auto-imported via ${via} (Account: ${apiName}, QueryID: ${queryId}${type ? `, type: ${type}` : ''}) — Pending Cruncher assignment`,
      performedBy,
    }],
  };
}
