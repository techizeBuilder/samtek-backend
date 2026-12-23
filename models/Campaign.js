// Feature 47 slice 3 (9 Dec 2026): a marketing campaign — one thing money is spent on to get leads.
// docs/client-features-2026-12/47-marketing-slice3-campaigns-logic.md (decided A–K as recommended).
// Spend is not stored here: it is the MarketingExpense rows that carry this campaign (decision A).
// Leads carry campaignId (models/Lead.js), set by services/campaigns/match.js or by hand.
import mongoose from 'mongoose';

export const CAMPAIGN_PLATFORMS = ['Meta', 'Google Ads', 'YouTube', 'IndiaMART', 'TradeIndia', 'Website', 'SEO', 'Event', 'Other'];
export const CAMPAIGN_OBJECTIVES = ['Leads', 'Awareness', 'Retargeting', 'Other'];

const campaignSchema = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  name: { type: String, required: true, trim: true },
  platform: { type: String, enum: CAMPAIGN_PLATFORMS, required: true },
  product: { type: String, default: 'All products', trim: true },   // a Sales Funnel product group, or 'All products'
  region: { type: String, default: 'All India', trim: true },       // a state, or 'All India'
  objective: { type: String, enum: CAMPAIGN_OBJECTIVES, default: 'Leads' },
  startDate: { type: Date, required: true },
  endDate: { type: Date, default: null },                           // null = still running
  monthlyBudget: { type: Number, default: 0, min: 0 },
  paused: { type: Boolean, default: false },
  // How its leads are found (decision C): the lead's source, and (optional) ad ids the lead must carry —
  // a Google Ads campaign id / name, a Facebook form id or ad id.
  // 21 Dec 2026: one or more sources (match.sources); match.source is kept only on campaigns saved before, read as a
  // list of one (services/campaigns/sources.js). docs/client-features-2026-12/campaign-sources-logic-2026-12-21.md
  match: {
    sources: { type: [String], default: undefined },
    source: { type: String, trim: true },
    adIds: { type: [String], default: [] },
  },
  notes: { type: String, default: '' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  // Feature 53 (12 Dec 2026): the accountable person (null = the creator, for campaigns made before), and every saved
  // change but the budget (which has budgetHistory), last 100. services/campaigns/editHistory.js
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  agency: { type: mongoose.Schema.Types.ObjectId, ref: 'MarketingAgency', default: null }, // feature 62: run by this agency
  editHistory: { type: [{ _id: false, at: Date, byName: String, changes: [String] }], default: [] },
  // Feature 47 slice 4 (decision B): a Marketing Head's budget waits for the Company Admin; monthlyBudget stays the
  // approved one meanwhile. History keeps every request and decision.
  budgetRequest: {
    amount: { type: Number, default: null }, status: { type: String, default: null }, // 'pending' | null
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, requestedByName: String, requestedAt: Date,
  },
  budgetHistory: { type: [{ _id: false, amount: Number, from: Number, status: String, reason: String, requestedByName: String, requestedAt: Date, decidedByName: String, decidedAt: Date }], default: [] },
  // Bells already sent (services/campaigns/alerts.js): the months whose budget bell rang, the date the "no leads"
  // bell counted from, the month the CPL jump was checked for.
  alerts: { budgetMonths: { type: [String], default: [] }, noLeadsFor: { type: Date, default: null }, cplMonth: { type: String, default: null },
    cplJump: { type: new mongoose.Schema({ month: String, text: String }, { _id: false }), default: null } }, // feature 59: last month's jump, for the Marketing Dashboard
  // F12 (23 Dec 2026): set while "Link past leads" runs on this campaign, so a second run waits (one at a time, across
  // server processes); older than 10 minutes counts as left over from a crash.
  linkingAt: { type: Date, default: null },
}, { timestamps: true });

campaignSchema.index({ companyId: 1, name: 1 }, { unique: true });
campaignSchema.index({ companyId: 1, startDate: 1 });
campaignSchema.index({ companyId: 1, agency: 1 }); // feature 62: an agency's campaigns

export default mongoose.model('Campaign', campaignSchema);
