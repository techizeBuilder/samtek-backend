import MarketingAsset from '../models/MarketingAsset.js';
import MarketingCategory from '../models/MarketingCategory.js';
import MarketingShareLog from '../models/MarketingShareLog.js';
import { marketingDashboard, mayOpen } from '../services/marketing/dashboard.js'; // feature 59

const cid = (req) => req.user.companyId;
const uid = (req) => req.user._id;

// ─── DASHBOARD ────────────────────────────────────────────────────────────────
// Feature 59 (14 Dec 2026): the Marketing Dashboard (services/marketing/dashboard.js). The old one counted the files of
// the empty library and was open to anyone logged in; the file counts return with the library redesign.
export const getDashboard = async (req, res) => {
  try {
    if (!mayOpen(req.user)) return res.status(403).json({ success: false, message: 'Only Marketing and the Company Admin have this dashboard.' });
    res.json({ success: true, ...(await marketingDashboard(req.user)), generatedAt: new Date() });
  } catch (err) {
    console.error('[marketing dashboard]', err);
    res.status(500).json({ success: false, message: 'The dashboard could not be loaded.' });
  }
};

// ─── CATEGORIES ───────────────────────────────────────────────────────────────
export const getCategories = async (req, res) => {
  try {
    const categories = await MarketingCategory.find({ company: cid(req) })
      .populate('parentCategory', 'name').sort({ parentCategory: 1, name: 1 }).lean();
    res.json({ success: true, data: categories });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const createCategory = async (req, res) => {
  try {
    const { name, parentCategory } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Category name is required' });
    const category = await MarketingCategory.create({ name, parentCategory: parentCategory || null, company: cid(req) });
    res.status(201).json({ success: true, data: category, message: 'Category created' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const updateCategory = async (req, res) => {
  try {
    const category = await MarketingCategory.findOneAndUpdate(
      { _id: req.params.id, company: cid(req) },
      { $set: req.body },
      { new: true }
    );
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });
    res.json({ success: true, data: category, message: 'Category updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const deleteCategory = async (req, res) => {
  try {
    const category = await MarketingCategory.findOne({ _id: req.params.id, company: cid(req) });
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });
    // Unset category from assets using it
    await MarketingAsset.updateMany({ company: cid(req), category: req.params.id }, { $set: { category: null } });
    await MarketingAsset.updateMany({ company: cid(req), subcategory: req.params.id }, { $set: { subcategory: null } });
    await MarketingCategory.deleteMany({ company: cid(req), parentCategory: req.params.id }); // delete sub-categories
    await category.deleteOne();
    res.json({ success: true, message: 'Category deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── REPORTS ─────────────────────────────────────────────────────────────────
export const getReports = async (req, res) => {
  try {
    const company = cid(req);

    const [byEmployee, byCustomer, mostUsed, byMethod] = await Promise.all([
      // Employee sharing report
      MarketingShareLog.aggregate([
        { $match: { company, action: 'Share' } },
        { $group: { _id: '$performedBy', count: { $sum: 1 }, customers: { $addToSet: '$customerName' } } },
        { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
        { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
        { $project: { name: '$user.fullName', count: 1, uniqueCustomers: { $size: '$customers' } } },
        { $sort: { count: -1 } },
      ]),
      // Customer-wise shared files
      MarketingShareLog.aggregate([
        { $match: { company, action: 'Share', customerName: { $ne: '' } } },
        { $group: { _id: '$customerName', count: { $sum: 1 }, phone: { $first: '$customerPhone' }, files: { $addToSet: '$assetName' } } },
        { $sort: { count: -1 } },
        { $limit: 50 },
      ]),
      // Most used content
      MarketingAsset.find({ company }).sort({ shareCount: -1 }).limit(20)
        .populate('category', 'name').lean(),
      // Share method breakdown
      MarketingShareLog.aggregate([
        { $match: { company, action: 'Share' } },
        { $group: { _id: '$shareMethod', count: { $sum: 1 } } },
      ]),
    ]);

    res.json({ success: true, data: { byEmployee, byCustomer, mostUsed, byMethod } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── SALES / LEAD REPORT: removed 9 Dec 2026 (feature 47 slice 2, decision I) ─────────
// It added up the won leads' deal value, which holds the cash (the 2 Dec money rule), and read all history.
// Replaced by the Sales Funnel page: services/salesFunnel/, routes/salesFunnel.routes.js.

// ─── AUDIT LOGS ───────────────────────────────────────────────────────────────
export const getAuditLogs = async (req, res) => {
  try {
    const { action, page = 1, limit = 30 } = req.query;
    const query = { company: cid(req) };
    if (action) query.action = action;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [logs, total] = await Promise.all([
      MarketingShareLog.find(query)
        .populate('performedBy', 'fullName role')
        .sort({ createdAt: -1 })
        .skip(skip).limit(parseInt(limit)).lean(),
      MarketingShareLog.countDocuments(query),
    ]);

    res.json({ success: true, data: logs, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── NOTIFICATIONS ────────────────────────────────────────────────────────────
export const getNotifications = async (req, res) => {
  try {
    const logs = await MarketingShareLog.find({ company: cid(req), action: { $in: ['Upload', 'Edit'] } })
      .populate('performedBy', 'fullName').sort({ createdAt: -1 }).limit(20).lean();
    res.json({ success: true, data: logs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// The library's files and the products' photo / brochure / video: services/marketing/library.js (feature 60, 14 Dec 2026).
