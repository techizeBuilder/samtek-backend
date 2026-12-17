import Customer from '../models/Customer.js';
import User from '../models/User.js';
import Sale from '../models/Sale.js';
import Order from '../models/Order.js';
import OrderForm from '../models/OrderForm.js';
import * as XLSX from 'xlsx';
import { body, validationResult, query } from 'express-validator';
import notificationService from '../services/notificationService.js';
import mongoose from 'mongoose';
import { computeOrderFinancials } from '../utils/orderFinancials.js';


// Validation rules for customer creation
// Security S4 (30 Nov 2026): reads that covered every company are limited to the caller's (the Super Admin: all).
const PLATFORM_ROLES = ['Super Admin', 'Superadmin'];
const scopeOf = (req) => (PLATFORM_ROLES.includes(req.user?.role) || !req.user?.companyId ? {} : { companyId: new mongoose.Types.ObjectId(String(req.user.companyId)) });

export const validateCustomer = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters'),

  body('category')
    .notEmpty()
    .withMessage('Category is required')
    .isIn(['Distributor', 'Retailer', 'Wholesaler', 'End User'])
    .withMessage('Category must be one of: Distributor, Retailer, Wholesaler, End User'),

  body('active')
    .optional()
    .isIn(['Yes', 'No'])
    .withMessage('Active must be either Yes or No'),

  body('gstin')
    .optional()
    .custom((value) => {
      if (value && value.length !== 15) {
        throw new Error('GSTIN must be exactly 15 characters');
      }
      return true;
    }),

  body('mobile')
    .notEmpty()
    .withMessage('Mobile number is required')
    .matches(/^[0-9]{10}$/)
    .withMessage('Mobile number must be exactly 10 digits'),

  body('email')
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Please enter a valid email address')
    .normalizeEmail(),

  body('pin')
    .optional()
    .matches(/^\d{6}$/)
    .withMessage('PIN code must be exactly 6 digits'),

  body('notes')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Notes cannot exceed 500 characters'),

  body('entityType')
    .optional()
    .isIn(['Individual', 'HUF', 'Company', 'Firm', 'Others'])
    .withMessage('Invalid Entity Type'),

  body('tdsSection')
    .optional()
    .isIn(['194C', '194J', '194Q', '206C_1H', 'None'])
    .withMessage('Invalid TDS Section')
];

// Validation rules for queries
export const validateCustomerQuery = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),

  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),

  query('status')
    .optional()
    .isIn(['Active', 'Inactive'])
    .withMessage('Status filter must be Active or Inactive'),

  query('customerType')
    .optional()
    .isIn(['Distributor', 'Retailer', 'Wholesaler', 'End User'])
    .withMessage('Customer type filter is invalid'),

  query('sortBy')
    .optional()
    .isIn(['createdAt', 'name', 'category', 'active'])
    .withMessage('Sort field must be one of: createdAt, name, category, active'),

  query('sortOrder')
    .optional()
    .isIn(['asc', 'desc'])
    .withMessage('Sort order must be asc or desc')
];

// Helper function to handle validation errors
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array().map(error => ({
        field: error.path,
        message: error.msg,
        value: error.value
      }))
    });
  }
  next();
};

