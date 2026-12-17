import MarketingRequest from '../models/MarketingRequest.js';
import MarketingAsset from '../models/MarketingAsset.js';
import { APPROVED } from '../services/marketing/approval.js';
import Lead from '../models/Lead.js';
import notificationService from '../services/notificationService.js';
import { askMarketing, leadFor, MaterialError } from '../services/marketing/material.js'; // feature 60 slice 3
import { addressOf } from '../services/marketing/library.js';
import { ownRecordsOnly, isCruncher } from '../middleware/salesOwnRecords.js';

const cid = (req) => req.user.companyId;
const uid = (req) => req.user._id;

const REQUEST_POPULATE = [
  { path: 'lead', select: 'leadCode companyName contactPerson email mobile' },
  { path: 'category', select: 'name' },
  { path: 'subcategory', select: 'name' },
  { path: 'requestedBy', select: 'username fullName' },
  { path: 'resolvedBy', select: 'username fullName' },
  { path: 'sentAssets', select: 'fileName fileType fileUrl link kind thumbnail product description' },
];

// ─── CREATE (Sales → Marketing) ───────────────────────────────────────────────
// Feature 60 slice 3 (15 Dec 2026): "Ask Marketing" in the lead's Material window (the window uses
// POST /api/leads/:id/material/ask; this older address does the same). Only on a lead the asker may open: a Sales
// Employee their own or observed leads, a Cruncher every lead (as ownLeadParam). Before, any login could ask on
// any lead of the company. services/marketing/material.js askMarketing makes the request and rings the Head.
export const createRequest = async (req, res) => {
  try {
    const { leadId, product, productName, notes } = req.body || {};
    if (!leadId) return res.status(400).json({ success: false, message: 'Lead is required' });
    const lead = await leadFor(req.user, leadId);
    const mine = [lead.assignedTo, lead.observer].some((x) => x && String(x) === String(uid(req)));
    if (ownRecordsOnly(req.user) && !mine && !(await isCruncher(req.user))) return res.status(404).json({ success: false, message: 'Lead not found' });
    const out = await askMarketing(req.user, lead, { product, productName, notes });
    res.status(201).json({ success: true, data: out.request, message: 'Marketing request sent' });
  } catch (err) {
    if (err instanceof MaterialError) return res.status(err.status).json({ success: false, message: err.message });
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── MY REQUESTS (Sales side) ─────────────────────────────────────────────────
export const getMyRequests = async (req, res) => {
  try {
    const { page = 1, limit = 20, status } = req.query;
    const skip = (page - 1) * limit;

    const baseQuery = { company: cid(req), requestedBy: uid(req) };
    const query = { ...baseQuery };
    if (status && status !== 'All') query.status = status;

    const [requests, total, statusAgg] = await Promise.all([
      MarketingRequest.find(query)
        .populate(REQUEST_POPULATE)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      MarketingRequest.countDocuments(query),
      // Global status counts (independent of the current status filter) —
      // backs the Pending/Approved/Rejected tab counts.
      MarketingRequest.aggregate([
        { $match: baseQuery },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);

    const countFrom = (key) => (statusAgg.find(a => a._id === key)?.count) || 0;
    const summary = {
      Pending: countFrom('Pending'),
      Approved: countFrom('Approved'),
      Rejected: countFrom('Rejected'),
    };

    res.json({
      success: true,
      data: requests,
      pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) },
      summary,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── ALL REQUESTS (Marketing side) ────────────────────────────────────────────
export const getAllRequests = async (req, res) => {
  try {
    const { page = 1, limit = 20, status } = req.query;
    const skip = (page - 1) * limit;

    const baseQuery = { company: cid(req) };
    const query = { ...baseQuery };
    if (status && status !== 'All') query.status = status;

    const [requests, total, statusAgg] = await Promise.all([
      MarketingRequest.find(query)
        .populate(REQUEST_POPULATE)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      MarketingRequest.countDocuments(query),
      // Global status counts (independent of the current status filter) —
      // backs the Pending/Approved/Rejected/All tab counts.
      MarketingRequest.aggregate([
        { $match: baseQuery },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);

    const countFrom = (key) => (statusAgg.find(a => a._id === key)?.count) || 0;
    const summary = {
      Pending: countFrom('Pending'),
      Approved: countFrom('Approved'),
      Rejected: countFrom('Rejected'),
      All: statusAgg.reduce((sum, a) => sum + a.count, 0),
    };

    res.json({
      success: true,
      data: requests,
      pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) },
      summary,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── MATCHING ASSETS (for approve flow) ───────────────────────────────────────
// Feature 60 slice 3: the product's approved files (the product picked with the request), else those whose products'
// names match the request's product; YouTube / Drive links included. The category fallback went with slice 1.
export const getMatchingAssets = async (req, res) => {
  try {
    const request = await MarketingRequest.findOne({ _id: req.params.id, company: cid(req) });
    if (!request) return res.status(404).json({ success: false, message: 'Request not found' });
    const company = cid(req);
    const select = 'fileName fileType fileUrl link kind thumbnail product description';
    let matchLevel = 'none', assets = [];
    if (request.productId) {
      assets = await MarketingAsset.find({ company, ...APPROVED, products: request.productId }).select(select).sort({ createdAt: -1 }).limit(100).lean();
      if (assets.length) matchLevel = 'product';
    }
    if (!assets.length && request.productName) {
      const escaped = request.productName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      assets = await MarketingAsset.find({ company, ...APPROVED, product: new RegExp(escaped, 'i') }).select(select).sort({ createdAt: -1 }).limit(100).lean();
      if (assets.length) matchLevel = 'name';
    }
    res.json({ success: true, data: { matchLevel, assets: assets.map((a) => ({ ...a, url: addressOf(a) })) } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── APPROVE + SEND ASSETS ────────────────────────────────────────────────────
export const approveRequest = async (req, res) => {
  try {
    const { assetIds } = req.body;
    if (!Array.isArray(assetIds) || assetIds.length === 0) {
      return res.status(400).json({ success: false, message: 'Select at least one asset to send' });
    }

    const request = await MarketingRequest.findOne({ _id: req.params.id, company: cid(req) }).populate('lead', 'leadCode');
    if (!request) return res.status(404).json({ success: false, message: 'Request not found' });
    if (request.status !== 'Pending') return res.status(400).json({ success: false, message: `Request is already ${request.status}` });

    // Sirf apni company ke valid assets hi attach ho
    const validAssets = await MarketingAsset.find({ _id: { $in: assetIds }, company: cid(req), ...APPROVED }).select('_id'); // feature 60 slice 2
    if (!validAssets.length) return res.status(400).json({ success: false, message: 'No valid assets selected' });

    request.status = 'Approved';
    request.sentAssets = validAssets.map(a => a._id);
    request.resolvedBy = uid(req);
    request.resolvedAt = new Date();
    await request.save();
    // Feature 60 slice 3: on the lead's history; the files show at the top of the lead's Material window.
    await Lead.updateOne({ _id: request.lead?._id || request.lead, companyId: cid(req) }, { $push: { history: { action: 'Material From Marketing',
      notes: `Marketing sent ${validAssets.length} file(s) for "${request.productName}": open Material on this lead to send them.`, performedBy: uid(req), byName: req.user.fullName || req.user.username || '', timestamp: new Date() } } });

    // Personal notification — sirf request karne wale sales user ko
    try {
      await notificationService.createNotification({
        title: 'Marketing Request Approved',
        message: `Your content request for "${request.productName}" (Lead ${request.lead?.leadCode || ''}) has been approved. ${validAssets.length} file(s) shared.`,
        type: 'marketing', icon: 'check-circle', priority: 'high',
        targetUserId: request.requestedBy,
        data: { requestId: request._id, productName: request.productName },
      });
    } catch (notifErr) {
      console.error('Approve notification failed:', notifErr.message);
    }

    const populated = await MarketingRequest.findById(request._id).populate(REQUEST_POPULATE).lean();
    res.json({ success: true, data: populated, message: 'Request approved and content sent' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ─── REJECT ───────────────────────────────────────────────────────────────────
export const rejectRequest = async (req, res) => {
  try {
    const request = await MarketingRequest.findOne({ _id: req.params.id, company: cid(req) }).populate('lead', 'leadCode');
    if (!request) return res.status(404).json({ success: false, message: 'Request not found' });
    if (request.status !== 'Pending') return res.status(400).json({ success: false, message: `Request is already ${request.status}` });

    request.status = 'Rejected';
    request.rejectReason = req.body.reason || '';
    request.resolvedBy = uid(req);
    request.resolvedAt = new Date();
    await request.save();

    try {
      await notificationService.createNotification({
        title: 'Marketing Request Rejected',
        message: `Your content request for "${request.productName}" (Lead ${request.lead?.leadCode || ''}) was rejected.${request.rejectReason ? ` Reason: ${request.rejectReason}` : ''}`,
        type: 'marketing', icon: 'x-circle', priority: 'medium',
        targetUserId: request.requestedBy,
        data: { requestId: request._id, productName: request.productName },
      });
    } catch (notifErr) {
      console.error('Reject notification failed:', notifErr.message);
    }

    res.json({ success: true, data: request, message: 'Request rejected' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
