import mongoose from 'mongoose';
import MarketingExpense, { MARKETING_EXPENSE_CATEGORIES, COUNTED } from '../models/MarketingExpense.js';
import Campaign from '../models/Campaign.js';
import { checkBudgetBell } from '../services/campaigns/alerts.js'; // feature 47 slice 4
import { refuseHandAdsCost, AdsError } from '../services/ads/adsSpend.js'; // feature 66 slice 2
import { pageIdsByDay, inOrder, formDate } from '../services/marketing/expenseOrder.js'; // F10

const cid = (req) => req.user.companyId;

// Feature 47 slice 3 (decision A): an expense may carry a campaign (it is then that campaign's spend).
// → undefined (not sent: leave as is), null (cleared), or the campaign's id; 'bad' when not one of the company's.
async function campaignFrom(req, raw) {
  if (raw === undefined) return undefined;
  if (raw === null || raw === '' || raw === 'none') return null;
  if (!mongoose.isValidObjectId(String(raw))) return 'bad';
  const c = await Campaign.findOne({ _id: raw, companyId: cid(req) }).select('_id').lean();
  return c ? c._id : 'bad';
}

// Feature 62 slice 2: an agency's bill is changed and decided on the Agencies page only (its approval rules live there).
const isBill = (e) => !!(e.agency || e.bill?.status);
const BILL_HERE = 'This is an agency bill: change or delete it on the Agencies page.';
// Feature 66 slice 2: an entry from Google Ads changes with Google (each pull); unlinking on Campaigns removes it.
const ADS_HERE = 'From Google Ads: it changes with Google. Unlink the Google campaign on Campaigns to remove it.';
const adsRefused = (res, e) => { if (e instanceof AdsError) { res.status(e.status).json({ success: false, message: e.message }); return true; } return false; };

const canManage = (req, expense) => {
  const role = req.user.role;
  if (role === 'Marketing Head' || role === 'Superadmin' || role === 'Super Admin') return true;
  return expense.addedBy.toString() === req.user._id.toString();
};

// ─── GET /api/marketing/expenses/categories ────────────────────────────────
export const getMarketingExpenseCategories = async (req, res) => {
  res.json({ success: true, data: MARKETING_EXPENSE_CATEGORIES });
};

