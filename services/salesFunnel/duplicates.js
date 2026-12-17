// Feature 47 slice 2 (9 Dec 2026): duplicate leads (decision P, slide 20). Nothing is merged or changed.
// Two leads are the same customer when their mobiles end in the same 10 digits.
//   Repeat in the period  = a lead whose number was already on an earlier lead of the same period (the first is the original)
//   Repeat of an older lead = the period's first lead of a number that is also on a lead created before the period
// Each lead counts once. Bounded: the period's leads, and ONE query for the older leads of their numbers.
import mongoose from 'mongoose';
import Lead from '../../models/Lead.js';
import User from '../../models/User.js';
import { disciplineContext } from '../leads/leadDiscipline.js';
import { funnelRange } from './ranges.js';
import { periodMatch } from './funnel.js';
import { mobileVariants, sourceKey, pct, NOT_GIVEN, NOT_ASSIGNED } from './clean.js';
// Feature 51: the buyer key (last 10 digits, but never the 0000000000 placeholder, which made every lead without a
// mobile look like one repeated number).
import { keyOf as last10 } from '../leads/buyerKey.js';

const oid = (v) => new mongoose.Types.ObjectId(String(v));

export async function duplicateReport(companyId, { period = 'month', from, to, filters = {}, hideOld = false, now = new Date() } = {}) {
  const cid = oid(companyId);
  const range = funnelRange(period, { from, to, now });
  const ctx = await disciplineContext(cid);
  const match = await periodMatch(cid, range, { filters, hideOld, ctx });
  const leads = await Lead.find(match).select('mobile source createdAt companyName assignedTo').sort({ createdAt: 1, _id: 1 }).lean();

  const numbers = [...new Set(leads.map((l) => last10(l.mobile)).filter(Boolean))];
  const older = numbers.length
    // Feature 51: by the buyer key (every spelling), or an old spelling of a lead not yet given a key.
    ? await Lead.find({ companyId: cid, createdAt: { $lt: range.start }, $or: [{ mobileKey: { $in: numbers } }, { mobile: { $in: numbers.flatMap(mobileVariants) } }] }).select('mobile mobileKey').lean()
    : [];
  const olderCount = new Map();
  for (const o of older) { const k = o.mobileKey || last10(o.mobile); if (k) olderCount.set(k, (olderCount.get(k) || 0) + 1); }

  const seen = new Map(); // number → leads of this period so far
  const bySource = new Map();
  let inPeriod = 0, ofOlder = 0;
  for (const l of leads) {
    const k = last10(l.mobile);
    const sk = sourceKey(l.source);
    if (!bySource.has(sk)) bySource.set(sk, { key: sk, spell: new Map(), leads: 0, inPeriod: 0, ofOlder: 0 });
    const row = bySource.get(sk);
    row.leads++; row.spell.set(l.source ?? '', (row.spell.get(l.source ?? '') || 0) + 1);
    if (!k) continue;
    const list = seen.get(k) || [];
    if (list.length) { inPeriod++; row.inPeriod++; } else if (olderCount.has(k)) { ofOlder++; row.ofOlder++; }
    list.push(l); seen.set(k, list);
  }

  const repeated = [...seen.entries()].filter(([k, list]) => list.length > 1 || olderCount.has(k))
    .sort((a, b) => b[1].length - a[1].length || (olderCount.get(b[0]) || 0) - (olderCount.get(a[0]) || 0)).slice(0, 20);
  const ownerIds = [...new Set(repeated.flatMap(([, list]) => list.map((l) => l.assignedTo).filter(Boolean).map(String)))];
  const people = ownerIds.length ? await User.find({ _id: { $in: ownerIds }, companyId: cid }).select('fullName username').lean() : [];
  const names = new Map(people.map((u) => [String(u._id), u.fullName || u.username]));

  const markedDuplicate = await Lead.countDocuments({
    ...match,
    $or: [{ result: 'Lost', lostReason: /duplicate/i }, { result: { $exists: false }, status: /duplicate/i }],
  });

  return {
    period: { key: range.key, start: range.start, end: range.end },
    totals: { leads: leads.length, inPeriod, ofOlder, repeats: inPeriod + ofOlder, repeatPct: pct(inPeriod + ofOlder, leads.length), markedDuplicate },
    bySource: [...bySource.values()].map((r) => ({
      label: String([...r.spell.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '').trim() || NOT_GIVEN,
      leads: r.leads, inPeriod: r.inPeriod, ofOlder: r.ofOlder, repeatPct: pct(r.inPeriod + r.ofOlder, r.leads),
    })).sort((a, b) => b.leads - a.leads),
    numbers: repeated.map(([k, list]) => ({
      mobile: k,
      leads: list.length,
      older: olderCount.get(k) || 0,
      companies: [...new Set(list.map((l) => String(l.companyName || '').trim()).filter(Boolean))].slice(0, 3),
      sources: [...new Set(list.map((l) => String(l.source || '').trim()).filter(Boolean))],
      owners: [...new Set(list.map((l) => (l.assignedTo ? names.get(String(l.assignedTo)) || 'Someone no longer here' : NOT_ASSIGNED)))],
    })),
  };
}