export const getCustomers = [
  ...validateCustomerQuery,
  handleValidationErrors,
  async (req, res) => {
    try {
      const {
        page = 1,
        limit = 50,
        status,
        customerType,
        name,
        sortBy = 'createdAt',
        sortOrder = 'desc'
      } = req.query;

      // Build filter object
      const filter = {};

      console.log('🔍 getCustomers called by user:', req.user?.username, 'Role:', req.user?.role);

      // STRICT company filtering based on user role
      if (req.user.role === 'Superadmin' || req.user.role === 'Super Admin') {
        // Super Admin can see all customers
        console.log('🔐 Super Admin access - no company filtering');
      } else {
        // ALL other roles MUST have company filtering
        if (!req.user.companyId) {
          console.error('❌ User has no company assignment:', req.user.username);
          return res.status(400).json({
            success: false,
            message: 'User is not assigned to any company/location. Please contact system administrator.'
          });
        }
        filter.companyId = new mongoose.Types.ObjectId(req.user.companyId);
        // Security S9 (30 Nov 2026): a Sales Employee lists only the customers they are the sales contact of (as My Customers).
        if (['Sales', 'Sales Employee'].includes(req.user.role)) filter.salesContact = new mongoose.Types.ObjectId(req.user._id);
        console.log('✅ Company filtering applied for role', req.user.role, ':', req.user.companyId);
      }

      if (status) {
        // Handle status filter - backend stores 'Yes'/'No' but query might send 'Active'/'Inactive'
        if (status === 'Active') filter.active = 'Yes';
        else if (status === 'Inactive') filter.active = 'No';
        else filter.active = status; // Handle direct 'Yes'/'No' values
      }
      if (customerType) filter.category = customerType;
      if (name) {
        filter.$or = [
          { name: { $regex: name, $options: 'i' } },
          { contactPerson: { $regex: name, $options: 'i' } },
          { mobile: { $regex: name, $options: 'i' } },
          { email: { $regex: name, $options: 'i' } },
          { city: { $regex: name, $options: 'i' } },
          { state: { $regex: name, $options: 'i' } }
        ];
      }

      // Build sort object
      const sort = {};
      sort[sortBy] = sortOrder === 'desc' ? -1 : 1;

      // Calculate pagination
      const skip = (parseInt(page) - 1) * parseInt(limit);

      // Execute queries
      const [customers, total] = await Promise.all([
        Customer.find(filter)
          .populate('salesContact', 'username email')
          .populate('companyId', 'name')
          .sort(sort)
          .skip(skip)
          .limit(parseInt(limit))
          .lean(),
        Customer.countDocuments(filter)
      ]);

      // Outstanding only means anything once a Sales Order Form has actually
      // been submitted for this customer — stamp a computed (not stored)
      // hasOrderForm flag so the UI can show '-' instead of '0' until then.
      const custIds = customers.map(c => c._id);
      if (custIds.length) {
        const orders = await Order.find({ customer: { $in: custIds } }).select('_id customer').lean();
        const orderIds = orders.map(o => o._id);
        const forms = orderIds.length
          ? await OrderForm.find({ orderId: { $in: orderIds }, status: 'Submitted' }).select('orderId').lean()
          : [];
        const submittedOrderIds = new Set(forms.map(f => f.orderId.toString()));
        const customersWithForm = new Set(
          orders.filter(o => submittedOrderIds.has(o._id.toString())).map(o => o.customer.toString())
        );
        customers.forEach(c => { c.hasOrderForm = customersWithForm.has(c._id.toString()); });
      }

      res.json({
        success: true,
        customers,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / parseInt(limit))
        }
      });
    } catch (error) {
      console.error('Error fetching customers:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching customers',
        error: error.message
      });
    }
  }
];

export const getCustomerById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid customer ID format'
      });
    }

    const customer = await Customer.findById(id)
      .populate('salesContact', 'username email')
      .populate('companyId', 'name');
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      });
    }

    res.json({
      success: true,
      customer
    });
  } catch (error) {
    console.error('Error fetching customer:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching customer',
      error: error.message
    });
  }
};

