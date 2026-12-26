import './config/uploadNames.js'; // F24: uploaded file names as UTF-8 (before any route file)
import { createServer } from "http";
// Import environment configuration
import { config } from "./config/environment.js";
// Removed cookieParser - using JWT Bearer tokens only
// Main entry point - Trigger restart - Force picked up HR-Admin role - PurchaseInvoice async pre-save fix
import express from 'express';
import cors from 'cors';
import path from "path";
// Utility for logging
function log(message, type = "log") {
    const timestamp = new Date().toLocaleTimeString();
    if (type === "error") {
        console.error(`[${timestamp}] ERROR: ${message}`);
    }
    else {
        console.log(`[${timestamp}] ${message}`);
    }
}
// Import ES modules
import connectDB from "./config/database.js";
import ProfileUpdateRouter from "./routes/profileUpdate.routes.js";
import { dropUploadsOnRefusal } from "./utils/safeUpload.js";
import { keepFacebookText } from "./services/integrations/facebookBody.js";
import { pauseMiddleware, pauseCronJobs } from "./services/platformBackup/pause.js";
import { runStartupUpdates } from "./services/startupUpdates.js";
const app = express();
// Basic middleware - JSON parsing will be handled by API router
app.use((req, res, next) => {
    const start = Date.now();
    const path = req.path;
    let capturedJsonResponse = undefined;
    const originalResJson = res.json;
    res.json = function (bodyJson, ...args) {
        capturedJsonResponse = bodyJson;
        return originalResJson.apply(res, [bodyJson, ...args]);
    };
    res.on("finish", () => {
        const duration = Date.now() - start;
        if (path.startsWith("/api")) {
            let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
            if (capturedJsonResponse) {
                logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
            }
            if (logLine.length > 80) {
                logLine = logLine.slice(0, 79) + "…";
            }
            log(logLine);
        }
    });
    next();
});
// Add body parsing and static file serving
// keepFacebookText (26 Dec 2026): Facebook's notifications are read with their long numbers exact.
app.use(express.json({ limit: '50mb', verify: keepFacebookText }));
// Security E7 (28 Nov 2026): a refused request (4xx) leaves no uploaded file on disk.
app.use(dropUploadsOnRefusal);
// Feature 40 (2 Dec 2026): while a Platform Backup restore runs, every /api request gets 503 (decision D).
app.use(pauseMiddleware);
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
// Closed upload folders, opened only from inside the app (their own routes check who may):
//   documents        — Aadhaar, PAN and the like: GET /api/documents/file/:docId
//   conduct-notes    — conduct notes' files (feature 13): through the HR pages' API
//   marketing-drafts — marketing files not approved yet (feature 60 slice 2): through the library
// Security, 14 Dec 2026: the blocks were on the plain address only, while the file server below decodes it, so
// "/uploads/conduct%2Dnotes/…" or "/uploads//documents/…" opened the file without a login. Now the folder is read from
// the address as the file server reads it.
const CLOSED_UPLOADS = ['documents', 'conduct-notes', 'marketing-drafts'];
app.use('/uploads', (req, res, next) => {
    let p = ''; try { p = decodeURIComponent(req.path); } catch { return res.status(400).end(); }
    const folder = (path.posix.normalize('/' + p.replace(/\\/g, '/')).split('/').filter(Boolean)[0] || '').toLowerCase().replace(/[. ]+$/, '');
    return CLOSED_UPLOADS.includes(folder) ? res.status(403).json({ message: 'Open this file from inside the app.' }) : next();
});
// Serve static files from uploads directory (for company logos and other uploads) with CORS enabled
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads'), {
    setHeaders: (res) => {
        // Security row 4 (28 Nov 2026): browsers must not guess a file's type, so a mislabelled upload is
        // never run as a page.
        res.set('X-Content-Type-Options', 'nosniff');
        res.set('Access-Control-Allow-Origin', '*');
        res.set('Access-Control-Allow-Methods', 'GET, OPTIONS');
        res.set('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
    }
}));
(async () => {
    try {
        // Connect to MongoDB
        await connectDB();
        // Feature 40 (2 Dec 2026): every timed job skips its run while a Platform Backup restore runs. Before any
        // cron.schedule below (and utils/serviceSlaMonitor.ts), which all share node-cron's one object.
        pauseCronJobs((await import('node-cron')).default);
        // The one-time start-up updates (grants, per-company copies, role trims, department lists), moved unchanged
        // into services/startupUpdates.js so a restore can run them again (feature 40, decision J).
        await runStartupUpdates();
        // Feature 40: Platform Backup: leftovers of a crashed restore, the history's index, the nightly backup on once.
        try {
            const mongoose = (await import('mongoose')).default;
            const { cleanupLeftovers, ensureLogIndex, backupDir } = await import('./services/platformBackup/backupService.js');
            await cleanupLeftovers(mongoose.connection.db, backupDir());
            await ensureLogIndex(mongoose.connection.db);
            const { nightlyBackupSetupOnce } = await import('./services/platformBackup/nightly.js');
            await nightlyBackupSetupOnce();
        }
        catch (backupError) {
            console.error('Platform Backup start-up failed:', backupError.message);
        }
        // Import all models to ensure they're registered with mongoose
        console.log('🔄 Registering models...');
        const User = (await import('./models/User.js')).default;
        const { Item } = await import('./models/Inventory.js');
        const ProductionGroup = (await import('./models/ProductionGroup.js')).default;
        const ProductionOrder = (await import('./models/ProductionOrder.js')).default;
        const ProductionTeam = (await import('./models/ProductionTeam.js')).default;
        const RDMachine = (await import('./models/RDMachine.js')).default;
        const RDPrototype = (await import('./models/RDPrototype.js')).default;
        const RDChangeRequest = (await import('./models/RDChangeRequest.js')).default;
        const RDToolProcess = (await import('./models/RDToolProcess.js')).default;
        const RDQualityParam = (await import('./models/RDQualityParam.js')).default;
        const RDDocument = (await import('./models/RDDocument.js')).default;
        const PackagingJob = (await import('./models/PackagingJob.js')).default;
        const DispatchOrder = (await import('./models/DispatchOrder.js')).default;
        const QCJob = (await import('./models/QCJob.js')).default;
        const MarketingAsset = (await import('./models/MarketingAsset.js')).default;
        const MarketingCategory = (await import('./models/MarketingCategory.js')).default;
        const MarketingShareLog = (await import('./models/MarketingShareLog.js')).default;
        const Order = (await import('./models/Order.js')).default;
        const Customer = (await import('./models/Customer.js')).default;
        const Sale = (await import('./models/Sale.js')).default;
        const Lead = (await import('./models/Lead.js')).default;
        const LeadPayment = (await import('./models/LeadPayment.js')).default;
        const Meeting = (await import('./models/Meeting.js')).default;
        const BankAccount = (await import('./models/BankAccount.js')).default;
        const LedgerEntry = (await import('./models/LedgerEntry.js')).default;
        const RFQ = (await import('./models/RFQ.js')).default;
        const VendorBid = (await import('./models/VendorBid.js')).default;
        console.log('✅ Models registered:', {
            User: !!User,
            Item: !!Item,
            ProductionGroup: !!ProductionGroup,
            Order: !!Order,
            Customer: !!Customer,
            Sale: !!Sale,
            Lead: !!Lead
        });
        // Create seed users after database connection
        // await createSeedUsers();
        // Seed inventory data
        // await seedInventoryData();
        // Seed company data
        // const { seedCompanyData } = await import('./seed/seedCompanies.js');
        // await seedCompanyData();
        // Create HTTP server first
        const server = createServer(app);
        // STEP 1: Add middleware
        app.use(cors({
            origin: config.CORS_ORIGINS,
            credentials: true
        }));
        // Security F4 (27 Nov 2026): GET /test-profile removed (a leftover test page served with no login).
        // Security (27 Nov 2026): the no-login fix-sales-permissions / fix-production-permissions routes are removed (they overwrote users' permissions).
        // STEP 2: Register API routes DIRECTLY
        try {
            // Security F1 (27 Nov 2026): GET /api/test-smtp removed (no login; sent mail to any address through the company SMTP).

            // Complaint and Service routes
            const complaintRoutes = (await import('./routes/complaintServiceRoutes.js')).default;
            app.use('/api/complaints', complaintRoutes);
            console.log('Complaint and Service routes registered at /api/complaints');
            // Order tracker (feature 12, 2026-11-14): Complaint team + Sales Head.
            const orderTrackingRoutes = (await import('./routes/orderTrackingRoutes.js')).default;
            app.use('/api/order-tracking', orderTrackingRoutes);
            // training management routes
            const trainingRoutes = (await import('./routes/trainingManagementRoutes.js')).default;
            app.use('/api/training', trainingRoutes);
            console.log('Training Management routes registered at /api/training');
            const authRoutes = (await import('./auth-routes.js')).default;
            app.use('/api', authRoutes);
            // Seed routes MUST be registered before profileRoutes (which has global auth middleware)
            // Security (27 Nov 2026): the no-login seed routes seed-rd-production, seed-qc-user (made a known-password login) and seed-packaging-dispatch are removed.
            const profileRoutes = (await import('./routes/profileRoutes.js')).default;
            app.use('/api', profileRoutes);
            const inventoryRoutes = (await import('./routes/inventoryRoutes.js')).default;
            app.use('/api', inventoryRoutes);
            const customerRoutes = (await import('./routes/customerRoutes.js')).default;
            app.use('/api', customerRoutes);
            const supplierRoutes = (await import('./routes/supplierRoutes.js')).default;
            app.use('/api', supplierRoutes);
            const companyRoutes = (await import('./routes/companyRoutes.js')).default;
            app.use('/api/companies', companyRoutes);
            const deliveryEstimateRoutes = (await import('./routes/deliveryEstimateRoutes.js')).default;
            app.use('/api/delivery-estimate', deliveryEstimateRoutes);
            console.log('Company routes registered at /api/companies');
            const { default: orderRoutes } = await import('./routes/orderRoutes.js');
            const salesRouter = (await import('./routes/salesRoutes.js')).default;
            const accountsRouter = (await import('./routes/accountsRoutes.js')).default;
            const expenseRouter = (await import('./routes/expenseRoutes.js')).default;
            const financeRouter = (await import('./routes/financeRoutes.js')).default;
            app.use('/api/orders', orderRoutes);
            const orderFormRoutes = (await import('./routes/orderFormRoutes.js')).default;
            app.use('/api/order-forms', orderFormRoutes);
            console.log('Order Form routes registered at /api/order-forms');
            const cashAccessRoutes = (await import('./routes/cashAccessRoutes.js')).default;
            app.use('/api/cash-access', cashAccessRoutes);
            console.log('Cash Access routes registered at /api/cash-access');
            app.use('/api/sales', salesRouter);
            app.use('/api/accounts', accountsRouter);
            app.use('/api/expenses', expenseRouter);
            app.use('/api/finance', financeRouter);
            const leadRouter = (await import('./routes/leadRoutes.js')).default;
            app.use('/api/leads', leadRouter);
            console.log('Lead routes registered at /api/leads');
            const emailRouter = (await import('./routes/emailRoutes.js')).default;
            app.use('/api/email', emailRouter);
            console.log('Email routes registered at /api/email');
            const whatsappRouter = (await import('./routes/whatsappRoutes.js')).default;
            app.use('/api/whatsapp', whatsappRouter);
            console.log('WhatsApp routes registered at /api/whatsapp');
            // Lead Payment routes
            const leadPaymentRouter = (await import('./routes/leadPaymentRoutes.js')).default;
            app.use('/api/lead-payments', leadPaymentRouter);
            console.log('Lead Payment routes registered at /api/lead-payments');
            // Payment Reminder routes
            const paymentReminderRouter = (await import('./routes/paymentReminder.routes.js')).default;
            app.use('/api/accounts/payment-reminders', paymentReminderRouter);
            console.log('Payment Reminder routes registered at /api/accounts/payment-reminders');
            console.log('Order routes registered at /api/orders');
            console.log('Sales routes registered at /api/sales');
            console.log('Accounts routes registered at /api/accounts');
            console.log('Expense routes registered at /api/expenses');
            console.log('Finance routes registered at /api/finance');
            const returnRoutes = (await import('./routes/returnRoutes.js')).default;
            app.use('/api/returns', returnRoutes);
            console.log('Return routes registered at /api/returns');
            const purchaseRequestRoutes = (await import('./routes/purchaseRequestRoutes.js')).default;
            app.use('/api/purchase-requests', purchaseRequestRoutes);
            console.log('Purchase Request routes registered at /api/purchase-requests');
            // Item-wise PR consolidation (2026-10) — ItemQuoteGroup CRUD +
            // group-based quoting, see itemQuoteGroupController.js.
            const itemQuoteGroupRoutes = (await import('./routes/itemQuoteGroupRoutes.js')).default;
            app.use('/api/item-quote-groups', itemQuoteGroupRoutes);
            console.log('Item Quote Group routes registered at /api/item-quote-groups');
            // Sub Child Part — Out-Source (Purchase) job-work orders.
            const subChildPartJobWorkOrderRoutes = (await import('./routes/subChildPartJobWorkOrderRoutes.js')).default;
            app.use('/api/purchase/sub-child-job-work', subChildPartJobWorkOrderRoutes);
            console.log('Sub Child Part Job Work routes registered at /api/purchase/sub-child-job-work');
            // Phase 2 — generalized outsource hand-off (Child Part/Machine/
            // hybrid Sub Child Part), separate from the job-work routes
            // above, which stay Sub-Child-Part-pure-outsource-only.
            const outsourceWorkRoutes = (await import('./routes/outsourceWorkRoutes.js')).default;
            app.use('/api/outsource-work', outsourceWorkRoutes);
            console.log('Outsource Work routes registered at /api/outsource-work');
            // outsource-v2 slice 6 — Dispatch trips to vendors (vehicles,
            // PO pickups, outsource sends; Store / Production handovers).
            const dispatchTripRoutes = (await import('./routes/dispatchTripRoutes.js')).default;
            app.use('/api/dispatch-trips', dispatchTripRoutes);
            console.log('Dispatch Trip routes registered at /api/dispatch-trips');
            // RFQ (Vendor Bidding) routes
            const rfqRoutes = (await import('./routes/rfqRoutes.js')).default;
            app.use('/api/rfq', rfqRoutes);
            // ALSO register public bid endpoints at top level to avoid any middleware conflict
            const { getBidByToken, submitBidByToken } = await import('./controllers/rfqController.js');
            app.get('/api/vendor-bid/:token', getBidByToken);
            app.post('/api/vendor-bid/:token', submitBidByToken);
            console.log('RFQ / Vendor Bidding routes registered at /api/rfq + /api/vendor-bid/:token');
            // One quotation email per vendor for several items (procurement-v2):
            // authenticated sender + the vendor's public page (no auth, by token)
            const quotationRequestRoutes = (await import('./routes/quotationRequestRoutes.js')).default;
            app.use('/api/quotation-requests', quotationRequestRoutes);
            const { getQuotationByToken, submitQuotationByToken } = await import('./controllers/quotationRequestController.js');
            app.get('/api/vendor-quotation/:token', getQuotationByToken);
            app.post('/api/vendor-quotation/:token', submitQuotationByToken);
            console.log('Quotation request routes registered at /api/quotation-requests + /api/vendor-quotation/:token');
            // Manual quotations with uploaded evidence (procurement-v2, 2026-10-09)
            const manualQuotationRoutes = (await import('./routes/manualQuotationRoutes.js')).default;
            app.use('/api/manual-quotations', manualQuotationRoutes);
            console.log('Manual quotation routes registered at /api/manual-quotations');
            // Purchase Exchange (QC-rejected purchased goods -> vendor replacement) routes
            const purchaseExchangeRoutes = (await import('./routes/purchaseExchangeRoutes.js')).default;
            app.use('/api/purchase-exchange', purchaseExchangeRoutes);
            console.log('Purchase Exchange routes registered at /api/purchase-exchange');
            const dashboardRoutes = (await import('./routes/dashboardRoutes.js')).default;
            app.use('/api/dashboard', dashboardRoutes);
            console.log('Dashboard routes registered at /api/dashboard');
            const notificationRoutes = (await import('./routes/notificationRoutes.js')).default;
            app.use('/api', notificationRoutes);
            console.log('Notification routes registered at /api');
            const unitManagerRoutes = (await import('./routes/unitManagerRoutes.js')).default;
            app.use('/api/unit-manager', unitManagerRoutes);
            console.log('Unit Manager routes registered at /api/unit-manager');
            // Sales diagnostic routes for troubleshooting
            const salesDiagnosticRoutes = (await import('./routes/salesDiagnosticRoutes.js')).default;
            app.use('/api/sales-diagnostic', salesDiagnosticRoutes);
            console.log('Sales Diagnostic routes registered at /api/sales-diagnostic');
            const unitHeadRoutes = (await import('./routes/unitHeadRoutes.js')).default;
            app.use('/api/unit-head', unitHeadRoutes);
            console.log('Unit Head routes registered at /api/unit-head');
            const superAdminRoutes = (await import('./routes/superAdminRoutes.js')).default;
            app.use('/api/super-admin', superAdminRoutes);
            console.log('Super Admin routes registered at /api/super-admin');
            const adminRoutes = (await import('./routes/adminRoutes.js')).default;
            app.use('/api/admin', adminRoutes);
            console.log('Admin routes registered at /api/admin');
            // Admin Settings routes (SMTP, Lead Settings, Quotation Settings)
            const adminSettingsRoutes = (await import('./routes/adminSettingsRoutes.js')).default;
            app.use('/api/admin-settings', adminSettingsRoutes);
            console.log('Admin Settings routes registered at /api/admin-settings');
            // Lead Setting change requests (Sales Head propose -> Company Admin approve)
            const leadSettingRequestRoutes = (await import('./routes/leadSettingRequestRoutes.js')).default;
            app.use('/api/lead-setting-requests', leadSettingRequestRoutes);
            console.log('Lead Setting Request routes registered at /api/lead-setting-requests');
            // Vendor approvals (Purchase requests -> Company Admin approves) — procurement-v2
            const vendorApprovalRoutes = (await import('./routes/vendorApprovalRoutes.js')).default;
            app.use('/api/vendor-approvals', vendorApprovalRoutes);
            console.log('Vendor Approval routes registered at /api/vendor-approvals');
            // Company-wide purchase settings (Company Admin rules + Purchase templates) — procurement-v2
            const purchaseSettingsRoutes = (await import('./routes/purchaseSettingsRoutes.js')).default;
            app.use('/api/purchase-settings', purchaseSettingsRoutes);
            console.log('Purchase Settings routes registered at /api/purchase-settings');
            // Company Admin approval of POs above the threshold — procurement-v2
            const poApprovalRoutes = (await import('./routes/poApprovalRoutes.js')).default;
            app.use('/api/po-approvals', poApprovalRoutes);
            console.log('PO Approval routes registered at /api/po-approvals');
            // Outsource order approvals (outsource-v2 slice 2, 2026-10-20).
            const outsourceApprovalRoutes = (await import('./routes/outsourceApprovalRoutes.js')).default;
            app.use('/api/outsource-approvals', outsourceApprovalRoutes);
            console.log('Outsource Approval routes registered at /api/outsource-approvals');
            // Purchase audit log (read only) — procurement-v2 gap 17
            const purchaseAuditRoutes = (await import('./routes/purchaseAuditRoutes.js')).default;
            app.use('/api/purchase-audit', purchaseAuditRoutes);
            console.log('Purchase Audit routes registered at /api/purchase-audit');

            // Price history: avg / last / lowest over a period (2026-10-12)
            const priceHistoryRoutes = (await import('./routes/priceHistoryRoutes.js')).default;
            app.use('/api/price-history', priceHistoryRoutes);
            console.log('Price history routes registered at /api/price-history');

            // Serial numbers / lots of what Store received (2026-10-13)
            const serialNumberRoutes = (await import('./routes/serialNumberRoutes.js')).default;
            app.use('/api/serial-numbers', serialNumberRoutes);
            console.log('Serial number routes registered at /api/serial-numbers');

            // Store → Label carriers: stickers on stock parts holding tracked serials (serial number work, 2026-10-31)
            const partLabelRoutes = (await import('./routes/partLabelRoutes.js')).default;
            app.use('/api/part-labels', partLabelRoutes);
            console.log('Part label routes registered at /api/part-labels');

            // Vendor warranty claims, Complaints → Support (2026-10-13)
            const vendorWarrantyClaimRoutes = (await import('./routes/vendorWarrantyClaimRoutes.js')).default;
            app.use('/api/vendor-warranty-claims', vendorWarrantyClaimRoutes);
            console.log('Vendor warranty claim routes registered at /api/vendor-warranty-claims');

            // Purchaser score (2026-10-13, blueprint §13)
            const purchaserScoreRoutes = (await import('./routes/purchaserScoreRoutes.js')).default;
            app.use('/api/purchaser-scores', purchaserScoreRoutes);
            console.log('Purchaser score routes registered at /api/purchaser-scores');

            // Purchase Dashboard (2026-10-13, blueprint §21)
            const purchaseDashboardRoutes = (await import('./routes/purchaseDashboardRoutes.js')).default;
            app.use('/api/purchase-dashboard', purchaseDashboardRoutes);
            console.log('Purchase dashboard routes registered at /api/purchase-dashboard');
            // Sales -> R&D new-product requests (raised from a lead's Quotation page)
            const salesItemRequestRoutes = (await import('./routes/salesItemRequestRoutes.js')).default;
            app.use('/api/sales-item-requests', salesItemRequestRoutes);
            console.log('Sales Item Request routes registered at /api/sales-item-requests');
            // Pricing Value routes (per-item Profit%/Discount% for sellable items)
            const pricingValueRoutes = (await import('./routes/pricingValueRoutes.js')).default;
            app.use('/api/pricing-value', pricingValueRoutes);
            console.log('Pricing Value routes registered at /api/pricing-value');
            // Production routes (batch/shift - existing)
            const productionRoutes = (await import('./routes/productionRoutes.js')).default;
            app.use('/api/production', productionRoutes);
            console.log('Production routes registered at /api/production');
            // Production Manufacturing routes (machine mfg orders, teams, job cards)
            const productionMfgRoutes = (await import('./routes/productionMfgRoutes.js')).default;
            app.use('/api/production-mfg', productionMfgRoutes);
            console.log('Production Mfg routes registered at /api/production-mfg');
            // Feature 44 (5 Dec 2026): the Production Dashboard, rebuilt on today's Production
            app.use('/api/production-dashboard', (await import('./routes/productionDashboard.routes.js')).default);
            app.use('/api/sales-funnel', (await import('./routes/salesFunnel.routes.js')).default); // feature 47 slice 2
            app.use('/api/campaigns', (await import('./routes/campaign.routes.js')).default); // feature 47 slice 3
            app.use('/api/marketing/agencies', (await import('./routes/agencies.routes.js')).default); // feature 62
            app.use('/api/login-log', (await import('./routes/loginLog.routes.js')).default); // feature 64
            app.use('/api/lead-imports', (await import('./routes/leadImport.routes.js')).default); // feature 65
            app.use('/api/ads-reporting', (await import('./routes/adsReporting.routes.js')).default); // feature 66 (Google Ads reporting)
            // R&D routes
            const rdRoutes = (await import('./routes/rdRoutes.js')).default;
            app.use('/api/rd', rdRoutes);
            console.log('R&D routes registered at /api/rd');
            // Fabrication Master routes
            const fabricationMasterRoutes = (await import('./routes/fabricationMasterRoutes.js')).default;
            app.use('/api/fabrication-master', fabricationMasterRoutes);
            console.log('Fabrication Master routes registered at /api/fabrication-master');
            // Packaging & Dispatch routes
            const packagingDispatchRoutes = (await import('./routes/packagingDispatchRoutes.js')).default;
            app.use('/api/packaging-dispatch', packagingDispatchRoutes);
            console.log('Packaging & Dispatch routes registered at /api/packaging-dispatch');
            // Quality Control routes
            const qcRoutes = (await import('./routes/qcRoutes.js')).default;
            app.use('/api/qc', qcRoutes);
            console.log('Quality Control routes registered at /api/qc');
            // Marketing routes
            app.use('/api/marketing/library', (await import('./routes/marketingLibrary.routes.js')).default); // feature 60
            const marketingRoutes = (await import('./routes/marketingRoutes.js')).default;
            app.use('/api/marketing', marketingRoutes);
            console.log('Marketing routes registered at /api/marketing');
            // Packing routes
            const packingRoutes = (await import('./routes/packingRoutes.js')).default;
            app.use('/api/packing', packingRoutes);
            console.log('Packing routes registered at /api/packing');
            // HRMS Routes
            const attendanceRouter = (await import('./routes/attendance.routes.js')).default;
            const holidayRouter = (await import('./routes/holiday.routes.js')).default;
            const payrollRouter = (await import('./routes/payroll.routes.js')).default;
            const payslipRouter = (await import('./routes/payslip.routes.js')).default;
            const jobOpeningRouter = (await import('./routes/jobOpening.routes.js')).default;
            const candidateRouter = (await import('./routes/candidate.routes.js')).default;
            const salaryStructureRouter = (await import('./routes/salaryStrctureRoute.js')).default;
            const hrPolicyRouter = (await import('./routes/hrPolicy.routes.js')).default;
            const attendancePolicyRouter = (await import('./routes/attendancePolicy.routes.js')).default;
            const leaveRouter = (await import('./routes/leave.routes.js')).default;
            const leaveTypeRouter = (await import('./routes/leaveTypesRoutes.js')).default;
            const branchRouter = (await import('./routes/branch.routes.js')).default;
            const departmentRouter = (await import('./routes/department.routes.js')).default;
            const designationRouter = (await import('./routes/designation.routes.js')).default;
            const statutoryReportRouter = (await import('./routes/statutoryReport.routes.js')).default;
            const hrmsDashboardRouter = (await import('./routes/hrmsDashboard.routes.js')).default;
            const leaveBalanceAdjustmentRouter = (await import('./routes/leaveBalanceAdjustment.routes.js')).default;
            const performanceRouter = (await import('./routes/performance.routes.js')).default;
            app.use('/api/attendance', attendanceRouter);
            app.use('/api/attendance-device', (await import('./routes/attendanceDevice.routes.js')).default);
            app.use('/api/holidays', holidayRouter);
            app.use('/api/payroll', payrollRouter);
            app.use('/api/manpower-score', (await import('./routes/manpowerScore.routes.js')).default); // feature 10
            app.use('/api/scorecard-settings', (await import('./routes/scorecardSettings.routes.js')).default); // feature 13
            app.use('/api/standard-hours', (await import('./routes/standardHours.routes.js')).default); // feature 19 (standard hours)
            app.use('/api/bulk-import', (await import('./routes/bulkImport.routes.js')).default); // feature 20 (R&D bulk import)
            app.use('/api/step-media', (await import('./routes/stepMedia.routes.js')).default); // feature 23 (step photos / videos)
            app.use('/api/kra', (await import('./routes/kra.routes.js')).default); // feature 25 (KRAs)
            app.use('/api/kra-tasks', (await import('./routes/kraTasks.routes.js')).default); // feature 25 slice 2 (tasks on KRAs)
            app.use('/api/company-dashboard', (await import('./routes/companyDashboard.routes.js')).default); // feature 42 (the Company Admin's dashboard)
            app.use('/api/payslips', payslipRouter);
            app.use('/api/job-openings', jobOpeningRouter);
            app.use('/api/candidates', candidateRouter);
            app.use('/api/salary-structures', salaryStructureRouter);
            app.use('/api/hr-policies', hrPolicyRouter);
            app.use('/api/attendance-policy', attendancePolicyRouter);
            app.use('/api/leaves', leaveRouter);
            app.use('/api/leave-types', leaveTypeRouter);
            app.use('/api/branches', branchRouter);
            app.use('/api/departments', departmentRouter);
            app.use('/api/designations', designationRouter);
            app.use('/api/statutory-reports', statutoryReportRouter);
            app.use('/api/hrms-dashboard', hrmsDashboardRouter);
            app.use('/api/leave-balance-adjustments', leaveBalanceAdjustmentRouter);
            app.use('/api/performance', performanceRouter);
            const hrExpenseRouter = (await import('./routes/hrExpenseRoutes.js')).default;
            app.use('/api/hr-expenses', hrExpenseRouter);
            console.log('HR Expense routes registered at /api/hr-expenses');
            const travelRequestRouter = (await import('./routes/travelRequest.routes.js')).default;
            const attendanceRequestRouter = (await import('./routes/attendanceRequest.routes.js')).default;
            const expenseRequestRouter = (await import('./routes/expenseRequest.routes.js')).default;
            const overtimeRouter = (await import('./routes/overtime.routes.js')).default;
            const resignationRouter = (await import('./routes/resignation.routes.js')).default;
            const documentRouter = (await import('./routes/document.routes.js')).default;
            app.use('/api/travel-requests', travelRequestRouter);
            app.use('/api/attendance-requests', attendanceRequestRouter);
            app.use('/api/expense-requests', expenseRequestRouter);
            app.use('/api/profile-updates', ProfileUpdateRouter);
            app.use('/api/overtime', overtimeRouter);
            app.use('/api/resignation', resignationRouter);
            app.use('/api/documents', documentRouter);
            console.log('HRMS routes registered (including documents)');
            // MIS Admin routes
            const misAdminRoutes = (await import('./routes/misAdminRoutes.js')).default;
            app.use('/api/mis', misAdminRoutes);
            console.log('MIS Admin routes registered at /api/mis');
            // Dispatch routes
            const dispatchRoutes = (await import('./routes/dispatchRoutes.js')).default;
            app.use('/api/dispatches', dispatchRoutes);
            console.log('Dispatch routes registered at /api/dispatches');
            // Hrms routes
            // Security re-check M6 (27 Nov 2026): the old Task Management API (/api/hrms/tasks) is no longer
            // mounted. Feature 25 replaced its pages (/api/kra-tasks; old tasks show under "Before KRA" through
            // /api/kra-tasks/legacy), no screen called it, and its Head-only guards let department employees in.
            // routes/hrmsTaskManagementRoutes.js is kept for reference only.
            // Add direct routes for specific endpoints
            // Security E4 (30 Nov 2026): the direct /unit-head/orders (login only, no permission check) and
            // /sales-order-list routes are removed. They copied /api/unit-head/orders (unitHead → orders → view) and
            // /api/unit-manager/sales-order-list, which the screens use.
            // Security (27 Nov 2026): the no-login seed routes (seed-customers-now, seed/seed-customers, direct-seed-customers, seed-bank-accounts, seed-orders) are removed. They deleted every company's customers / orders / bank accounts (most likely how test-1's customers were lost).
            log("API routes registered successfully");
            // ─── Daily Cron Job — Payment Reminders & Overdue Detection ──────────────
            try {
                const cron = (await import('node-cron')).default;
                const { runDailyReminderCron } = await import('./controllers/paymentReminderController.js');
                // Runs every day at 9:00 AM
                cron.schedule('0 9 * * *', async () => {
                    console.log('⏰ [CRON] Starting daily payment reminder job...');
                    await runDailyReminderCron();
                });
                console.log('✅ Payment reminder cron job scheduled (daily at 9 AM)');
            }
            catch (cronError) {
                console.warn('⚠️  Cron job setup warning:', cronError.message);
            }
            // ─── Periodic Cron Job — IndiaMART & IVR Lead Sync ───────────────────────
            try {
                const cron = (await import('node-cron')).default;
                const { runBackgroundApiSync } = await import('./controllers/leadController.js');
                const { withCronLock } = await import('./services/cronLockService.js');
                // Runs every 10 minutes. Feature 50: one server per run (an 8-minute lease), so two servers on one
                // database can't both pull and get an IndiaMART key blocked (more than 5 calls a minute).
                cron.schedule('*/10 * * * *', async () => {
                    console.log('⏰ [CRON] Starting automatic background Lead Sync (IndiaMART & IVR)...');
                    try { await withCronLock('leadApiSync', 8 * 60 * 1000, runBackgroundApiSync); }
                    catch (e) { console.error('[CRON] leadApiSync failed:', e.message); }
                });
                // Feature 50: the "gone quiet" check of the lead connections, hourly.
                const { runQuietCheck } = await import('./services/integrations/integrationHealth.js');
                cron.schedule('5 * * * *', async () => {
                    try { await withCronLock('integrationQuiet', 30 * 60 * 1000, () => runQuietCheck()); }
                    catch (e) { console.error('[CRON] integrationQuiet failed:', e.message); }
                }, { timezone: 'Asia/Kolkata' });
                // Feature 50 part (b): retry the kept leads every 15 minutes (each row is also claimed one server at a time).
                const { runRetries } = await import('./services/integrations/failedLeads.js');
                cron.schedule('*/15 * * * *', async () => {
                    try { await withCronLock('failedLeadRetry', 10 * 60 * 1000, () => runRetries()); }
                    catch (e) { console.error('[CRON] failedLeadRetry failed:', e.message); }
                });
                console.log('✅ Automatic Lead Sync cron job scheduled (every 10 minutes)');
            }
            catch (cronError) {
                console.warn('⚠️ Lead Sync cron job setup warning:', cronError.message);
            }

            try {
                const { startSLAMonitor } = await import('./utils/serviceSlaMonitor.ts');
                startSLAMonitor();
                console.log('✅ SLA monitor cron job scheduled (runs every hour)');
            }
            catch (cronError) {
                console.warn('⚠️ SLA Monitor cron job setup warning:', cronError.message);
            }

            // ─── Periodic Cron Job — Material Flow Low-Stock Auto-Purchase ───────────
            try {
                const cron = (await import('node-cron')).default;
                const { runLowStockReorderSweep } = await import('./jobs/lowStockReorderCron.js');
                const { withCronLock } = await import('./services/cronLockService.js');
                // Runs every 30 minutes — Purchase lead times are measured in days, so
                // this cadence is more than sufficient. One server per run when
                // several share the database (10-minute lease, bug B1 2026-10-17).
                cron.schedule('*/30 * * * *', async () => {
                    try {
                        const r = await withCronLock('lowStockReorder', 10 * 60 * 1000, () => runLowStockReorderSweep());
                        if (r?.skipped) console.log('⏰ [CRON] Low-stock reorder sweep skipped — another server is running it.');
                    } catch (e) {
                        console.error('Low-stock reorder sweep failed:', e);
                    }
                });
                console.log('✅ Material Flow low-stock reorder cron job scheduled (every 30 minutes)');
                // Make or buy (2026-10-28): a bought part / machine still
                // waiting for Accounts' estimated price — one reminder a day.
                const { remindPendingPrices } = await import('./services/makeBuyService.js');
                cron.schedule('30 9 * * *', async () => {
                    try { await withCronLock('pendingPriceReminder', 10 * 60 * 1000, () => remindPendingPrices()); }
                    catch (e) { console.error('Pending price reminder failed:', e); }
                });
            }
            catch (cronError) {
                console.warn('⚠️ Low-stock reorder cron job setup warning:', cronError.message);
            }

            // ─── Daily Cron Job — stale material reservations (2026-10-09) ──
            // A reservation whose order no longer exists, or already
            // Completed, is removed so it can't hold stock forever.
            try {
                const cron = (await import('node-cron')).default;
                const { sweepStaleReservations } = await import('./services/materialReservationService.js');
                cron.schedule('30 2 * * *', async () => {
                    try {
                        const r = await sweepStaleReservations();
                        console.log(`⏰ [CRON] Stale reservation sweep: ${r.stale} removed of ${r.checked}`);
                    } catch (e) {
                        console.error('Stale reservation sweep failed:', e);
                    }
                });
                console.log('✅ Stale reservation sweep scheduled (daily 2:30 AM)');
            }
            catch (cronError) {
                console.warn('⚠️ Stale reservation sweep setup warning:', cronError.message);
            }

            // ─── Daily Cron Job — Vendor document expiry reminders (procurement-v2) ──
            try {
                const cron = (await import('node-cron')).default;
                const { runVendorDocumentExpirySweep } = await import('./services/vendorApprovalService.js');
                // Daily at 9:15 AM — reminds Purchase + Company Admin 30 days
                // before a vendor document expires and on the day it does.
                cron.schedule('15 9 * * *', async () => {
                    console.log('⏰ [CRON] Starting vendor document expiry sweep...');
                    const sent = await runVendorDocumentExpirySweep();
                    console.log(`✅ [CRON] Vendor document expiry sweep done — ${sent} reminder(s) sent`);
                });
                console.log('✅ Vendor document expiry cron job scheduled (daily at 9:15 AM)');
            }
            catch (cronError) {
                console.warn('⚠️ Vendor document expiry cron job setup warning:', cronError.message);
            }

            // ─── Daily Cron Job — Overdue PO deliveries (procurement-v2, 2026-10-10) ─
            // One alert per late PO line per date, to whoever created the PO, plus
            // an audit-log entry (services/deliveryFollowUpService.js).
            try {
                const cron = (await import('node-cron')).default;
                const { runOverdueDeliverySweep } = await import('./services/deliveryFollowUpService.js');
                cron.schedule('30 9 * * *', async () => {
                    try {
                        const r = await runOverdueDeliverySweep();
                        console.log(`✅ [CRON] Delivery due sweep done — ${r.headsUp} due tomorrow, ${r.alerted} overdue, of ${r.checked} open PO(s)`);
                    } catch (err) {
                        console.error('❌ [CRON] Overdue delivery sweep failed:', err.message);
                    }
                });
                console.log('✅ Overdue delivery cron job scheduled (daily at 9:30 AM)');
            }
            catch (cronError) {
                console.warn('⚠️ Overdue delivery cron job setup warning:', cronError.message);
            }

            // ─── Daily Cron Job — QC results to vendors (client, 2026-10-29) ─
            // One email per PO with QC results the vendor hasn't been told about:
            // accepted / not accepted / still to come, "all passed" + payment due
            // date (services/qcVendorEmailService.js).
            try {
                const cron = (await import('node-cron')).default;
                const { runQcVendorEmailSweep } = await import('./services/qcVendorEmailService.js');
                cron.schedule('0 18 * * *', async () => {
                    try {
                        const r = await runQcVendorEmailSweep();
                        console.log(`✅ [CRON] QC results to vendors — ${r.sent} email(s) sent, ${r.skipped} waiting, of ${r.pos} PO(s)`);
                    } catch (err) {
                        console.error('❌ [CRON] QC results to vendors failed:', err.message);
                    }
                });
                console.log('✅ QC results vendor email cron job scheduled (daily at 6:00 PM)');
            }
            catch (cronError) {
                console.warn('⚠️ QC results vendor email cron job setup warning:', cronError.message);
            }

            // ─── Daily Cron Job — Quote reminders (procurement-v2 point 16, 2026-10-10) ─
            // Tells Purchase about quotation requests with no reply, links that ran
            // out, and quotes about to expire — one notification per person
            // (services/quoteReminderService.js). Never emails the vendor itself.
            try {
                const cron = (await import('node-cron')).default;
                const { runQuoteReminderSweep } = await import('./services/quoteReminderService.js');
                cron.schedule('35 9 * * *', async () => {
                    try {
                        const r = await runQuoteReminderSweep();
                        console.log(`✅ [CRON] Quote reminder sweep done — ${r.notified} person(s) notified (no reply ${r.noReply}, link expired ${r.linkExpired}, expiring ${r.expiring})`);
                    } catch (err) {
                        console.error('❌ [CRON] Quote reminder sweep failed:', err.message);
                    }
                });
                console.log('✅ Quote reminder cron job scheduled (daily at 9:35 AM)');
            }
            catch (cronError) {
                console.warn('⚠️ Quote reminder cron job setup warning:', cronError.message);
            }

            // ─── Daily Cron Job — Purchase payments overdue (2026-10-12) ─────────────
            // A PO bill past its full-payment date (credit days after everything
            // passed QC) → the PO shows Overdue and Accounts hears once
            // (services/purchaseAcceptanceService.js).
            try {
                const cron = (await import('node-cron')).default;
                const { runPaymentOverdueSweep } = await import('./services/purchaseAcceptanceService.js');
                cron.schedule('40 9 * * *', async () => {
                    try {
                        const r = await runPaymentOverdueSweep();
                        console.log(`✅ [CRON] Purchase payment overdue sweep done — ${r.flagged} bill(s) flagged`);
                    } catch (err) {
                        console.error('❌ [CRON] Purchase payment overdue sweep failed:', err.message);
                    }
                });
                console.log('✅ Purchase payment overdue cron job scheduled (daily at 9:40 AM)');
            }
            catch (cronError) {
                console.warn('⚠️ Purchase payment overdue cron job setup warning:', cronError.message);
            }

            // ─── Daily Cron Job — Vendor score snapshot (2026-10-13) ─────────────────
            // This month's score per approved vendor (blueprint vendor_scores), and
            // the Company Admin told once when a vendor first drops below the
            // Watchlist line (services/vendorScoreService.js).
            try {
                const cron = (await import('node-cron')).default;
                const { runVendorScoreSweep } = await import('./services/vendorScoreService.js');
                cron.schedule('45 9 * * *', async () => {
                    try {
                        const r = await runVendorScoreSweep();
                        console.log(`✅ [CRON] Vendor score sweep done — ${r.vendors} vendor(s), ${r.alerts} below-the-line alert(s)`);
                    } catch (err) {
                        console.error('❌ [CRON] Vendor score sweep failed:', err.message);
                    }
                });
                console.log('✅ Vendor score cron job scheduled (daily at 9:45 AM)');
            }
            catch (cronError) {
                console.warn('⚠️ Vendor score cron job setup warning:', cronError.message);
            }

            // ─── Daily — Store: carriers in stock waiting for a sticker (serial
            // number work step 2, 2026-10-31) ─────────────────────────────────
            try {
                const cron = (await import('node-cron')).default;
                const { runLabelReminder } = await import('./services/serialTrailService.js');
                cron.schedule('50 9 * * *', async () => {
                    try {
                        const r = await runLabelReminder();
                        console.log(`✅ [CRON] Label reminder — ${r.labels} part(s) in ${r.companies} company(ies)`);
                    } catch (err) {
                        console.error('❌ [CRON] Label reminder failed:', err.message);
                    }
                });
                console.log('✅ Label reminder cron job scheduled (daily at 9:50 AM)');
            }
            catch (cronError) {
                console.warn('⚠️ Label reminder cron job setup warning:', cronError.message);
            }

            // ─── Daily — R&D: piece items without a usage type (serial number
            // work step 2, 2026-10-31) ─────────────────────────────────────────
            try {
                const cron = (await import('node-cron')).default;
                const { runUsageTypeReminder } = await import('./services/serialTrailService.js');
                cron.schedule('55 9 * * *', async () => {
                    try {
                        const r = await runUsageTypeReminder();
                        console.log(`✅ [CRON] Usage type reminder — ${r.items} item(s) in ${r.companies} company(ies)`);
                    } catch (err) {
                        console.error('❌ [CRON] Usage type reminder failed:', err.message);
                    }
                });
                console.log('✅ Usage type reminder cron job scheduled (daily at 9:55 AM)');
            }
            catch (cronError) {
                console.warn('⚠️ Usage type reminder cron job setup warning:', cronError.message);
            }

            // ─── Periodic Cron Job — Child Part Low-Stock Auto-Production ────────────
            try {
                const cron = (await import('node-cron')).default;
                const { runChildPartReorderSweep } = await import('./services/childPartReorderService.js');
                // Same cadence as the raw-material sweep above — this is its
                // parallel for Child Part items (purchase:false, so they're
                // never picked up by that other sweep): raises a Production
                // Order instead of a Purchase Request when stock hits Min
                // Stock, gated through ChildPartBOM existence, cascading into
                // a Sub Child Part order for any short Sub Child Part
                // reference and a Purchase Request for any short direct
                // material.
                cron.schedule('*/30 * * * *', async () => {
                    console.log('⏰ [CRON] Starting Child Part low-stock auto-production sweep...');
                    await runChildPartReorderSweep();
                });
                console.log('✅ Child Part low-stock auto-production cron job scheduled (every 30 minutes)');
            }
            catch (cronError) {
                console.warn('⚠️ Child Part reorder cron job setup warning:', cronError.message);
            }

            // ─── Periodic Cron Job — Sub Child Part (leaf level) Low-Stock Auto-Order ──
            // NOT the same level as the cron directly above — that one is for
            // 'ChildPart' (renamed FROM "Sub Child Part" before the 2026-09
            // hierarchy correction). This is the real, new, lowest level
            // (productKind:'SubChildPart') — routes each low-stock item to
            // Production (in-house) or Purchase (job-work vendor) based on its
            // own jobWork flag. See subChildPartOrderService.js.
            try {
                const cron = (await import('node-cron')).default;
                const { runSubChildPartOrderSweep } = await import('./services/subChildPartOrderService.js');
                cron.schedule('*/30 * * * *', async () => {
                    console.log('⏰ [CRON] Starting Sub Child Part (leaf) low-stock auto-order sweep...');
                    await runSubChildPartOrderSweep();
                });
                console.log('✅ Sub Child Part (leaf) low-stock auto-order cron job scheduled (every 30 minutes)');
                // Attendance device (2026-11-11): nothing runs for a company with no saved login.
                const { runDeviceSync, runDeviceNightly } = await import('./services/deviceSync/deviceSyncService.js');
                const { withCronLock: withDeviceLock } = await import('./services/cronLockService.js');
                cron.schedule('*/15 * * * *', async () => {
                    try { await withDeviceLock('deviceSync', 10 * 60 * 1000, () => runDeviceSync()); }
                    catch (e) { console.error('Device sync failed:', e.message); }
                }, { timezone: 'Asia/Kolkata' });
                cron.schedule('0 2 * * *', async () => {
                    try { await withDeviceLock('deviceNightly', 30 * 60 * 1000, () => runDeviceNightly()); }
                    catch (e) { console.error('Device nightly download failed:', e.message); }
                }, { timezone: 'Asia/Kolkata' });
                console.log('✅ Attendance device sync scheduled (every 15 minutes, and nightly)');
                // Machines, the top of the same pipeline (2026-11-06). One server
                // per run when several share the database, same lease as the
                // purchase sweep.
                const { runMachineLowStockSweep } = await import('./services/machineReorderService.js');
                const { withCronLock } = await import('./services/cronLockService.js');
                cron.schedule('*/30 * * * *', async () => {
                    try {
                        const r = await withCronLock('machineLowStock', 10 * 60 * 1000, () => runMachineLowStockSweep());
                        if (r?.skipped) console.log('⏰ [CRON] Machine low-stock sweep skipped — another server is running it.');
                    } catch (e) {
                        console.error('Machine low-stock sweep failed:', e);
                    }
                });
                console.log('✅ Machine low-stock auto-order cron job scheduled (every 30 minutes)');
            }
            catch (cronError) {
                console.warn('⚠️ Sub Child Part (leaf) order cron job setup warning:', cronError.message);
            }
            // ─── Feature 25 slice 3 (23 Nov 2026): KRA routine items + task reminders (India time) ──
            try {
                const cron = (await import('node-cron')).default;
                const { runRoutineDay, catchUpOnStart, runReminders } = await import('./services/kraTasks/kraRoutineService.js');
                const { withCronLock } = await import('./services/cronLockService.js');
                const guarded = (name, fn) => async () => {
                    try { await withCronLock(name, 20 * 60 * 1000, fn); }
                    catch (e) { console.error(`[CRON] ${name} failed:`, e.message); }
                };
                cron.schedule('10 0 * * *', guarded('kraRoutineDay', () => runRoutineDay()), { timezone: 'Asia/Kolkata' });
                cron.schedule('30 9 * * *', guarded('kraRemindMorning', () => runReminders('morning')), { timezone: 'Asia/Kolkata' });
                // Feature 63: a given task still overdue N working days → the department head and the Company Admin, once.
                cron.schedule('35 9 * * *', guarded('kraEscalate', async () => { const { runEscalations } = await import('./services/kraTasks/kraEscalation.js'); await runEscalations(); }), { timezone: 'Asia/Kolkata' });
                cron.schedule('30 17 * * *', guarded('kraRemindEvening', () => runReminders('evening')), { timezone: 'Asia/Kolkata' });
                setTimeout(guarded('kraRoutineCatchUp', () => catchUpOnStart()), 30 * 1000);
                console.log('✅ KRA routine items (00:10) and task reminders (09:30, 17:30) scheduled');
            }
            catch (cronError) {
                console.warn('⚠️ KRA routine cron setup warning:', cronError.message);
            }
            // ─── Feature 47 slice 1 (8 Dec 2026): lead follow-up bells (India time) ──
            try {
                const cron = (await import('node-cron')).default;
                const { runLeadMorning, runLeadSweep } = await import('./services/leads/leadReminders.js');
                const { withCronLock } = await import('./services/cronLockService.js');
                const guarded = (name, fn) => async () => {
                    try { await withCronLock(name, 20 * 60 * 1000, fn); }
                    catch (e) { console.error(`[CRON] ${name} failed:`, e.message); }
                };
                cron.schedule('32 9 * * *', guarded('leadMorning', () => runLeadMorning()), { timezone: 'Asia/Kolkata' });
                cron.schedule('*/30 * * * *', guarded('leadSweep', () => runLeadSweep()), { timezone: 'Asia/Kolkata' });
                console.log('✅ Lead follow-up bells scheduled (09:32, and every 30 minutes in office hours)');
            }
            catch (cronError) {
                console.warn('⚠️ Lead follow-up cron setup warning:', cronError.message);
            }
            // ─── Feature 66 (15 Dec 2026): Google Ads reporting, the daily pull (06:30 India time; read only) ──
            try {
                const cron = (await import('node-cron')).default;
                const { withCronLock } = await import('./services/cronLockService.js');
                cron.schedule('30 6 * * *', async () => {
                    try {
                        await withCronLock('adsPullGoogle', 30 * 60 * 1000, async () => {
                            const { runGooglePulls } = await import('./services/ads/googleAdsReporting.js');
                            await runGooglePulls();
                        });
                    } catch (e) { console.error('[CRON] adsPullGoogle failed:', e.message); }
                }, { timezone: 'Asia/Kolkata' });
                console.log('✅ Google Ads reporting pull scheduled (06:30)');
                // Feature 67 (19 Dec 2026): Meta ads reporting, the daily pull (06:40 India time; read only).
                cron.schedule('40 6 * * *', async () => {
                    try {
                        await withCronLock('adsPullMeta', 30 * 60 * 1000, async () => {
                            const { runMetaPulls } = await import('./services/ads/metaAdsReporting.js');
                            await runMetaPulls();
                        });
                    } catch (e) { console.error('[CRON] adsPullMeta failed:', e.message); }
                }, { timezone: 'Asia/Kolkata' });
                console.log('✅ Meta ads reporting pull scheduled (06:40)');
            }
            catch (cronError) {
                console.warn('⚠️ Google Ads reporting cron setup warning:', cronError.message);
            }
            // ─── Feature 40 (2 Dec 2026): the nightly Platform Backup (02:00 India time unless the Super Admin changes it) ──
            try {
                const { scheduleNightly } = await import('./services/platformBackup/nightly.js');
                await scheduleNightly();
            }
            catch (cronError) {
                console.warn('⚠️ Nightly backup setup warning:', cronError.message);
            }
        }
        catch (error) {
            log(`Error importing routes: ${error.message}`);
            throw error;
        }
        // Setup static serving for production if needed
        // if (process.env.NODE_ENV === "production") {
        //   app.use(express.static(path.join(process.cwd(), 'dist/public')));
        // }
        log("Backend server setup complete");
        // Add catch-all for unmatched API routes
        app.use('/api', (req, res) => {
            res.status(404).json({ error: 'API endpoint not found', method: req.method, path: req.originalUrl });
        });
        // Error handling middleware (should be last)
        app.use((err, _req, res, _next) => {
            const status = err.status || err.statusCode || 500;
            const message = err.message || "Internal Server Error";
            log(`Error ${status}: ${message}`, "error");
            res.status(status).json({ message });
        });
        // ALWAYS serve the app on port from env or default 5000
        // this serves both the API and the client.
        // It is the only port that is not firewalled.
        const port = config.PORT;
        server.listen(port, '0.0.0.0', () => {
            log(`Server running on port ${port} in ${config.NODE_ENV} environment`);
        });
    }
    catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
})();
