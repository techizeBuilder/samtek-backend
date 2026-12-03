import { Partner } from '../models/Partner.js';
import mongoose from 'mongoose';
import { USER_ROLES } from '../shared/schema.js';
// Feature 42 (2 Dec 2026): the figures are worked out in services/finance/financeSummary.js (moved there unchanged),
// so the Accounts dashboard and the Company Admin's dashboard show the same billed numbers as this report.
import { computeFinanceSummary } from '../services/finance/financeSummary.js';

export const getFinanceSummary = async (req, res) => {
    try {
        const { unit, startDate, endDate, period = 'month' } = req.query;

        let query = {};
        // Only true platform-level roles get a cross-company "All Units" view.
        // 'Accounts' is a normal per-company role — it used to be bundled in
        // with Super Admin here, which meant an Accounts user could see every
        // company's Sale/Return/Expense data (and everything derived from
        // `query` below: kacchaQuery, deptExpenseQuery) by picking a unit with
        // no companyId restriction at all, or see ALL companies if they left
        // unit blank. Sale/Return/Expense all carry a `companyId` field, so
        // this is a fixable scoping gap, not a "no such field" situation.
        if (req.user.role === USER_ROLES.SUPER_ADMIN || req.user.role === USER_ROLES.SUPER_USER) {
            if (unit) {
                query.unit = unit;
            }
            // If no unit provided, query stays empty {} which means "All Units"
        } else {
            // For other roles (Accounts, Unit Head, etc.), restrict to their own company
            if (req.user.unit) query.unit = req.user.unit;
            if (req.user.companyId) query.companyId = new mongoose.Types.ObjectId(req.user.companyId);
        }

        // Date range logic
        let start = startDate ? new Date(startDate) : null;
        let end = endDate ? new Date(endDate) : new Date();

        if (!start) {
            const now = new Date();
            if (period === 'week') {
                start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            } else if (period === 'month') {
                start = new Date(now.getFullYear(), now.getMonth(), 1);
            } else if (period === 'year') {
                start = new Date(now.getFullYear(), 0, 1);
            } else {
                start = new Date(now.getFullYear(), now.getMonth(), 1);
            }
        }

        // Ensure start is at beginning of day and end is at end of day
        start.setHours(0, 0, 0, 0);
        let finalEnd = end ? new Date(end) : new Date();
        finalEnd.setHours(23, 59, 59, 999);

        const [figures, partners] = await Promise.all([
            computeFinanceSummary({ query, start, end: finalEnd }),
            Partner.find({ companyId: req.user.companyId, isActive: true }).lean(),
        ]);
        const {
            totalSales, totalReturns, netSales, totalExpenses, expensesByDepartment, netProfit,
            kacchaBillAmount, kacchaGstAmount, kacchaCashAmount, kacchaRevenue, kacchaNetSales, kacchaProfit,
        } = figures;

        res.json({
            success: true,
            summary: {
                totalSales,
                totalReturns,
                netSales,
                totalExpenses,
                expensesByDepartment,
                netProfit,
                kacchaBillAmount,
                kacchaGstAmount,
                kacchaCashAmount,
                kacchaRevenue,
                kacchaNetSales,
                kacchaProfit,
                period: {
                    start,
                    end: finalEnd
                },
                partners: partners || []
            }
        });

    } catch (error) {
        console.error('Get finance summary error:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};