export const createCustomer = [
  ...validateCustomer,
  handleValidationErrors,
  async (req, res) => {
    try {
      // Check for duplicate mobile number
      const existingCustomer = await Customer.findOne({ mobile: req.body.mobile });
      if (existingCustomer) {
        return res.status(400).json({
          success: false,
          message: 'Customer with this mobile number already exists',
          errors: [{ field: 'mobile', message: 'Mobile number must be unique' }]
        });
      }

      // Check for duplicate email if provided
      if (req.body.email) {
        const existingEmail = await Customer.findOne({ email: req.body.email });
        if (existingEmail) {
          return res.status(400).json({
            success: false,
            message: 'Customer with this email already exists',
            errors: [{ field: 'email', message: 'Email must be unique' }]
          });
        }
      }

      // Prepare customer data with auto-assigned fields
      const customerData = {
        ...req.body,
        // Auto-assign company from logged-in user
        companyId: req.user.companyId,
        // Auto-assign sales contact for Sales users
        // S9 (30 Nov 2026): a Sales Employee's new customer is theirs (it was only for the old 'Sales' role, so their own
        // new customers had no owner and never showed in My Customers).
        salesContact: ['Sales', 'Sales Employee'].includes(req.user.role) ? req.user._id || req.user.id : req.body.salesContact || null
      };

      const customer = new Customer(customerData);
      await customer.save();

      // Trigger notification for new customer - Sales to Unit Manager + Unit Head
      try {
        await notificationService.triggerSalesNotification({
          action: 'customer_added',
          customerData: {
            _id: customer._id,
            name: customer.name
          },
          targetUnit: req.user.unit || null,
          targetCompanyId: req.user.companyId || null,
          userId: req.user._id || req.user.id
        });
      } catch (notificationError) {
        console.error('Failed to send customer notification:', notificationError);
      }

      res.status(201).json({
        success: true,
        message: 'Customer created successfully',
        customer
      });
    } catch (error) {
      console.error('Error creating customer:', error);

      if (error.name === 'ValidationError') {
        const errors = Object.values(error.errors).map(err => ({
          field: err.path,
          message: err.message
        }));
        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors
        });
      }

      res.status(500).json({
        success: false,
        message: 'Error creating customer',
        error: error.message
      });
    }
  }
];

export const updateCustomer = [
  ...validateCustomer,
  handleValidationErrors,
  async (req, res) => {
    try {
      const { id } = req.params;

      if (!id.match(/^[0-9a-fA-F]{24}$/)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid customer ID format'
        });
      }

      // Check for duplicate mobile number (excluding current customer)
      if (req.body.mobile) {
        const existingCustomer = await Customer.findOne({
          mobile: req.body.mobile,
          _id: { $ne: id }
        });
        if (existingCustomer) {
          return res.status(400).json({
            success: false,
            message: 'Customer with this mobile number already exists',
            errors: [{ field: 'mobile', message: 'Mobile number must be unique' }]
          });
        }
      }

      // Check for duplicate email if provided (excluding current customer)
      if (req.body.email) {
        const existingEmail = await Customer.findOne({
          email: req.body.email,
          _id: { $ne: id }
        });
        if (existingEmail) {
          return res.status(400).json({
            success: false,
            message: 'Customer with this email already exists',
            errors: [{ field: 'email', message: 'Email must be unique' }]
          });
        }
      }

      // Prepare update data with proper salesContact handling
      const updateData = { ...req.body };

      // Handle salesContact field - convert username to ObjectId if needed
      if (req.body.salesContact !== undefined) {
        if (req.body.salesContact === '' || req.body.salesContact === null) {
          // Handle empty/null values - remove the field
          delete updateData.salesContact;
        } else if (typeof req.body.salesContact === 'string') {
          // Check if it's already a valid ObjectId string
          if (req.body.salesContact.match(/^[0-9a-fA-F]{24}$/)) {
            // It's already an ObjectId string, keep it
            updateData.salesContact = req.body.salesContact;
          } else {
            // It's a username, try to find the user
            const salesUser = await User.findOne({ username: req.body.salesContact });
            if (salesUser) {
              updateData.salesContact = salesUser._id;
            } else {
              // Username not found, remove the field
              delete updateData.salesContact;
            }
          }
        }
      }

      const customer = await Customer.findByIdAndUpdate(
        id,
        updateData,
        { new: true, runValidators: true }
      );

      if (!customer) {
        return res.status(404).json({
          success: false,
          message: 'Customer not found'
        });
      }

      res.json({
        success: true,
        message: 'Customer updated successfully',
        customer
      });
    } catch (error) {
      console.error('Error updating customer:', error);

      if (error.name === 'ValidationError') {
        const errors = Object.values(error.errors).map(err => ({
          field: err.path,
          message: err.message
        }));
        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors
        });
      }

      res.status(500).json({
        success: false,
        message: 'Error updating customer',
        error: error.message
      });
    }
  }
];

