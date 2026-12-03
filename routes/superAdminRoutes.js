import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { authenticateToken } from '../middleware/auth.js';
import {
  getSuperAdminDashboard,
  getAllUsers,
  updateUserRole,
  getRoles,
  getSystemModules,
  getSuperAdminOrders,
  getSuperAdminOrderById,
  getSuperAdminSales,
  getSalesPersonById,
  getSuperAdminCustomers,
  getSuperAdminCustomerById,
  getSuperAdminDispatches,
  getSuperAdminDispatchById
} from '../controllers/superAdminController.js';

// Feature 26 (24 Nov 2026): the Dashboard / Orders / Sales / Customers per company.
import {
  getPickerCompanies, getDashboard, getOrders, getOrderById, getSales, getSalesPerson, getCustomers, getCustomerById,
} from '../controllers/superAdminPagesController.js';
import { isSuperAdmin } from '../services/superAdmin/superAdminStats.js';

// Import API Settings functions from leadController

// Import company management functions
import {
  getCompanies,
  getCompanyById,
  createCompany,
  updateCompany,
  deleteCompany,
  getCompanyStats,
  getCompaniesDropdown,
  getCompanyReport
} from '../controllers/companyController.js';

// Import inventory functions
import {
  getItems,
  getItemById,
  createItem,
  updateItem,
  deleteItem,
  bulkDeleteItems,
  adjustStock,
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  getCustomerCategories,
  createCustomerCategory,
  updateCustomerCategory,
  deleteCustomerCategory,
  getLowStockItems,
  getInventoryStats,
  exportItemsToExcel,
  importItemsFromExcel,
  exportCategoriesToExcel,
  exportCustomerCategoriesToExcel
} from '../controllers/inventoryController.js';

// Feature 40 (2 Dec 2026): Platform Backup.
import {
  getOverview as backupOverview, getStatus as backupStatus, postRun as backupRun, postUpload as backupUpload,
  postCheck as backupCheck, postRestore as backupRestore, putSettings as backupSettings, postTicket as backupTicket,
  getDownload as backupDownload, postCheckFiles as backupCheckFiles, postDelete as backupDelete,
} from '../controllers/platformBackupController.js';

const router = express.Router();

// Feature 40: the download is the one route before the login check. Its one-time ticket (60 s, made by
// POST /backup/ticket, which needs the Super Admin) is the login, so a plain browser link can download.
router.get('/backup/download/:ticket', backupDownload);

// Apply authentication to all routes
router.use(authenticateToken);

// Feature 26 (24 Nov 2026): only a Super Admin may use these routes. Two GETs keep their own
// checks because other screens use them: one company's details (the sidebar and the Company
// Admin layout read their own company) and the company dropdown (Roles & Permissions).
router.use((req, res, next) => {
  if (req.method === 'GET' && (req.path === '/companies/dropdown' || /^\/companies\/[a-f0-9]{24}\/?$/i.test(req.path))) return next();
  if (!isSuperAdmin(req.user)) return res.status(403).json({ success: false, message: 'Access denied - Super Admin role required' });
  next();
});

// Debug logging
console.log('🔧 Super Admin routes loading...');
console.log('📁 Available functions:', { 
  getItems: !!getItems,
  createItem: !!createItem,
  bulkDeleteItems: !!bulkDeleteItems,
  deleteItem: !!deleteItem,
  updateItem: !!updateItem
});

// Test endpoint to verify Super Admin API structure
router.get('/test', (req, res) => {
  res.json({
    success: true,
    message: 'Super Admin API is working',
    timestamp: new Date().toISOString(),
    user: {
      id: req.user.id,
      username: req.user.username,
      role: req.user.role
    }
  });
});

// Feature 40 (2 Dec 2026): Platform Backup (Super Admin only, by the guard above).
// docs/client-features-2026-12/40-platform-backup-plan.md
router.get('/backup', backupOverview);
router.get('/backup/status', backupStatus);
router.post('/backup/run', backupRun);
router.post('/backup/upload', backupUpload);
router.post('/backup/check', backupCheck);
router.post('/backup/restore', backupRestore);
router.put('/backup/settings', backupSettings);
router.post('/backup/ticket', backupTicket);
router.post('/backup/check-files', backupCheckFiles);
router.post('/backup/delete', backupDelete); // added 2 Dec (the user)

// Super Admin Dashboard
router.get('/dashboard', getDashboard);
router.get('/picker-companies', getPickerCompanies);

// Role and Permission Management Routes
router.get('/users', getAllUsers);
router.put('/users/:userId/role', updateUserRole);
router.get('/roles', getRoles);
router.get('/modules', getSystemModules);

// Role Permission Management (main endpoint for the page)
router.get('/role-permission-management', (req, res) => {
  res.json({
    success: true,
    message: 'Role Permission Management endpoint',
    data: {
      modules: [
        'Dashboard',
        'Orders', 
        'Purchases',
        'Manufacturing',
        'Production',
        'Dispatches',
        'Sales',
        'Accounts',
        'Inventory',
        'Customers',
        'Suppliers',
        'Companies'
      ]
    }
  });
});

// Orders Management
router.get('/orders', getOrders);
router.get('/orders/:id', getOrderById);

// Sales Management  
router.get('/sales', getSales);
router.get('/sales-person/:salesPersonId', getSalesPerson);

// Customers Management
router.get('/customers', getCustomers);
router.get('/customers/:id', getCustomerById);

