/** @format */
import { Router } from "express";
import {
  createExpense,
  getMyExpenses,
  updateExpense,
  updateExpenseStatus,
  deleteExpense,
  getTeamExpenseRequests,
  getAllExpenseRequests,
  payExpenseRequest
} from "../controllers/expenseRequestController.js";
import { authMiddleware } from "../middleware/auth.js";
import { expenseUpload } from "../utils/uploadExpense.js";
import { authorizeRoles } from "../middleware/auth.js";
import { checkPermission, checkAnyPermission } from "../middleware/permissions.js";
// Approving and listing other people's requests needs a permission (2026-11-11).
const can = (feature, action) => checkPermission("hrms", feature, action);
const canAny = (features, action) => checkAnyPermission(features.map((f) => ["hrms", f]), action);
// Security row 7, A4 (3 Dec 2026): every employee's claims (/all) and paying one (/pay, which posts to the books) need
// Accounts' "expenses" switch: the Accounts → Expenses page is the only screen that calls them. They were open to role
// NAMES (re-check M1, 27 Nov), and since the Purchase split (16 Nov) a purchaser is an "Account Employee" too, with no
// Accounts switch. HR and the Company Admin had no screen for them.
const expensesView = checkPermission("accounts", "expenses", "view");
const expensesPay = checkPermission("accounts", "expenses", "edit");

const ExpenseRequestRouter = Router();

/* EMPLOYEE */
ExpenseRequestRouter.post(
  "/",
  authMiddleware,
  expenseUpload.single("receipt"),
  createExpense
);

ExpenseRequestRouter.get("/me", authMiddleware, getMyExpenses);
ExpenseRequestRouter.put("/:id", authMiddleware, expenseUpload.single("receipt"), updateExpense);

/* HR / ADMIN */
ExpenseRequestRouter.put("/:id/status", authMiddleware, can("expenseRequests", "edit"), updateExpenseStatus);

ExpenseRequestRouter.delete("/:id", authMiddleware, deleteExpense);

ExpenseRequestRouter.get("/manager", authMiddleware, can("expenseRequests", "view"), getTeamExpenseRequests);
ExpenseRequestRouter.get("/all", authMiddleware, expensesView, getAllExpenseRequests);
ExpenseRequestRouter.post("/:id/pay", authMiddleware, expensesPay, payExpenseRequest);


export default ExpenseRequestRouter;
