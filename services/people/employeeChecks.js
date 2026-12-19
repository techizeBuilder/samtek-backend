// Feature 71 (17 Dec 2026): the employee form's extra details, cleaned and checked (decision H). Pure: no database.
// Used by Add User (create), the Profile edits and the response-sheet import.
// docs/client-features-2026-12/71-employee-details-logic.md

export const MARITAL = ['Single', 'Married', 'Divorced', 'Widowed'];
export const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const AADHAAR_RE = /^\d{12}$/;
export const ACCOUNT_RE = /^\d{9,18}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const has = (o, k) => o && Object.prototype.hasOwnProperty.call(o, k) && o[k] !== undefined;
const str = (v) => String(v ?? '').trim().replace(/\s+/g, ' ');
const pick = (list, v) => list.find((x) => x.toLowerCase() === str(v).toLowerCase());

/** A mobile as typed (+91, spaces, dashes) → its 10 digits; '' when empty; null when not a mobile. */
export function cleanMobile(v) {
  const d = String(v ?? '').replace(/\D/g, '');
  if (!d) return '';
  const ten = d.length === 12 && d.startsWith('91') ? d.slice(2) : d.length === 11 && d.startsWith('0') ? d.slice(1) : d;
  return /^\d{10}$/.test(ten) ? ten : null;
}
/** A blood group as people type it ("b +ve", "AB Positive", "o-") → "B+", or null. */
export function cleanBloodGroup(v) {
  const s = str(v).toUpperCase().replace(/\s+/g, '').replace(/POSITIVE|POS|\+VE|VE\+/g, '+').replace(/NEGATIVE|NEG|-VE|VE-/g, '-');
  return BLOOD.find((b) => b === s) || null;
}

// The details kept on the person (User). key → how it's labelled in messages.
export const DETAIL_LABELS = {
  relativeName: 'Father / Mother / Spouse name', maritalStatus: 'Marital status', bloodGroup: 'Blood group',
  personalEmail: 'Personal email', permanentAddress: 'Permanent address',
  'emergencyContact.name': 'Emergency contact name', 'emergencyContact.relation': 'Emergency contact relation', 'emergencyContact.mobile': 'Emergency contact number',
  officialMobile: 'Official mobile', qualification: 'Highest qualification', passingYear: 'Passing year',
  previousCompany: 'Previous company', previousDesignation: 'Previous designation', experienceYears: 'Total work experience',
};

/**
 * The details sent (only those present) → { set, unset, errors }. Empty = cleared. `emergencyContact` may come
 * as an object or as emergencyName / emergencyRelation / emergencyMobile (a form post).
 */
export function cleanDetails(body = {}, { now = new Date() } = {}) {
  const set = {}, unset = {}, errors = {};
  const put = (k, v) => { if (v === '' || v === null) unset[k] = ''; else set[k] = v; };
  const text = (k, max = 200) => { if (!has(body, k)) return; const v = str(body[k]); if (v.length > max) errors[k] = `${DETAIL_LABELS[k]} is too long.`; else put(k, v); };
  for (const k of ['relativeName', 'qualification', 'previousCompany', 'previousDesignation']) text(k);
  text('permanentAddress', 500);
  if (has(body, 'maritalStatus')) { const v = str(body.maritalStatus); const m = pick(MARITAL, v); if (v && !m) errors.maritalStatus = `Marital status is one of ${MARITAL.join(', ')}.`; else put('maritalStatus', m || ''); }
  if (has(body, 'bloodGroup')) { const v = str(body.bloodGroup); const b = cleanBloodGroup(v); if (v && !b) errors.bloodGroup = `Blood group is one of ${BLOOD.join(', ')}.`; else put('bloodGroup', b || ''); }
  if (has(body, 'personalEmail')) { const v = str(body.personalEmail).toLowerCase(); if (v && !EMAIL_RE.test(v)) errors.personalEmail = 'Enter a valid personal email.'; else put('personalEmail', v); }
  if (has(body, 'officialMobile')) { const v = cleanMobile(body.officialMobile); if (v === null) errors.officialMobile = 'Official mobile must be 10 digits.'; else put('officialMobile', v); }
  if (has(body, 'passingYear')) {
    const v = str(body.passingYear);
    const y = Number(v);
    if (v && !(/^\d{4}$/.test(v) && y >= 1950 && y <= now.getFullYear() + 1)) errors.passingYear = 'Passing year must be a year like 2015.';
    else put('passingYear', v ? y : '');
  }
  if (has(body, 'experienceYears')) {
    const v = str(body.experienceYears).replace(/\s*(years?|yrs?)\s*$/i, '');
    const n = Number(v);
    if (v && !(Number.isFinite(n) && n >= 0 && n <= 60)) errors.experienceYears = 'Total work experience is a number of years (0 to 60).';
    else put('experienceYears', v ? Math.round(n * 10) / 10 : '');
  }
  // Emergency contact: three fields.
  let ec = has(body, 'emergencyContact') ? body.emergencyContact : undefined;
  if (typeof ec === 'string') { try { ec = JSON.parse(ec); } catch { ec = undefined; } }
  const ecIn = { name: ec?.name ?? body.emergencyName, relation: ec?.relation ?? body.emergencyRelation, mobile: ec?.mobile ?? body.emergencyMobile };
  for (const [f, raw] of Object.entries(ecIn)) {
    if (raw === undefined) continue;
    const k = `emergencyContact.${f}`;
    if (f === 'mobile') { const v = cleanMobile(raw); if (v === null) errors[k] = 'Emergency contact number must be 10 digits.'; else put(k, v); }
    else { const v = str(raw); if (v.length > 120) errors[k] = `${DETAIL_LABELS[k]} is too long.`; else put(k, v); }
  }
  return { set, unset, errors };
}

