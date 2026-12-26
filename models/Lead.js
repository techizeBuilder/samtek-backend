import mongoose from 'mongoose';
import { pickCampaign } from '../services/campaigns/match.js'; // feature 47 slice 3
import { keyOf, cleanMobile, cleanEmail, isNoNumber } from '../services/leads/buyerKey.js'; // feature 51, F2
import { applyLabel } from '../services/leads/warmth.js'; // feature 55

const leadHistorySchema = new mongoose.Schema({
  action: {
    type: String,
    required: true
  },
  notes: String,
  performedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  // Who, by name, when there is no user to point at (feature 45: a line brought from the old PHP system).
  byName: String,
  timestamp: {
    type: Date,
    default: Date.now
  }
});

const leadSchema = new mongoose.Schema({
  leadCode: {
    type: String,
    required: true
    // unique enforced via compound index: { companyId, leadCode }
  },
  leadDate: {
    type: Date,
    default: Date.now
  },
  closureDate: Date,
  dealValue: {
    type: Number,
    default: 0
  },
  quotation: String,
  quotationFinalAmount: {
    type: Number,
    default: 0
  },
  // Snapshot of the last generated quotation's line items / additional charges
  // (Quotation.jsx has no other backend persistence — see generatePDF/handlePrint/
  // handleSendEmail). Used to auto-fill the Sales Order Form's item table.
  quotationItems: { type: mongoose.Schema.Types.Mixed, default: [] },
  quotationCharges: { type: mongoose.Schema.Types.Mixed, default: [] },
  // Delivery estimate (2026-11-18, decision I): "Use this date" saves the estimate
  // here (likely, date to commit, delivered by, what decided it, how sure, who and
  // when); the last 10 earlier ones stay in the history so a re-estimate shows what
  // moved. The Order Form's delivery date starts from deliveredBy.
  deliveryEstimate: { type: mongoose.Schema.Types.Mixed, default: null },
  deliveryEstimateHistory: { type: mongoose.Schema.Types.Mixed, default: [] },
  productRequired: {
    type: String,
    required: true
  },
  // Feature 68 (16 Dec 2026): what the product picker picked, by id (decision B): the variant / plant meant, which the
  // productRequired text (the labels joined) can't say. Rebuilt by services/leads/productPicks.js. Empty on leads made
  // before, or by IVR / website / import.
  productPicks: { type: [{ _id: false, kind: { type: String, enum: ['Product', 'Plant'] }, id: mongoose.Schema.Types.ObjectId, label: String }], default: undefined },
  describeRequirements: String,
  // Website inquiry-form extras (Feature: website webhook capture, not yet
  // surfaced on the Leads/Sales UI — stored now so they're available once
  // that page is built).
  industry: String,
  capacity: String, // e.g. "50kg/hr"
  budget: String,
  purchaseTimeline: String, // e.g. "1-3 months"
  indiamartQueryId: { type: String, default: null }, // for dedup of IndiaMart leads
  // Feature 45 (5 Dec 2026): a lead brought from the old PHP system — its old lead number, and the import run
  // that brought it (scripts/importPhpLeads.mjs; the undo removes by it).
  legacyLeadId: { type: Number, default: null },
  importBatch: { type: String, default: null },
  // Feature 65 (15 Dec 2026): the Excel / CSV import that made this lead (models/LeadImport.js; no undo).
  leadImport: { type: mongoose.Schema.Types.ObjectId, ref: 'LeadImport', default: undefined },
  // Feature 48 (10 Dec 2026): the run that gave an old-system lead to its old salesperson (scripts/assignOldLeads.mjs;
  // its undo finds the leads by it).
  assignRun: { type: String, default: null },
  googleAdsLeadId: { type: String, default: null }, // for dedup of Google Ads Lead Form leads
  facebookLeadId: { type: String, default: null }, // for dedup of Facebook/Meta Lead Ads leads
  // Feature 77 (18 Dec 2026): a lead pushed in by the company's AI Bot. botLeadId = the bot's own id (a repeat send →
  // "exists"); viaBot marks it beside its source; aiLabel = the AI's Hot / Warm / Cold (the status stays New, decision D2).
  // docs/client-features-2026-12/77-ai-bot-lead-webhook-logic.md
  botLeadId: { type: String, default: undefined },
  viaBot: { type: Boolean, default: undefined },
  aiLabel: { type: String, enum: ['Hot', 'Warm', 'Cold'], default: undefined },
  source: {
    type: String,
    required: true,
    default: 'Direct Visit'
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  observer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  paymentCheckStatus: {
    type: String,
    enum: ['Not Requested', 'Pending', 'Paid', 'Partially Paid', 'Rejected'],
    default: 'Not Requested'
  },
  paymentCheckRequestedAt: {
    type: Date,
    default: null
  },
  sentToAccount: {
    type: Boolean,
    default: false
  },
  sentToAccountDate: Date,
  advancedPaymentAmount: {
    type: Number,
    default: 0
  },
  status: {
    type: String,
    default: 'New'
  },
  stage: {
    type: String,
    default: 'N/A'
  },
  nextFollowUpDate: Date,

  // ─── Feature 47 slice 1 (8 Dec 2026): lead discipline. docs/client-features-2026-12/47-marketing-slice1-lead-discipline-logic.md
  // result: where the lead ended up. Leads saved before this have none; services/leads/leadDiscipline.js reads
  // them from the old status (a reject reason = Lost, Won = Won, anything else = Open). status keeps the warmth
  // label (Hot / Warm / Cold …) and 'Won'.
  result: { type: String, enum: ['Open', 'Won', 'Lost', 'Nurture'] },
  lostReason: { type: String, default: '' },
  lostNote: { type: String, default: '' },
  resultAt: { type: Date, default: null },
  nurtureUntil: { type: Date, default: null },
  nurtureReason: { type: String, default: '' }, // feature 54: from the company's Nurture list (or 'Other' + nurtureNote)
  nurtureNote: { type: String, default: '' },
  resultBatch: { type: String, default: null }, // scripts/splitLeadResults.mjs (its undo finds these)
  assignedAt: { type: Date, default: null },
  firstContactAt: { type: Date, default: null },
  responseMinutes: { type: Number, default: null }, // office minutes from assignedAt to firstContactAt
  lastActivityAt: { type: Date, default: null },
  alerted: { lateContact: { type: Boolean, default: false }, stale: { type: Boolean, default: false } },
  assignments: [{
    _id: false,
    from: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    to: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    byName: String, at: Date, reason: String,
  }],
  qualification: {
    industry: String, capacity: String, capacityUnit: String, material: String, output: String,
    machineMaterial: String, automation: String, budgetDecided: String, budgetRange: String,
    timeline: String, decisionMaker: String, readiness: String, projectType: String,
  },
  // Feature 47 slice 3 (9 Dec 2026): the lead's campaign (automatic when exactly one fits, or picked by a head), and
  // the ad ids its lead form sent (Google Ads campaign id / name, Facebook form id / ad id) for the automatic rule.
  campaignId: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', default: undefined },
  campaignBy: { type: String, enum: ['auto', 'hand'], default: undefined },
  campaignAt: { type: Date, default: undefined },
  // 26 Dec 2026 (AI Bot guide 1.2): + platform ('meta' | 'google'), the ad set (Google: ad group), the names and Google's
  // click id. The numbers are text: Meta's are longer than a JavaScript number can hold.
  adRef: {
    platform: String, campaignId: String, campaignName: String, adSetId: String, adSetName: String,
    adId: String, adName: String, formId: String, formName: String, gclid: String,
  },
  // Feature 51 (12 Dec 2026): the buyer — the mobile's last 10 digits ('' = none / a placeholder), and, set once when
  // the lead is made, how many earlier leads of the company the same buyer had and the latest of them.
  // services/leads/buyerKey.js; scripts/backfillMobileKeys.mjs fills old leads (mobileKeyBatch = its undo).
  mobileKey: { type: String, default: undefined }, // no default: an old lead without one is filled by its next save or the backfill
  repeatOf: { type: new mongoose.Schema({ count: Number, leadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead' }, leadCode: String }, { _id: false }), default: undefined },
  mobileKeyBatch: { type: String, default: undefined }, // the backfill run that wrote mobileKey (its undo)
  // Feature 52 (12 Dec 2026): IndiaMART's enquiry type (Direct enquiry / Buy-lead / Call (PNS) / Catalog view / WhatsApp
  // enquiry); scripts/backfillEnquiryType.mjs fills old leads from their history notes (enquiryTypeBatch = its undo).
  enquiryType: { type: String, default: undefined },
  enquiryTypeBatch: { type: String, default: undefined },
  repeatBatch: { type: String, default: undefined },    // the backfill run that wrote repeatOf (its undo)
  // Feature 55 (14 Dec 2026): the first Hot / Warm / Cold given (with its date) and the latest one, kept when Won / Lost
  // writes over the status. Set only by the save hook below (services/leads/warmth.js) and scripts/backfillFirstLabels.mjs
  // (labelBatch = its undo).
  firstLabel: { type: String, default: undefined },
  firstLabelAt: { type: Date, default: undefined },
  lastLabel: { type: String, default: undefined },
  labelBatch: { type: String, default: undefined },
  
  // Buyer / Company Details
  companyName: {
    type: String,
    required: true
  },
  country: {
    type: String,
    default: 'India'
  },
  contactPerson: {
    type: String,
    required: true
  },
  designation: String,
  // F2 (21 Dec 2026): optional — a lead that came with no number keeps it empty (no made-up 0000000000). Add Lead by
  // hand still requires 10 digits (leadController). docs/client-features-2026-12/lead-no-number-logic-2026-12-21.md
  mobile: {
    type: String
  },
  alternateMobile: String,
  fakeMobileBatch: { type: String, default: undefined }, // F2: the clean-up run that emptied a made-up number (its undo)
  phone: {
    areaCode: String,
    number: String
  },
  alternatePhone: {
    areaCode: String,
    number: String
  },
  email: String,
  alternateEmail: String,
  address: String,
  state: String,
  city: String,
  pincode: String,
  customerType: String,
  gstNumber: String,
  pan: String,
  iec: String,
  tan: String,
  cin: String,
  website: String,
  profile: String,
  reference: String,
  
  // Multi-tenancy
  companyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true
  },
  
  documents: [{
    type: { type: String }, // Aadhaar, GST, etc.
    name: String,
    url: String,
    uploadedAt: { type: Date, default: Date.now }
  }],

  // Documents uploaded at "Go to Account" time (PO, Payment Proof, Quotation)
  leadDocuments: [{
    docType: {
      type: String,
      enum: ['Purchase Order', 'Payment Proof', 'Quotation'],
      required: true
    },
    originalName: String,
    fileName: String,
    url: String,
    mimeType: String,
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    uploadedAt: { type: Date, default: Date.now }
  }],
  
  contacts: [{
    contactPerson: { type: String, required: true },
    designation: String,
    department: String,
    email: String,
    mobile: String,
    alternateEmail: String,
    alternateMobile: String,
    address: String,
    country: String,
    state: String,
    city: String,
    pincode: String,
    gstNumber: String,
    dob: Date,
    anniversary: Date,
    createdAt: { type: Date, default: Date.now }
  }],
  
  notes: [{
    content: { type: String, required: true },
    userName: String,
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    createdAt: { type: Date, default: Date.now }
  }],
  
  history: [leadHistorySchema]
}, {
  timestamps: true
});

// Compound unique index: same leadCode allowed in different companies, but not within same company
leadSchema.index({ companyId: 1, leadCode: 1 }, { unique: true });

// Index for performance
leadSchema.index({ assignedTo: 1 });
leadSchema.index({ mobile: 1 });
leadSchema.index({ email: 1 });
leadSchema.index({ companyId: 1, indiamartQueryId: 1 }, { sparse: true });
leadSchema.index({ companyId: 1, legacyLeadId: 1 }, { sparse: true }); // feature 45
leadSchema.index({ companyId: 1, googleAdsLeadId: 1 }, { sparse: true });
// Supports the paginated getLeads query (status filter + sort by createdAt).
leadSchema.index({ companyId: 1, status: 1, createdAt: -1 });
leadSchema.index({ companyId: 1, facebookLeadId: 1 }, { sparse: true });
// Feature 77: one lead per bot id in a company (a retry, or two calls racing, can't make a second).
leadSchema.index({ companyId: 1, botLeadId: 1 }, { unique: true, partialFilterExpression: { botLeadId: { $type: 'string' } } });
// Feature 47: open work per owner and the follow-up bells.
leadSchema.index({ companyId: 1, result: 1, assignedTo: 1, nextFollowUpDate: 1 });
leadSchema.index({ companyId: 1, result: 1, assignedAt: 1, firstContactAt: 1 });
// Feature 47 slice 2 (9 Dec 2026): the period's leads (the Sales Funnel; also the Company Admin dashboard's new leads).
leadSchema.index({ companyId: 1, createdAt: -1 });
// 16 Dec 2026: the sources written on a company's leads (the Leads list's Source filter, one index walk).
leadSchema.index({ companyId: 1, source: 1 });
// Feature 47 slice 3 (9 Dec 2026): the leads of a campaign (slice 4: and its latest lead, for the "no leads" bell).
leadSchema.index({ companyId: 1, campaignId: 1, createdAt: -1 });
// Feature 51: one buyer's leads.
leadSchema.index({ companyId: 1, mobileKey: 1, createdAt: 1 });
// Feature 65: one import's leads.
leadSchema.index({ companyId: 1, leadImport: 1 }, { sparse: true });
// Feature 51: the buyer key and the cleaning (decision C: new leads and edits only), then the link to earlier leads.
// Registered before the hook below, so auto-assign sees the clean mobile. A failure never stops the save.
leadSchema.pre('save', async function buyerKeyAndRepeat() {
  try {
    // F2: a made-up number (0000000000 … 9999999999) or nothing → no mobile at all, whatever door saved it.
    if (this.isNew || this.isModified('mobile')) { this.mobile = isNoNumber(this.mobile) ? undefined : cleanMobile(this.mobile); this.mobileKey = keyOf(this.mobile); }
    else if (this.mobileKey === undefined) this.mobileKey = keyOf(this.mobile); // an old lead, saved before the backfill
    if (this.isNew || this.isModified('email')) this.email = cleanEmail(this.email);
    if (this.isNew && this.mobileKey && this.companyId) {
      const q = { companyId: this.companyId, mobileKey: this.mobileKey, _id: { $ne: this._id } };
      const [count, latest] = await Promise.all([
        this.constructor.countDocuments(q),
        this.constructor.findOne(q).sort({ createdAt: -1 }).select('_id leadCode').lean(),
      ]);
      if (count && latest) this.repeatOf = { count, leadId: latest._id, leadCode: latest.leadCode };
    }
  } catch (e) { console.error('[leads] buyer key failed:', e.message); }
});
// Feature 55: the first and latest Hot / Warm / Cold, whatever changed the status. A failure never stops the save.
leadSchema.pre('save', function keepLabels() {
  try { if (this.isNew || this.isModified('status')) applyLabel(this); }
  catch (e) { console.error('[leads] label failed:', e.message); }
});
// A new lead starts Open (and, if someone has it, assigned now). insertMany skips this: such leads read as Open.
// Feature 47 slice 3: a new lead also gets its campaign when exactly one fits (services/campaigns/match.js).
// Feature 49: a new lead with no owner is auto-assigned when the company has it on (services/leads/autoAssign.js,
// loaded lazily: it reads Lead through mongoose.model). A failure never stops the lead being saved.
leadSchema.pre('save', async function setResultOnCreate() {
  if (this.isNew) {
    if (!this.result) this.result = this.status === 'Won' ? 'Won' : 'Open';
    if (!this.assignedTo && this.companyId) {
      try { const { autoAssign } = await import('../services/leads/autoAssign.js'); await autoAssign(this); }
      catch (e) { console.error('[leads] auto-assign failed:', e.message); }
    }
    if (this.assignedTo && !this.assignedAt) this.assignedAt = new Date();
    await pickCampaign(this);
  }
});
leadSchema.post('save', function autoAssignBells(doc) {
  // Feature 65: an import's saves send no bell each; the import sends one per owner at the end (decision O).
  if (doc.$locals?.quietBells) { delete doc.$locals.autoAssigned; delete doc.$locals.autoAssignNone; return; }
  if (!doc.$locals?.autoAssigned && !doc.$locals?.autoAssignNone) return;
  import('../services/leads/autoAssign.js').then(({ autoAssignBells: send }) => send(doc))
    .catch((e) => console.error('[leads] auto-assign bell failed:', e.message))
    .finally(() => { delete doc.$locals.autoAssigned; delete doc.$locals.autoAssignNone; });
});

export default mongoose.model('Lead', leadSchema);
