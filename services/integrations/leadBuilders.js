// Feature 50 part (b) (12 Dec 2026): each webhook's "payload → our Lead fields", moved out of
// controllers/leadController.js unchanged, so a kept lead is retried through exactly the same code
// (services/integrations/failedLeads.js). IndiaMART's builder already lives in indiamartLeads.js.

import { realMobile } from '../leads/buyerKey.js'; // F2 (21 Dec 2026): no number → no mobile (was 0000000000)

const s = (v) => String(v ?? '').trim();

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

/** Google Ads lead form payload → { fields, leadId, name, mobile }. Fields come as user_column_data. */
export function googleAdsLeadFields(payload = {}) {
  const leadId = s(payload.lead_id);
  const columns = {};
  for (const col of (payload.user_column_data || [])) {
    const id = (col.column_id || col.column_name || '').toUpperCase();
    if (id) columns[id] = col.string_value || '';
  }
  const name = columns.FULL_NAME || [columns.FIRST_NAME, columns.LAST_NAME].filter(Boolean).join(' ') || 'Google Ads Lead';
  const mobile = realMobile((columns.PHONE_NUMBER || columns.WORK_PHONE_NUMBER || '').replace(/\D/g, '').slice(-10));
  const email = columns.EMAIL || columns.WORK_EMAIL || `googleadslead_${leadId || Date.now()}@noemail.com`;
  const fields = {
    source: 'Google Ads',
    status: 'New',
    stage: 'N/A',
    productRequired: columns.LEAD_FORM_NAME || columns.COMPANY_NAME || 'Google Ads Enquiry',
    describeRequirements: [columns.CITY, columns.STATE, columns.POSTAL_CODE].filter(Boolean).join(', ')
      || `Lead from Google Ads campaign ${payload.campaign_name || payload.campaign_id || ''}`,
    googleAdsLeadId: leadId || null,
    // Feature 47 slice 3 (decision I): kept on the lead so the campaign rule can use them.
    adRef: { campaignId: String(payload.campaign_id || ''), campaignName: String(payload.campaign_name || ''), formId: String(payload.form_id || '') },
    companyName: columns.COMPANY_NAME || name,
    contactPerson: name,
    mobile: mobile || undefined,
    email,
    city: columns.CITY || '',
    state: columns.STATE || '',
    country: columns.COUNTRY || 'India',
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

/** Facebook's fetched lead → { fields, name, mobile }. */
export function facebookLeadFields(leadData = {}, leadgenId = '', changeValue = {}) {
  const f = {};
  for (const x of (leadData.field_data || [])) f[(x.name || '').toLowerCase()] = (x.values || [])[0] || '';
  const name = f.full_name || [f.first_name, f.last_name].filter(Boolean).join(' ') || 'Facebook Lead';
  const mobile = realMobile((f.phone_number || '').replace(/\D/g, '').slice(-10));
  const email = f.email || `fblead_${leadgenId}@noemail.com`;
  const fields = {
    source: 'Facebook Ads',
    status: 'New',
    stage: 'N/A',
    productRequired: f.job_title || f.company_name || 'Facebook Ads Enquiry',
    describeRequirements: [f.city, f.state, f.zip_code].filter(Boolean).join(', ')
      || `Lead from Facebook Ads form ${changeValue.form_id || ''}`,
    facebookLeadId: leadgenId,
    adRef: { formId: String(changeValue.form_id || ''), adId: String(changeValue.ad_id || '') }, // feature 47 slice 3
    companyName: f.company_name || name,
    contactPerson: name,
    mobile: mobile || undefined,
    email,
    city: f.city || '',
    state: f.state || '',
    pincode: f.zip_code || f.post_code || '',
    leadDate: changeValue.created_time ? new Date(changeValue.created_time * 1000) : new Date(),
    history: [{
      action: 'Lead Created',
      notes: `Auto-imported via Facebook Lead Ads webhook (Form: ${changeValue.form_id || 'N/A'}, LeadID: ${leadgenId})`,
      performedBy: null,
    }],
  };
  return { fields, name, mobile };
}
