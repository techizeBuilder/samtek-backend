/** @format */

import Expense from "../models/ExpenseRequest.js";
import User from "../models/User.js";
import notificationService from "../services/notificationService.js";
import { canApprove, isInMyCompany } from "../utils/companyScope.js";
import { getBookAccount } from "../utils/booksScope.js";

/* ================= EMPLOYEE: CREATE EXPENSE ================= */
export const createExpense = async (req, res) => {
  try {
    const { 
      expenseType, 
      subCategory, 
      billingType, 
      travelRequestId, 
      amount, 
      date, 
      remarks 
    } = req.body;

    const expense = await Expense.create({
      employee: req.user._id,
      expenseType,
      subCategory,
      billingType,
      travelRequestId: expenseType === "Travel Expense" ? travelRequestId : undefined,
      amount,
      date,
      remarks,
      receipt: req.file ? `/uploads/expenses/${req.file.filename}` : undefined,
      status: "PENDING",
    });

    res.status(201).json(expense);

    // 🔔 Notify Manager and HR Admin about expense submission
    try {
      const employee = await User.findById(req.user._id).select('fullName username');
      await notificationService.triggerHRMSNotification({
        action: 'expense_submitted',
        data: {
          employeeName: employee?.fullName || employee?.username,
          amount,
          expenseType,
          expenseId: expense._id,
          employeeUserId: req.user._id,
        },
        targetCompanyId: req.user.companyId,
      });
    } catch (e) { console.error('Expense submitted notification error:', e); }
  } catch (error) {
    if (error?.name === "ValidationError" || error?.name === "CastError") return res.status(400).json({ message: error.message }); // security row 4 (28 Nov): bad input is 400, not 500
    res.status(500).json({ message: "Failed to submit expense" });
  }
};

/* ================= EMPLOYEE: MY EXPENSES ================= */
export const getMyExpenses = async (req, res) => {
  try {
    const { page, limit } = req.query;
    const query = { employee: req.user._id };

    if (page || limit) {
      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.max(1, parseInt(limit, 10) || 20);
      const [expenses, total] = await Promise.all([
        Expense.find(query).sort({ createdAt: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum),
        Expense.countDocuments(query),
      ]);
      return res.json({
        data: expenses,
        pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
      });
    }

    const expenses = await Expense.find(query).sort({ createdAt: -1 });
    res.json(expenses);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch expenses" });
  }
};

/* ================= MANAGER: TEAM EXPENSE REQUESTS ================= */
export const getTeamExpenseRequests = async (
  req,
  res
) => {
  try {
    const managerId = req.user._id;
    const { search, status, page, limit } = req.query;

    // 🔹 manager ke under employees
    const teamEmployees = await User.find({ reportingManager: managerId }, "_id fullName username email");

    const employeeIds = teamEmployees.map((e) => e._id);

    // 🔹 unhi employees ke expenses
    const filter = { employee: { $in: employeeIds } };
    if (status && status !== 'all') filter.status = status;

    const fetchedExpenses = await Expense.find(filter)
      .populate("employee", "fullName username email")
      .sort({ createdAt: -1 })
      .lean();

    let expenses = fetchedExpenses.map(e => {
      if (e.employee) {
        e.employee.name = e.employee.fullName || e.employee.username || 'Unknown';
      }
      return e;
    });

    if (search) {
      const re = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      expenses = expenses.filter((e) => re.test(e.employee?.name || ''));
    }

    // Pagination is opt-in via `page`.
    if (page) {
      const pageNum = Math.max(1, parseInt(page) || 1);
      const limitNum = Math.max(1, parseInt(limit) || 15);
      const total = expenses.length;
      const pageItems = expenses.slice((pageNum - 1) * limitNum, pageNum * limitNum);
      return res.status(200).json({
        data: pageItems,
        pagination: { current: pageNum, total: Math.ceil(total / limitNum) || 1, count: total },
      });
    }

    res.status(200).json(expenses);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Failed to fetch expense requests",
    });
  }
};

/* ================= MANAGER: UPDATE STATUS ================= */
export const updateExpenseStatus = async (req, res) => {
  try {
    const { status } = req.body;

    if (!["APPROVED", "REJECTED","PAID"].includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }

    const expense = await Expense.findById(req.params.id);
    if (expense && !(await canApprove(req.user, expense.employee, { features: ["expenseRequests"] }))) {
      return res.status(403).json({ message: "You can't decide on this person's request." });
    }

    if (!expense) {
      return res.status(404).json({ message: "Expense not found" });
    }

    expense.status = status;
    await expense.save();

    // 🔔 Notify employee about expense decision
    if (status === 'APPROVED' || status === 'REJECTED') {
      try {
        await notificationService.triggerHRMSNotification({
          action: 'expense_approved',
          data: {
            employeeUserId: expense.employee,
            amount: expense.amount,
            status,
            expenseId: expense._id,
          },
          targetCompanyId: req.user.companyId,
        });
      } catch (e) { console.error('Expense status notification error:', e); }
    }

    res.json(expense);
  } catch (error) {
    res.status(500).json({ message: "Failed to update expense status" });
  }
};

