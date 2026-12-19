// Feature 66 (15 Dec 2026): the latest name and status of an ads platform's campaign / ad group / ad, as the last pull
// saw it (read only). The daily figures are in AdDailyMetric.
import mongoose from 'mongoose';
import { AD_LEVELS } from './AdDailyMetric.js';

const adObjectSchema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  platform: { type: String, enum: ['google', 'meta'], required: true },
  account: { type: String, required: true },
  level: { type: String, enum: AD_LEVELS, required: true },
  extId: { type: String, required: true },
  campaignExtId: { type: String, default: '' },
  adGroupExtId: { type: String, default: '' },
  name: { type: String, default: '' },
  status: { type: String, default: '' }, // ENABLED / PAUSED / REMOVED
  servingStatus: { type: String, default: '' }, // campaign: SERVING / ENDED / SUSPENDED …
  channelType: { type: String, default: '' }, // campaign: SEARCH / DISPLAY / PERFORMANCE_MAX …
  adType: { type: String, default: '' },
  approval: { type: String, default: '' }, // ad: APPROVED / APPROVED_LIMITED / DISAPPROVED …
  reviewStatus: { type: String, default: '' },
  lastSeenAt: { type: Date, required: true },
  // Feature 66 slice 2 (16 Dec 2026): a campaign-level object linked to one of our campaigns (services/ads/adsSpend.js).
  // Never touched by the pull (it sets only the fields above).
  linkedCampaign: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', default: null },
  linkedAt: { type: Date, default: null },
  linkedByName: { type: String, default: '' },
  // Feature 66 slice 3 (19 Dec 2026): what the alerts already rang for (services/ads/adsAlerts.js). Never touched by the pull.
  alerts: {
    stepKey: { type: String, default: '' }, // campaign: the out-of-step state pair that rang ('' = in step)
    approvalBelled: { type: String, default: '' }, // ad: DISAPPROVED / APPROVED_LIMITED that rang ('' = fine)
    dropDay: { type: String, default: '' }, // campaign: the day the delivery-dropped bell rang for
  },
});

adObjectSchema.index({ company: 1, platform: 1, account: 1, level: 1, extId: 1 }, { unique: true });
adObjectSchema.index({ company: 1, platform: 1, linkedCampaign: 1 }); // feature 66 slice 2: a campaign's links

export default mongoose.models.AdObject || mongoose.model('AdObject', adObjectSchema);
