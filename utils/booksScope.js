// One set of books per company (security A1, 2026-12-04).
//
// The accounting books (accounts, transactions, the Ledger page, Bank & Cash)
// were found by the user's unit name, a free-text label. So two companies
// whose users had the same unit name shared one set of books. One company's
// advance went into the other's Cash in Hand, and an Accounts Head could
// open and rename another company's account. Users of one company with
// different unit text saw different books.
// Now every list, total and lookup filters on the caller's company, and the
// unit is only a label. See docs/security-checks/2026-12-04-a1-books-by-company-logic.md.
//
// No platform-admin exception: books belong to one company, and a total of
// several companies' money would be wrong.
import mongoose from 'mongoose';
import { Account, Transaction } from '../models/Account.js';

// The filter every books query starts from. null, not undefined: Mongoose
// drops an undefined condition, which would match every company.
export const booksMatch = (user) => ({ companyId: user?.companyId?._id ?? user?.companyId ?? null });

// One account / transaction of the caller's company, or null (the caller
// answers 404, so it doesn't say whether another company's id exists).
export async function findMyAccount(user, id, extra = {}) {
  if (!id || !mongoose.isValidObjectId(id)) return null;
  return Account.findOne({ _id: id, ...booksMatch(user), ...extra });
}

export async function findMyTransaction(user, id) {
  if (!id || !mongoose.isValidObjectId(id)) return null;
  return Transaction.findOne({ _id: id, ...booksMatch(user) });
}

// The accounts the software keeps for itself, one per company, found by key.
// The names are the ones each posting used before A1, so an existing account
// of that name is taken over (adopted) and keeps its balance.
export const SYSTEM_ACCOUNTS = {
  // The purchase side (procurement-v2, 2026-10-12): services/purchaseLedgerService.js
  purchase: { name: 'Purchase', type: 'Expense', description: 'Material bought — posted when it passes QC' },
  // Outsource Orders (outsource-v2 slice 3, 2026-10-20, OQ5): job work told
  // apart from material purchases.
  job_work: { name: 'Job Work Charges', type: 'Expense', description: 'Outsourced job work — posted when the work passes QC' },
  input_cgst: { name: 'Input CGST', type: 'Asset', description: 'CGST paid on purchases (same-state vendors)' },
  input_sgst: { name: 'Input SGST', type: 'Asset', description: 'SGST paid on purchases (same-state vendors)' },
  input_igst: { name: 'Input IGST', type: 'Asset', description: 'IGST paid on purchases (other-state vendors)' },
  accounts_payable: { name: 'Accounts Payable', type: 'Liability', description: 'What we owe vendors for accepted material' },
  advance_to_vendors: { name: 'Advance to Vendors', type: 'Asset', description: 'Money paid to vendors before the material was accepted (advances, vendor credit)' },
  vendor_refund_due: { name: 'Vendor Refund Due', type: 'Asset', description: 'Refunds vendors have agreed to pay back' },
  purchase_loss: { name: 'Purchase Loss', type: 'Expense', description: 'Money paid for rejected material the vendor would not replace or refund' },
  purchase_return: { name: 'Purchase Return', type: 'Revenue', description: 'Material sent back to vendors' },
  // The sales side and the rest (A1, 2026-12-04).
  cash_in_hand: { name: 'Cash in Hand', type: 'Asset', isBankOrCash: true, description: 'Cash the company holds' },
  advance_from_customers: { name: 'Advance from Customers', type: 'Liability', description: 'Advances customers paid before their order was billed' },
  accounts_receivable: { name: 'Accounts Receivable', type: 'Asset', description: 'What customers owe us' },
  sales_account: { name: 'Sales Account', type: 'Revenue', description: 'Sales billed to customers' },
  output_gst: { name: 'Output GST', type: 'Liability', description: 'GST charged on sales' },
  tds_receivable: { name: 'TDS Receivable', type: 'Asset', description: 'TDS customers deducted from our bills' },
  opening_balance_equity: { name: 'Opening Balance Equity', type: 'Equity', description: 'Opening balances of accounts added to the books' },
  balance_adjustments: { name: 'Balance Adjustments', type: 'Equity', description: 'Corrections made to match the real bank / books' },
  misc_income: { name: 'Miscellaneous Income', type: 'Revenue', description: 'Receipts recorded in Bank & Cash' },
  general_expenses: { name: 'General Expenses', type: 'Expense', description: 'Payments recorded in Bank & Cash' },
  indirect_expenses: { name: 'Indirect Expenses', type: 'Expense', description: 'Employee expense claims paid' },
  cash_account: { name: 'Cash Account', type: 'Asset', isBankOrCash: true, description: 'Cash used to pay expense claims' },
  bank_account: { name: 'Bank Account', type: 'Asset', isBankOrCash: true, description: 'Bank used to pay expense claims' },
};

// The company's own account for `key`. Steps:
//   1. the account with that key
//   2. else an older account of that name in the company with no key, which
//      gets the key (adopted, keeps its balance)
//   3. else a new one, if `create`
// With `create: false` it returns null when the company has none. Those
// postings skip, as they did before A1.
export async function getBookAccount(key, { companyId, unit, create = true, session = null } = {}) {
  const def = SYSTEM_ACCOUNTS[key];
  if (!def) throw new Error(`Unknown system account "${key}"`);
  if (!companyId) {
    if (!create) return null;
    throw new Error('A company is needed to post to the books.');
  }
  const opts = session ? { session } : {};

  const found = await Account.findOne({ companyId, systemKey: key }, null, opts);
  if (found) return found;

  try {
    const adopted = await Account.findOneAndUpdate(
      { companyId, accountName: def.name, $or: [{ systemKey: null }, { systemKey: { $exists: false } }] },
      { $set: { systemKey: key } },
      { sort: { createdAt: 1 }, new: true, ...opts },
    );
    if (adopted) return adopted;
    if (!create) return null;
    const [made] = await Account.create([{
      accountNumber: `SYS-${key.toUpperCase()}-${companyId}`,
      accountName: def.name,
      accountType: def.type,
      isBankOrCash: !!def.isBankOrCash,
      balance: 0,
      unit: unit || 'Main Unit',
      companyId,
      systemKey: key,
      description: def.description,
    }], opts);
    return made;
  } catch (err) {
    // Two postings at once: the unique (company, key) index or the account
    // number stopped the second one, so use the account the first one made.
    if (err?.code === 11000) {
      const again = await Account.findOne({ companyId, systemKey: key }, null, opts);
      if (again) return again;
    }
    throw err;
  }
}
