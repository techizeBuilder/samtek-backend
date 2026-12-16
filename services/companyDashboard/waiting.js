// Feature 42 (2 Dec 2026): the Company Admin's dashboard, "Waiting for you": every queue that waits on the
// Company Admin, with its count and the oldest item's date. docs/client-features-2026-12/42-company-admin-dashboard-logic.md
// Open work only: each query reads just what's waiting, by an index on the company + status.
import mongoose from 'mongoose';
import User from '../../models/User.js';
import Purchase from '../../models/Purchase.js';
import OutsourceOrder from '../../models/OutsourceOrder.js';
import VendorApprovalRequest from '../../models/VendorApprovalRequest.js';
import IncentiveRequest from '../../models/IncentiveRequest.js';
import ConductNote from '../../models/ConductNote.js';
import LeadSettingRequest from '../../models/LeadSettingRequest.js';
import Campaign from '../../models/Campaign.js';
import MarketingAsset from '../../models/MarketingAsset.js';
import MarketingExpense from '../../models/MarketingExpense.js'; // feature 62 slice 2
import { waitingList } from '../standards/standardService.js';

const oid = (v) => new mongoose.Types.ObjectId(String(v));
const oldest = (dates) => {
  const t = dates.filter(Boolean).map((d) => new Date(d).getTime()).filter((n) => !Number.isNaN(n));
  return t.length ? new Date(Math.min(...t)) : null;
};
/** count + oldest createdAt of a query, two small reads */
async function countOldest(Model, q, dateField = 'createdAt') {
  const [count, first] = await Promise.all([
    Model.countDocuments(q),
    Model.findOne(q).sort({ [dateField]: 1 }).select(dateField).lean(),
  ]);
  const at = dateField.split('.').reduce((o, k) => (o == null ? o : o[k]), first);
  return { count, oldestAt: at || null };
}

/** The queues, in the order the page shows them. */
export const QUEUES = ['headRoles', 'purchaseOrders', 'outsourceOrders', 'vendors', 'standardHours', 'incentives', 'warnings', 'leadSettings', 'campaignBudgets', 'marketingFiles', 'agencyBills'];

export async function waitingFor(companyId) {
  const cid = oid(companyId);
  const [headRoles, poPending, poCancel, outsourceOrders, vendors, standards, incentives, warnings, leadSettings, campaignBudgets, marketingFiles, agencyBills] = await Promise.all([
    // Feature 31: a Head role from HR (new user, role change, Give Login)
    countOldest(User, { companyId: cid, 'headApproval.status': 'pending' }, 'headApproval.requestedAt'),
    // POs above the approval limit, and Purchase's cancellation requests
    countOldest(Purchase, { companyId: cid, status: 'Pending Approval' }),
    Purchase.find({ companyId: cid, 'cancellations.status': 'Requested' }).select('cancellations.status cancellations.requestedAt createdAt').lean(),
    countOldest(OutsourceOrder, { company: cid, status: 'Pending Approval' }),
    countOldest(VendorApprovalRequest, { companyId: cid, status: 'Pending' }),
    // Feature 19: R&D's figures, history proposals and Production's flags (open work, as the Standard Hours page)
    waitingList(companyId).catch(() => ({ rd: [], history: [], flags: [] })),
    // Feature 15: incentives HR gave above the cap
    countOldest(IncentiveRequest, { company: cid, status: 'AwaitingAdmin' }),
    // Feature 24: warnings HR sent up for immediate action
    countOldest(ConductNote, { company: cid, status: 'Pending', immediate: true }),
    countOldest(LeadSettingRequest, { companyId: cid, status: 'Pending' }),
    // Feature 47 slice 4: a Marketing Head's campaign budget waiting for the Company Admin
    countOldest(Campaign, { companyId: cid, 'budgetRequest.status': 'pending' }, 'budgetRequest.requestedAt'),
    // Feature 60 slice 2: a brochure / spec sheet (or any file, without a Marketing Head) waiting for the Company Admin
    countOldest(MarketingAsset, { company: cid, status: 'Waiting', waitingFor: 'admin' }, 'sentAt'),
    // Feature 62 slice 2: an agency's bill entered by Marketing
    countOldest(MarketingExpense, { companyId: cid, 'bill.status': 'Waiting' }),
  ]);

  const cancelDates = poCancel.flatMap((p) => (p.cancellations || []).filter((c) => c.status === 'Requested').map((c) => c.requestedAt || p.createdAt));
  const purchaseOrders = {
    count: poPending.count + cancelDates.length,
    oldestAt: oldest([poPending.oldestAt, ...cancelDates]),
    approvals: poPending.count,
    cancellations: cancelDates.length,
  };
  const standardHours = {
    count: standards.rd.length + standards.history.length + standards.flags.length,
    oldestAt: oldest([...standards.rd.map((x) => x.editedAt), ...standards.flags.map((x) => x.flaggedAt)]),
    figures: standards.rd.length + standards.history.length,
    flags: standards.flags.length,
  };

  const items = { headRoles, purchaseOrders, outsourceOrders, vendors, standardHours, incentives, warnings, leadSettings, campaignBudgets, marketingFiles, agencyBills };
  return {
    total: QUEUES.reduce((s, k) => s + (items[k].count || 0), 0),
    items: QUEUES.map((key) => ({ key, ...items[key] })),
  };
}
