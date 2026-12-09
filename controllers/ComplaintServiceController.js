import ServiceTicket from '../models/ComplaintServiceModel.js';
import crypto from 'crypto';
import mongoose from 'mongoose';
import User from '../models/User.js';
import { Item } from '../models/Inventory.js';
import { sendSupportEmail } from '../utils/serviceEmail.js';
import { DEPARTMENTS, mailboxWarning } from '../config/mailAccounts.js';
import { generateServiceInvoicePDF } from '../utils/servicePdfGenerator.js';
import Customer from '../models/Customer.js';
import Order from '../models/Order.js';
import DispatchOrder from '../models/DispatchOrder.js';
import notificationService from '../services/notificationService.js';

// --- CONTROLLERS ---

// 1. Get Customer History (Dynamic & Genuine)
export const getCustomerHistory = async (req, res) => {
    try {
        const { mobileNumber } = req.params;

        // 1. Find the real Customer
        const customer = await Customer.findOne({
            mobile: mobileNumber,
            companyId: req.user.companyId
        });

        // 2. Fetch Previous Complaints (Tickets)
        const previousTickets = await ServiceTicket.find({
            "customer.mobileNumber": mobileNumber,
            companyId: req.user.companyId
        })
            .select('tokenId status createdAt issue.issueType')
            .sort({ createdAt: -1 })
            .limit(5);

        // 3. If neither customer nor history exists, return 404
        if (!customer && previousTickets.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'No history found for this number.'
            });
        }

        let pastPurchases = [];
        // Serial number work step 2 (2026-10-31, §6): per customer Order, every
        // vendor serial traced into it — for a vendor warranty claim.
        const vendorParts = [];
        const { unitsFittedOnVisits, orderDeliveredOn } = await import('../services/serialTrailService.js');
        // Feature 43 (2 Dec 2026): each machine's cover, and per order for the vendor-parts list (decision J).
        const { coverOf, coverOfOrder, TYPE_LABEL } = await import('../services/warranty/productWarranty.js');
        const coversByOrder = new Map();
        const serviceParts = await unitsFittedOnVisits(req.user.companyId, mobileNumber);

        // 4. If Customer exists, pull their actual machines from DispatchOrder
        // — the one per-machine record the dispatch flow already creates,
        // carrying its own serial number and (once delivery is confirmed as
        // 'Reached Safely') warrantyExpiryDate/amcExpiryDate. Order.products
        // never gets machine-level data populated, so DispatchOrder is the
        // real source here, matched via this customer's Order.orderCode.
        if (customer) {
            const orders = await Order.find({
                customer: customer._id,
                companyId: req.user.companyId,
                status: { $nin: ['cancelled', 'rejected'] }
            }).select('orderCode orderDate').lean();

            const orderCodes = orders.map(o => o.orderCode).filter(Boolean);
            const orderDateByCode = new Map(orders.map(o => [o.orderCode, o.orderDate]));

            if (orderCodes.length) {
                const dispatchOrders = await DispatchOrder.find({
                    orderId: { $in: orderCodes },
                    company: req.user.companyId
                }).lean();

                // Batch-fetch product master info (category) for nicer display —
                // one query for every machine code instead of one per machine.
                const machineCodes = [...new Set(dispatchOrders.map(d => d.machineCode).filter(Boolean))];
                const items = machineCodes.length
                    ? await Item.find({ code: { $in: machineCodes }, companyId: req.user.companyId }).select('code category name').lean()
                    : [];
                const itemByCode = new Map(items.map(it => [it.code, it]));

                dispatchOrders.forEach(d => {
                    const item = itemByCode.get(d.machineCode);

                    // 1. Warranty status for THIS serial number — includes the
                    // expiry date, same pattern as AMC below (frontend badge
                    // styling matches on the "Active" prefix, not an exact string).
                    let wStatus = 'Unknown';
                    if (d.warrantyExpiryDate) {
                        const wExpiry = new Date(d.warrantyExpiryDate);
                        wStatus = wExpiry > new Date() ? `Active until ${wExpiry.toLocaleDateString('en-GB')}` : 'Expired';
                    }

                    // 2. AMC status for THIS serial number
                    let aStatus = 'Not Subscribed';
                    if (d.amcExpiryDate) {
                        const expiry = new Date(d.amcExpiryDate);
                        aStatus = expiry > new Date() ? `Valid until ${expiry.toLocaleDateString('en-GB')}` : 'Expired';
                    }

                    const purchaseDate = d.actualDeliveryDate
                        || (orderDateByCode.get(d.orderId) ? new Date(orderDateByCode.get(d.orderId)).toISOString().split('T')[0] : 'Unknown');

                    // 3. Push the specific machine to the frontend list.
                    // `machineType` is the card's title on the frontend, so it
                    // needs to actually identify the machine — DispatchOrder's
                    // own machineName (always populated, proven reliable
                    // throughout dispatch) takes priority over the Item-master
                    // category, which depends on machineCode matching an Item
                    // that may not exist under that exact code.
                    const cover = coverOf(d);
                    if (!coversByOrder.has(d.orderId)) coversByOrder.set(d.orderId, []);
                    coversByOrder.get(d.orderId).push(cover);
                    if (cover.cover === 'none') wStatus = 'No warranty';

                    pastPurchases.push({
                        // feature 43: what the warranty is, and today's cover
                        warrantyMonths: d.warrantyMonths ?? null,
                        warrantyType: d.warrantyType ? (TYPE_LABEL[d.warrantyType] || d.warrantyType) : null,
                        warrantyTerms: d.warrantyTerms || '',
                        cover: cover.cover,
                        coverUntil: cover.until || null,
                        orderCode: d.orderId,
                        machineType: d.machineName || item?.category || 'Unknown',
                        model: item?.name || d.machineName || '',
                        serialNumber: d.serialNumber,
                        purchaseDate,
                        warrantyStatus: wStatus,
                        amcStatus: aStatus,
                        amcDocumentUrl: d.amcDocumentUrl || null
                    });
                });
            }
            if (orderCodes.length) {
                const { unitsInCustomerOrder } = await import('../services/serialTrailService.js');
                for (const code of orderCodes.slice(0, 20)) {
                    const parts = await unitsInCustomerOrder(req.user.companyId, code);
                    if (parts.length) vendorParts.push({
                        orderCode: code,
                        // feature 43 (J): the customer's cover for this order's machines, so a part still under
                        // its vendor's warranty inside an uncovered machine reads "chargeable, claim from the vendor".
                        customerCover: coverOfOrder(coversByOrder.get(code) || []),
                        deliveredAt: await orderDeliveredOn(req.user.companyId, code),
                        parts: parts.map(p => ({
                            _id: p._id, serialNumber: p.serialNumber, itemName: p.itemName, vendorName: p.vendorName,
                            poNumber: p.poNumber, receivedAt: p.receivedAt, vendorWarrantyMonths: p.vendorWarrantyMonths, inPart: p.inPart,
                        })),
                    });
                }
            }
        }

        // Customer stores address across separate fields (address1/city/state/
        // pin) for billing purposes; a service ticket just needs one usable
        // line for a technician to find the location, so combine them here
        // rather than adding matching separate fields to the ticket schema.
        const fullAddress = customer
            ? [customer.address1, customer.city, customer.state].filter(Boolean).join(', ')
                + (customer.pin ? ` - ${customer.pin}` : '')
            : '';

        // 5. Send Dynamic Response exactly how the frontend expects it
        res.status(200).json({
            success: true,
            data: {
                customerName: customer ? customer.name : "Unknown Customer",
                mobileNumber: mobileNumber,
                address: fullAddress,
                email: customer ? (customer.email || "") : "",
                pastPurchases: pastPurchases,
                vendorParts,
                serviceParts,
                previousComplaints: previousTickets
            }
        });

    } catch (error) {
        console.error("Error fetching customer history:", error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// 2. Get Servicemen list (Real Database Fetch)
export const getServicemen = async (req, res) => {
    try {
        const { status, zone } = req.query; // Added 'zone' filter capability

        // 1. Security Check
        if (!req.user || !req.user.companyId) {
            return res.status(401).json({ success: false, message: 'Unauthorized: Missing Company ID' });
        }

        // Base filter
        let filter = {
            companyId: req.user.companyId,
            isActive: true,
            role: 'Complaint Management Employee'
        };

        // If the dispatcher wants to filter by a specific zone from the frontend
        if (zone) {
            filter.serviceZone = zone;
        }

        // 2. Fetch real technicians from the database
        const users = await User.find(filter);

        // 3. Map the User documents to match the exact structure the frontend expects, now 100% dynamic
        let technicians = users.map(user => ({
            _id: user._id,
            name: user.fullName || user.username,
            role: user.role,
            contact: user.mobile || 'N/A',

            // Read real skills, default to 'General Support' if HR left it blank
            skills: user.technicianSkills && user.technicianSkills.length > 0
                ? user.technicianSkills
                : ["General Support"],

            // Read real zone, fallback to their unit or 'All'
            serviceZone: user.serviceZone || user.unit || "All",

            currentStatus: user.currentStatus || "Available",
            companyId: user.companyId
        }));

        // 4. Apply status filter if requested
        if (status) {
            technicians = technicians.filter(
                (tech) => tech.currentStatus === status
            );
        }

        // 5. Send Response
        res.status(200).json({
            success: true,
            count: technicians.length,
            data: technicians
        });

    } catch (error) {
        console.error('Error fetching servicemen:', error);
        res.status(500).json({ success: false, message: 'Server error while fetching technicians.' });
    }
};

// 3. Create Support Ticket
export const createSupportTicket = async (req, res) => {
    try {
        if (!req.user || !req.user.companyId) {
            return res.status(401).json({
                success: false,
                message: 'Unauthorized: Missing Company ID in token'
            });
        }

        const {
            source,
            customer,
            machine,
            issue,
            priorityLevel
        } = req.body;

        if (!customer?.name || !customer?.mobileNumber || !customer?.address) {
            return res.status(400).json({ success: false, message: 'Missing required customer details.' });
        }
        customer.mobileNumber = customer.mobileNumber.replace(/\D/g, '').slice(-10);
        const mobileRegex = /^[0-9]{10}$/;
        if (!mobileRegex.test(customer.mobileNumber)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid mobile number format. It must be exactly 10 numeric digits.'
            });
        }
        if (!machine?.machineType) {
            return res.status(400).json({ success: false, message: 'Missing machine type.' });
        }
        if (!machine.serialNumber || !machine.model || !machine.warrantyStatus || !machine.amcStatus) {
            return res.status(400).json({ success: false, message: 'Missing required machine details.' });
        }
        if (!issue?.issueType) {
            return res.status(400).json({ success: false, message: 'Missing issue type.' });
        }

        const timePart = Date.now().toString(36).toUpperCase();
        const randomPart = crypto.randomBytes(2).toString('hex').toUpperCase();
        const generatedToken = `TKT-${timePart}-${randomPart}`;

        const now = new Date();
        let resolutionDeadline;

        if (priorityLevel === 'High') {
            resolutionDeadline = new Date(now.getTime() + (24 * 60 * 60 * 1000));
        } else if (priorityLevel === 'Medium') {
            resolutionDeadline = new Date(now.getTime() + (48 * 60 * 60 * 1000));
        } else {
            resolutionDeadline = new Date(now.getTime() + (72 * 60 * 60 * 1000));
        }

        const newTicket = await ServiceTicket.create({
            tokenId: generatedToken,
            source: source || 'Call',
            companyId: req.user.companyId,
            createdBy: req.user._id,
            customer,
            machine: {
                machineType: machine.machineType,
                model: machine.model,
                serialNumber: machine.serialNumber,
                warrantyStatus: machine.warrantyStatus || 'Unknown',
                amcStatus: machine.amcStatus || 'Unknown'
            },
            issue,
            priority: {
                level: priorityLevel || 'Low'
            },
            sla: {
                responseDeadline: new Date(now.getTime() + (2 * 60 * 60 * 1000)),
                resolutionDeadline: resolutionDeadline,
                isBreached: false
            },
            status: 'Unassigned',
            auditLog: [{
                action: 'Ticket Created',
                performedBy: {
                    userId: req.user._id,
                    role: req.user.role
                },
                newStatus: 'Unassigned'
            }]
        });

        await newTicket.populate([
            { path: 'createdBy', select: 'username fullName role email' },
            { path: 'auditLog.performedBy.userId', select: 'username fullName' }
        ]);

        // --- SEND EMAIL ALERTS ---
        sendSupportEmail({
            companyId: req.user.companyId,
            type: 'CREATED',
            to: newTicket.customer.email,
            name: newTicket.customer.name,
            data: {
                ticketId: newTicket.tokenId,
                machineType: newTicket.machine.machineType,
                issueType: newTicket.issue.issueType
            }
        });

        res.status(201).json({
            success: true,
            emailWarning: await mailboxWarning(DEPARTMENTS.INFO, req.user.companyId),
            message: 'Ticket created successfully',
            data: newTicket
        });

        // 🔔 Notify Complaint Head about new ticket
        try {
          await notificationService.triggerComplaintNotification({
            action: 'ticket_created',
            data: { ticketId: newTicket.tokenId, customerName: newTicket.customer.name, priorityLevel: priorityLevel },
            targetCompanyId: req.user.companyId,
          });
        } catch (e) { console.error('Ticket created notification error:', e); }

    } catch (error) {
        console.error('Error creating support ticket:', error);
        res.status(500).json({
            success: false,
            message: 'Server error while creating ticket.'
        });
    }
};

