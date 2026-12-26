// Feature 50 part (b) (12 Dec 2026): each webhook's "payload → our Lead fields", moved out of
// controllers/leadController.js unchanged, so a kept lead is retried through exactly the same code
// (services/integrations/failedLeads.js). IndiaMART's builder already lives in indiamartLeads.js.

import { realMobile } from '../leads/buyerKey.js'; // F2 (21 Dec 2026): no number → no mobile (was 0000000000)

const s = (v) => String(v ?? '').trim();

// 26 Dec 2026 (docs/client-features-2026-12/82-direct-google-facebook-leads-changes.md): what a buyer fills in on a Google or
// Facebook form is never dropped. What the lead has a field for goes there; any other question goes, with its answer, into
// the requirement. Before, only the fields below were read and the form's own questions ("Which capacity?") were lost.
const ANSWER_MAX = 2000, ANSWERS_MAX = 5000;
const question = (name) => {
  const q = s(name).replace(/[_\s]+/g, ' ').trim();
  return /\p{L}/u.test(q) ? (q[0].toUpperCase() + q.slice(1)).slice(0, 200) : 'Question'; // an id with no word in it says nothing
};
/** [[question, answer], …] → "Which capacity do you need? 500 kg/hr · Budget: 5 lakh". */
const answersText = (asked) => asked.filter(([, a]) => a).map(([name, a]) => {
  const q = question(name);
  return `${q}${/[?:]$/.test(q) ? '' : ':'} ${a.slice(0, ANSWER_MAX)}`;
}).join(' · ').slice(0, ANSWERS_MAX);
const phone = (v) => realMobile(s(v).replace(/\D/g, '').slice(-10)); // F2: a made-up number counts as none
const different = (values) => [...new Set(values.filter(Boolean))]; // the first = the main one, the second = the alternate one
const countryName = (v) => (/^in$/i.test(v) ? 'India' : v); // a country may come as its code

/** Website form → { fields, name, mobile, email }. The form's keys, or the form_field-… ones. */
export function websiteLeadFields(input = {}) {
  const pick = (k) => s(input[k] || input[`form_field-${k}`]);
  const name = pick('name');
  const mobile = realMobile(pick('mobile')); // F2: a made-up number counts as none
  const email = pick('email');
  const product = s(input.product_service || input['form_field-product_service'] || 'General Enquiry');
  const companyNameInput = pick('company_name');
  const fields = {
    source: pick('source') || 'Website',
    status: 'New',
    stage: 'N/A',
    productRequired: product,
    describeRequirements: pick('describe_requirement'),
    companyName: companyNameInput || name || 'Website Lead',
    contactPerson: name || 'Website Lead',
    mobile: mobile || undefined,
    email: email || `website_${Date.now()}@noemail.com`,
    city: pick('city'),
    state: pick('state'),
    country: s(input.country || 'India'),
    industry: pick('industry'),
    capacity: pick('capacity'),
    budget: pick('budget'),
    purchaseTimeline: pick('purchase_timeline'),
    history: [{ action: 'Lead Created', notes: 'Auto-created from Website Webhook', performedBy: null }],
  };
  return { fields, name, mobile, email };
}

// Google's own names (developers.google.com/google-ads/webhook/docs/implementation, read 26 Dec 2026): the state is REGION and
// the work phone WORK_PHONE; the code used to look for STATE and WORK_PHONE_NUMBER, which Google never sends (kept, harmless).
// PRODUCT = its ready-made question "Which product are you interested in?". PHONE_NUMBER_VERIFIED is a yes / no, not a number.
const GOOGLE_KNOWN = new Set(['FULL_NAME', 'FIRST_NAME', 'LAST_NAME', 'PHONE_NUMBER', 'PHONE_NUMBER_VERIFIED', 'WORK_PHONE', 'WORK_PHONE_NUMBER',
  'EMAIL', 'WORK_EMAIL', 'COMPANY_NAME', 'JOB_TITLE', 'STREET_ADDRESS', 'CITY', 'REGION', 'STATE', 'POSTAL_CODE', 'COUNTRY', 'PRODUCT', 'LEAD_FORM_NAME']);