export const deleteCustomer = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid customer ID format'
      });
    }

    const customer = await Customer.findByIdAndDelete(id);
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      });
    }

    res.json({
      success: true,
      message: 'Customer deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting customer:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting customer',
      error: error.message
    });
  }
};

export const getCustomerStats = async (req, res) => {
  try {
    const [
      totalCustomers,
      activeCustomers,
      distributorCustomers,
      retailerCustomers,
      wholesalerCustomers,
      endUserCustomers
    ] = await Promise.all([
      // Security S4 (30 Nov 2026): this company's customers only (it counted every company's).
      Customer.countDocuments({ ...scopeOf(req) }),
      Customer.countDocuments({ ...scopeOf(req), active: 'Yes' }),
      Customer.countDocuments({ ...scopeOf(req), category: 'Distributor' }),
      Customer.countDocuments({ ...scopeOf(req), category: 'Retailer' }),
      Customer.countDocuments({ ...scopeOf(req), category: 'Wholesaler' }),
      Customer.countDocuments({ ...scopeOf(req), category: 'End User' })
    ]);

    res.json({
      success: true,
      stats: {
        total: totalCustomers,
        active: activeCustomers,
        inactive: totalCustomers - activeCustomers,
        byType: {
          distributor: distributorCustomers,
          retailer: retailerCustomers,
          wholesaler: wholesalerCustomers,
          endUser: endUserCustomers
        }
      }
    });
  } catch (error) {
    console.error('Error fetching customer stats:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching customer statistics',
      error: error.message
    });
  }
};

// Export customers to Excel
export const exportCustomersToExcel = async (req, res) => {
  try {
    const customers = await Customer.find({ ...scopeOf(req) }).sort({ createdAt: -1 }); // S4: this company's (it exported every company's)

    const excelData = customers.map(customer => ({
      'Customer Code': customer.customerCode || '',
      'Customer Name': customer.customerName || '',
      'Customer Type': customer.customerType || '',
      'Status': customer.status || '',
      'GSTIN': customer.gstin || '',
      'Contact Name': customer.contactName || '',
      'Mobile': customer.mobile || '',
      'Email': customer.email || '',
      'Address Line 1': customer.addressLine1 || '',
      'City': customer.city || '',
      'State': customer.state || '',
      'Country': customer.country || '',
      'PIN': customer.pin || '',
      'Notes': customer.notes || '',
      'Credit Limit': customer.creditLimit || 0,
      'Outstanding Amount': customer.outstandingAmount || 0,
      'Created Date': customer.createdAt ? customer.createdAt.toISOString().split('T')[0] : ''
    }));

    if (excelData.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No customers found to export'
      });
    }

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(excelData);

    // Auto-size columns
    const colWidths = [];
    Object.keys(excelData[0] || {}).forEach(key => {
      const maxLength = Math.max(
        key.length,
        ...excelData.map(row => String(row[key] || '').length)
      );
      colWidths.push({ width: Math.min(maxLength + 2, 50) });
    });
    worksheet['!cols'] = colWidths;

    XLSX.utils.book_append_sheet(workbook, worksheet, 'Customers');

    const excelBuffer = XLSX.write(workbook, {
      type: 'buffer',
      bookType: 'xlsx'
    });

    const filename = `customers_export_${Date.now()}.xlsx`;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(excelBuffer);

    console.log(`Customers Excel file exported: ${filename} (${excelData.length} records)`);
  } catch (error) {
    console.error('Error exporting customers to Excel:', error);
    res.status(500).json({
      success: false,
      message: 'Error exporting customers to Excel',
      error: error.message
    });
  }
};

