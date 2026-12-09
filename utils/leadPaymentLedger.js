import { Account, Transaction } from '../models/Account.js';
import { getBookAccount } from './booksScope.js';

// Create a Transaction entry in the double-entry ledger system for a Lead
// Payment that has just been verified. bankAccount here is an Account model
// object (isBankOrCash: true) or null (Cash). Shared by
// leadPaymentController.updateLeadPaymentStatus (Accounts verifying via the
// /lead-payments/:id/status endpoint) and leadController.updatePaymentCheckStatus
// (Accounts verifying a Sales-submitted payment-check request) so the "only
// post on Pending -> Verified" invariant lives in exactly one place.
export const createLedgerTransaction = async (leadPayment, bankAccount, user) => {
  const LedgerEntry = (await import('../models/LedgerEntry.js')).default;

  // The books are the payment's company's (security A1, 2026-12-04). They
  // were found by the verifier's unit name and made with no company, so two
  // companies with the same unit name shared one Cash in Hand.
  const companyId = leadPayment.companyId || user.companyId?._id || user.companyId;
  const unit = user.unit || 'Main Unit';
  if (!companyId) {
    console.log('⚠️ Payment has no company — skipping ledger entry');
    return;
  }

  // ------- 1. Resolve the main Bank/Cash Account -------
  let mainAccount = null;

  if (bankAccount) {
    // bankAccount is already an Account model object. It must be this
    // company's (the callers look it up within the company too).
    if (bankAccount.companyId && String(bankAccount.companyId) !== String(companyId)) {
      throw new Error('The bank account is not in this company\'s books.');
    }
    mainAccount = bankAccount;
  } else {
    // Cash: the company's cash account, else its own Cash in Hand (made once).
    mainAccount = await Account.findOne({ companyId, isBankOrCash: true, accountName: /cash/i }).sort({ createdAt: 1 })
      || await getBookAccount('cash_in_hand', { companyId, unit });
  }

  // ------- 2. The company's "Advance from Customers" liability account -------
  const advanceAccount = await getBookAccount('advance_from_customers', { companyId, unit });

  // ------- 3. Create Transaction (shown in Ledger Record page) -------
  const modeMap = { 'Cash': 'Cash', 'Bank Transfer': 'Bank Transfer', 'Cheque': 'Cheque', 'UPI': 'UPI', 'NEFT': 'NEFT' };
  const txn = new Transaction({
    transactionNumber: `TXN-LDP-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    date: leadPayment.paymentDate || new Date(),
    description: `Advanced payment received from ${leadPayment.companyName} for Lead ${leadPayment.leadCode}`,
    reference: leadPayment.leadCode,
    totalAmount: leadPayment.amount,
    unit,
    companyId,
    relatedDocument: 'Receipt',
    relatedDocumentId: leadPayment._id,
    mode: modeMap[leadPayment.paymentMethod] || 'Other',
    createdBy: user._id,
    isApproved: true,
    approvedBy: user._id,
    entries: [
      // Debit Bank/Cash (money came in)
      { account: mainAccount._id, debit: leadPayment.amount, credit: 0 },
      // Credit Advance from Customers (liability)
      { account: advanceAccount._id, debit: 0, credit: leadPayment.amount }
    ]
  });
  await txn.save();

  // ------- 4. Update Account balances (reflects in Bank & Cash page + Ledger) -------
  // $inc, so two payments verified at the same moment both count.
  await Account.updateOne({ _id: mainAccount._id }, { $inc: { balance: leadPayment.amount } });
  console.log(`✅ Account balance updated: ${mainAccount.accountName} +₹${leadPayment.amount}`);

  await Account.updateOne({ _id: advanceAccount._id }, { $inc: { balance: leadPayment.amount } });

  // ------- 5. Create LedgerEntry record -------
  const ledgerEntry = new LedgerEntry({
    entryType: 'Receipt',
    referenceType: 'Lead Payment',
    referenceId: leadPayment._id,
    referenceNumber: leadPayment.leadCode,
    description: `Advanced payment received from ${leadPayment.companyName} for Lead ${leadPayment.leadCode}`,
    totalAmount: leadPayment.amount,
    lineItems: [
      {
        accountType: bankAccount ? 'Bank' : 'Cash',
        accountId: mainAccount._id,
        accountName: mainAccount.accountName,
        debitAmount: leadPayment.amount,
        creditAmount: 0,
        description: `Advanced payment received from ${leadPayment.companyName}`
      },
      {
        accountType: 'Liability',
        accountId: advanceAccount._id,
        accountName: `Advance from ${leadPayment.companyName}`,
        debitAmount: 0,
        creditAmount: leadPayment.amount,
        description: `Advanced payment for Lead ${leadPayment.leadCode}`
      }
    ],
    companyId: leadPayment.companyId,
    createdBy: user._id,
    approvedBy: user._id,
    approvedDate: new Date()
  });
  // Two payments verified at the same moment can pick the same next number —
  // take a fresh one and try again (B14, 2026-10-19).
  for (let attempt = 0; ; attempt++) {
    try { await ledgerEntry.save(); break; }
    catch (err) {
      if (err?.code !== 11000 || attempt >= 3) throw err;
      ledgerEntry.entryNumber = undefined;
    }
  }

  console.log(`✅ Ledger entry created for Lead Payment: ${leadPayment._id}`);
  return ledgerEntry;
};
