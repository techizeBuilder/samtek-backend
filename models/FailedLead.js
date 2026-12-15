// Feature 50 part (b) (12 Dec 2026): a lead that reached us but couldn't be saved (a Facebook lead whose details
// fetch failed, or a webhook lead our own save failed on), kept per company and retried every 15 minutes for
// 24 hours, then listed under "Failed leads" (Retry now / Dismiss). services/integrations/failedLeads.js
// docs/client-features-2026-12/50-no-silent-failure-logic.md (decision B).
import mongoose from 'mongoose';
import { INTEGRATION_CHANNELS } from './IntegrationLog.js';

export const RETRY_MINUTES = 15;
export const RETRY_HOURS = 24;

const failedLeadSchema = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  channel: { type: String, enum: INTEGRATION_CHANNELS, required: true },
  account: { type: String, default: '' },                 // IndiaMART: the seller mobile
  externalId: { type: String, default: '' },              // Facebook leadgen_id / Google lead_id / IndiaMART query id
  payload: { type: mongoose.Schema.Types.Mixed, default: {} }, // as received (Facebook: { pageId, changeValue })
  buyer: { name: { type: String, default: '' }, mobile: { type: String, default: '' } },
  firstError: { type: String, default: '' },
  lastError: { type: String, default: '' },
  attempts: { type: Number, default: 0 },
  lastTriedAt: { type: Date, default: null },
  nextTryAt: { type: Date, default: null },
  until: { type: Date, required: true },                  // retried automatically until then
  status: { type: String, enum: ['retrying', 'failed', 'saved', 'dismissed'], default: 'retrying' },
  savedLeadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', default: null },
  savedLeadCode: { type: String, default: '' },
  savedAt: { type: Date, default: null },
  savedByName: { type: String, default: '' },             // '' = the automatic retry
  dismissReason: { type: String, default: '' },
  dismissedByName: { type: String, default: '' },
  dismissedAt: { type: Date, default: null },
}, { timestamps: true });

failedLeadSchema.index({ status: 1, nextTryAt: 1 });
failedLeadSchema.index({ companyId: 1, status: 1, createdAt: -1 });
failedLeadSchema.index({ companyId: 1, channel: 1, externalId: 1 });

export default mongoose.model('FailedLead', failedLeadSchema);