/* ================= EMPLOYEE: UPDATE (ONLY PENDING) ================= */
export const updateExpense = async (req, res) => {
  try {
    const { 
      expenseType, 
      subCategory, 
      billingType, 
      travelRequestId, 
      amount, 
      date, 
      remarks 
    } = req.body;

    const expense = await Expense.findOne({
      _id: req.params.id,
      employee: req.user._id,
      status: "PENDING"
    });

    if (!expense) {
      return res.status(404).json({ message: "Expense request not found or already processed" });
    }

    expense.expenseType = expenseType || expense.expenseType;
    expense.subCategory = subCategory || expense.subCategory;
    expense.billingType = billingType || expense.billingType;
    expense.travelRequestId = expenseType === "Travel Expense" ? travelRequestId : expense.travelRequestId;
    expense.amount = amount || expense.amount;
    expense.date = date || expense.date;
    expense.remarks = remarks || expense.remarks;

    if (req.file) {
      expense.receipt = `/uploads/expenses/${req.file.filename}`;
    }

    await expense.save();
    res.json({ message: "Expense updated successfully", expense });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to update expense" });
  }
};

/* ================= EMPLOYEE: DELETE (ONLY PENDING) ================= */
export const deleteExpense = async (req, res) => {
  const expense = await Expense.findOneAndDelete({
    _id: req.params.id,
    employee: req.user._id,
    status: "PENDING",
  });

  if (!expense) {
    return res.status(404).json({
      message: "Expense not found or can't be deleted",
    });
  }

  res.json({ message: "Expense deleted successfully" });
};

/* ================= ADMIN / FINANCE: ALL EXPENSE REQUESTS ================= */
export const getAllExpenseRequests = async (
  req,
  res
) => {
  try {
    const filter = {};

    // Company-wise isolation — SuperAdmin can see all, others only their company
    if (req.user.role !== 'Super Admin' && req.user.role !== 'Superadmin' && req.user.companyId) {
      const usersInCompany = await User.find({ companyId: req.user.companyId }, "_id");
      const userIds = usersInCompany.map(u => u._id);
      filter.employee = { $in: userIds };
    }

    const fetchedExpenses = await Expense.find(filter)
      .populate("employee", "fullName username email employeeId")
      .sort({ createdAt: -1 })
      .lean();

    const expenses = fetchedExpenses.map(e => {
      if (e.employee) {
        e.employee.name = e.employee.fullName || e.employee.username || 'Unknown';
      }
      return e;
    });

    res.status(200).json(expenses);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Failed to fetch all expense requests",
    });
  }
};
/* ================= ADMIN / FINANCE: PAY EXPENSE REQUEST ================= */
export const payExpenseRequest = async (req, res) => {
  try {
    const { paymentMode, notes } = req.body;
    const expenseRequestId = req.params.id;

    const expenseRequest = await Expense.findById(expenseRequestId).populate("employee");
    if (expenseRequest && !(await isInMyCompany(req.user, expenseRequest.employee?._id))) {
      return res.status(404).json({ message: "Expense request not found" });
    }
    if (!expenseRequest) {
      return res.status(404).json({ message: "Expense request not found" });
    }

    if (expenseRequest.status === "PAID") {
      return res.status(400).json({ message: "Expense already paid" });
    }

    const { Transaction, Account } = await import("../models/Account.js");
    const RealExpense = (await import("../models/Expense.js")).default;
    const employee = expenseRequest.employee;
    const unit = req.user.unit || employee.unit;
    const companyId = req.user.companyId || employee.companyId;

    // 1. Create Real Expense Record
    const realExpense = await RealExpense.create({
      companyId,
      unit,
      category: 'Operational', // Default for employee requests
      expenseType: expenseRequest.expenseType,
      amount: expenseRequest.amount,
      date: new Date(),
      paymentMode: paymentMode || 'Cash',
      notes: notes || expenseRequest.remarks,
      createdBy: req.user._id
    });

    // 2. Journal Entry Posting
    // Debit: Expense Account
    // Credit: Cash/Bank Account
    // The company's own accounts (security A1, 2026-12-04: by company, not
    // unit name). Not made here: if one is missing the posting skips, as
    // before (a known books gap, docs/security-checks/2026-12-04-a1-…-logic.md).
    const expenseAccount = await getBookAccount('indirect_expenses', { companyId, unit, create: false });
    const paymentAccount = await getBookAccount(paymentMode === 'Bank Transfer' ? 'bank_account' : 'cash_account', { companyId, unit, create: false });

    if (expenseAccount && paymentAccount) {
      const txn = new Transaction({
        transactionNumber: `TXN-EXP-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`,
        description: `Expense Paid: ${expenseRequest.expenseType} for ${employee.name}`,
        reference: realExpense._id.toString(),
        totalAmount: expenseRequest.amount,
        unit,
        companyId,
        relatedDocument: 'Expense',
        relatedDocumentId: realExpense._id,
        createdBy: req.user._id,
        entries: [
          { account: expenseAccount._id, debit: expenseRequest.amount, credit: 0 },
          { account: paymentAccount._id, debit: 0, credit: expenseRequest.amount }
        ]
      });
      await txn.save();

      // Update account balances
      expenseAccount.balance += expenseRequest.amount;
      paymentAccount.balance -= expenseRequest.amount;

      await expenseAccount.save();
      await paymentAccount.save();
    }

    // 3. Update Request Status
    expenseRequest.status = "PAID";
    await expenseRequest.save();

    res.json({ success: true, message: "Expense paid and recorded in ledger", data: realExpense });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Failed to process payment: " + error.message });
  }
};