// The private details (models/EmployeePrivate.js): bank, PAN, Aadhaar.
export const PRIVATE_FIELDS = ['bankName', 'accountNumber', 'ifsc', 'pan', 'aadhaar'];
export const PRIVATE_LABELS = { bankName: 'Bank name', accountNumber: 'Bank account number', ifsc: 'IFSC code', pan: 'PAN number', aadhaar: 'Aadhaar number', otherDetails: 'Other details' };

// Feature 79 (19 Dec 2026): Other Details = rows of What / Details / Given on (kept with the bank details; not in
// PRIVATE_FIELDS, which drives feature 71's sheet import and its undo). docs/client-features-2026-12/79-…-logic.md
export const OTHER_MAX_ROWS = 20;
/** Other Details as sent (a list, or its JSON from Add User's form post) → { rows } or { error }. All-empty rows dropped. */
export function cleanOtherDetails(v) {
  let list = v;
  if (typeof list === 'string') {
    if (!list.trim()) return { rows: [] };
    try { list = JSON.parse(list); } catch { return { error: 'Other details could not be read.' }; }
  }
  if (list === null || list === undefined) return { rows: [] };
  if (!Array.isArray(list)) return { error: 'Other details must be a list.' };
  const rows = [];
  for (const r of list) {
    const what = str(r?.what), details = String(r?.details ?? '').trim(), givenOn = str(r?.givenOn).slice(0, 10);
    if (!what && !details && !givenOn) continue;
    if (!what) return { error: 'Each other detail needs a "What" (e.g. Company mobile).' };
    if (what.length > 80) return { error: `"${what.slice(0, 30)}…" is too long for "What" (80 characters at most).` };
    if (details.length > 300) return { error: `The details of "${what}" are too long (300 characters at most).` };
    if (givenOn) {
      const d = new Date(`${givenOn}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(givenOn) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== givenOn) return { error: `The "Given on" date of "${what}" isn't a valid date.` };
    }
    rows.push({ what, details, givenOn });
  }
  if (rows.length > OTHER_MAX_ROWS) return { error: `At most ${OTHER_MAX_ROWS} other details.` };
  return { rows };
}

/** The private details sent (only those present) → { set, errors }. Empty = cleared (''). */
export function cleanPrivate(body = {}) {
  const set = {}, errors = {};
  if (has(body, 'bankName')) { const v = str(body.bankName); if (v.length > 120) errors.bankName = 'Bank name is too long.'; else set.bankName = v; }
  if (has(body, 'accountNumber')) { const v = String(body.accountNumber ?? '').replace(/[\s-]/g, ''); if (v && !ACCOUNT_RE.test(v)) errors.accountNumber = 'Bank account number must be 9 to 18 digits.'; else set.accountNumber = v; }
  if (has(body, 'ifsc')) { const v = String(body.ifsc ?? '').replace(/\s/g, '').toUpperCase(); if (v && !IFSC_RE.test(v)) errors.ifsc = 'IFSC looks like SBIN0001234 (4 letters, 0, then 6 letters or digits).'; else set.ifsc = v; }
  if (has(body, 'pan')) { const v = String(body.pan ?? '').replace(/\s/g, '').toUpperCase(); if (v && !PAN_RE.test(v)) errors.pan = 'PAN looks like ABCDE1234F (5 letters, 4 digits, 1 letter).'; else set.pan = v; }
  if (has(body, 'aadhaar')) { const v = String(body.aadhaar ?? '').replace(/[\s-]/g, ''); if (v && !AADHAAR_RE.test(v)) errors.aadhaar = 'Aadhaar number must be 12 digits.'; else set.aadhaar = v; }
  if (has(body, 'otherDetails')) { const r = cleanOtherDetails(body.otherDetails); if (r.error) errors.otherDetails = r.error; else set.otherDetails = r.rows; } // feature 79
  return { set, errors };
}

/** The first error's text, for a one-line message. */
export const firstError = (errors) => Object.values(errors || {})[0] || '';
