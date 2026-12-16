// The Financial Summary's figures, in one place (feature 42, 2 Dec 2026: the money rule).
// docs/client-features-2026-12/42-company-admin-dashboard-logic.md (decisions K–M)
//
// Moved unchanged out of controllers/financeController.js so the Financial Summary, the Accounts dashboard and the
// Company Admin's dashboard all show the SAME billed figures:
//   Gross Sales  = real Pakka bills (Bill + GST) by bill date
//   Net Sales    = Gross Sales − approved returns
//   Expenses     = Accounts' daily expenses + every department's expense module
//   Net Profit   = Net Sales − Expenses
//   Kaccha       = the order forms' Bill + GST + Cash (the hidden side; only for the double-click views)
// Added: Store's placeholder Sales (`isPlaceholder`) are never real bills, so never counted. They are typed Kachha,
// so the Pakka match already left them out; the guard keeps it that way.
import Sale from '../../models/Sale.js';
import Return from '../../models/Return.js';
import Expense from '../../models/Expense.js';
import OrderForm from '../../models/OrderForm.js';
import MarketingExpense, { COUNTED as MARKETING_COUNTED } from '../../models/MarketingExpense.js';
import PackagingDispatchExpense from '../../models/PackagingDispatchExpense.js';
import PurchaseExpense from '../../models/PurchaseExpense.js';
import HrExpense from '../../models/HrExpense.js';
import ProductionExpense from '../../models/ProductionExpense.js';
import RDExpense from '../../models/RDExpense.js';
import ComplaintExpense from '../../models/ComplaintExpense.js';
import TenderExpense from '../../models/TenderExpense.js';

// Every NEW department expense module rolled into the Financial Summary's
// "Total Expenses" / Net Profit calculation, on top of the pre-existing
// generic Accounts "Expense" model (which is aggregated separately below
// via `expensesPromise`, since it alone carries a `unit` field to scope by).
// These 8 only carry `companyId` (no `unit`), so they're matched on
// companyId alone — see deptExpenseQuery, mirrored from the kacchaQuery
// pattern already used for the Kaccha revenue aggregate.
export const DEPARTMENT_EXPENSE_MODELS = [
  { key: 'marketing', label: 'Marketing Expenses', model: MarketingExpense, match: MARKETING_COUNTED }, // feature 62 slice 2: an agency bill counts once approved
  { key: 'packagingDispatch', label: 'Packing & Dispatch Expenses', model: PackagingDispatchExpense },
  { key: 'purchase', label: 'Purchase Expenses', model: PurchaseExpense },
  { key: 'hr', label: 'HR Expenses', model: HrExpense },
  { key: 'production', label: 'Production Expenses', model: ProductionExpense },
  { key: 'rd', label: 'R&D Expenses', model: RDExpense },
  { key: 'complaint', label: 'Service & Complaint Expenses', model: ComplaintExpense },
  { key: 'tender', label: 'Tender Expenses', model: TenderExpense },
];

/** The match for real billed (Pakka) Sales: never a Kachha bill, never Store's placeholder. */
export const PAKKA_REAL = Object.freeze({ invoiceType: 'Pakka', isPlaceholder: { $ne: true } });

/**
 * @param query  { companyId?, unit? } as the Financial Summary builds it (companyId as an ObjectId)
 * @param start, end  the period (inclusive)
 */
