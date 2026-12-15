import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import { checkPermission } from '../middleware/permissions.js';
import { eventFlyerUpload } from '../middleware/eventFlyerUpload.js';
import {
  getDashboard,
  getCategories, createCategory, updateCategory, deleteCategory,
  getReports, getAuditLogs, getNotifications,
} from '../controllers/marketingController.js';
import {
  createRequest, getMyRequests, getAllRequests,
  getMatchingAssets, approveRequest, rejectRequest,
} from '../controllers/marketingRequestController.js';
import {
  getMarketingExpenseCategories, createMarketingExpense, getMarketingExpenses,
  getMarketingExpenseSummary, updateMarketingExpense, deleteMarketingExpense,
} from '../controllers/marketingExpenseController.js';
import {
  getEventTypes, getEventFlyers, createEventFlyer, updateEventFlyer, deleteEventFlyer,
} from '../controllers/marketingEventController.js';

const router = express.Router();
router.use(authenticateToken);

// roleModulesConfig.js MODULES['marketing'].features = library, upload,
// categories, reports, auditLogs, notifications, lms. Only routes that map
// onto one of those keys are gated below.


const marketingCategoriesView = checkPermission('marketing', 'categories', 'view');
const marketingCategoriesAdd = checkPermission('marketing', 'categories', 'add');
const marketingCategoriesEdit = checkPermission('marketing', 'categories', 'edit');
const marketingCategoriesDelete = checkPermission('marketing', 'categories', 'delete');

const marketingReportsView = checkPermission('marketing', 'reports', 'view');
const marketingAuditLogsView = checkPermission('marketing', 'auditLogs', 'view');
const marketingNotificationsView = checkPermission('marketing', 'notifications', 'view');

const marketingExpensesView = checkPermission('marketing', 'expenses', 'view');
const marketingExpensesAdd = checkPermission('marketing', 'expenses', 'add');
const marketingExpensesEdit = checkPermission('marketing', 'expenses', 'edit');
const marketingExpensesDelete = checkPermission('marketing', 'expenses', 'delete');

const marketingEventFlyerView = checkPermission('marketing', 'eventFlyer', 'view');
const marketingEventFlyerAdd = checkPermission('marketing', 'eventFlyer', 'add');
const marketingEventFlyerEdit = checkPermission('marketing', 'eventFlyer', 'edit');
const marketingEventFlyerDelete = checkPermission('marketing', 'eventFlyer', 'delete');

// Marketing-side of the Sales<->Marketing content request workflow only —
// createRequest/getMyRequests/getMatchingAssets below are called from the
// Sales side (Sales roles have no 'marketing' permissions entry), so they
// stay ungated to avoid 403'ing Sales users.
const marketingSalesRequestsView = checkPermission('marketing', 'salesRequests', 'view');
const marketingSalesRequestsEdit = checkPermission('marketing', 'salesRequests', 'edit');

// Dashboard — no 'dashboard' key exists in the marketing module's features array (roleModulesConfig.js), so the handler
// checks the role (Marketing, the Company Admin) and sends each part by the person's ticks (feature 59).
router.get('/dashboard', getDashboard);

// The library (files, and a product's photo / brochure / video): routes/marketingLibrary.routes.js (feature 60).

// Categories (Sales Requests still uses them)
router.get('/categories', marketingCategoriesView, getCategories);
router.post('/categories', marketingCategoriesAdd, createCategory);
router.put('/categories/:id', marketingCategoriesEdit, updateCategory);
router.delete('/categories/:id', marketingCategoriesDelete, deleteCategory);

// Content Requests (Sales ↔ Marketing) — creating/viewing-own is the Sales
// side (no matching feature key for them, left ungated so Sales users don't
// 403); reviewing all requests and approving/rejecting is the Marketing side,
// gated under the new 'salesRequests' feature.
router.post('/requests', createRequest);
router.get('/requests/my', getMyRequests);
router.get('/requests', marketingSalesRequestsView, getAllRequests);
router.get('/requests/:id/matching-assets', marketingSalesRequestsView, getMatchingAssets);
router.post('/requests/:id/approve', marketingSalesRequestsEdit, approveRequest);
router.post('/requests/:id/reject', marketingSalesRequestsEdit, rejectRequest);

// Reports, Audit, Notifications
router.get('/reports', marketingReportsView, getReports);
// /reports/leads removed 9 Dec 2026 (feature 47 slice 2): it summed the deal value (cash included). See /api/sales-funnel.
router.get('/audit-logs', marketingAuditLogsView, getAuditLogs);
router.get('/notifications', marketingNotificationsView, getNotifications);

// Marketing Expenses — logged by Marketing Head / Marketing Employee.
// 'expenses' is NOT a key in the marketing module's features array in
// roleModulesConfig.js (the sidebar's "Marketing Expenses" page has no
// corresponding grantable permission key yet). Left ungated — needs a
// product decision before this can be gated without 403'ing everyone.
router.get('/expenses/categories', getMarketingExpenseCategories);
router.get('/expenses/summary', getMarketingExpenseSummary);
router.get('/expenses', getMarketingExpenses);
router.post('/expenses', createMarketingExpense);
router.put('/expenses/:id', updateMarketingExpense);
router.delete('/expenses/:id', deleteMarketingExpense);

// Event Flyers — Marketing Head / Marketing Employee log Event Name, Event
// Type & Event Date and upload the event's flyer/poster image. No matching
// feature key in the marketing module's features array either — left
// ungated pending a product decision.
router.get('/events/types', getEventTypes);
router.get('/events', getEventFlyers);
router.post('/events', eventFlyerUpload.single('image'), createEventFlyer);
router.put('/events/:id', eventFlyerUpload.single('image'), updateEventFlyer);
router.delete('/events/:id', deleteEventFlyer);

export default router;