// 4. Get Support Tickets (Dashboard List)
export const getSupportTickets = async (req, res) => {
    try {
        if (!req.user || !req.user.companyId) {
            return res.status(401).json({ success: false, message: 'Unauthorized: Missing Company ID' });
        }

        const query = { companyId: req.user.companyId };

        const {
            page = 1,
            limit = 10,
            status,
            priority,
            isBreached,
            search,
            startDate,
            endDate,
            technicianId,
            issueType
        } = req.query;

        if (status) query.status = status;
        if (priority) query['priority.level'] = priority;

        if (isBreached !== undefined) {
            query['sla.isBreached'] = isBreached === 'true';
        }

        if (issueType) query['issue.issueType'] = issueType;
        if (technicianId) {
            if (technicianId === 'unassigned') {
                query['assignment.technicianId'] = null;
            } else {
                query['assignment.technicianId'] = technicianId;
            }
        }
        if (startDate || endDate) {
            query.createdAt = {};
            if (startDate) {
                query.createdAt.$gte = new Date(new Date(startDate).setHours(0, 0, 0, 0));
            }
            if (endDate) {
                query.createdAt.$lte = new Date(new Date(endDate).setHours(23, 59, 59, 999));
            }
        }

        if (search) {
            query.$or = [
                { tokenId: { $regex: search, $options: 'i' } },
                { 'customer.mobileNumber': { $regex: search, $options: 'i' } },
                { 'customer.name': { $regex: search, $options: 'i' } }
            ];
        }

        const skip = (parseInt(page) - 1) * parseInt(limit);
        const parsedLimit = parseInt(limit);

        const tickets = await ServiceTicket.find(query)
            .select('-auditLog -visitHistory')
            .sort({ 'sla.isBreached': -1, createdAt: -1 })
            .skip(skip)
            .limit(parsedLimit)
            .populate('createdBy', 'username fullName role email')
            .populate('assignment.technicianId', 'username fullName mobile serviceZone technicianSkills');

        const totalTickets = await ServiceTicket.countDocuments(query);

        const metricQuery = { ...query, status: 'Resolved' };
        const resolutionStats = await ServiceTicket.aggregate([
            { $match: metricQuery },
            { $group: { _id: null, averageMinutes: { $avg: "$closure.resolutionTimeMinutes" } } }
        ]);

        const avgResolutionMinutes = resolutionStats.length > 0
            ? Math.round(resolutionStats[0].averageMinutes)
            : 0;

        const issueTypeStats = await ServiceTicket.aggregate([
            { $match: query },
            { $group: { _id: "$issue.issueType", count: { $sum: 1 } } }
        ]);

        const formattedIssueStats = issueTypeStats.map(stat => ({
            name: stat._id || 'Other',
            value: stat.count
        }));

        // Dashboard-accuracy counts: computed over the FULL matching query
        // (independent of page/limit), not the current page's 10-50 rows —
        // status filters are overridden here regardless of what's already on
        // `query` so these always reflect the true company-wide totals for
        // whatever other filters (date range, technician, etc.) are active.
        const [completedCount, pendingCount, breachedCount] = await Promise.all([
            ServiceTicket.countDocuments({ ...query, status: { $in: ['Resolved', 'Closed'] } }),
            ServiceTicket.countDocuments({ ...query, status: { $in: ['Unassigned', 'Pending', 'In Progress', 'Reopened'] } }),
            ServiceTicket.countDocuments({ ...query, 'sla.isBreached': true }),
        ]);

        res.status(200).json({
            success: true,
            pagination: {
                currentPage: parseInt(page),
                totalPages: Math.ceil(totalTickets / parsedLimit),
                totalTickets,
                limit: parsedLimit
            },
            metrics: {
                averageResolutionTime: `${avgResolutionMinutes} minutes`,
                issueTypeBreakdown: formattedIssueStats,
                statusCounts: {
                    completed: completedCount,
                    pending: pendingCount,
                    breached: breachedCount,
                }
            },
            data: tickets
        });

    } catch (error) {
        console.error('Error fetching support tickets:', error);
        res.status(500).json({ success: false, message: 'Server error while fetching tickets.' });
    }
};

