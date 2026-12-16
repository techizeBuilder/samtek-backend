// Feature 64 (15 Dec 2026): the login log (the client's deck, slide 19). docs/client-features-2026-12/63-65-batch-e-logic.md,
// 64-login-log-plan.md
//   recordLogin — one record per attempt at /auth/login, never in the sign-in's way; Success also sets User.lastLogin.
//   5 failed attempts on one account within 15 minutes → one bell to the company's Company Admins, once a day.
//   listLog / lastSignIns — the Company Admin's page (own company); a Super Admin sees all, also unknown logins.
import mongoose from 'mongoose';
import LoginLog, { LOGIN_RESULTS, KEEP_DAYS } from '../../models/LoginLog.js';
import User from '../../models/User.js';
import notificationService from '../notificationService.js';

const DAY = 86400000, FAIL_WINDOW = 15 * 60 * 1000, FAIL_LIMIT = 5, PAGE = 50;
const FAILED = LOGIN_RESULTS.filter((r) => r !== 'Success');
const text = (v, max) => String(v ?? '').trim().slice(0, max);
const oid = (v) => new mongoose.Types.ObjectId(String(v));
const isId = (v) => /^[0-9a-f]{24}$/i.test(String(v || ''));
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SUPER = ['Super Admin', 'Superadmin'];
const indiaDay = (d) => new Date(d.getTime() + 19800000).toISOString().slice(0, 10);

export class LoginLogError extends Error { constructor(status, message) { super(message); this.status = status; } }
const bad = (m, s = 400) => { throw new LoginLogError(s, m); };

/** The caller's IP: the first X-Forwarded-For address (the server is behind a proxy), else X-Real-IP, else the socket's. */
export function ipOf(req) {
  const fwd = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = fwd || String(req.headers?.['x-real-ip'] || '').trim() || req.socket?.remoteAddress || req.ip || '';
  return text(ip.replace(/^::ffff:/, ''), 60);
}
/** "Chrome · Windows" from a User-Agent (enough to recognise a device; the raw text is kept too). */
export function deviceOf(ua = '') {
  const s = String(ua);
  const browser = /Edg\//.test(s) ? 'Edge' : /OPR\/|Opera/.test(s) ? 'Opera' : /Firefox\//.test(s) ? 'Firefox' : /Chrome\//.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari'
    : /okhttp|Dalvik/i.test(s) ? 'Android app' : /curl|PostmanRuntime|node|axios|python/i.test(s) ? 'Script' : 'Unknown browser';
  const os = /Windows/.test(s) ? 'Windows' : /iPhone/.test(s) ? 'iPhone' : /iPad/.test(s) ? 'iPad' : /Android/.test(s) ? 'Android' : /Mac OS X|Macintosh/.test(s) ? 'Mac' : /Linux/.test(s) ? 'Linux' : '';
  return os ? `${browser} · ${os}` : browser;
}

/** The 5-in-15-minutes bell: to the company's Company Admins, at most once a day per account (claimed on the user). */
async function failedBell(user, ip, now) {
  const n = await LoginLog.countDocuments({ user: user._id, result: { $in: FAILED }, at: { $gte: new Date(now.getTime() - FAIL_WINDOW) } });
  if (n < FAIL_LIMIT || !user.companyId) return;
  const day = indiaDay(now);
  // Straight to the collection: loginAlertDay is not in the User schema (a plain update would drop it).
  const claimed = await User.collection.updateOne({ _id: user._id, loginAlertDay: { $ne: day } }, { $set: { loginAlertDay: day } });
  if (!claimed.modifiedCount) return;
  const C = user.companyId?._id || user.companyId;
  const admins = await User.find({ companyId: { $in: [oid(C), String(C)] }, role: 'Company Admin', isActive: { $ne: false } }).select('_id').lean();
  const who = user.fullName || user.username || 'someone';
  for (const a of admins) {
    notificationService.createNotification({
      title: 'Failed sign-ins', message: `${n} failed sign-ins for ${who} (${user.username || user.email}) in 15 minutes, last from ${ip || 'an unknown address'}. If it wasn't them, change the password (Company Admin → Login log).`,
      type: 'hrms', icon: 'alert', priority: 'high', targetUserId: a._id, targetCompanyId: C, data: { link: '/hrms/CompanyAdmin/login-log' },
    }).catch((e) => console.error('[login log] bell failed:', e.message));
  }
}

