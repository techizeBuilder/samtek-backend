import express from 'express';
import User from './models/User.js';
import { recordLogin } from './services/access/loginLog.js'; // feature 64: every sign-in attempt
import { generateToken, authenticateToken, authorizeRoles } from './middleware/auth.js';
import { checkPermission } from './middleware/permissions.js';

import {
  getUsers,
  getEmployeeFilterOptions,
  getUnitNames,
  getUserById,
  createUser,
  updateUser,
  deleteUser,
  resetUserPassword,
  updateUserPassword,
  getNextEmployeeId,
  createManpower,
  giveLogin,
  listHeadApprovals,
  decideHeadApproval
} from './controllers/userController.js';
import {
  getSettings,
  updateCompanySettings,
  updateSystemSettings,
  updateNotificationSettings,
  uploadCompanyLogo,
  getPublicBranding,
  upload
} from './controllers/settingsController.js';
import {
  getBrands,
  createBrand,
  updateBrand,
  deleteBrand
} from './controllers/brandController.js';
import {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  getProductsByBrand
} from './controllers/productController.js';
import bcrypt from 'bcryptjs';
import { profileUpload, manpowerUpload } from './middleware/upload.js';
import { getPrivate, putPrivate, putWeeklyOff } from './controllers/employeeDetailsController.js'; // feature 71
import path from 'path';
import fs from 'fs';

const router = express.Router();

// Test route
router.get('/test', (req, res) => {
  console.log('=== TEST ROUTE HIT ===');
  res.json({ message: 'API working', success: true, timestamp: new Date().toISOString() });
});

