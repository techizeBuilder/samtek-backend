import mongoose from 'mongoose';

const ticketSchema = new mongoose.Schema({

    // --- 1. Core Identification ---
    tokenId: {
        type: String,
        required: true,
        unique: true,
        index: true
    },

    source: {
        type: String,
        enum: ['Call', 'WhatsApp', 'Website', 'Sales Team'],
        default: 'Website'
    },

    companyId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Company",
        required: true 
    },

    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    },

    // --- 2. Customer Information ---
    customer: {
        name: { type: String, required: true },
        mobileNumber: { type: String, required: true, index: true },
        email: { type: String }, 
        address: { type: String, required: true }
    },

    // --- 3. Machine & Issue Details ---
    machine: {
        machineType: { type: String, required: true },
        model: { type: String },
        serialNumber: { type: String },
        
        // 🔥 NEW: Added Warranty and AMC Status
        warrantyStatus: { type: String, default: 'Unknown' },
        amcStatus: { type: String, default: 'Unknown' }
    },

    issue: {
        issueType: {
            type: String,
            enum: ['Breakdown', 'Performance Issue', 'Installation', 'Training'],
            required: true
        },
        description: { type: String }
    },

    // --- 4. Priority & SLA ---
    priority: {
        level: {
            type: String,
            enum: ['Low', 'Medium', 'High'],
            default: 'Low'
        }
    },

    sla: {
        responseDeadline: { type: Date },
        resolutionDeadline: { type: Date },
        isBreached: { type: Boolean, default: false }
    },

    // --- 5. Assignment ---
    assignment: {
        technicianId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
            index: true
        },
        assignedAt: { type: Date },
        visitScheduledAt: { type: Date }
    },

    // --- 6. Service Execution ---
    visitHistory: [
        {
            technicianId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
            technicianName: { type: String }, 

            travelStart: { type: Date },
            visitStart: { type: Date },
            visitEnd: { type: Date },
            workDoneDetails: { type: String },
            partsUsed: [
                {
                    item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
                    quantity: { type: Number, default: 1, min: 1 }
                }
            ],
            media: [
                {
                    url: { type: String },
                    type: { type: String, enum: ['image', 'video'] }
                }
            ],
            visitStatus: {
                type: String,
                enum: ['Completed', 'Incomplete', 'Customer Rejected'],
                default: 'Completed'
            }
        }
    ],

    // --- 7. Status Workflow ---
    status: {
        type: String,
        enum: [
            'Unassigned',
            'Pending',
            'In Progress',
            'Pending Approval', 
            'Resolved',
            'Reopened',
            'Cancelled',
            'Closed' 
        ],
        default: 'Unassigned',
        index: true
    },

    // --- 8. Customer Closure & Feedback ---
    closure: {
        // Security row 15 G1 (8 Dec 2026): the code in the customer's approval link. Never loaded unless asked for,
        // so no staff screen can be sent it. Finding a ticket BY the code still works.
        customerToken: { type: String, index: true, select: false },
        tokenExpiresAt: { type: Date },  
        verificationEmailSent: { type: Boolean, default: false }, 
        
        digitalSignatureUrl: { type: String },

        isSatisfied: { type: Boolean },
        feedbackComments: { type: String },
        resolutionTimeMinutes: { type: Number },
        closedAt: { type: Date }
    },

    // --- 9. Audit Trail ---
    auditLog: [
        {
            action: { type: String },
            performedBy: {
                userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
                role: { type: String } 
            },
            previousStatus: { type: String },
            newStatus: { type: String },
            timestamp: { type: Date, default: Date.now }
        }
    ]

}, { timestamps: true });


ticketSchema.index({ status: 1, 'priority.level': 1 });
ticketSchema.index({ status: 1, 'sla.isBreached': 1 });
ticketSchema.index({ 'assignment.technicianId': 1, status: 1 });
ticketSchema.index({ companyId: 1, createdAt: -1 }); // feature 59: complaints by machine
ticketSchema.index({ companyId: 1, 'closure.closedAt': -1 }); // feature 60 slice 4: happy customers by date

export default mongoose.model('ServiceTicket', ticketSchema);