// Company Management Routes
router.get('/companies/dropdown', getCompaniesDropdown);
router.get('/companies/stats', getCompanyStats);
router.get('/companies/:id/report', getCompanyReport);
router.get('/companies', getCompanies);
router.get('/companies/:id', getCompanyById);
router.post('/companies', createCompany);
router.put('/companies/:id', updateCompany);
router.delete('/companies/:id', deleteCompany);

// Company Stamp Upload (super-admin path)
const stampStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = 'uploads/company-stamps';
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `stamp_${req.params.id}_${Date.now()}${ext}`);
  }
});
const stampUpload = multer({
  storage: stampStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.webp'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new Error('Only JPG, PNG, WEBP images are allowed for stamp'));
  }
});
router.put('/companies/:id/stamp', stampUpload.single('stamp'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No stamp image uploaded' });
    }
    const { Company } = await import('../models/Company.js');
    const stampUrl = `/uploads/company-stamps/${req.file.filename}`;
    const company = await Company.findByIdAndUpdate(
      req.params.id,
      { stampUrl },
      { new: true }
    );
    if (!company) return res.status(404).json({ success: false, message: 'Company not found' });
    res.json({ success: true, message: 'Stamp uploaded successfully', stampUrl, company });
  } catch (err) {
    console.error('Stamp upload error (super-admin):', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// Company Logo Upload (super-admin path) — shown at the top of the Sidebar
// for every user of this company (see Sidebar.jsx)
const logoStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = 'uploads/company-logos';
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `logo_${req.params.id}_${Date.now()}${ext}`);
  }
});
const logoUpload = multer({
  storage: logoStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.webp'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new Error('Only JPG, PNG, WEBP images are allowed for the logo'));
  }
});
// Only that company's own Company Admin (or Superadmin) may set its logo.
const assertLogoAccess = (req, res) => {
  const isSuperadmin = req.user.role === 'Superadmin' || req.user.role === 'Super Admin';
  if (!isSuperadmin && req.user.companyId?.toString() !== req.params.id) {
    res.status(403).json({ success: false, message: 'Access denied.' });
    return false;
  }
  if (!isSuperadmin && req.user.role !== 'Company Admin') {
    res.status(403).json({ success: false, message: 'Only the Company Admin can update the company logo.' });
    return false;
  }
  return true;
};
router.put('/companies/:id/logo', logoUpload.single('logo'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No logo image uploaded' });
    }
    if (!assertLogoAccess(req, res)) {
      fs.unlink(req.file.path, () => {});
      return;
    }
    const { Company } = await import('../models/Company.js');
    const logoUrl = `/uploads/company-logos/${req.file.filename}`;
    const company = await Company.findByIdAndUpdate(
      req.params.id,
      { logoUrl },
      { new: true }
    );
    if (!company) return res.status(404).json({ success: false, message: 'Company not found' });
    res.json({ success: true, message: 'Logo uploaded successfully', logoUrl, company });
  } catch (err) {
    console.error('Logo upload error (super-admin):', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// Inventory Management Routes
router.get('/inventory/items', getItems);
router.get('/inventory/items/:id', getItemById);
router.post('/inventory/items', createItem);

// Test route to debug bulk delete
router.post('/inventory/items/bulk-delete-test', (req, res) => {
  res.json({
    success: true,
    message: 'Test bulk delete route working',
    receivedBody: req.body,
    timestamp: new Date().toISOString()
  });
});

router.post('/inventory/items/bulk-delete', (req, res, next) => {
  console.log('🎯 Bulk delete route hit!', {
    method: req.method,
    path: req.path,
    body: req.body,
    user: req.user?.username
  });
  next();
}, bulkDeleteItems);
router.put('/inventory/items/:id', updateItem);
router.delete('/inventory/items/:id', deleteItem);
router.post('/inventory/items/:id/adjust-stock', adjustStock);

// Category routes
router.get('/inventory/categories', getCategories);
router.post('/inventory/categories', createCategory);
router.put('/inventory/categories/:id', updateCategory);
router.delete('/inventory/categories/:id', deleteCategory);

// Customer category routes
router.get('/inventory/customer-categories', getCustomerCategories);
router.post('/inventory/customer-categories', createCustomerCategory);
router.put('/inventory/customer-categories/:id', updateCustomerCategory);
router.delete('/inventory/customer-categories/:id', deleteCustomerCategory);

// Utility routes
router.get('/inventory/low-stock', getLowStockItems);
router.get('/inventory/stats', getInventoryStats);

// Excel import/export routes
router.get('/inventory/items/export', exportItemsToExcel);
router.post('/inventory/items/import', importItemsFromExcel);
router.get('/inventory/categories/export', exportCategoriesToExcel);
router.get('/inventory/customer-categories/export', exportCustomerCategoriesToExcel);

// Dispatch Routes
router.get('/dispatches', getSuperAdminDispatches);
router.get('/dispatches/:id', getSuperAdminDispatchById);

// Feature 37 (1 Dec 2026): API Integration Settings moved to each company's Company Admin
// (/api/admin-settings/integrations); the Super Admin no longer sees any company's keys.

// Get all Sales Employees for assigning in API settings
router.get('/sales-employees', async (req, res) => {
  try {
    const User = (await import('../models/User.js')).default;
    const employees = await User.find({
      companyId: req.query.companyId || req.user.companyId,
      role: { $in: ['Sales Employee', 'Sales', 'Sales Head'] },
      isActive: true
    }).select('fullName username role employeeId designationId').populate('designationId', 'name');
    res.json({ success: true, employees });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;