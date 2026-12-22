// Feature 45 (5 Dec 2026): one old PHP lead → the new Lead's fields. Pure (no database), unit-tested.
// docs/client-features-2026-12/45-php-leads-import-{logic,plan}.md
// Old times are India time ("2026-12-05 11:59:10"). The old system's statuses, stages and regret reasons are the
// new app's own, word for word.

import { realMobile } from '../../services/leads/buyerKey.js'; // F2 (21 Dec 2026): pure, no database

const STATUSES = ['Hot', 'Warm', 'Cold', 'Pending', 'Star Lead', 'Followup', 'New'];
const SOURCE_NAMES = { youtube: 'YouTube', ivr: 'IVR', 'whatsapp api': 'WhatsApp', whatsapp: 'WhatsApp', instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn', website: 'Website', reference: 'Reference', 'direct visit': 'Direct Visit' };
// The old lead's own query type, used when its buyer is missing (W / B / P are IndiaMART's short codes).
const INDIAMART_TYPES = { 'direct enquiries': 'Direct Enquiry', w: 'Direct Enquiry', 'buy-leads': 'Buy-Lead', b: 'Buy-Lead', 'pns calls': 'PNS Call', p: 'PNS Call', 'catalog-views': 'Catalog view' };

const text = (v) => (v == null ? '' : String(v).replace(/\r/g, '').trim());

/** "YYYY-MM-DD[ HH:MM:SS]" in India time → Date (null when empty / zero). */
export function indiaTime(v) {
  const s = text(v);
  if (!s || s.startsWith('0000')) return null;
  const [d, t = '00:00:00'] = s.split(/[ T]/);
  const date = new Date(`${d}T${t.length === 5 ? `${t}:00` : t}+05:30`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** { source, indiamartKind } from the buyer's source text, else the lead's query type. */
export function sourceOf(buyerSource, queryType) {
  const s = text(buyerSource);
  if (/indiamart/i.test(s)) {
    const rest = s.replace(/indiamart/i, '').trim().toLowerCase();
    return { source: 'IndiaMart', indiamartKind: INDIAMART_TYPES[rest] || (rest ? rest.replace(/\b\w/g, (c) => c.toUpperCase()) : '') };
  }
  if (s) return { source: SOURCE_NAMES[s.toLowerCase()] || s, indiamartKind: '' };
  const q = text(queryType).toLowerCase();
  if (INDIAMART_TYPES[q]) return { source: 'IndiaMart', indiamartKind: INDIAMART_TYPES[q] };
  if (q === 'website') return { source: 'Website', indiamartKind: '' };
  if (q === 'ivr') return { source: 'IVR', indiamartKind: '' };
  return { source: 'Direct Visit', indiamartKind: '' };
}

/** The new status: a regretted lead → its regret reason; won (not regretted) → Won; else the old status. */
export function statusOf(old) {
  if (Number(old.status) === 0) {
    // Regretted with no reason, or with a lead status as its "reason" (one old lead says "New"): still disqualified,
    // under "Not Potential"; the old text stays in the import history line.
    const reason = text(old.regret_lead);
    return reason && !STATUSES.some((x) => x.toLowerCase() === reason.toLowerCase()) ? reason : 'Not Potential';
  }
  if (text(old.deal_status).toLowerCase() === 'won') return 'Won';
  const s = text(old.lead_status);
  return STATUSES.find((x) => x.toLowerCase() === s.toLowerCase()) || s || 'New';
}

/** The last real stage from the old history ("… changed from 'A' to 'B'"), REGRETTED ignored. */
export function stageOf(historyRows) {
  let stage = '';
  for (const h of historyRows) {
    if (!/stage/i.test(`${h.history_title} ${h.comment}`)) continue;
    const m = [...text(h.comment).matchAll(/from\s+'([^']*)'\s+to\s+'([^']*)'/gi)];
    for (const [, from, to] of m) {
      if (/^regretted$/i.test(to)) { if (from) stage = from; continue; }
      if (to) stage = to;
    }
  }
  return stage || 'N/A';
}

// "Updated By: Amit Yadav | IP: 1.2.3.4 | Source: IndiaMART\nLead Status changed …" → who + the change, no IP.
function historyText(h) {
  const raw = text(h.comment);
  const lines = raw.split('\n');
  let by = text(h.updated_by);
  let body = raw;
  if (/^Updated By:/i.test(lines[0])) {
    const m = lines[0].match(/Updated By:\s*([^|]+)/i);
    if (m && !by) by = m[1].trim();
    body = lines.slice(1).join(' ').trim();
  }
  return { by, body };
}

/**
 * The new lead's fields (no _id, no lead number) and the history / notes, for one old lead.
 * ctx: { buyer, comments, history, regrets } (the old rows of this lead).
 */
export function mapLead(old, { buyer = null, comments = [], history = [], regrets = [] } = {}) {
  const b = buyer || {};
  const { source, indiamartKind } = sourceOf(b.source, old.query_type);
  const created = indiaTime(old.created_at);
  const name = text(b.cust_name) || text(b.company_name) || 'Unknown (old system)';
  const sortedHistory = [...history].sort((x, y) => (indiaTime(x.update_datetime) - indiaTime(y.update_datetime)) || (x.history_id - y.history_id));
  const status = statusOf(old);
  const gaps = [];
  let product = text(old.product_name);
  if (!product) { product = text(old.subject) || 'General Enquiry'; gaps.push('product'); }
  if (!text(b.company_name)) gaps.push('companyName');
  const mobile = realMobile(text(b.mobile).replace(/[^\d+]/g, '')); // F2: 9999999999-style counts as none
  if (!mobile) gaps.push('mobile');
  if (!buyer) gaps.push('buyer');

  const first = [
    `Old lead #${old.lead_id}`,
    `source ${text(b.source) || text(old.query_type) || 'not given'}${indiamartKind ? ` (${indiamartKind})` : ''}`,
    `assigned to ${text(old.assign_to) || 'nobody'}`,
    text(old.observer) && text(old.observer).toLowerCase() !== 'null' ? `observer ${text(old.observer)}` : '',
    `old status ${text(old.lead_status) || '—'}${Number(old.status) === 0 ? `, regretted: ${text(old.regret_lead)}` : ''}${text(old.deal_status).toLowerCase() === 'won' ? ', deal won' : ''}`,
  ].filter(Boolean).join(' · ');

  const oldBy = (name) => (name ? `${name} (old system)` : 'Old system');
  const hist = [{ action: 'Imported from the old system', notes: first, byName: 'Import from the old system', timestamp: created || new Date(0) }];
  const regretTitles = new Set();
  for (const h of sortedHistory) {
    const { by, body } = historyText(h);
    if (/regret/i.test(h.history_title)) regretTitles.add(indiaTime(h.update_datetime)?.toISOString().slice(0, 16));
    hist.push({ action: `${text(h.history_title) || 'Update'} (old system)`, notes: body, byName: oldBy(by), timestamp: indiaTime(h.update_datetime) || created });
  }
  for (const r of regrets) {
    const at = indiaTime(r.created_at);
    if (regretTitles.has(at?.toISOString().slice(0, 16))) continue; // already in the history
    hist.push({ action: 'Lead Regretted / Disqualified (old system)', notes: text(r.regret_reason), byName: oldBy(text(r.created_by)), timestamp: at || created });
  }
  hist.sort((x, y) => x.timestamp - y.timestamp);

  const notes = [...comments]
    .filter((c) => text(c.lead_comment))
    .sort((x, y) => (indiaTime(x.comment_time) - indiaTime(y.comment_time)) || (x.comment_id - y.comment_id))
    .map((c) => ({ content: text(c.lead_comment), userName: `${text(c.comment_name) || 'Old system'} (old system)`, userId: null, createdAt: indiaTime(c.comment_time) || created }));

  const fields = {
    leadDate: created,
    closureDate: indiaTime(old.closure_date),
    dealValue: Number(old.deal_value) || 0,
    productRequired: product,
    describeRequirements: text(old.message),
    indiamartQueryId: source === 'IndiaMart' && text(old.query_id) ? text(old.query_id) : null,
    source,
    assignedTo: null,
    observer: null,
    status,
    stage: stageOf(sortedHistory),
    nextFollowUpDate: indiaTime(old.followup_date),
    companyName: text(b.company_name) || name,
    country: text(b.country) || 'India',
    contactPerson: name,
    designation: text(b.designation),
    mobile: mobile || undefined,
    alternateMobile: text(b.alternate_mobile),
    phone: text(b.phone),
    alternatePhone: text(b.alternate_phone),
    email: text(b.email),
    alternateEmail: text(b.alternate_email),
    address: text(b.address) || text(old.address),
    state: text(b.state),
    city: text(b.city),
    pincode: text(b.pincode),
    customerType: text(b.buyer_type) && text(b.buyer_type).toLowerCase() !== 'null' ? text(b.buyer_type) : '',
    gstNumber: text(b.gst_number), pan: text(b.pan), iec: text(b.iec), tan: text(b.tan), cin: text(b.cin),
    website: text(b.website_link), profile: text(b.profile), reference: text(b.reference),
    legacyLeadId: Number(old.lead_id),
  };
  return { fields, notes, history: hist, createdAt: created, gaps };
}