// ─── POST /api/marketing/expenses ──────────────────────────────────────────
export const createMarketingExpense = async (req, res) => {
  try {
    const { category, amount, date, notes } = req.body;

    if (!category || !MARKETING_EXPENSE_CATEGORIES.includes(category)) {
      return res.status(400).json({ success: false, message: 'Invalid or missing expense category' });
    }
    const campaignId = await campaignFrom(req, req.body.campaignId);
    if (campaignId === 'bad') return res.status(400).json({ success: false, message: 'Not one of your company’s campaigns.' });
    const amountNum = Number(amount);
    if (!(amountNum > 0)) {
      return res.status(400).json({ success: false, message: 'Amount must be greater than 0' });
    }

    const when = date ? formDate(date) : new Date(); // F10: a form's day → 12:00 India, as Add spend saves it
    try { await refuseHandAdsCost(cid(req), campaignId, category, [when]); } catch (e) { if (adsRefused(res, e)) return; throw e; } // feature 66 slice 2

    const expense = await MarketingExpense.create({
      companyId: cid(req),
      category,
      amount: amountNum,
      date: when,
      notes: notes || '',
      addedBy: req.user._id,
      ...(campaignId ? { campaignId } : {}),
    });

    if (campaignId) await checkBudgetBell(campaignId, [expense.date]); // slice 4
    const populated = await expense.populate([{ path: 'addedBy', select: 'fullName username' }, { path: 'campaignId', select: 'name platform' }]);
    res.status(201).json({ success: true, data: populated });
  } catch (error) {
    console.error('Error creating marketing expense:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── GET /api/marketing/expenses ────────────────────────────────────────────
export const getMarketingExpenses = async (req, res) => {
  try {
    const { category, month, from, to, page = 1, limit = 20 } = req.query;
    const query = { companyId: cid(req) };

    if (category) query.category = category;
    // Feature 47 slice 3: ?campaign=<id> | none
    // F20 (23 Dec 2026): ?origin=google | meta | agency | hand: where an entry came from (the platforms' locked entries,
    // an agency's bill, or typed by hand).
    const origin = String(req.query.origin || '');
    if (origin === 'google' || origin === 'meta') query['ads.platform'] = origin;
    else if (origin === 'agency') query.agency = { $ne: null };
    else if (origin === 'hand') { query['ads.extId'] = { $exists: false }; query.agency = null; }
    if (req.query.campaign === 'none') query.campaignId = null;
    else if (req.query.campaign && mongoose.isValidObjectId(String(req.query.campaign))) query.campaignId = new mongoose.Types.ObjectId(String(req.query.campaign));

    if (month) {
      // month = 'YYYY-MM'
      const [y, m] = month.split('-').map(Number);
      const start = new Date(y, m - 1, 1);
      const end = new Date(y, m, 1);
      query.date = { $gte: start, $lt: end };
    } else if (from || to) {
      query.date = {};
      if (from) query.date.$gte = new Date(from);
      if (to) query.date.$lte = new Date(to);
    }

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    // F10 (22 Dec 2026): in day order (the India day, then newest added first), whatever time of day each was saved with.
    const pageIds = await pageIdsByDay(query, skip, limitNum);
    const [expenses, total, totalAmountAgg] = await Promise.all([
      MarketingExpense.find({ _id: { $in: pageIds } })
        .populate('addedBy', 'fullName username')
        .populate('campaignId', 'name platform')
        .populate('agency', 'name') // feature 62 slice 2
        .lean()
        .then((docs) => inOrder(pageIds, docs)),
      MarketingExpense.countDocuments(query),
      MarketingExpense.aggregate([
        { $match: { ...query, ...COUNTED } }, // feature 62 slice 2: approved spend only
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
    ]);
    const [waitingAgg] = await MarketingExpense.aggregate([{ $match: { ...query, 'bill.status': 'Waiting' } }, { $group: { _id: null, total: { $sum: '$amount' }, n: { $sum: 1 } } }]);

    res.json({
      waiting: { total: waitingAgg?.total || 0, count: waitingAgg?.n || 0 }, // feature 62 slice 2
      success: true,
      data: expenses,
      pagination: {
        currentPage: pageNum,
        totalPages: Math.ceil(total / limitNum),
        totalRecords: total,
      },
      totalAmount: totalAmountAgg[0]?.total || 0,
    });
  } catch (error) {
    console.error('Error fetching marketing expenses:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── GET /api/marketing/expenses/summary ───────────────────────────────────
// Category-wise and month-wise totals, for the Marketing Expense Reports.
export const getMarketingExpenseSummary = async (req, res) => {
  try {
    const { month, year } = req.query;
    const query = { companyId: cid(req) };

    if (month) {
      const [y, m] = month.split('-').map(Number);
      query.date = { $gte: new Date(y, m - 1, 1), $lt: new Date(y, m, 1) };
    } else if (year) {
      query.date = { $gte: new Date(Number(year), 0, 1), $lt: new Date(Number(year) + 1, 0, 1) };
    }

    const [byCategory, byMonth, grandTotal] = await Promise.all([
      MarketingExpense.aggregate([
        { $match: { ...query, ...COUNTED } }, // feature 62 slice 2
        { $group: { _id: '$category', total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
      ]),
      MarketingExpense.aggregate([
        { $match: { companyId: cid(req), ...COUNTED } },
        {
          $group: {
            _id: { year: { $year: '$date' }, month: { $month: '$date' } },
            total: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
        { $sort: { '_id.year': -1, '_id.month': -1 } },
        { $limit: 12 },
      ]),
      MarketingExpense.aggregate([
        { $match: { ...query, ...COUNTED } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
    ]);

    res.json({
      success: true,
      data: {
        byCategory: byCategory.map(c => ({ category: c._id, total: c.total, count: c.count })),
        byMonth: byMonth.map(m => ({ year: m._id.year, month: m._id.month, total: m.total, count: m.count })),
        grandTotal: grandTotal[0]?.total || 0,
      },
    });
  } catch (error) {
    console.error('Error fetching marketing expense summary:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── PUT /api/marketing/expenses/:id ────────────────────────────────────────
export const updateMarketingExpense = async (req, res) => {
  try {
    const expense = await MarketingExpense.findOne({ _id: req.params.id, companyId: cid(req) });
    if (!expense) return res.status(404).json({ success: false, message: 'Expense not found' });

    if (isBill(expense)) return res.status(400).json({ success: false, message: BILL_HERE });
    if (expense.ads?.extId) return res.status(400).json({ success: false, message: ADS_HERE }); // feature 66 slice 2
    if (!canManage(req, expense)) {
      return res.status(403).json({ success: false, message: 'You can only edit your own expense entries' });
    }

    const { category, amount, date, notes } = req.body;
    if (category !== undefined) {
      if (!MARKETING_EXPENSE_CATEGORIES.includes(category)) {
        return res.status(400).json({ success: false, message: 'Invalid expense category' });
      }
      expense.category = category;
    }
    if (amount !== undefined) {
      const amountNum = Number(amount);
      if (!(amountNum > 0)) return res.status(400).json({ success: false, message: 'Amount must be greater than 0' });
      expense.amount = amountNum;
    }
    if (date !== undefined) expense.date = formDate(date); // F10
    if (notes !== undefined) expense.notes = notes;
    const campaignId = await campaignFrom(req, req.body.campaignId);
    if (campaignId === 'bad') return res.status(400).json({ success: false, message: 'Not one of your company’s campaigns.' });
    if (campaignId !== undefined) expense.campaignId = campaignId || undefined;
    // Feature 66 slice 2: a change of category, date or campaign may not put hand "Ads Cost" on a day Google covers.
    if (expense.isModified('category') || expense.isModified('date') || expense.isModified('campaignId')) {
      try { await refuseHandAdsCost(cid(req), expense.campaignId, expense.category, [expense.date]); } catch (e) { if (adsRefused(res, e)) return; throw e; }
    }

    await expense.save();
    if (expense.campaignId) await checkBudgetBell(expense.campaignId, [expense.date]).catch(() => {}); // slice 4, after the save
    const populated = await expense.populate('addedBy', 'fullName username');
    res.json({ success: true, data: populated });
  } catch (error) {
    console.error('Error updating marketing expense:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ─── DELETE /api/marketing/expenses/:id ─────────────────────────────────────
export const deleteMarketingExpense = async (req, res) => {
  try {
    const expense = await MarketingExpense.findOne({ _id: req.params.id, companyId: cid(req) });
    if (!expense) return res.status(404).json({ success: false, message: 'Expense not found' });

    if (isBill(expense)) return res.status(400).json({ success: false, message: BILL_HERE });
    if (expense.ads?.extId) return res.status(400).json({ success: false, message: ADS_HERE }); // feature 66 slice 2
    if (!canManage(req, expense)) {
      return res.status(403).json({ success: false, message: 'You can only delete your own expense entries' });
    }

    await expense.deleteOne();
    res.json({ success: true, message: 'Expense deleted' });
  } catch (error) {
    console.error('Error deleting marketing expense:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};
