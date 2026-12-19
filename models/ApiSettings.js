import mongoose from 'mongoose';

// Until 1 Dec 2026 this was a single global document whose integrations each carried
// `assignedCompanyIds` (the companies that got its leads). Feature 37 made it one document
// per company (see the companyId note below and docs/client-features-2026-12/37-*).
const companyRef = { type: mongoose.Schema.Types.ObjectId, ref: 'Company' };

const apiSettingsSchema = new mongoose.Schema({
  // Feature 37 (1 Dec 2026): one document PER COMPANY now (its Company Admin sets it in
  // Company Settings → Integrations); the assignedCompanyIds below are no longer read.
  // The old shared document has no companyId: it was copied into the companies once
  // (movedToCompaniesAt) and is kept, unread, for rollback. Readers go through
  // services/integrations/companyIntegrations.js.
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
  // true on every per-company document. The old shared one (which still carried the companyId of
  // the company that first created it, from before the settings were shared) has none: its
  // companyId was moved to legacyCompanyId when it was copied out (movedToCompaniesAt).
  perCompany: { type: Boolean, default: false },
  legacyCompanyId: { type: mongoose.Schema.Types.ObjectId, default: null },
  movedToCompaniesAt: { type: Date, default: null },

  // ─── IndiaMART Settings ───────────────────────────────────────
  indiamart: {
    enabled: { type: Boolean, default: false },
    sellerMobile: { type: String, default: '' },
    authKey: { type: String, default: '' },
    accounts: [{
      apiName: { type: String, default: '' },
      sellerMobile: { type: String, default: '' },
      authKey: { type: String, default: '' },
      lastSyncedAt: { type: Date }
    }],
    assignmentRule: {
      type: String,
      enum: ['round_robin', 'random'],
      default: 'round_robin'
    },
    assignedUserIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    assignedCompanyIds: [companyRef],
    lastAssignedIndex: { type: Number, default: 0 },
    lastSyncedAt: { type: Date }
  },

  // ─── IVR / Acefone Settings ───────────────────────────────────
  ivr: {
    enabled: { type: Boolean, default: false },
    apiKey: { type: String, default: '' },
    callerID: { type: String, default: '' },  // outbound caller ID shown to customer (e.g. 9240246800)
    assignmentRule: {
      type: Number,
      enum: [1, 2, 3],
      default: 2
    },
    assignedUserIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    assignedCompanyIds: [companyRef],
    lastAssignedIndex: { type: Number, default: 0 },
    lastSyncedAt: { type: Date }
  },

  // ─── Website Webhook Settings ─────────────────────────────────
  website: {
    enabled: { type: Boolean, default: false },
    apiKey: { type: String, default: '' },
    assignedUserIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    assignedCompanyIds: [companyRef]
  },

  // ─── AI Bot lead webhook (feature 77, 18 Dec 2026) ─────────────
  // The company's own AI Bot (sold by subscription) pushes reviewed leads to /api/leads/ai-bot-webhook with this key.
  // docs/client-features-2026-12/77-ai-bot-lead-webhook-logic.md
  aiBot: {
    enabled: { type: Boolean, default: false },
    apiKey: { type: String, default: '' },
    assignedUserIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },

  // ─── Google Ads Lead Form Webhook Settings ─────────────────────
  // webhookKey doubles as both the ?q= tenant identifier (our own
  // convention) AND the "google_key" shared secret Google Ads echoes
  // back in every payload for its own verification handshake.
  googleAds: {
    enabled: { type: Boolean, default: false },
    webhookKey: { type: String, default: '' },
    assignedUserIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    assignedCompanyIds: [companyRef],
    lastSyncedAt: { type: Date }
  },

  // ─── Facebook / Meta Lead Ads Webhook Settings ─────────────────
  // verifyToken: echoed back on Facebook's one-time GET handshake when the
  // webhook is subscribed in the App dashboard (hub.verify_token).
  // pageAccessToken: a long-lived Page token — the POST notification only
  // carries a leadgen_id, so this is required to actually fetch the lead's
  // field data back from the Graph API.
  facebook: {
    enabled: { type: Boolean, default: false },
    verifyToken: { type: String, default: '' },
    pageAccessToken: { type: String, default: '' },
    pageId: { type: String, default: '' },
    assignedUserIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    assignedCompanyIds: [companyRef],
    lastSyncedAt: { type: Date }
  },

  // ─── WhatsApp Cloud API (Meta) Settings ─────────────────────────
  // accessToken must be a permanent System User token (not the 24h test
  // token from the Meta dashboard) — used as Authorization: Bearer ...
  // when POSTing to graph.facebook.com/<ver>/<phoneNumberId>/messages.
  // Free-text sends only succeed inside a customer's 24h service window;
  // outside it, Meta requires an approved message Template instead.
  whatsapp: {
    enabled: { type: Boolean, default: false },
    phoneNumberId: { type: String, default: '' },
    accessToken: { type: String, default: '' },
    lastSyncedAt: { type: Date }
  },

  // ─── Feature 66 (15 Dec 2026): Google Ads reporting (read only) ───────────
  // The account number(s) the Company Admin gives, and what Test connection / the pulls learned. The ERP's own key is
  // in AdsPlatformKey (Super Admin). Not a lead source: services/ads/googleAdsReporting.js handles it, not CHANNELS.
  googleAdsReporting: {
    enabled: { type: Boolean, default: false },
    customerId: { type: String, default: '' },
    managerId: { type: String, default: '' },
    accountName: String, currency: String, timeZone: String, testAccount: Boolean,
    lastTestAt: Date, lastTestOk: Boolean, lastTestMessage: String,
    lastPullAt: Date, lastPullFrom: String, lastPullTo: String,
    lastPullCounts: { campaigns: Number, adGroups: Number, ads: Number, rows: Number },
    backfilledAt: Date, pullNowAt: Date,
  },

  // ─── Feature 67 (19 Dec 2026): Meta ads reporting (read only) ─────────────
  // The company's own System User token (sealed by utils/secretBox.js; never sent back) + ad account id (decision N),
  // and what Test connection / the pulls learned. services/ads/metaAdsReporting.js; not a lead source.
  metaAdsReporting: {
    enabled: { type: Boolean, default: false },
    adAccountId: { type: String, default: '' },
    tokenEnc: { type: String, default: '' },
    tokenSavedAt: Date,
    accountName: String, currency: String, timeZone: String, accountStatus: Number,
    lastTestAt: Date, lastTestOk: Boolean, lastTestMessage: String,
    lastPullAt: Date, lastPullFrom: String, lastPullTo: String,
    lastPullCounts: { campaigns: Number, adGroups: Number, ads: Number, rows: Number },
    backfilledAt: Date, pullNowAt: Date,
  }

}, { timestamps: true });

// One per company (the old shared document has companyId null, which the partial filter leaves out).
apiSettingsSchema.index({ companyId: 1 }, { unique: true, partialFilterExpression: { companyId: { $type: 'objectId' } } });

export default mongoose.model('ApiSettings', apiSettingsSchema);