// Public companies endpoint (no authentication required)
router.get('/companies/public', async (req, res) => {
  try {
    const { Company } = await import('./models/Company.js');
    const { search, limit = 100 } = req.query;

    // Build filter object - only active companies
    const filter = { isActive: true };

    // Global search
    if (search) {
      filter.$or = [
        { name: new RegExp(search, 'i') },
        { city: new RegExp(search, 'i') },
        { unitName: new RegExp(search, 'i') }
      ];
    }

    const companies = await Company.find(filter)
      .select('_id name city state unitName companyType')
      .sort({ name: 1, city: 1 })
      .limit(parseInt(limit));

    // Format for dropdown with consistent structure
    const simpleList = companies.map(company => ({
      value: company._id.toString(),
      label: `${company.name} - ${company.city}, ${company.state}`,
      name: company.name,
      city: company.city,
      state: company.state,
      unitName: company.unitName,
      companyType: company.companyType
    }));

    res.json({
      success: true,
      companies: simpleList,
      count: simpleList.length
    });
  } catch (error) {
    console.error('Get companies public error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

// Clean up permissions route - remove production permissions from non-production roles
router.get('/cleanup-permissions', async (req, res) => {
  try {
    const { cleanupUserPermissions } = await import('./utils/cleanupPermissions.js');
    const result = await cleanupUserPermissions();
    res.json(result);
  } catch (error) {
    console.error('Cleanup permissions error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to cleanup permissions',
      error: error.message
    });
  }
});

// Login route
router.post('/auth/login', async (req, res) => {
  try {
    console.log('=== LOGIN ROUTE HIT ===');

    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ message: 'Username and password are required' });
    }

    console.log('Looking for user with username:', username);

    const user = await User.findOne({
      $or: [
        { username: username },
        { email: username }
      ]
    }).populate('companyId', 'name unitName city state country locationPin address').populate('designationId', 'name');

    console.log('Found user:', user ? 'Yes' : 'No');
    if (user) {
      console.log('User details:', {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        companyId: user.companyId?._id,
        companyLocation: user.companyId ? `${user.companyId.city}, ${user.companyId.state}` : 'No company assigned',
      });

      // Auto-assign company if user doesn't have one (for development/testing)
      if (!user.companyId && (user.role === 'Unit Manager' || user.role === 'Unit Head' || user.role === 'Sales')) {
        console.log('⚠️ User has no company assigned, attempting auto-assignment...');

        try {
          const { Company } = await import('./models/Company.js');
          const defaultCompany = await Company.findOne({}).select('name unitName city state country locationPin address');

          if (defaultCompany) {
            user.companyId = defaultCompany._id;
            await user.save();

            // Reload user with populated company
            const updatedUser = await User.findById(user._id).populate('companyId', 'name unitName city state country locationPin address');
            Object.assign(user, updatedUser._doc);

            console.log('✅ Auto-assigned company:', {
              companyName: defaultCompany.name,
              location: `${defaultCompany.city}, ${defaultCompany.state}`
            });
          }
        } catch (error) {
          console.error('Failed to auto-assign company:', error.message);
        }
      }
    }

    if (!user) {
      console.log('User not found');
      await recordLogin(req, { loginName: username, result: 'Unknown login' }); // feature 64
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // Manpower (2026-11-06): in the system for work only, with no password to check.
    if (user.canLogin === false) {
      await recordLogin(req, { user, loginName: username, result: 'No login allowed' }); // feature 64
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    console.log('Comparing password with hash...');
    const isValidPassword = await bcrypt.compare(password, user.password);
    console.log('Password valid:', isValidPassword);

    if (!isValidPassword) {
      console.log('Invalid password');
      await recordLogin(req, { user, loginName: username, result: 'Wrong password' }); // feature 64
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    if (!user.isActive) {
      // Feature 31: a new Head from HR, waiting for the Company Admin.
      if (user.headApproval?.status === 'pending') {
        await recordLogin(req, { user, loginName: username, result: 'Waiting for approval' }); // feature 64
        return res.status(401).json({ message: "Your account is waiting for the Company Admin's approval." });
      }
      await recordLogin(req, { user, loginName: username, result: 'Disabled' }); // feature 64
      return res.status(401).json({ message: 'Account is disabled' });
    }

    // Generate JWT token
    const token = generateToken(user._id.toString());

    // Filter permissions based on user role - remove inappropriate modules
    let filteredPermissions = { ...user.permissions };

    console.log('🔍 BEFORE FILTERING - User Role:', user.role);
    console.log('🔍 BEFORE FILTERING - Modules:', user.permissions.modules.map(m => m.name));

    if (user.role === 'Super Admin') {
      console.log('✅ Applying Super Admin filtering');
      // Super Admin should only have superAdmin module
      filteredPermissions.modules = user.permissions.modules.filter(module =>
        module.name === 'superAdmin'
      );
    } else if (user.role === 'Unit Head') {
      console.log('✅ Applying Unit Head filtering');
      // Unit Head should only have unitHead module  
      filteredPermissions.modules = user.permissions.modules.filter(module =>
        module.name === 'unitHead'
      );
    } else if (user.role === 'Production') {
      console.log('✅ Applying Production filtering');
      // Production should only have production module
      filteredPermissions.modules = user.permissions.modules.filter(module =>
        module.name === 'production'
      );
    } else if (user.role === 'HR-Admin') {
      console.log('✅ Applying HR-Admin filtering');
      // HR-Admin should only have hrms module
      filteredPermissions.modules = user.permissions.modules.filter(module =>
        module.name === 'hrms'
      );
    }
    // For other roles, keep all their modules as-is

    console.log('🔍 AFTER FILTERING - Modules:', filteredPermissions.modules.map(m => m.name));

    const userResponse = {
      id: user._id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      mobile: user.mobile || '',
      profilePicture: user.profilePicture ? `/uploads/profiles/${user.profilePicture}` : null,
      role: user.role,
      customRoleName: user.customRoleName || undefined, // feature 34: shown instead of the role
      designation: user.designationId?.name || undefined, // the Leads page knows a Cruncher by it (14 Dec 2026)
      permissions: filteredPermissions,
      unit: user.unit || user.companyId?.unitName || 'Main Unit',
      companyId: user.companyId?._id,
      company: user.companyId ? {
        id: user.companyId._id,
        name: user.companyId.name,
        unitName: user.companyId.unitName,
        city: user.companyId.city,
        state: user.companyId.state,
        country: user.companyId.country,
        locationPin: user.companyId.locationPin,
        address: user.companyId.address,
        location: `${user.companyId.city}, ${user.companyId.state}`
      } : null,
      profile: {
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone
      }
    };

    const response = {
      message: 'Login successful',
      success: true,
      user: userResponse,
      token
    };

    await recordLogin(req, { user, loginName: username, result: 'Success' }); // feature 64: also sets lastLogin
    res.status(200).json(response);
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get current user
router.get('/auth/me', authenticateToken, async (req, res) => {
  try {
    console.log('=== AUTH/ME ROUTE HIT ===');

    const userId = req.user.userId || req.user._id;
    const user = await User.findById(userId).select('-password').populate('companyId', 'name unitName city state country locationPin address').populate('designationId', 'name');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const userResponse = {
      id: user._id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      mobile: user.mobile || '',
      profilePicture: user.profilePicture ? `/uploads/profiles/${user.profilePicture}` : null,
      role: user.role,
      customRoleName: user.customRoleName || undefined, // feature 34: shown instead of the role
      designation: user.designationId?.name || undefined, // the Leads page knows a Cruncher by it (14 Dec 2026)
      permissions: user.permissions,
      unit: user.unit || user.companyId?.unitName || 'Main Unit',
      companyId: user.companyId?._id,
      company: user.companyId ? {
        id: user.companyId._id,
        name: user.companyId.name,
        unitName: user.companyId.unitName,
        city: user.companyId.city,
        state: user.companyId.state,
        country: user.companyId.country,
        locationPin: user.companyId.locationPin,
        address: user.companyId.address,
        location: `${user.companyId.city}, ${user.companyId.state}`
      } : null,
      profile: {
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone
      }
    };

    res.json(userResponse);
  } catch (error) {
    console.error('Get current user error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Logout route
router.post('/auth/logout', (req, res) => {
  // Client handles token removal from localStorage
  res.json({ message: 'Logged out successfully', success: true });
});

// Change password
router.post('/auth/change-password', authenticateToken, async (req, res) => {
  try {
    console.log('=== CHANGE PASSWORD ROUTE HIT ===');

    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Current password and new password are required' });
    }

    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const isValidPassword = await bcrypt.compare(currentPassword, user.password);
    if (!isValidPassword) {
      return res.status(401).json({ message: 'Current password is incorrect' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);
    await User.findByIdAndUpdate(req.user.userId, { password: hashedPassword });

    res.json({ message: 'Password changed successfully', success: true });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Middleware to verify token
const verifyToken = authenticateToken;

// Profile routes are now handled by dedicated profile routes

// User Management Routes (Super User Only) - These come AFTER profile routes
//
// Creating/deleting a user or resetting someone else's password has no
// legitimate non-admin use case, so those are restricted to admin-tier
// roles here. Plain update (name/mobile/job info) stays open — Managers use
// it for their own team — but userController.updateUser itself rejects any
// role/permissions change from a non-admin caller, which is the actual
// privilege-escalation vector this closes.
const ADMIN_TIER_ROLES = ['Superadmin', 'Super Admin', 'HR-Admin', 'Company Admin'];
// Superadmin/Super Admin bypass checkPermission automatically; this further
// restricts HR-Admin/Company Admin to their saved hrms > Employee Management
// add/delete checkbox instead of every admin-tier role always having both.
const employeeManagementAdd = checkPermission('hrms', 'employeeManagement', 'add');
const employeeManagementDelete = checkPermission('hrms', 'employeeManagement', 'delete');
const employeeManagementEdit = checkPermission('hrms', 'employeeManagement', 'edit');
// PUT/PATCH /users/:id is also used by Managers (and others) updating their
// own team, who hold no 'hrms' module at all — only apply the checkbox to
// HR-Admin/Company Admin, the two roles the catalog actually grants it to.
const gateEmployeeEdit = (req, res, next) => {
  if (req.user?.role === 'HR-Admin' || req.user?.role === 'Company Admin') {
    return employeeManagementEdit(req, res, next);
  }
  next();
};

router.get('/users', verifyToken, getUsers);
router.get('/users/unit-names', verifyToken, getUnitNames); // feature 39: before /users/:id
router.get('/users/filter-options', verifyToken, getEmployeeFilterOptions); // HR Employee list dropdowns (22 Dec 2026): before /users/:id
router.get('/users/generate-employee-id', verifyToken, getNextEmployeeId);
// Feature 31 (25 Nov 2026): Head roles from HR wait for the Company Admin (checked in the controller).
router.get('/users/head-approvals', verifyToken, listHeadApprovals);
router.post('/users/:id/head-approval', verifyToken, decideHeadApproval);
router.get('/users/:id', verifyToken, getUserById);
// manpowerUpload parses multipart/form-data (req.body + the picture and documents). Feature 71: documents for everyone.
router.post('/users', verifyToken, authorizeRoles(...ADMIN_TIER_ROLES), employeeManagementAdd, manpowerUpload, createUser);
// Manpower (2026-11-06): same checks as Add Employee, and the Aadhaar comes with it.
router.post('/users/manpower', verifyToken, authorizeRoles(...ADMIN_TIER_ROLES), employeeManagementAdd, manpowerUpload, createManpower);
// Feature 71 (17 Dec 2026): bank / PAN / Aadhaar (the person, HR, the Company Admin) and each person's weekly off (HR).
router.get('/users/:id/private', verifyToken, getPrivate);
router.put('/users/:id/private', verifyToken, authorizeRoles(...ADMIN_TIER_ROLES), employeeManagementEdit, putPrivate);
router.put('/users/:id/weekly-off', verifyToken, authorizeRoles(...ADMIN_TIER_ROLES), employeeManagementEdit, putWeeklyOff);
router.post('/users/:id/give-login', verifyToken, authorizeRoles(...ADMIN_TIER_ROLES), employeeManagementEdit, giveLogin);
router.put('/users/:id', verifyToken, gateEmployeeEdit, profileUpload.single('profilePicture'), updateUser);
router.patch('/users/:id', verifyToken, gateEmployeeEdit, profileUpload.single('profilePicture'), updateUser);
router.patch('/users/:id/profile-picture', verifyToken, profileUpload.single('profilePicture'), updateUser);
router.delete('/users/:id', verifyToken, authorizeRoles(...ADMIN_TIER_ROLES), employeeManagementDelete, deleteUser);
router.post('/users/:id/reset-password', verifyToken, authorizeRoles(...ADMIN_TIER_ROLES), employeeManagementEdit, resetUserPassword);
router.put('/users/:id/password', verifyToken, authorizeRoles(...ADMIN_TIER_ROLES), employeeManagementEdit, updateUserPassword);


// Feature 38 (1 Dec 2026): the login screen's logo, BEFORE login: only the platform name, logo and its shape.
router.get('/branding', getPublicBranding);

// Settings Routes (Super Admin Only)
router.get('/settings', verifyToken, getSettings);
// Security check 25 Nov 2026: the open /settings/debug address (no login) was removed.
router.put('/settings/company', verifyToken, updateCompanySettings);
router.put('/settings/system', verifyToken, updateSystemSettings);
router.put('/settings/notifications', verifyToken, updateNotificationSettings);
router.post('/settings/company/logo', verifyToken, upload.single('logo'), uploadCompanyLogo);

// Brand routes
router.get('/brands', verifyToken, getBrands);
router.post('/brands', verifyToken, createBrand);
router.put('/brands/:id', verifyToken, updateBrand);
router.delete('/brands/:id', verifyToken, deleteBrand);

// Product routes
router.get('/products', verifyToken, getProducts);
router.get('/products/:id', verifyToken, getProductById);
router.post('/products', verifyToken, createProduct);
router.put('/products/:id', verifyToken, updateProduct);
router.delete('/products/:id', verifyToken, deleteProduct);
router.get('/brands/:brandId/products', verifyToken, getProductsByBrand);

export default router;