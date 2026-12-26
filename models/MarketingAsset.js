import mongoose from 'mongoose';

// Feature 60 (14 Dec 2026): the Marketing Library. docs/client-features-2026-12/60-marketing-library-logic.md
//   kind     — what the file is (services/marketing/library.js says which file types each kind takes)
//   products — the products it belongs to; general = the company's own (certificates, company profile …)
//   link     — a video kept on YouTube / Google Drive: no file here
// Which photo / brochure / video a product uses is NOT stored here: it is the product's own image / brochureUrl /
// videoUrl, so the Product Master and the library can't disagree.
export const ASSET_KINDS = ['Photo', 'Video', 'Brochure', 'Spec sheet', 'Ad design', 'Certificate', 'Company profile', 'Testimonial'];

const MarketingAssetSchema = new mongoose.Schema({
  fileName:      { type: String, required: true, trim: true }, // the title
  titleFromFile: { type: Boolean, default: undefined }, // F29 (25 Dec 2026): the title was copied from the file's name (none typed)
  originalName:  { type: String, default: '' },
  fileType:      { type: String, enum: ['PDF','DOC','DOCX','JPG','JPEG','PNG','WEBP','MP4','MOV','LINK'], required: true },
  fileUrl:       { type: String, default: '' },
  link:          { type: String, default: '' },
  kind:          { type: String, enum: ASSET_KINDS, default: undefined },
  products:      [{ type: mongoose.Schema.Types.ObjectId, ref: 'Item' }],
  general:       { type: Boolean, default: false },
  thumbnail:     { type: String, default: '' },
  category:      { type: mongoose.Schema.Types.ObjectId, ref: 'MarketingCategory', default: null },
  subcategory:   { type: mongoose.Schema.Types.ObjectId, ref: 'MarketingCategory', default: null },
  product:       { type: String, default: '', trim: true }, // the products' names, for the text search and Sales Requests' matching
  description:   { type: String, default: '' },
  tags:          [{ type: String, trim: true }],
  versionNumber: { type: String, default: '1.0' },
  shareCount:    { type: Number, default: 0 },
  lastSharedAt:  { type: Date, default: null }, // slice 3: sent to a buyer (services/marketing/material.js)
  // Slice 4: a Testimonial's customer agreed to be shown publicly (set by linking it to a happy customer,
  // services/marketing/happyCustomers.js). Without it, Sales isn't offered it and it can't be marked as posted.
  consent:       { type: Boolean, default: false },
  happyCustomer: { type: mongoose.Schema.Types.ObjectId, ref: 'MarketingHappyCustomer', default: null },
  customerName:  { type: String, default: '' },
  // Feature 62: made by this agency, delivering this line of its monthly scope (counted once approved).
  agency:        { type: mongoose.Schema.Types.ObjectId, ref: 'MarketingAgency', default: null },
  agencyLine:    { type: mongoose.Schema.Types.ObjectId, default: null },
  // Slice 2: approval (services/marketing/approval.js). No status = approved (a file from before it).
  status:        { type: String, enum: ['Draft', 'Waiting', 'Sent back', 'Approved'], default: undefined },
  waitingFor:    { type: String, enum: ['head', 'admin', null], default: null },
  sentAt:        { type: Date, default: null },
  approvals:     [{ _id: false, by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, name: String, role: String, at: Date }],
  sentBack:      { type: new mongoose.Schema({ by: mongoose.Schema.Types.ObjectId, name: String, at: Date, comment: String }, { _id: false }), default: null },
  published:     [{ platform: String, url: String, at: Date, byName: String }],
  uploadedBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  company:       { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
}, { timestamps: true });

MarketingAssetSchema.index({ company: 1, fileType: 1 });
MarketingAssetSchema.index({ company: 1, category: 1 });
MarketingAssetSchema.index({ company: 1, tags: 1 });
MarketingAssetSchema.index({ company: 1, kind: 1, createdAt: -1 });
MarketingAssetSchema.index({ company: 1, createdAt: -1 });
MarketingAssetSchema.index({ company: 1, products: 1 });
MarketingAssetSchema.index({ company: 1, status: 1, waitingFor: 1, sentAt: 1 });
MarketingAssetSchema.index({ company: 1, agencyLine: 1 }); // feature 62: a scope line's delivered files

export default mongoose.model('MarketingAsset', MarketingAssetSchema);