// 5. Assign Ticket
export const assignTicket = async (req, res) => {
    try {
        if (!req.user || !req.user.companyId) {
            return res.status(401).json({ success: false, message: 'Unauthorized: Missing Company ID' });
        }

        const { id } = req.params;
        const { technicianId, visitScheduledAt } = req.body;

        if (!technicianId) {
            return res.status(400).json({ success: false, message: 'Technician ID is required.' });
        }
        if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(technicianId)) {
            return res.status(400).json({ success: false, message: 'Invalid Ticket or Technician ID format.' });
        }

        if (visitScheduledAt) {
            const scheduledDate = new Date(visitScheduledAt);
            if (isNaN(scheduledDate.getTime())) {
                return res.status(400).json({ success: false, message: 'Invalid visitScheduledAt date format.' });
            }
            if (scheduledDate < new Date()) {
                return res.status(400).json({ success: false, message: 'Visit cannot be scheduled in the past.' });
            }
        }

        const technician = await User.findOne({
            _id: technicianId,
            companyId: req.user.companyId,
            role: 'Complaint Management Employee'
        });

        if (!technician) {
            return res.status(404).json({
                success: false,
                message: 'Technician not found, does not belong to your company, or lacks proper role.'
            });
        }

        const ticket = await ServiceTicket.findOne({
            _id: id,
            companyId: req.user.companyId
        });

        if (!ticket) {
            return res.status(404).json({ success: false, message: 'Ticket not found.' });
        }

        if (['Resolved', 'Cancelled'].includes(ticket.status)) {
            return res.status(400).json({
                success: false,
                message: `Cannot assign a ticket that is already ${ticket.status}.`
            });
        }

        const previousStatus = ticket.status;
        const isReassignment = !!ticket.assignment?.technicianId;

        // 🔥 NEW: If reassigned to a DIFFERENT technician, free up the PREVIOUS technician
        if (isReassignment && ticket.assignment.technicianId.toString() !== technicianId.toString()) {
            await User.findByIdAndUpdate(ticket.assignment.technicianId, { currentStatus: 'Available' });
        }

        if (!ticket.assignment) ticket.assignment = {};
        ticket.assignment.technicianId = technicianId;
        ticket.assignment.assignedAt = new Date();
        ticket.assignment.visitScheduledAt = visitScheduledAt ? new Date(visitScheduledAt) : null;

        if (ticket.status === 'Unassigned') {
            ticket.status = 'Pending';
        }

        // 🔥 NEW: Mark the NEW technician as 'On Job'
        technician.currentStatus = 'On Job';
        await technician.save();

        const techName = technician.fullName || technician.username;
        const actionText = isReassignment
            ? `Ticket Reassigned to ${techName}`
            : `Ticket Assigned to ${techName}`;

        ticket.auditLog.push({
            action: actionText,
            performedBy: {
                userId: req.user._id,
                role: req.user.role
            },
            previousStatus: previousStatus,
            newStatus: ticket.status
        });

        await ticket.save();

        await ticket.populate([
            { path: 'createdBy', select: 'username fullName role email' },
            { path: 'assignment.technicianId', select: 'username fullName mobile serviceZone technicianSkills' }
        ]);

        const responseData = ticket.toObject();
        delete responseData.auditLog;
        delete responseData.visitHistory;

        // --- SEND EMAIL ALERTS ---
        sendSupportEmail({
            companyId: req.user.companyId,
            type: 'ASSIGNED_CUSTOMER',
            to: ticket.customer.email,
            name: ticket.customer.name,
            data: {
                ticketId: ticket.tokenId,
                techName: techName,
                techContact: technician.mobile || 'N/A'
            }
        });

        sendSupportEmail({
            companyId: req.user.companyId,
            type: 'ASSIGNED_TECH',
            to: technician.email || technician.username,
            name: techName,
            data: {
                ticketId: ticket.tokenId,
                customerName: ticket.customer.name,
                address: ticket.customer.address,
                deadline: ticket.sla.resolutionDeadline
            }
        });

        res.status(200).json({
            success: true,
            emailWarning: await mailboxWarning(DEPARTMENTS.INFO, req.user.companyId),
            message: actionText,
            data: responseData
        });

        // 🔔 Notify technician and complaint head about assignment
        try {
          await notificationService.triggerComplaintNotification({
            action: 'ticket_assigned',
            data: {
              ticketId: ticket.tokenId,
              customerName: ticket.customer.name,
              technicianName: techName,
              technicianUserId: technicianId,
              visitDate: ticket.assignment.visitScheduledAt
            },
            targetCompanyId: req.user.companyId,
          });
        } catch (e) { console.error('Ticket assigned notification error:', e); }

    } catch (error) {
        console.error('Error assigning ticket:', error);
        res.status(500).json({ success: false, message: 'Server error while assigning ticket.' });
    }
};

