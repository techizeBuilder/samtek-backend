// Feature 47 slice 3 (9 Dec 2026): a campaign's name in the deck's format (slide 12), built for you (decision B):
//   PLATFORM_PRODUCT_REGION_OBJECTIVE_MON-YYYY   e.g. META_MASALA-SPICE_UP_LEADS_NOV-2026
// Pure, for tests. Unique per company: a second one gets -2, -3 … (uniqueName).
import { stateOf } from '../salesFunnel/clean.js';

export const PLATFORM_CODE = {
  Meta: 'META', 'Google Ads': 'GOOGLE', YouTube: 'YOUTUBE', IndiaMART: 'INDIAMART', TradeIndia: 'TRADEINDIA',
  Website: 'WEBSITE', SEO: 'SEO', Event: 'EVENT', Other: 'OTHER',
};
// The short forms people use for states (vehicle-registration style).
export const STATE_CODE = {
  'Jammu and Kashmir': 'JK', 'Himachal Pradesh': 'HP', Punjab: 'PB', Chandigarh: 'CH', Uttarakhand: 'UK', Haryana: 'HR',
  Delhi: 'DL', Rajasthan: 'RJ', 'Uttar Pradesh': 'UP', Bihar: 'BR', Sikkim: 'SK', 'Arunachal Pradesh': 'AR', Nagaland: 'NL',
  Manipur: 'MN', Mizoram: 'MZ', Tripura: 'TR', Meghalaya: 'ML', Assam: 'AS', 'West Bengal': 'WB', Jharkhand: 'JH',
  Odisha: 'OD', Chhattisgarh: 'CG', 'Madhya Pradesh': 'MP', Gujarat: 'GJ', 'Dadra and Nagar Haveli and Daman and Diu': 'DD',
  Maharashtra: 'MH', Karnataka: 'KA', Goa: 'GA', Lakshadweep: 'LD', Kerala: 'KL', 'Tamil Nadu': 'TN', Puducherry: 'PY',
  'Andaman and Nicobar Islands': 'AN', Telangana: 'TS', 'Andhra Pradesh': 'AP', Ladakh: 'LA', 'Other Territory': 'OT',
};
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const IST = 5.5 * 3600000;

export const slug = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'OTHER';

export function regionCode(region) {
  const r = String(region ?? '').trim();
  if (!r || /^all india$/i.test(r)) return 'ALL-INDIA';
  const state = stateOf(r);
  return STATE_CODE[state] || slug(r);
}

/** The name, without the -2 suffix. */
export function campaignName({ platform, product, region, objective, startDate }) {
  const d = new Date(new Date(startDate).getTime() + IST);
  const prod = !product || /^all products$/i.test(String(product).trim()) ? 'ALL-PRODUCTS' : slug(product);
  return [PLATFORM_CODE[platform] || slug(platform), prod, regionCode(region), slug(objective || 'Leads'),
    `${MONTHS[d.getUTCMonth()]}-${d.getUTCFullYear()}`].join('_');
}

/** base, or base-2, base-3 … — the first not in `taken` (names of the company's other campaigns). */
export function uniqueName(base, taken = []) {
  const used = new Set(taken.map((n) => String(n).toUpperCase()));
  if (!used.has(base)) return base;
  for (let i = 2; ; i++) if (!used.has(`${base}-${i}`)) return `${base}-${i}`;
}
