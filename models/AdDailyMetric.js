// Feature 66 (15 Dec 2026): an ads platform's figures for one campaign / ad group / ad on one day, read from the
// platform (read only). Rewritten by each pull for its window; kept 25 months (decision K), then removed by the TTL.
// docs/client-features-2026-12/66-67-batch-f-ads-api-logic.md
import mongoose from 'mongoose';

export const AD_LEVELS = ['campaign', 'adGroup', 'ad'];
export const KEEP_MONTHS = 25;

const adDailyMetricSchema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  platform: { type: String, enum: ['google', 'meta'], required: true },
  account: { type: String, required: true }, // the platform's account number
  level: { type: String, enum: AD_LEVELS, required: true },
  extId: { type: String, required: true },
  campaignExtId: { type: String, default: '' },
  adGroupExtId: { type: String, default: '' },
  date: { type: String, required: true }, // YYYY-MM-DD in the account's time zone
  cost: { type: Number, default: 0 }, // in the account's currency, before tax (decision F)
  impressions: { type: Number, default: 0 },
  clicks: { type: Number, default: 0 },
  conversions: { type: Number, default: 0 },
  conversionValue: { type: Number, default: 0 },
  currency: { type: String, default: '' },
  pulledAt: { type: Date, required: true },
  expireAt: { type: Date, required: true },
});

adDailyMetricSchema.index({ company: 1, platform: 1, account: 1, level: 1, extId: 1, date: 1 }, { unique: true });
adDailyMetricSchema.index({ company: 1, platform: 1, level: 1, date: 1 });
adDailyMetricSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.AdDailyMetric || mongoose.model('AdDailyMetric', adDailyMetricSchema);
