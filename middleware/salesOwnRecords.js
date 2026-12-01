// Sales records by id (security row 6, 30 Nov 2026). docs/security-checks/2026-11-30-sales.md
//
// S3 / S4 / S5: leads, customers, orders and sales are found by id ONLY within the caller's company (the Super
// Admin: any). Before, the handlers looked a record up by id alone, so anyone with the right switch could open,
// change or delete another company's lead, customer or order.
//
// S9: a Sales Employee opens and changes only their OWN leads, customers and orders by id, the same records their
// lists show them (leads: getLeads; customers: getSalespersonCustomers; orders: getSalesOrders). The Sales Head,
// Crunchers, admins and the other departments (Accounts, Store, Service …) see the whole company's.
//
// Another company's or a colleague's record answers "not found", so its existence isn't confirmed.
import mongoose from 'mongoose';
import Lead from '../models/Lead.js';
import Customer from '../models/Customer.js';
import Order from '../models/Order.js';
import Sale from '../models/Sale.js';
import User from '../models/User.js';

const OWN_ROLES = ['Sales', 'Sales Employee'];
const PLATFORM = ['Super Admin', 'Superadmin'];
/** The roles whose lists show only their own records. */
export const ownRecordsOnly = (user) => OWN_ROLES.includes(user?.role);
const same = (a, b) => !!a && String(a) === String(b);
const otherCompany = (doc, user) => !PLATFORM.includes(user?.role) && !!user?.companyId && String(doc.companyId || '') !== String(user.companyId);

/** A Cruncher (Sales Employee with that designation) sees every lead, as on the leads list. */
export async function isCruncher(user) {
  const u = await User.findById(user._id).select('designation designationId').populate('designationId', 'name').lean();
  return u?.designationId?.name === 'Cruncher' || u?.designation === 'Cruncher' || u?.designation?.name === 'Cruncher';
}

const guard = (load, isMine, what) => async (req, res, next, id) => {
  try {
    if (!req.user || !mongoose.isValidObjectId(id)) return next();
    const doc = await load(id);
    if (!doc) return next(); // a missing record: the handler answers as before
    const refuse = otherCompany(doc, req.user) || (isMine && ownRecordsOnly(req.user) && !(await isMine(doc, req.user)));
    if (refuse) return res.status(404).json({ success: false, message: `${what} not found` });
    return next();
  } catch (err) { return next(err); }
};

/** router.param callbacks (req, res, next, value); the router's login check must run before them. */
export const ownLeadParam = guard(
  (id) => Lead.findById(id).select('companyId assignedTo observer').lean(),
  async (l, u) => same(l.assignedTo, u._id) || same(l.observer, u._id) || isCruncher(u),
  'Lead',
);
export const ownOrderParam = guard(
  (id) => Order.findById(id).select('companyId salesPerson').lean(),
  async (o, u) => same(o.salesPerson, u._id),
  'Order',
);
export const ownCustomerParam = guard(
  (id) => Customer.findById(id).select('companyId salesContact').lean(),
  async (c, u) => same(c.salesContact, u._id),
  'Customer',
);
/** A sale (NOC, gate pass, store info, approval, invoice): own company only. */
export const companySaleParam = guard((id) => Sale.findById(id).select('companyId').lean(), null, 'Sale');
/** The same as route middleware, for routers whose login check is per route (customers). */
export const ownCustomer = (req, res, next) => ownCustomerParam(req, res, next, req.params.id);
/** A Sales Employee lists only their own customers by salesperson. */
export const selfSalesperson = (req, res, next) => (ownRecordsOnly(req.user) && !same(req.params.salespersonId, req.user._id)
  ? res.status(404).json({ success: false, message: 'Salesperson not found' })
  : next());
