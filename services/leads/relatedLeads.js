// Feature 51 (12 Dec 2026): the same buyer's other leads, for the lead card's dialog and the hand-entry warning.
// Only what the warning / list shows (never the whole lead). canOpen follows today's rights (decision E): a Sales
// Employee opens only their own (or observed) leads, a Cruncher every lead (middleware/salesOwnRecords.js).
import mongoose from 'mongoose';
import Lead from '../../models/Lead.js';
import User from '../../models/User.js';
import { ownRecordsOnly, isCruncher } from '../../middleware/salesOwnRecords.js';
import { rejectReasons, resultOf } from './leadDiscipline.js';
import { keyOf, cleanEmail, isPlaceholderEmail, buyerMatchQuery } from './buyerKey.js';

const oid = (v) => new mongoose.Types.ObjectId(String(v));
const SHOW = 10;
const FIELDS = '_id leadCode createdAt source productRequired assignedTo observer result status lostReason';

/** A function lead → may this user open it. */
async function opener(user) {
  if (!ownRecordsOnly(user)) return () => true;
  if (await isCruncher(user)) return () => true;
  const me = String(user._id);
  return (l) => String(l.assignedTo || '') === me || String(l.observer || '') === me;
}

/** The rows as the screens show them. */
async function rowsOf(list, companyId, user) {
  const [reasons, canOpen] = await Promise.all([rejectReasons(companyId), opener(user)]);
  const ownerIds = [...new Set(list.map((l) => l.assignedTo).filter(Boolean).map(String))];
  const people = ownerIds.length ? await User.find({ _id: { $in: ownerIds.map(oid) } }).select('fullName username').lean() : [];
  const names = new Map(people.map((u) => [String(u._id), u.fullName || u.username]));
  return list.map((l) => {
    const result = resultOf(l, reasons);
    return {
      _id: l._id, leadCode: l.leadCode, createdAt: l.createdAt, source: l.source || '', productRequired: l.productRequired || '',
      ownerName: l.assignedTo ? names.get(String(l.assignedTo)) || 'Someone no longer here' : 'Not assigned',
      result, lostReason: result === 'Lost' ? (l.lostReason || (l.result ? '' : l.status) || '') : '',
      canOpen: canOpen(l),
    };
  });
}

/** The same buyer's earlier and later leads (up to 10 each, newest first) and their counts. */
export async function relatedOf(lead, user) {
  const key = lead.mobileKey || keyOf(lead.mobile);
  if (!key) return { earlier: [], later: [], earlierCount: 0, laterCount: 0 };
  const C = oid(lead.companyId);
  const base = { ...buyerMatchQuery(C, key), _id: { $ne: lead._id } };
  const before = { ...base, createdAt: { $lt: lead.createdAt } };
  const after = { ...base, createdAt: { $gte: lead.createdAt } };
  const [earlierCount, laterCount, e, l] = await Promise.all([
    Lead.countDocuments(before), Lead.countDocuments(after),
    Lead.find(before).sort({ createdAt: -1 }).limit(SHOW).select(FIELDS).lean(),
    Lead.find(after).sort({ createdAt: -1 }).limit(SHOW).select(FIELDS).lean(),
  ]);
  const [earlier, later] = await Promise.all([rowsOf(e, C, user), rowsOf(l, C, user)]);
  return { earlier, later, earlierCount, laterCount };
}

/** Hand entry: the company's leads with this mobile (by key) or this real email. → { exists, count, matches } */
export async function buyerCheck(companyId, { mobile, email } = {}, user) {
  const C = oid(companyId);
  const key = keyOf(mobile);
  const mail = cleanEmail(email);
  const or = [];
  if (key) or.push(...buyerMatchQuery(C, key).$or);
  // Exact matches only (indexed): the cleaned form (new leads are saved lower case) and the form as typed.
  if (mail && !isPlaceholderEmail(mail)) or.push({ email: { $in: [...new Set([mail, String(email).trim()])] } });
  if (!or.length) return { exists: false, count: 0, matches: [] };
  const q = { companyId: C, $or: or };
  const [count, list] = await Promise.all([
    Lead.countDocuments(q),
    Lead.find(q).sort({ createdAt: -1 }).limit(SHOW).select(FIELDS).lean(),
  ]);
  return { exists: count > 0, count, matches: await rowsOf(list, C, user) };
}