// 6. Get ticket details
export const getTicketDetails = async (req, res) => {
    try {
        if (!req.user || !req.user.companyId) {
            return res.status(401).json({ success: false, message: 'Unauthorized: Missing Company ID' });
        }

        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: 'Invalid Ticket ID format.' });
        }

        let query = ServiceTicket.findOne({
            _id: id,
            companyId: req.user.companyId
        })
            .populate('createdBy', 'username fullName role email')
            .populate('assignment.technicianId', 'username fullName mobile serviceZone technicianSkills')
            .populate('visitHistory.technicianId', 'username fullName mobile')
            .populate('visitHistory.partsUsed.item', 'name code salePrice gst hsn');

        if (req.user.role === 'Complaint Management Employee') {
            query = query.select('-auditLog');
        } else {
            query = query.populate('auditLog.performedBy.userId', 'username fullName role');
        }

        const ticket = await query;

        if (!ticket) {
            return res.status(404).json({ success: false, message: 'Ticket not found.' });
        }

        if (req.user.role === 'Complaint Management Employee') {
            const assignedTechId = ticket.assignment?.technicianId?._id?.toString();
            const loggedInUserId = req.user._id.toString();

            if (assignedTechId !== loggedInUserId) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. You are not assigned to this ticket.'
                });
            }
        }

        res.status(200).json({
            success: true,
            data: ticket
        });

    } catch (error) {
        console.error('Error fetching ticket details:', error);
        res.status(500).json({ success: false, message: 'Server error while fetching ticket details.' });
    }
};

