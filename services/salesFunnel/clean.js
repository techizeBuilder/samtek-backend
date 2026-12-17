// Feature 47 slice 2 (9 Dec 2026): how a lead's free text is placed in the funnel report's rows. Pure, for tests.
// docs/client-features-2026-12/47-marketing-slice2-funnel-logic.md, parts 3 and 3a (decisions D, E, O, P).
import { stateFromText } from '../gstStateService.js';

export const NOT_GIVEN = 'Not given';
export const OTHER = 'Other';
export const NOT_ASSIGNED = 'Not assigned';

/** Source: case and spaces ignored ("IndiaMart" = "IndiaMART"). The row's label is the commonest spelling. */
export const sourceKey = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/** The first product group with a keyword in the text (plain text, case ignored); none → Other. */
export function productGroupOf(text, groups = []) {
  const t = String(text ?? '').toLowerCase();
  if (!t.trim()) return OTHER;
  for (const g of groups) if ((g.keywords || []).some((k) => k && t.includes(String(k).toLowerCase()))) return g.name;
  return OTHER;
}

/** The state's proper name (spellings and GST codes known); blank → Not given; anything else → Other. */
export function stateOf(text) {
  const t = String(text ?? '').trim();
  if (!t) return NOT_GIVEN;
  return stateFromText(t)?.name || OTHER;
}

// ── Capacity (decision O) ──
const PER_KG_HR = { 'kg/hr': 1, 'kg/day': 1 / 24, 'ton/hr': 1000, 'ton/day': 1000 / 24 };
// "100 Kg/hr", "250 kg per hour", "2 ton/day", "5 TPH", "50 TPD". A weight without a time ("100 Kg Ribbon Blender") is a
// batch size, not a capacity.
const CAP_RE = /(\d+(?:\.\d+)?)\s*(kgs?|kilograms?|tons?|tonnes?|tph|tpd)\b\s*(?:\/|per\b|-)?\s*(hrs?|hours?|h|day|d)?\b/i;

function unitOf(weight, time) {
  const w = weight.toLowerCase();
  if (w === 'tph') return 'ton/hr';
  if (w === 'tpd') return 'ton/day';
  if (!time) return null;
  const perDay = /^d/i.test(time);
  return w.startsWith('k') ? (perDay ? 'kg/day' : 'kg/hr') : (perDay ? 'ton/day' : 'ton/hr');
}

/** A capacity written in a text → { value, unit } or null. */
export function capacityInText(text) {
  const m = CAP_RE.exec(String(text ?? ''));
  if (!m) return null;
  const unit = unitOf(m[2], m[3]);
  return unit ? { value: Number(m[1]), unit } : null;
}

/**
 * kg/hr from the lead's qualification (capacity + unit), else from a capacity in its product text.
 * → a number, 'pcs/hr' (pieces have no weight), or null (not given).
 */
export function capacityKgHr(qualCapacity, qualUnit, productText) {
  const q = String(qualCapacity ?? '').trim();
  if (q) {
    const unit = String(qualUnit ?? '').trim().toLowerCase();
    if (unit === 'pcs/hr') return 'pcs/hr';
    const n = parseFloat(q.replace(/,/g, ''));
    if (Number.isFinite(n) && n > 0 && PER_KG_HR[unit]) return n * PER_KG_HR[unit];
    const inQ = capacityInText(q); // "50 kg/hr" typed in the capacity box itself
    if (inQ) return inQ.value * PER_KG_HR[inQ.unit];
  }
  const t = capacityInText(productText);
  return t ? t.value * PER_KG_HR[t.unit] : null;
}

export const CAPACITY_RANGES = ['Under 100', '100–249', '250–499', '500–999', '1,000 and over', 'pcs/hr', NOT_GIVEN];
export function capacityRange(kgHr) {
  if (kgHr === 'pcs/hr') return 'pcs/hr';
  if (kgHr == null || !Number.isFinite(kgHr) || kgHr <= 0) return NOT_GIVEN;
  if (kgHr < 100) return 'Under 100';
  if (kgHr < 250) return '100–249';
  if (kgHr < 500) return '250–499';
  if (kgHr < 1000) return '500–999';
  return '1,000 and over';
}

// ── Mobiles (decision P) ──
/** The last 10 digits ("+91 98765 43210" → "9876543210"); '' when fewer than 10 digits. */
export function last10(mobile) {
  const d = String(mobile ?? '').replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : '';
}
/** How the same number is saved: plain 10 digits, with a 0 or 91 in front (dev, 9 Dec: no other spellings), or +91. */
export const mobileVariants = (ten) => [ten, `0${ten}`, `91${ten}`, `+91${ten}`];

// ── Numbers ──
/** The middle value (average of the two middle ones), rounded; null for none. */
export function median(list) {
  const a = list.filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return Math.round(a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2);
}
/** a ÷ b as a percentage with one decimal; null when b is 0. */
// Under 1% it keeps two decimals (3 of 9,185 = 0.03%, not "0%": browser test 9 Dec); otherwise one.
export const pct = (a, b) => {
  if (!b) return null;
  const p = (a / b) * 100;
  return p > 0 && p < 1 ? Math.round(p * 100) / 100 : Math.round(p * 10) / 10;
};