/** Google Ads lead form payload → { fields, leadId, name, mobile }. Fields come as user_column_data. */
export function googleAdsLeadFields(payload = {}) {
  const leadId = s(payload.lead_id);
  const columns = {}, asked = [];
  for (const col of (payload.user_column_data || [])) {
    const id = s(col.column_id || col.column_name).toUpperCase();
    if (GOOGLE_KNOWN.has(id)) columns[id] = s(col.string_value);
    else asked.push([s(col.column_name) || s(col.column_id).toLowerCase(), s(col.string_value)]);
  }
  const name = columns.FULL_NAME || [columns.FIRST_NAME, columns.LAST_NAME].filter(Boolean).join(' ') || 'Google Ads Lead';
  const [mobile = '', alternateMobile] = different([columns.PHONE_NUMBER, columns.WORK_PHONE, columns.WORK_PHONE_NUMBER].map(phone));
  const [email = `googleadslead_${leadId || Date.now()}@noemail.com`, alternateEmail] = different([columns.EMAIL, columns.WORK_EMAIL]);
  const state = columns.REGION || columns.STATE || '';
  const fields = {
    source: 'Google Ads',
    status: 'New',
    stage: 'N/A',
    productRequired: columns.PRODUCT || columns.LEAD_FORM_NAME || 'Google Ads Enquiry',
    describeRequirements: answersText(asked) || [columns.CITY, state, columns.POSTAL_CODE].filter(Boolean).join(', ')
      || `Lead from Google Ads campaign ${payload.campaign_name || payload.campaign_id || ''}`,
    googleAdsLeadId: leadId || null,
    // Feature 47 slice 3 (decision I): kept on the lead so the campaign rule can use them.
    adRef: { campaignId: String(payload.campaign_id || ''), campaignName: String(payload.campaign_name || ''), formId: String(payload.form_id || '') },
    companyName: columns.COMPANY_NAME || name,
    contactPerson: name,
    mobile: mobile || undefined,
    email,
    alternateMobile,
    alternateEmail,
    designation: columns.JOB_TITLE || undefined,
    address: columns.STREET_ADDRESS || undefined,
    city: columns.CITY || '',
    state,
    country: countryName(columns.COUNTRY) || 'India',
    pincode: columns.POSTAL_CODE || '',
    history: [{
      action: 'Lead Created',
      notes: `Auto-imported via Google Ads Lead Form webhook (Campaign: ${payload.campaign_name || payload.campaign_id || 'N/A'}, LeadID: ${leadId || 'N/A'})`,
      performedBy: null,
    }],
  };
  return { fields, leadId, name, mobile };
}

/**
 * Facebook only sends a leadgen_id; the answers are fetched from the Graph API with the page token.
 * → { ok: true, leadData } or { ok: false, error } (the reason in plain words).
 */
export async function fetchFacebookLead(leadgenId, pageAccessToken) {
  if (!pageAccessToken) return { ok: false, error: 'No Page Access Token saved, so the lead could not be fetched from Facebook' };
  try {
    const url = `https://graph.facebook.com/v21.0/${leadgenId}?access_token=${encodeURIComponent(pageAccessToken)}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
    const leadData = await response.json();
    if (leadData.error) return { ok: false, error: `Facebook refused the lead fetch: ${leadData.error.message}` };
    return { ok: true, leadData };
  } catch (err) {
    return { ok: false, error: `Could not reach Facebook to fetch the lead: ${err.message}` };
  }
}

// Facebook's standard questions, by the name they carry in field_data. Meta's pages list the kinds of question, not these
// names (checked 26 Dec 2026), so other spellings of a kind are taken too; a name not known here is never lost, it goes into
// the requirement like the form's own questions. "product" is no standard question: whoever makes the form can give a
// question that field name, and its answer becomes the lead's product.
const FACEBOOK_KNOWN = new Set(['full_name', 'first_name', 'last_name', 'phone_number', 'phone', 'work_phone_number', 'whatsapp_number',
  'user_provided_phone_number', 'email', 'work_email', 'company_name', 'job_title', 'street_address', 'address_line_two', 'city', 'state', 'province',
  'zip_code', 'zip', 'post_code', 'country', 'product']);

/** Facebook's fetched lead → { fields, name, mobile }. */
export function facebookLeadFields(leadData = {}, leadgenId = '', changeValue = {}) {
  const f = {}, asked = [];
  for (const x of (leadData.field_data || [])) {
    const id = s(x.name).toLowerCase().replace(/\s+/g, '_'), values = (x.values || []).map(s).filter(Boolean); // several choices = several values
    if (FACEBOOK_KNOWN.has(id)) f[id] = id === 'product' ? values.join(', ') : values[0] || '';
    else asked.push([x.name, values.join(', ')]);
  }
  const name = f.full_name || [f.first_name, f.last_name].filter(Boolean).join(' ') || 'Facebook Lead';
  const [mobile = '', alternateMobile, ...moreNumbers] = different([f.phone_number, f.phone, f.work_phone_number, f.whatsapp_number, f.user_provided_phone_number].map(phone));
  if (moreNumbers.length) asked.push(['Other number', moreNumbers.join(', ')]);
  const [email = `fblead_${leadgenId}@noemail.com`, alternateEmail] = different([f.email, f.work_email]);
  const state = f.state || f.province || '';
  const pincode = f.zip_code || f.post_code || f.zip || '';
  const fields = {
    source: 'Facebook Ads',
    status: 'New',
    stage: 'N/A',
    productRequired: f.product || 'Facebook Ads Enquiry',
    describeRequirements: answersText(asked) || [f.city, state, pincode].filter(Boolean).join(', ')
      || `Lead from Facebook Ads form ${changeValue.form_id || ''}`,
    facebookLeadId: leadgenId,
    adRef: { formId: String(changeValue.form_id || ''), adId: String(changeValue.ad_id || '') }, // feature 47 slice 3
    companyName: f.company_name || name,
    contactPerson: name,
    mobile: mobile || undefined,
    email,
    alternateMobile,
    alternateEmail,
    designation: f.job_title || undefined,
    address: [f.street_address, f.address_line_two].filter(Boolean).join(', ') || undefined,
    city: f.city || '',
    state,
    ...(f.country && { country: countryName(f.country) }),
    pincode,
    leadDate: changeValue.created_time ? new Date(changeValue.created_time * 1000) : new Date(),
    history: [{
      action: 'Lead Created',
      notes: `Auto-imported via Facebook Lead Ads webhook (Form: ${changeValue.form_id || 'N/A'}, LeadID: ${leadgenId})`,
      performedBy: null,
    }],
  };
  return { fields, name, mobile };
}