// 7. Cancel ticket
export const cancelTicket = async (req, res) => {
    try {
        if (!req.user || !req.user.companyId) {
            return res.status(401).json({ success: false, message: 'Unauthorized: Missing Company ID' });
        }

        const { id } = req.params;
        const { reason } = req.body;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: 'Invalid Ticket ID format.' });
        }

        const ticket = await ServiceTicket.findOne({
            _id: id,
            companyId: req.user.companyId
        });

        if (!ticket) {
            return res.status(404).json({ success: false, message: 'Ticket not found.' });
        }

        if (['Resolved', 'Cancelled', 'Closed'].includes(ticket.status)) {
            return res.status(400).json({
                success: false,
                message: `Cannot cancel a ticket that is already ${ticket.status}.`
            });
        }

        const previousStatus = ticket.status;

        ticket.status = 'Cancelled';
        ticket.sla.resolutionDeadline = null;

        const actionText = reason ? `Ticket Cancelled: ${reason}` : 'Ticket Cancelled';

        ticket.auditLog.push({
            action: actionText,
            performedBy: {
                userId: req.user._id,
                role: req.user.role
            },
            previousStatus: previousStatus,
            newStatus: 'Cancelled'
        });

        // 🔥 NEW: Free up the technician if one was currently assigned to this cancelled ticket
        if (ticket.assignment?.technicianId) {
            await User.findByIdAndUpdate(ticket.assignment.technicianId, { currentStatus: 'Available' });
        }

        await ticket.save();

        await ticket.populate([
            { path: 'createdBy', select: 'username fullName role email' },
            { path: 'assignment.technicianId', select: 'username fullName mobile' }
        ]);

        const responseData = ticket.toObject();
        delete responseData.auditLog;
        delete responseData.visitHistory;

        // --- SEND EMAIL ALERTS ---
        sendSupportEmail({
            companyId: req.user.companyId,
            type: 'CANCELLED',
            to: ticket.customer.email,
            name: ticket.customer.name,
            data: {
                ticketId: ticket.tokenId,
                reason: reason || 'Administrative Cancellation'
            }
        });

        res.status(200).json({
            success: true,
            emailWarning: await mailboxWarning(DEPARTMENTS.INFO, req.user.companyId),
            message: 'Ticket successfully cancelled.',
            data: responseData
        });

    } catch (error) {
        console.error('Error cancelling ticket:', error);
        res.status(500).json({ success: false, message: 'Server error while cancelling ticket.' });
    }
};