export async function computeFinanceSummary({ query = {}, start, end }) {
  const dateQuery = { $gte: start, $lte: end };

  // Aggregate Sales (Revenue) — Pakka (formal/GST) invoices only.
  // The Financial Summary's default profit figure must reflect the
  // company's official billed book, not the informal/Kachha side.
  const salesPromise = Sale.aggregate([
    { $match: { ...query, saleDate: dateQuery, ...PAKKA_REAL } },
    { $group: { _id: null, total: { $sum: '$totalAmount' } } },
  ]);

  // Aggregate Kachha (cash/informal) revenue from the Sales Order Form —
  // Billing Amount + GST Amount + Cash Amount, exactly as recorded by
  // Accounts when the deal was billed. Used only for the double-click
  // "flip" on the Financial Summary profit figure.
  const kacchaQuery = {};
  if (query.companyId) kacchaQuery.companyId = query.companyId;
  const kacchaPromise = OrderForm.aggregate([
    { $match: { ...kacchaQuery, status: 'Submitted', createdAt: dateQuery } },
    { $group: { _id: null, billAmount: { $sum: '$totals.billAmount' }, gstAmount: { $sum: '$totals.gstAmount' }, cashAmount: { $sum: '$totals.cashAmount' } } },
  ]);

  // Aggregate Returns (Reduced Revenue)
  const returnsPromise = Return.aggregate([
    { $match: { ...query, returnDate: dateQuery, status: 'approved' } },
    { $group: { _id: null, total: { $sum: '$totalAmount' } } },
  ]);

  // Aggregate Expenses — legacy Accounts "Daily Expenses" (has a `unit`
  // field, so it's scoped by the same `query` used for Sales/Returns).
  const expensesPromise = Expense.aggregate([
    { $match: { ...query, date: dateQuery } },
    { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
  ]);

  // Every department-specific expense module for the same date range. None of these carry a
  // `unit` field, so scope by companyId only — same pattern as kacchaQuery.
  const deptExpenseQuery = {};
  if (query.companyId) deptExpenseQuery.companyId = query.companyId;
  const deptExpensePromises = DEPARTMENT_EXPENSE_MODELS.map(({ model, match }) => model.aggregate([
    { $match: { ...deptExpenseQuery, date: dateQuery, ...(match || {}) } },
    { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
  ]));

  const [salesResult, returnsResult, expensesResult, kacchaResult, ...deptExpenseResults] = await Promise.all([
    salesPromise, returnsPromise, expensesPromise, kacchaPromise, ...deptExpensePromises,
  ]);

  const totalSales = salesResult[0]?.total || 0;
  const totalReturns = returnsResult[0]?.total || 0;
  const netSales = totalSales - totalReturns;

  const accountsExpenseTotal = expensesResult[0]?.total || 0;
  const accountsExpenseCount = expensesResult[0]?.count || 0;

  // Department-wise breakdown, sorted highest-spend first — this is
  // what "Show Expenses" renders on the Financial Summary page.
  const expensesByDepartment = [
    { key: 'accounts', label: 'Accounts — Daily Expenses', total: accountsExpenseTotal, count: accountsExpenseCount },
    ...DEPARTMENT_EXPENSE_MODELS.map(({ key, label }, idx) => ({
      key, label, total: deptExpenseResults[idx][0]?.total || 0, count: deptExpenseResults[idx][0]?.count || 0,
    })),
  ].sort((a, b) => b.total - a.total);

  const totalExpenses = expensesByDepartment.reduce((sum, d) => sum + d.total, 0);
  const netProfit = netSales - totalExpenses;

  // Kaccha (cash-side) profit: Billing Amount + GST Amount + Cash Amount
  // from the Sales Order Form, minus the same shared returns/expenses.
  const kacchaBillAmount = kacchaResult[0]?.billAmount || 0;
  const kacchaGstAmount = kacchaResult[0]?.gstAmount || 0;
  const kacchaCashAmount = kacchaResult[0]?.cashAmount || 0;
  const kacchaRevenue = kacchaBillAmount + kacchaGstAmount + kacchaCashAmount;
  const kacchaNetSales = kacchaRevenue - totalReturns;
  const kacchaProfit = kacchaNetSales - totalExpenses;

  return {
    totalSales, totalReturns, netSales, totalExpenses, expensesByDepartment, netProfit,
    kacchaBillAmount, kacchaGstAmount, kacchaCashAmount, kacchaRevenue, kacchaNetSales, kacchaProfit,
  };
}
