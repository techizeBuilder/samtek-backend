import nodemailer from 'nodemailer';
import mongoose from 'mongoose';
import AdminSettings from '../models/AdminSettings.js';

/**
 * Department-wise SMTP mailboxes. Feature 37 (1 Dec 2026): each COMPANY has its own, set by its
 * Company Admin in Company Settings → Email (AdminSettings.smtp, one entry per department). An
 * email always goes from its own company's mailbox; a company without one for that department
 * gets null (never another company's mailbox: docs/client-features-2026-12/37-*, decision B).
 */
export const DEPARTMENTS = {
  SALES: 'SALES',
  ACCOUNTS: 'ACCOUNTS',
  PURCHASE: 'PURCHASE',
  HR: 'HR',
  INFO: 'INFO',
  CASH_ACCESS: 'CASH_ACCESS',
};

export const DEPARTMENT_LABELS = {
  SALES: 'Sales',
  ACCOUNTS: 'Accounts',
  PURCHASE: 'Purchase',
  HR: 'HR',
  INFO: 'Info (support)',
  CASH_ACCESS: 'Cash Access',
};

// The one message for "this department has no mailbox" (2026-10-29) — every
// email that can't go because of it says this, so people know whom to ask.
export const mailboxMissingMessage = (department) =>
  `The ${DEPARTMENT_LABELS[department] || department} email isn't set up yet. Ask your Company Admin to set it in Company Settings → Email.`;

// For an action that sends an email on the side (a meeting, a task, a ticket):
// the action is saved either way; this is the warning for the reply when the
// department's mailbox is missing, else null.
export const mailboxWarning = async (department, companyId) => (await getDeptMailer(department, companyId) ? null : mailboxMissingMessage(department));

// Who hears that an AUTOMATIC email couldn't go (no one is on screen for it).
const DEPARTMENT_HEADS = {
  SALES: ['Sales Head'],
  ACCOUNTS: ['Accounts Head'],
  PURCHASE: ['Accounts Head'],
  HR: ['HR-Admin'],
  INFO: ['Complaint Management Head'],
  CASH_ACCESS: ['Company Admin'],
};
const reported = new Map(); // `${dept}|${companyId}` → day already told

// An automatic email (cron / after an approval) couldn't go because the
// department has no mailbox → one bell per department per company per day
// to the department's head. `what` = e.g. "QC results to vendors". Never throws.
export async function reportMissingMailbox(department, { companyId = null, what = 'Emails' } = {}) {
  try {
    if (!companyId) return;
    const day = new Date().toDateString();
    const key = `${department}|${companyId}`;
    if (reported.get(key) === day) return;
    reported.set(key, day);
    const { default: notificationService, HOLDERS } = await import('../services/notificationService.js');
    const notice = {
      title: `${DEPARTMENT_LABELS[department] || department} email not set up`,
      message: `${what} couldn't be sent. ${mailboxMissingMessage(department)}`,
      type: 'system',
      priority: 'high',
      targetCompanyId: companyId,
      data: { mailboxMissing: department },
    };
    // Purchase separated from Accounts (2026-11-16): the Purchase mailbox is the
    // Purchase Head's to fix — whoever holds that tick, not the Accounts Head role.
    if (department === DEPARTMENTS.PURCHASE) await notificationService.notifyHolders(companyId, HOLDERS.purchaseHead, notice);
    else await notificationService.notifyRoles(DEPARTMENT_HEADS[department] || ['Company Admin'], notice);
  } catch (err) {
    console.error('Reporting a missing mailbox failed:', err.message);
  }
}

const findDeptConfig = async (department, companyId) => {
  const cid = companyId?._id || companyId;
  if (!cid || !mongoose.isValidObjectId(String(cid))) return null;
  const settings = await AdminSettings.findOne({ companyId: cid }).select('+smtp').lean();
  if (!settings) return null;
  return (settings.smtp || []).find(s => s.department === department && s.isActive) || null;
};

/**
 * Resolves a department's mailbox and returns a ready-to-use transporter +
 * its "from" address, or null if the company has no mailbox for that department
 * (or no company was given).
 */
export const getDeptMailer = async (department, companyId) => {
  const config = await findDeptConfig(department, companyId);
  if (!config || !config.email || !config.password) return null;

  const transporter = nodemailer.createTransport({
    host: config.mailServer,
    port: config.port,
    secure: config.port === 465, // true only for port 465, STARTTLS otherwise
    auth: { user: config.email, pass: config.password },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 30000,
  });

  return { transporter, fromAddress: config.email };
};
