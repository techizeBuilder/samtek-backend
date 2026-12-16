import mongoose from 'mongoose';

// Fixed category list — Marketing Head/Employee pick one per entry. Kept as
// a single source of truth (also served via GET /api/marketing/expenses/categories)
// so the frontend dropdown never drifts out of sync with the schema enum.
export const MARKETING_EXPENSE_CATEGORIES = [
  'Video Shooting Cost',
  'Ads Cost',
  'Printing & Labeling Cost',
  'Graphics Cost',
  'Marketing Consultant Cost',
  'Field Marketing Cost',
  'Influencer Marketing Cost',
  'Marketing Tools Cost',
  'SEO Cost',
  'Server Cost',
  'Marketing Platform Cost',
  'Web Development Cost',
  'Video Editing Cost',
  'Software/Subscription Cost',
  'Other Marketing Expense',
];

const marketingExpenseSchema = new mongoose.Schema({
  companyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true,
  },
  category: {
    type: String,
    required: true,
    enum: MARKETING_EXPENSE_CATEGORIES,
  },
  amount: {
    type: Number,
    required: true,
    min: 0,
  },
  // The date the expense actually happened (may be backdated); separate from
  // createdAt below, which is the immutable "logged at" timestamp.
  date: {
    type: Date,
    required: true,
    default: Date.now,
  },
  notes: {
    type: String,
    trim: true,
    default: '',
  },
  addedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: function () { return !this.ads?.extId; }, // feature 66 slice 2: an ads platform's entry has no person
  },
  // Feature 47 slice 3 (9 Dec 2026): an expense with a campaign is that campaign's spend (decision A); a fee spread
  // over months is saved as one expense per month sharing a spreadGroup.
  campaignId: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', default: undefined },
  spreadGroup: { type: String, default: undefined },
  // Feature 62 slice 2 (15 Dec 2026): an agency's bill (services/marketing/agencyBills.js): the agency, the month it pays
  // for, and the Company Admin's decision. Only an approved one counts as spend (COUNTED below).
  agency: { type: mongoose.Schema.Types.ObjectId, ref: 'MarketingAgency', default: undefined },
  forMonth: { type: String, default: undefined }, // YYYY-MM
  // Feature 66 slice 2 (16 Dec 2026): a locked "Ads Cost" entry written from an ads platform's daily cost (one per
  // platform campaign per day; services/ads/adsSpend.js). Changed only by the pull and by linking; refused on the
  // Marketing Expenses routes.
  ads: {
    type: new mongoose.Schema({ platform: String, account: String, extId: String, date: String }, { _id: false }),
    default: undefined,
  },
  bill: {
    type: new mongoose.Schema({
      status: { type: String, enum: ['Waiting', 'Approved', 'Sent back'] }, addedByName: String,
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, byName: String, at: Date, note: String, reason: String,
    }, { _id: false }),
    default: undefined,
  },
}, {
  timestamps: true, // createdAt = exact date+time this expense was logged
});

marketingExpenseSchema.index({ companyId: 1, date: -1 });
marketingExpenseSchema.index({ companyId: 1, category: 1 });
marketingExpenseSchema.index({ companyId: 1, addedBy: 1 });
marketingExpenseSchema.index({ companyId: 1, campaignId: 1, date: -1 }); // feature 47 slice 3
marketingExpenseSchema.index({ companyId: 1, agency: 1, forMonth: -1 }); // feature 62 slice 2: an agency's bills
marketingExpenseSchema.index({ companyId: 1, 'bill.status': 1, createdAt: 1 }); // feature 62 slice 2: waiting bills
// Feature 66 slice 2: one entry per ads platform campaign per day.
marketingExpenseSchema.index({ companyId: 1, 'ads.platform': 1, 'ads.account': 1, 'ads.extId': 1, 'ads.date': 1 }, { unique: true, partialFilterExpression: { 'ads.extId': { $exists: true } } });

/** Feature 62 slice 2: what counts as spend — everything except an agency bill waiting for, or sent back by, the Company Admin. */
export const COUNTED = { 'bill.status': { $nin: ['Waiting', 'Sent back'] } };

export default mongoose.model('MarketingExpense', marketingExpenseSchema);
