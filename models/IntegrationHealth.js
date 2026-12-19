// Feature 50 (12 Dec 2026): the state of one lead connection of a company (one row per company + channel + account),
// so the "not working" / "working again" / "gone quiet" bells ring once. Kept by
// services/integrations/integrationHealth.js. docs/client-features-2026-12/50-no-silent-failure-logic.md
import mongoose from 'mongoose';
import { INTEGRATION_CHANNELS } from './IntegrationLog.js';

const integrationHealthSchema = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  channel: { type: String, enum: [...INTEGRATION_CHANNELS, 'googleAdsReporting', 'metaAdsReporting'], required: true }, // feature 66 / 67: the figures pulls' runs too
  account: { type: String, default: '' },
  lastOkAt: { type: Date, default: null },
  lastFailAt: { type: Date, default: null },
  lastError: { type: String, default: '' },
  failStreak: { type: Number, default: 0 },
  failSince: { type: Date, default: null },          // the first failure of the current streak
  down: { type: Boolean, default: false },           // a "not working" bell was sent and no success since
  alertedFailAt: { type: Date, default: null },
  lastLeadAt: { type: Date, default: null },
  alertedQuietAt: { type: Date, default: null },     // set when the "gone quiet" bell rang; cleared by a new lead
}, { versionKey: false, timestamps: true });

integrationHealthSchema.index({ companyId: 1, channel: 1, account: 1 }, { unique: true });

export default mongoose.model('IntegrationHealth', integrationHealthSchema);