// The customer Excel import was removed 30 Nov 2026 (security): no screen used it, and it matched customers by
// mobile across every company and overwrote them. docs/security-checks/2026-11-30-sales.md

export const getSalespeople = async (req, res) => {
  try {
    console.log('👥 Getting salespeople list for dropdown');

    const salespeople = await User.find({
      role: { $in: ['Sales', 'Sales Person', 'Salesman', 'Agent'] },
      ...(PLATFORM_ROLES.includes(req.user?.role) ? {} : { companyId: req.user?.companyId }) // S4: this company's people only
    }).select('_id fullName username email').sort({ fullName: 1 });

    console.log(`📋 Found ${salespeople.length} salespeople`);

    res.status(200).json({
      success: true,
      data: salespeople,
      count: salespeople.length
    });

  } catch (error) {
    console.error('❌ Error fetching salespeople:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching salespeople',
      error: error.message
    });
  }
};

// Get customer list for dropdown
export const getCustomerDropdownList = async (req, res) => {
  try {
    console.log('📋 Getting customer dropdown list');

    // Build filter object
    const filter = { active: 'Yes' };

    // STRICT company filtering based on user role
    if (req.user.role === 'Superadmin' || req.user.role === 'Super Admin') {
      console.log('🔐 Super Admin access - no company filtering');
    } else {
      if (!req.user.companyId) {
        console.error('❌ User has no company assignment:', req.user.username);
        return res.status(400).json({
          success: false,
          message: 'User is not assigned to any company/location. Please contact system administrator.'
        });
      }
      filter.companyId = new mongoose.Types.ObjectId(req.user.companyId);
      console.log('✅ Company filtering applied for role', req.user.role, ':', req.user.companyId);
    }

    const customers = await Customer.find(filter)
      .select('_id name customerCode category entityType tdsSection outstandingAmount')
      .sort({ name: 1 });

    console.log(`👥 Found ${customers.length} active customers`);

    res.status(200).json({
      success: true,
      data: customers,
      count: customers.length
    });

  } catch (error) {
    console.error('❌ Error fetching customer dropdown list:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching customer dropdown list',
      error: error.message
    });
  }
};

// Get customers assigned to specific salesperson
export const getCustomersBySalesperson = async (req, res) => {
  try {
    const { salespersonId } = req.params;
    console.log(`🎯 Getting customers for salesperson: ${salespersonId}`);

    if (!salespersonId) {
      return res.status(400).json({
        success: false,
        message: 'Salesperson ID is required'
      });
    }

    const customers = await Customer.find({ ...scopeOf(req), // S4: within the company
      salesContact: salespersonId,
      active: 'Yes'
    }).select('_id name customerCode category').sort({ name: 1 });

    console.log(`👥 Found ${customers.length} customers for salesperson ${salespersonId}`);

    res.status(200).json({
      success: true,
      data: customers,
      count: customers.length,
      salespersonId
    });

  } catch (error) {
    console.error('❌ Error fetching customers by salesperson:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching customers by salesperson',
      error: error.message
    });
  }
};

