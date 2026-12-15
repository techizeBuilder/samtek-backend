// Feature 53 (12 Dec 2026): old → new for a lead's important fields (decisions A, B). One save = one history line
// "Details edited" listing every real change; long text only says it was edited. Compared as they will be saved
// (the mobile / email cleaned as the save hook cleans them), so an unchanged field sent back never counts.
// docs/client-features-2026-12/53-audit-and-campaign-owner-logic.md
import { cleanMobile, cleanEmail } from './buyerKey.js';

const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const str = (v) => String(v ?? '').trim();
const FIELDS = [
  ['mobile', 'Mobile', (v) => str(cleanMobile(str(v)))],
  ['alternateMobile', 'Alternate mobile', (v) => str(cleanMobile(str(v)))],
  ['email', 'Email', (v) => str(cleanEmail(str(v)))],
  ['companyName', 'Company', str],
  ['contactPerson', 'Contact person', str],
  ['productRequired', 'Product', str],
  ['state', 'State', str],
  ['city', 'City', str],
];
const LONG = [['describeRequirements', 'Requirement edited'], ['address', 'Address edited']];

/** The "Details edited" history line for this save, or null when none of the tracked fields really changes. */
export function detailsLine(lead, updates, user) {
  const parts = [];
  for (const [k, label, norm] of FIELDS) {
    if (!(k in updates)) continue;
    const before = norm(lead[k]), after = norm(updates[k]);
    if (before !== after) parts.push(`${label}: ${before || '–'} → ${after || '–'}`);
  }
  if ('dealValue' in updates) {
    const before = Number(lead.dealValue) || 0, after = Number(updates.dealValue) || 0;
    if (before !== after) parts.push(`Deal value: ${inr(before)} → ${inr(after)}`);
  }
  for (const [k, text] of LONG) if (k in updates && str(lead[k]) !== str(updates[k])) parts.push(text);
  if (!parts.length) return null;
  return { action: 'Details Edited', notes: parts.join('; '), performedBy: user?._id, byName: user?.fullName || user?.username || '' };
}
