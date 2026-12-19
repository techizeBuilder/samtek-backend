// Feature 50 (12 Dec 2026): one row per pull / webhook call of a lead connection, per company.
// docs/client-features-2026-12/50-no-silent-failure-logic.md (decision A). Removed after 90 days (TTL on expireAt).
// Written only through services/integrations/integrationHealth.js recordRun().
import mongoose from 'mongoose';

export const INTEGRATION_CHANNELS = ['indiamart', 'website', 'googleAds', 'facebook', 'aiBot']; // aiBot: feature 77
export const LOG_DAYS = 90;

const integrationLogSchema = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  channel: { type: String, enum: [...INTEGRATION_CHANNELS, 'googleAdsReporting', 'metaAdsReporting'], required: true }, // feature 66 / 67: the figures pulls' runs too
  account: { type: String, default: '' },            // an IndiaMART account's name / mobile; '' for the others
  how: { type: String, enum: ['pull', 'push', 'button', 'retry'], required: true },
  ok: { type: Boolean, required: true },
  saved: { type: Number, default: 0 },               // leads created for this company by this call
  skipped: { type: Number, default: 0 },
  error: { type: String, default: '' },
  at: { type: Date, default: Date.now },
  expireAt: { type: Date, required: true },
}, { versionKey: false });

integrationLogSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });
integrationLogSchema.index({ companyId: 1, channel: 1, at: -1 });

export default mongoose.model('IntegrationLog', integrationLogSchema);