// ─── Order-wise financials for one customer ─────────────────────────────────
// GET /api/customers/:id/order-financials
// A customer can have multiple orders — this breaks Total / Advance / Paid /
// Due down PER ORDER so Accounts can see which order the money belongs to.
// Fetched on-demand (modal / payment form), so list APIs stay light.
export const getCustomerOrderFinancials = async (req, res) => {
  try {
    const { id: customerId } = req.params;
    const companyId = req.user.companyId;

    const customer = await Customer.findOne({ _id: customerId, companyId })
      .select('name customerCode outstandingAmount advancePayment')
      .lean();
    if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });

    const orders = await Order.find({ customer: customerId, companyId })
      .select('orderCode createdAt leadId totalAmount products status')
      .populate('products.product', 'name machineDetails.variant')
      .sort({ createdAt: -1 })
      .lean();

    // Order Form is the source of truth here (same as the customer's
    // outstanding): Total = form items' Bill Amount, Advance = form's
    // Payment section. Orders without a Submitted form are not listed.
    const forms = await OrderForm.find({
      orderId: { $in: orders.map(o => o._id) },
      status: 'Submitted'
    }).select('orderId items totals receivedAmount paymentType').lean();
    const formByOrder = new Map(forms.map(f => [f.orderId.toString(), f]));

    const CustomerPayment = (await import('../models/CustomerPayment.js')).default;
    const LeadPayment = (await import('../models/LeadPayment.js')).default;

    const orderRows = [];
    let ordersWithoutForm = 0;
    for (const order of orders) {
      const form = formByOrder.get(order._id.toString());
      if (!form) { ordersWithoutForm++; continue; }

      const formItems = (form.items || []).filter(it => !it.hiddenCharge);

      // Sale/invoice for this order — real Pakka bill preferred, then real
      // Kachha, then anything (never a Store-created placeholder ahead of a
      // real invoice) — same preference chain as getPackedOrders/getDueBillData/getNOCRequests.
      const sales = await Sale.find({ order: order._id, companyId })
        .select('totalAmount paidAmount balanceAmount advancedPaymentAmount invoiceType paymentStatus isPlaceholder items')
        .lean();
      const sale = sales.find(s => !s.isPlaceholder && s.invoiceType === 'Pakka')
        || sales.find(s => !s.isPlaceholder)
        || null;

      let leadPayments = [];
      if (order.leadId) {
        leadPayments = await LeadPayment.find({ leadId: order.leadId, status: 'Verified', companyId })
          .select('amount').lean();
      }

      // Receipts recorded against this order (order-wise payments)
      const orderPayments = await CustomerPayment.find({ customer: customerId, order: order._id, companyId })
        .select('amount paymentDate paymentMode referenceNo').lean();

      const { total, advance, paid: paidReceipts, due, paymentStatus, additionalCharges } =
        computeOrderFinancials({ form, sale, orderPayments, leadPayments });

      orderRows.push({
        orderId: order._id,
        orderCode: order.orderCode,
        orderDate: order.createdAt,
        productName: formItems.map(it => it.itemName).filter(Boolean).join(', ')
          || order.products?.map(p => p.product?.name).filter(Boolean).join(', ') || '',
        items: formItems.map(it => ({
          itemName: it.itemName || '',
          specification: it.specification || '',
          qty: it.qty || 0,
          // Item price shown to Accounts = Bill Amount + its GST share
          billAmount: (it.billAmount || 0) + (it.gstAmount || 0)
        })),
        total,
        advance,
        paid: paidReceipts,
        due,
        paymentStatus,
        additionalCharges,
        payments: orderPayments
      });
    }

    // Receipts not linked to any order (general / FIFO)
    const unallocatedPayments = await CustomerPayment.find({ customer: customerId, order: null, companyId })
      .select('amount paymentDate paymentMode referenceNo').lean();

    res.json({
      success: true,
      data: {
        customer: {
          _id: customer._id,
          name: customer.name,
          customerCode: customer.customerCode,
          outstandingAmount: customer.outstandingAmount || 0,
          advancePayment: customer.advancePayment || 0
        },
        orders: orderRows,
        ordersWithoutForm,
        unallocated: {
          count: unallocatedPayments.length,
          total: unallocatedPayments.reduce((s, p) => s + (p.amount || 0), 0),
          payments: unallocatedPayments
        }
      }
    });
  } catch (error) {
    console.error('❌ Error fetching customer order financials:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};