// Feature 66 (15 Dec 2026): the ERP's own key for an ads platform (Google: a service account's key file), one per
// platform, set by the Super Admin. The key is sealed (utils/secretBox.js) and never sent to a page.
import mongoose from 'mongoose';

const adsPlatformKeySchema = new mongoose.Schema({
  platform: { type: String, enum: ['google'], required: true },
  keyEnc: { type: String, required: true },
  clientEmail: { type: String, default: '' }, // shown: the email each company's Google Ads admin adds as a Read-only user
  projectId: { type: String, default: '' },
  savedAt: { type: Date, default: Date.now },
  savedByName: { type: String, default: '' },
}, { timestamps: true });

adsPlatformKeySchema.index({ platform: 1 }, { unique: true });

export default mongoose.models.AdsPlatformKey || mongoose.model('AdsPlatformKey', adsPlatformKeySchema);
