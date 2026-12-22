// Feature 51 (12 Dec 2026): who the buyer is — the mobile's last 10 digits (decision A), and the cleaning of a new
// lead's mobile / email (decision C). Pure: the Lead model's save hook uses it, so it imports no model.
// docs/client-features-2026-12/51-repeat-buyer-link-logic.md

/**
 * F2 (21 Dec 2026): "no number" — nothing given, or a made-up number: the last 10 digits are one digit repeated
 * (0000000000 … 9999999999; no real mobile looks like that). docs/client-features-2026-12/lead-no-number-logic-2026-12-21.md
 */
export function isNoNumber(mobile) {
  const d = String(mobile ?? '').replace(/\D/g, '');
  if (!d) return true;
  return d.length >= 10 && /^(\d)\1{9}$/.test(d.slice(-10));
}

/** F2 decision D: what Won / a payment answers for a lead with no number. */
export const NO_NUMBER_MESSAGE = "Add the buyer's mobile number first (Edit Buyer): a deal or a payment needs a number to reach the customer.";

/** The mobile as given, or '' when it is no number (a made-up one included). */
export const realMobile = (mobile) => (isNoNumber(mobile) ? '' : String(mobile).trim());

/** The matching key: the last 10 digits ("+91 98765-43210" → "9876543210"); '' when fewer, or no number (F2). */
export function keyOf(mobile) {
  const d = String(mobile ?? '').replace(/\D/g, '');
  if (d.length < 10 || isNoNumber(d)) return '';
  return d.slice(-10);
}

/** An Indian mobile (10 digits starting 6–9, with or without +91 / 91 / 0) → the 10 digits; anything else trimmed as given. */
export function cleanMobile(mobile) {
  if (typeof mobile !== 'string') return mobile;
  const t = mobile.trim();
  const bare = t.replace(/[\s\-().]/g, '');
  const m = bare.match(/^(?:\+?91|0)?([6-9]\d{9})$/);
  return m ? m[1] : t;
}

/** Email: trimmed, lower case (a non-string is left alone). */
export const cleanEmail = (email) => (typeof email === 'string' ? email.trim().toLowerCase() : email);

/** A placeholder email the doors make up when the buyer gave none (never used to match). */
export const isPlaceholderEmail = (email) => !email || /@noemail\.com$/i.test(String(email));

/** How the same number was saved before the cleaning (leads not yet given a key still match). */
export const mobileVariants = (key) => [key, `0${key}`, `91${key}`, `+91${key}`, `+91 ${key}`, `+91-${key}`];

/** The leads of one buyer in a company: by key, or by an old spelling of the number (before the backfill). */
export function buyerMatchQuery(companyId, key) {
  return { companyId, $or: [{ mobileKey: key }, { mobile: { $in: mobileVariants(key) } }] };
}
