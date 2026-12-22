// Feature 53 (12 Dec 2026): a campaign's edit history (decision C) and its owner (decision D). Pure.
// The budget keeps its own history (feature 47 slice 4), so it isn't repeated here.
// docs/client-features-2026-12/53-audit-and-campaign-owner-logic.md

import { sourcesOf } from './sources.js'; // 21 Dec 2026: one or more sources (pure)

export const HISTORY_KEEP = 100;
/** Who may pick / change a campaign's owner. */
export const changesOwner = (u) => ['Company Admin', 'Super Admin', 'Superadmin', 'Marketing Head'].includes(u?.role);
/** The roles a campaign can be owned by. */
export const OWNER_ROLES = ['Marketing Head', 'Marketing Employee', 'Sales Head', 'Company Admin'];
/** The owner: set, else the creator (campaigns made before feature 53). */
export const ownerOf = (c) => c?.owner || c?.createdBy || null;

const day = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }) : '–');
const s = (v) => String(v ?? '').trim();

/** The changes a save makes, as lines ("Paused", "End: – → 31 Dec 2026", "Owner: Riya → Arjun"). */
export function campaignChanges(old, f, { ownerFrom = '', ownerTo = '' } = {}) {
  const out = [];
  if (!!old.paused !== !!f.paused) out.push(f.paused ? 'Paused' : 'Resumed');
  if (day(old.startDate) !== day(f.startDate)) out.push(`Start: ${day(old.startDate)} → ${day(f.startDate)}`);
  if (day(old.endDate) !== day(f.endDate)) out.push(`End: ${day(old.endDate)} → ${day(f.endDate)}`);
  for (const [k, label] of [['platform', 'Platform'], ['product', 'Product'], ['region', 'Region'], ['objective', 'Objective']]) {
    if (s(old[k]) !== s(f[k])) out.push(`${label}: ${s(old[k]) || '–'} → ${s(f[k]) || '–'}`);
  }
  const sa = sourcesOf(old).join(', '), sb = sourcesOf(f).join(', ');
  if (sa !== sb) out.push(`Sources: ${sa || '–'} → ${sb || '–'}`);
  const a = (old.match?.adIds || []).join(', '), b = (f.match?.adIds || []).join(', ');
  if (a !== b) out.push(`Ad ids: ${a || '–'} → ${b || '–'}`);
  if (s(old.notes) !== s(f.notes)) out.push('Notes edited');
  if (ownerTo && ownerFrom !== ownerTo) out.push(`Owner: ${ownerFrom || '–'} → ${ownerTo}`);
  return out;
}