// 8. Send Verification Email
export const sendVerificationEmail = async (req, res) => {
    try {
        if (!req.user || !req.user.companyId) {
            return res.status(401).json({ success: false, message: 'Unauthorized' });
        }

        const { id } = req.params;
        const ticket = await ServiceTicket.findOne({ _id: id, companyId: req.user.companyId });

        if (!ticket) return res.status(404).json({ success: false, message: 'Ticket not found.' });

        if (ticket.status !== 'Resolved' && ticket.status !== 'Pending Approval') {
            return res.status(400).json({ success: false, message: 'Ticket must be Resolved first.' });
        }

        if (!ticket.customer.email) {
            return res.status(400).json({ success: false, message: 'Customer does not have an email address.' });
        }

        const token = crypto.randomBytes(16).toString('hex');
        const tokenExpires = new Date(Date.now() + 48 * 60 * 60 * 1000);

        const previousStatus = ticket.status;
        ticket.status = 'Pending Approval';

        if (!ticket.closure) ticket.closure = {};
        ticket.closure.customerToken = token;
        ticket.closure.tokenExpiresAt = tokenExpires;
        ticket.closure.verificationEmailSent = true;

        ticket.auditLog.push({
            action: `Verification link generated and sent to ${ticket.customer.email}`,
            performedBy: { userId: req.user._id, role: req.user.role },
            previousStatus: previousStatus,
            newStatus: 'Pending Approval'
        });

        await ticket.save();

        // --- SEND REAL HTML VERIFICATION EMAIL ---
        const verificationLink = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/verify-ticket/${token}`;

        await sendSupportEmail({
            companyId: req.user.companyId,
            type: 'VERIFICATION',
            to: ticket.customer.email,
            name: ticket.customer.name,
            data: {
                ticketId: ticket.tokenId,
                link: verificationLink
            }
        });
        // -----------------------------------------

        // Security row 15 G1: the new code goes to the customer only, not back to the screen.
        const sent = ticket.toObject();
        delete sent.closure.customerToken;

        res.status(200).json({
            success: true,
            emailWarning: await mailboxWarning(DEPARTMENTS.INFO, req.user.companyId),
            message: 'Verification link sent successfully to the customer.',
            data: sent
        });

    } catch (error) {
        console.error('Error sending verification:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// 9. Verify Customer Response (Public)
export const verifyCustomerResponse = async (req, res) => {
    try {
        const { token } = req.params;
        const { action, comments } = req.body;

        if (!['approve', 'reject'].includes(action)) {
            return res.status(400).json({ success: false, message: 'Invalid action. Must be approve or reject.' });
        }

        const ticket = await ServiceTicket.findOne({ 'closure.customerToken': token });

        if (!ticket) {
            return res.status(404).json({ success: false, message: 'Invalid or expired verification link.' });
        }

        if (new Date() > ticket.closure.tokenExpiresAt) {
            return res.status(400).json({ success: false, message: 'This verification link has expired.' });
        }

        const previousStatus = ticket.status;

        if (action === 'approve') {
            ticket.status = 'Closed';
            ticket.closure.isSatisfied = true;
            ticket.closure.feedbackComments = comments || 'Customer was satisfied with the service.';
            ticket.closure.closedAt = new Date();

            ticket.auditLog.push({
                action: `Customer verified resolution. Status: Satisfied.`,
                performedBy: { role: 'Customer' },
                previousStatus: previousStatus,
                newStatus: 'Closed'
            });

            // --- SEND EMAIL ALERT ---
            sendSupportEmail({
                companyId: ticket.companyId,
                type: 'CLOSED',
                to: ticket.customer.email,
                name: ticket.customer.name,
                data: { ticketId: ticket.tokenId }
            });

        } else if (action === 'reject') {
            ticket.status = 'Reopened';
            ticket.closure.isSatisfied = false;
            ticket.closure.resolutionTimeMinutes = null;

            ticket.auditLog.push({
                action: `Customer Rejected Resolution. Reason: ${comments || 'No reason provided'}`,
                performedBy: { role: 'Customer' },
                previousStatus: previousStatus,
                newStatus: 'Reopened'
            });

            const lastVisit = ticket.visitHistory[ticket.visitHistory.length - 1];
            if (lastVisit) {
                lastVisit.visitStatus = 'Customer Rejected';
            }
        }

        ticket.closure.customerToken = null;
        ticket.closure.tokenExpiresAt = null;

        await ticket.save();

        res.status(200).json({
            success: true,
            message: action === 'approve'
                ? 'Ticket sealed successfully. Thank you for your feedback!'
                : 'Ticket reopened. We will contact you shortly.'
        });

    } catch (error) {
        console.error('Error verifying customer response:', error);
        res.status(500).json({ success: false, message: 'Server error while verifying customer response.' });
    }
};

// 10. Generate Service Invoice
export const generateServiceInvoice = async (req, res) => {
    try {
        const { id } = req.params;

        const ticket = await ServiceTicket.findOne({
            _id: id,
            companyId: req.user.companyId
        })
            .populate('companyId')
            .populate({
                path: 'visitHistory.partsUsed.item',
                select: 'name hsn salePrice gst unit mrp code'
            });

        if (!ticket) {
            return res.status(404).json({ success: false, message: 'Ticket not found' });
        }

        // Security row 15 G3: a technician gets the invoice of their own ticket only (as on the ticket page).
        if (req.user.role === 'Complaint Management Employee' && String(ticket.assignment?.technicianId) !== String(req.user._id)) {
            return res.status(403).json({ success: false, message: 'Access denied. You are not assigned to this ticket.' });
        }

        const partsMap = {};

        ticket.visitHistory.forEach(visit => {
            if (['Completed', 'Customer Rejected'].includes(visit.visitStatus) && visit.partsUsed && visit.partsUsed.length > 0) {
                visit.partsUsed.forEach(part => {
                    if (part.item) {
                        const itemId = part.item._id.toString();

                        if (partsMap[itemId]) {
                            partsMap[itemId].quantity += part.quantity;
                        } else {
                            // Service invoices bill at MRP, not the internal
                            // sale price — `rate` (what the PDF actually uses
                            // as the taxable base) must prefer mrp, falling
                            // back to salePrice only if the item has no MRP set.
                            partsMap[itemId] = {
                                name: `${part.item.name} (${part.item.code || ''})`,
                                hsn: part.item.hsn || '',
                                quantity: part.quantity,
                                unit: part.item.unit || 'nos',
                                rate: part.item.mrp || part.item.salePrice || 0,
                                mrp: part.item.mrp || part.item.salePrice || 0,
                                gst: part.item.gst || 0,
                                discountPct: 0
                            };
                        }
                    }
                });
            }
        });

        const allParts = Object.values(partsMap);

        const invoiceData = {
            company: ticket.companyId,
            customer: {
                name: ticket.customer.name,
                address: ticket.customer.address,
                contact: ticket.customer.mobileNumber,
                email: ticket.customer.email || 'N/A'
            },
            machineDetails: {
                machineType: ticket.machine.machineType,
                model: ticket.machine.model || 'N/A',
                serialNumber: ticket.machine.serialNumber || 'N/A',
                warrantyStatus: ticket.machine.warrantyStatus || 'Unknown',
                amcStatus: ticket.machine.amcStatus || 'Unknown',
                issue: ticket.issue.issueType
            },
            invoiceNo: `SRV-${ticket.tokenId.split('-')[1] || Date.now()}`,
            date: new Date(ticket.updatedAt || new Date()).toLocaleDateString('en-GB'),
            ref: ticket.tokenId,
            notes: "This is a computer-generated service invoice. E. & O. E.",
            items: allParts
        };

        await generateServiceInvoicePDF(res, invoiceData);

    } catch (error) {
        console.error('Error generating PDF:', error);
        if (!res.headersSent) {
            res.status(500).json({ success: false, message: 'Server error generating PDF' });
        }
    }
};

// 11. Get My Tickets (Technician App)
export const getMyTickets = async (req, res) => {
    try {
        if (!req.user || !req.user.companyId) {
            return res.status(401).json({ success: false, message: 'Unauthorized' });
        }

        const { view = 'active', status, page = 1, limit = 10, search, startDate, endDate } = req.query;

        const query = {
            companyId: req.user.companyId,
            'assignment.technicianId': req.user._id
        };

        if (status) {
            query.status = status;
        } else if (view === 'active') {
            query.status = { $in: ['Pending', 'In Progress', 'Reopened'] };
        } else if (view === 'history') {
            query.status = { $in: ['Resolved', 'Cancelled', 'Closed'] };
        }

        if (startDate || endDate) {
            query.createdAt = {};
            if (startDate) {
                query.createdAt.$gte = new Date(new Date(startDate).setHours(0, 0, 0, 0));
            }
            if (endDate) {
                query.createdAt.$lte = new Date(new Date(endDate).setHours(23, 59, 59, 999));
            }
        }

        if (search) {
            query.$or = [
                { tokenId: { $regex: search, $options: 'i' } },
                { 'customer.mobileNumber': { $regex: search, $options: 'i' } },
                { 'customer.name': { $regex: search, $options: 'i' } },
                { 'machine.serialNumber': { $regex: search, $options: 'i' } },
                { 'issue.issueType': { $regex: search, $options: 'i' } }
            ];
        }

        const skip = (parseInt(page) - 1) * parseInt(limit);
        const parsedLimit = parseInt(limit);

        const sortLogic = view === 'history'
            ? { updatedAt: -1 }
            : { 'assignment.visitScheduledAt': 1 };

        const tickets = await ServiceTicket.find(query)
            .select('-auditLog -visitHistory')
            .sort(sortLogic)
            .skip(skip)
            .limit(parsedLimit)
            .populate('createdBy', 'fullName mobile');

        const totalTickets = await ServiceTicket.countDocuments(query);

        res.status(200).json({
            success: true,
            pagination: {
                currentPage: parseInt(page),
                totalPages: Math.ceil(totalTickets / parsedLimit),
                totalTickets,
                hasMore: (skip + tickets.length) < totalTickets
            },
            data: tickets
        });

    } catch (error) {
        console.error('Error fetching mobile tickets:', error);
        res.status(500).json({ success: false, message: 'Server error while fetching tickets.' });
    }
};

// 12. Start Visit
export const startVisit = async (req, res) => {
    try {
        if (!req.user || !req.user.companyId) {
            return res.status(401).json({ success: false, message: 'Unauthorized' });
        }

        const { id } = req.params;

        const ticket = await ServiceTicket.findOne({
            _id: id,
            companyId: req.user.companyId,
            'assignment.technicianId': req.user._id
        });

        if (!ticket) {
            return res.status(404).json({
                success: false,
                message: 'Ticket not found or you are not assigned to this ticket.'
            });
        }

        if (ticket.status !== 'Pending' && ticket.status !== 'Reopened') {
            return res.status(400).json({
                success: false,
                message: `Cannot start a visit for a ticket that is ${ticket.status}.`
            });
        }

        const newVisit = {
            technicianId: req.user._id,
            technicianName: req.user.fullName || req.user.username,
            visitStart: new Date(),
            visitStatus: 'Incomplete'
        };

        ticket.visitHistory.push(newVisit);

        const previousStatus = ticket.status;
        ticket.status = 'In Progress';

        ticket.auditLog.push({
            action: `Technician ${newVisit.technicianName} arrived on site and started work.`,
            performedBy: {
                userId: req.user._id,
                role: req.user.role
            },
            previousStatus: previousStatus,
            newStatus: 'In Progress'
        });

        await ticket.save();

        res.status(200).json({
            success: true,
            message: 'Visit started successfully.',
            data: ticket.visitHistory[ticket.visitHistory.length - 1]
        });

    } catch (error) {
        console.error('Error starting visit:', error);
        res.status(500).json({ success: false, message: 'Server error while starting visit.' });
    }
};

// 13. Complete Visit
//
// Does NOT use a Mongo multi-document transaction — the deployment this app
// runs against is a standalone mongod, not a replica set, and transactions
// hard-require one (fails with "Transaction numbers are only allowed on a
// replica set member or mongos" / "does not support retryable writes"
// regardless of connection-string flags). Every other write flow in this
// codebase (QC approval, Store flow, etc.) already avoids transactions for
// the same reason, relying instead on a per-document atomic conditional
// update (`qty: {$gte: needed}` + `$inc`) for concurrency safety. Same
// pattern here: each part's stock deduction is atomic on its own, and if a
// later part fails after earlier ones already succeeded, the earlier
// deductions are compensated (incremented back) best-effort before
// returning the error — not a true rollback, but correct in the normal
// (non-concurrent-double-submit) case, which is what the stock guard above
// is already mainly protecting against.
export const completeVisit = async (req, res) => {
    const deductedParts = []; // parts whose stock was actually decremented, for compensation on a later failure
    try {
        if (!req.user || !req.user.companyId) {
            return res.status(401).json({ success: false, message: 'Unauthorized' });
        }

        const { id } = req.params;
        let { workDoneDetails, partsUsed } = req.body;

        if (typeof partsUsed === 'string') {
            try {
                partsUsed = JSON.parse(partsUsed);
            } catch (e) {
                console.error("Failed to parse partsUsed JSON:", e);
                partsUsed = [];
            }
        }

        // Security row 15 G4: a given quantity must be at least 1 (the ticket refuses less, which was a 500).
        const badQty = (q) => q !== undefined && q !== null && q !== '' && !(Number(q) >= 1);
        if (Array.isArray(partsUsed) && partsUsed.some(part => badQty(part?.quantity))) {
            return res.status(400).json({ success: false, message: 'Each part quantity must be at least 1.' });
        }

        const rawParts = Array.isArray(partsUsed) ? partsUsed.map(part => ({
            item: part.item || part._id,
            quantity: Number(part.quantity) || 1
        })).filter(part => part.item) : [];

        // Combine repeated lines for the same item BEFORE checking stock —
        // two entries requesting the same item must be validated against
        // their combined total, not each one in isolation.
        const partsByItem = new Map();
        rawParts.forEach(p => {
            const key = p.item.toString();
            partsByItem.set(key, (partsByItem.get(key) || 0) + p.quantity);
        });
        const formattedParts = [...partsByItem.entries()].map(([item, quantity]) => ({ item, quantity }));

        if (!workDoneDetails) {
            return res.status(400).json({ success: false, message: 'Work done details are required.' });
        }

        const ticket = await ServiceTicket.findOne({
            _id: id,
            companyId: req.user.companyId,
            'assignment.technicianId': req.user._id
        });

        if (!ticket) {
            return res.status(404).json({ success: false, message: 'Ticket not found.' });
        }

        if (ticket.status !== 'In Progress') {
            return res.status(400).json({
                success: false,
                message: `Cannot complete a visit. Ticket is currently ${ticket.status}.`
            });
        }

        const currentVisit = ticket.visitHistory[ticket.visitHistory.length - 1];

        if (!currentVisit || currentVisit.visitStatus !== 'Incomplete') {
            return res.status(400).json({
                success: false,
                message: 'No active (incomplete) visit found to close.'
            });
        }

        // 🚧 STOCK GUARD — never let a part consumption push inventory
        // negative. Checked up front here for a friendly, named error, AND
        // re-enforced atomically in each item's own update below (qty:
        // {$gte}) so a concurrent completion touching the same item can't
        // slip through in the gap between this check and the actual write.
        if (formattedParts.length > 0) {
            const items = await Item.find({
                _id: { $in: formattedParts.map(p => p.item) },
                companyId: req.user.companyId
            }).select('qty name code').lean();
            const itemById = new Map(items.map(it => [it._id.toString(), it]));

            const insufficient = formattedParts
                .map(part => {
                    const it = itemById.get(part.item.toString());
                    const available = it?.qty || 0;
                    return (!it || available < part.quantity)
                        ? { name: it?.name || 'Unknown item', code: it?.code || '', available, requested: part.quantity }
                        : null;
                })
                .filter(Boolean);

            if (insufficient.length > 0) {
                return res.status(400).json({
                    success: false,
                    message: `Cannot complete visit — insufficient stock: ${insufficient.map(i => `${i.name} (${i.code}) has ${i.available}, needs ${i.requested}`).join('; ')}`,
                    insufficientStock: insufficient
                });
            }
        }

        // Serial number work (2 Nov review): the technician says which serial /
        // sticker each part is. partSerials = { [itemId]: { unitIds, labelIds } }.
        const { stockTracked, unlabelledInStock, unlabelledProblem, untrackedCount, checkPicked, pickRule, pickProblem, move, IN_STOCK, noSerialCheck, acknowledged, confirmBody, logSkippedSerials } = await import('../services/serialTrailService.js');
        let partSerials = req.body.partSerials;
        if (typeof partSerials === 'string') {
            try { partSerials = JSON.parse(partSerials); } catch { partSerials = {}; }
        }
        const partPicks = [];
        const partSkips = [];
        for (const part of formattedParts) {
            const stockItem = await Item.findOne({ _id: part.item, companyId: req.user.companyId }).select('qty name').lean();
            const waiting = await unlabelledInStock(req.user.companyId, part.item);
            const blocked = unlabelledProblem({ qty: part.quantity, stock: stockItem?.qty, unlabelled: waiting, name: stockItem?.name });
            if (blocked) return res.status(400).json({ success: false, message: blocked });
            const tracked = await stockTracked(req.user.companyId, part.item);
            const given = partSerials?.[String(part.item)] || {};
            if (tracked.count > 0 || given.unitIds?.length || given.labelIds?.length) {
                const checked = checkPicked(given, tracked);
                if (checked.error) return res.status(400).json({ success: false, message: `${stockItem?.name}: ${checked.error}` });
                const rule = pickRule({ qty: part.quantity, tracked: tracked.count, untracked: untrackedCount(stockItem?.qty, tracked.count, waiting) });
                const problem = pickProblem(checked.unitIds.length + checked.labelIds.length, rule);
                if (problem) return res.status(400).json({ success: false, message: `${stockItem?.name}: ${problem}` });
                partPicks.push(checked);
                const skip = noSerialCheck({ itemId: part.item, name: stockItem?.name, picked: checked.unitIds.length + checked.labelIds.length, rule, tracked: tracked.count });
                if (skip) partSkips.push(skip);
            }
        }
        if (partSkips.length && !acknowledged(req.body.acknowledgeWarnings)) return res.status(409).json(confirmBody(partSkips));

        const mediaUrls = [];
        if (req.files && req.files.length > 0) {
            req.files.forEach(file => {
                mediaUrls.push({
                    url: file.path.replace(/\\/g, '/'),
                    type: file.mimetype.startsWith('video/') ? 'video' : 'image'
                });
            });
        }

        // Deduct each item ONLY if it still has enough stock at write time —
        // each update is atomic on its own document. `deductedParts` tracks
        // what actually succeeded so the catch block below can compensate
        // (re-increment) it if anything later fails — the loop itself, or
        // ticket.save()/User.findByIdAndUpdate() after it.
        for (const part of formattedParts) {
            const result = await Item.updateOne(
                { _id: part.item, companyId: req.user.companyId, qty: { $gte: part.quantity } },
                { $inc: { qty: -part.quantity } }
            );
            if (result.modifiedCount !== 1) {
                throw new Error('Stock changed while completing this visit — please re-check available quantity and try again.');
            }
            deductedParts.push(part);
        }

        currentVisit.visitEnd = new Date();
        currentVisit.workDoneDetails = workDoneDetails;
        currentVisit.partsUsed = formattedParts;
        currentVisit.media = mediaUrls;
        currentVisit.visitStatus = 'Completed';

        if (!ticket.closure) ticket.closure = {};
        const totalMinutes = Math.round((new Date() - ticket.createdAt) / (1000 * 60));
        ticket.closure.resolutionTimeMinutes = totalMinutes;

        const previousStatus = ticket.status;
        ticket.status = 'Resolved';

        ticket.auditLog.push({
            action: `Technician finished work. Parts used: ${currentVisit.partsUsed.length}. Media attached: ${mediaUrls.length}.`,
            performedBy: {
                userId: req.user._id,
                role: req.user.role
            },
            previousStatus: previousStatus,
            newStatus: 'Resolved'
        });

        await ticket.save();

        // The serials went to this customer + ticket. The visit is already saved,
        // so a failure here is logged rather than undoing it.
        try {
            for (const pick of partPicks) {
                await move({
                    unitIds: pick.unitIds, labelIds: pick.labelIds,
                    place: { kind: 'Sold', ticketNo: ticket.tokenId, customerMobile: ticket.customer?.mobileNumber },
                    what: `Fitted on service visit ${ticket.tokenId}`, by: req.user.fullName || req.user.username || 'Technician', from: IN_STOCK,
                });
            }
        } catch (e) {
            console.error('Recording a service visit\'s serials failed:', e.message);
        }
        await logSkippedSerials(req.user.companyId, partSkips, { screen: 'Service visit', reference: ticket.tokenId, by: req.user.fullName || req.user.username || 'Technician' });

        // Free up the technician so they appear 'Available' to the dispatcher
        await User.findByIdAndUpdate(req.user._id, { currentStatus: 'Available' });

        res.status(200).json({
            success: true,
            message: 'Visit completed and ticket marked as Resolved. Waiting for customer feedback.',
            data: ticket
        });

    } catch (error) {
        // Best-effort compensation for whatever stock was actually deducted
        // before this failure — see the function comment: no transaction to
        // roll back automatically here, so this restores it manually.
        if (deductedParts.length > 0) {
            try {
                await Item.bulkWrite(deductedParts.map(p => ({
                    updateOne: {
                        filter: { _id: p.item, companyId: req.user.companyId },
                        update: { $inc: { qty: p.quantity } }
                    }
                })));
            } catch (compensationError) {
                console.error('Failed to compensate deducted stock after completeVisit error:', compensationError);
            }
        }
        console.error('Error completing visit:', error);
        const status = /stock changed/i.test(error.message || '') ? 409 : 500;
        res.status(status).json({ success: false, message: error.message || 'Server error while completing visit.' });
    }
};

// 14. Update Technician Profile (For Complaint Head)
export const updateTechnicianProfile = async (req, res) => {
    try {
        if (!req.user || !req.user.companyId) {
            return res.status(401).json({ success: false, message: 'Unauthorized' });
        }

        const { id } = req.params;
        const { serviceZone, technicianSkills } = req.body;

        // Find the technician
        const technician = await User.findOne({
            _id: id,
            companyId: req.user.companyId,
            role: 'Complaint Management Employee'
        });

        if (!technician) {
            return res.status(404).json({ success: false, message: 'Technician not found.' });
        }

        // Parse skills securely
        let finalSkills = technician.technicianSkills;
        if (technicianSkills !== undefined) {
            if (Array.isArray(technicianSkills)) {
                finalSkills = technicianSkills;
            } else if (typeof technicianSkills === 'string') {
                try {
                    finalSkills = JSON.parse(technicianSkills);
                } catch (e) {
                    finalSkills = technicianSkills.split(',').map(s => s.trim());
                }
            }
        }

        // Update fields
        if (serviceZone !== undefined) technician.serviceZone = serviceZone;
        technician.technicianSkills = finalSkills;

        await technician.save();

        res.status(200).json({
            success: true,
            message: 'Technician profile updated successfully.',
            data: {
                _id: technician._id,
                name: technician.fullName || technician.username,
                serviceZone: technician.serviceZone,
                technicianSkills: technician.technicianSkills
            }
        });

    } catch (error) {
        console.error('Error updating technician:', error);
        res.status(500).json({ success: false, message: 'Server error while updating technician.' });
    }
};