/** One attempt. Never throws: a failed write must not stop the sign-in. */
export async function recordLogin(req, { user = null, loginName = '', result }, now = new Date()) {
  try {
    const ip = ipOf(req), ua = String(req.headers?.['user-agent'] || '');
    await LoginLog.create({
      company: user?.companyId?._id || user?.companyId || null, user: user?._id || null, userName: user ? text(user.fullName || user.username, 120) : '',
      loginName: text(loginName, 120).toLowerCase(), result, ip, device: deviceOf(ua), userAgent: text(ua, 300), at: now, expireAt: new Date(now.getTime() + KEEP_DAYS * DAY),
    });
    if (result === 'Success' && user?._id) await User.updateOne({ _id: user._id }, { $set: { lastLogin: now } });
    else if (user?._id) await failedBell(user, ip, now);
  } catch (e) { console.error('[login log] not recorded:', e.message); }
}

const whose = (user, company) => {
  if (SUPER.includes(user.role)) return company ? (company === 'none' ? { company: null } : isId(company) ? { company: oid(company) } : bad('Unknown company.')) : {};
  if (user.role !== 'Company Admin') bad('Only the Company Admin sees the login log.', 403);
  return { company: oid(user.companyId?._id || user.companyId) };
};
const dayStart = (s) => new Date(`${s}T00:00:00+05:30`), dayEnd = (s) => new Date(`${s}T23:59:59.999+05:30`);
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

/** GET /api/login-log?person&result&from&to&company&page — newest first, 50 a page. */
export async function listLog(user, { person, result, from, to, company, page } = {}) {
  const q = whose(user, company);
  const p = text(person, 80);
  if (p) { const re = new RegExp(esc(p), 'i'); q.$or = [{ userName: re }, { loginName: re }]; }
  if (result === 'failed') q.result = { $in: FAILED };
  else if (result) { if (!LOGIN_RESULTS.includes(result)) bad('Unknown result.'); q.result = result; }
  if (isDay(from) || isDay(to)) { q.at = {}; if (isDay(from)) q.at.$gte = dayStart(from); if (isDay(to)) q.at.$lte = dayEnd(to); }
  const pg = Math.max(1, parseInt(page, 10) || 1);
  const [rows, total] = await Promise.all([LoginLog.find(q).sort({ at: -1, _id: -1 }).skip((pg - 1) * PAGE).limit(PAGE).select('-userAgent -expireAt').lean(), LoginLog.countDocuments(q)]);
  return { rows: rows.map((r) => ({ id: String(r._id), at: r.at, userName: r.userName, loginName: r.loginName, result: r.result, ip: r.ip, device: r.device, company: r.company ? String(r.company) : null })), total, page: pg, pages: Math.max(1, Math.ceil(total / PAGE)), results: LOGIN_RESULTS };
}

/** GET /api/login-log/people — the company's people and their last sign-in, never-used first, then the oldest. */
export async function lastSignIns(user, { company, page } = {}) {
  const w = whose(user, company);
  if (!w.company) bad('Pick a company.');
  const q = { companyId: { $in: [w.company, String(w.company)] }, isActive: { $ne: false }, canLogin: { $ne: false } };
  const pg = Math.max(1, parseInt(page, 10) || 1);
  const [rows, total] = await Promise.all([User.find(q).select('fullName username role lastLogin').sort({ lastLogin: 1, fullName: 1 }).skip((pg - 1) * PAGE).limit(PAGE).lean(), User.countDocuments(q)]);
  return { people: rows.map((u) => ({ id: String(u._id), name: u.fullName || u.username, role: u.role, lastLogin: u.lastLogin || null })), total, page: pg, pages: Math.max(1, Math.ceil(total / PAGE)) };
}
