// 26 Dec 2026 (docs/client-features-2026-12/82-direct-google-facebook-leads-changes.md): the numbers in Facebook's notification stay exact.
// Facebook tells the ERP about a new lead with the lead's, the form's and the ad's number, up to 18 digits long. Written
// as plain JSON numbers, JavaScript rounds them above 9007199254740991 (17841234567890123 → 17841234567890124): the ERP
// would ask Facebook for a lead that isn't there, and save a wrong ad number. So the text of this one webhook is kept,
// and read again with its long whole numbers as text. Quoted numbers were always exact and stay as they are.

const FACEBOOK = /^\/api\/leads\/facebook-webhook\/?(?:\?|$)/i;
const MAX = 1024 * 1024; // a notification has a few hundred characters
// A text in quotes (taken whole, so a number inside it is never touched) or a number.
const TOKEN = /"[^"\\]*(?:\\.[^"\\]*)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;

/** express.json's `verify`: keeps the text of a Facebook notification on the request, and of nothing else. */
export function keepFacebookText(req, _res, buf) {
  if (buf?.length && buf.length <= MAX && FACEBOOK.test(req.originalUrl || req.url || '')) req.facebookText = buf.toString('utf8');
}

/** JSON text → object, with whole numbers of 16 or more digits as text, digit for digit. */
export const parseExact = (text) => JSON.parse(String(text).replace(TOKEN, (t) => (/^-?\d{16,}$/.test(t) ? `"${t}"` : t)));

/** The notification with exact numbers; as express read it when its text was not kept. */
export function facebookBody(req) {
  if (req.facebookText) {
    try { return parseExact(req.facebookText) || {}; } catch { /* as express read it */ }
  }
  return req.body || {};
}
