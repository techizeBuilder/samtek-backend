import Lead from '../models/Lead.js';
import User from '../models/User.js';
import Customer from '../models/Customer.js';
import mongoose from 'mongoose';
import ApiSettings from '../models/ApiSettings.js';
// Feature 37 (1 Dec 2026): each company's own integrations, set by its Company Admin.
import { integrationsOf, companiesWithKey, companiesWith } from '../services/integrations/companyIntegrations.js';
import { fetchIndiamartLeads, indiamartQueryIdOf, indiamartLeadFields } from '../services/integrations/indiamartLeads.js';
import { recordRun } from '../services/integrations/integrationHealth.js'; // feature 50
import { aiBotLead, addMissingAd, productMatcher, MAX_LEADS as AI_BOT_MAX } from '../services/integrations/aiBotLeads.js'; // feature 77
import { relatedOf, buyerCheck } from '../services/leads/relatedLeads.js'; // feature 51
import { isNoNumber, NO_NUMBER_MESSAGE, cleanMobile } from '../services/leads/buyerKey.js'; // F2
import { applySourceLock } from '../services/leads/sourceLock.js'; // feature 52
import { detailsLine } from '../services/leads/fieldAudit.js'; // feature 53
import { moneyOf, seesLeadMoney } from '../services/leads/leadMoney.js'; // feature 57
import { pickCampaign } from '../services/campaigns/match.js'; // feature 52
import { websiteLeadFields, googleAdsLeadFields, fetchFacebookLead, facebookLeadFields } from '../services/integrations/leadBuilders.js'; // feature 50 (b)
import { facebookBody } from '../services/integrations/facebookBody.js'; // 26 Dec 2026: Facebook's long numbers, exact
import { keepFailed, websitePayload, listFailed, retryNow, dismiss as dismissFailed, FailedLeadError } from '../services/integrations/failedLeads.js'; // feature 50 (b)
import CallLog from '../models/CallLog.js';
import GlobalAdminSettings from '../models/GlobalAdminSettings.js';
import AdminSettings from '../models/AdminSettings.js';
import Campaign from '../models/Campaign.js'; // feature 47 slice 3
import notificationService from '../services/notificationService.js';
// Feature 47 slice 1 (8 Dec 2026): lead discipline.
import { openLeadsByOwner } from '../services/salesFunnel/dashboard.js'; // feature 47 slice 2
import { autoAssignSettings, clearAutoAssignCache, crunchersOf, hasLeadsPage, DOORS, MODES as AUTO_ASSIGN_MODES, ALL as AUTO_ASSIGN_ALL, ELSE as AUTO_ASSIGN_ELSE } from '../services/leads/autoAssign.js'; // feature 49
import { onLeave, todayIndia } from '../services/kraTasks/kraCalendar.js'; // feature 49
import { isCruncher as isCruncherUser } from '../middleware/salesOwnRecords.js'; // who may move a lead
import { cleanProductPicks, PicksError } from '../services/leads/productPicks.js'; // feature 68
import { HEAD_ROLES, LeadRuleError, disciplineContext, applyLeadChange, setLeadResult, resultFilter, resultOf, rejectReasons, markContact, stampAssigned, DEFAULT_DISCIPLINE, DEFAULT_INDUSTRIES, LOST_GROUPS } from '../services/leads/leadDiscipline.js';
// Using global fetch (Node 18+)

// Kept in sync with adminSettingsController.js's DEFAULT_LEAD_REJECT_REASONS —
// used only until GlobalAdminSettings has a saved leadRejectReasons list.
const DEFAULT_LEAD_REJECT_REASONS = [
  "Payment Term Is Out Of Scope",
  "Freight Charged Are High",
  "Client Is Not Responding",
  "Client Dropped His Purchase Requirement",
  "Quoted Price Is High",
  "Purchased From Local Vendor",
  "Irrelevant Product Enquiry",
  "Low/ Retail Quantity",
  "Delivery Location Is Out Of Scope",
  "Legal Issue",
  "Junk Enquiry",
  "Payment Not Received",
  "Duplicate Leads",
  "Quoted But Delaying Decision",
  "Invalid Contact Number",
  "Not Potential",
];

// Same source Leads.jsx reads via GET /api/admin-settings (settings.leadRejectReasons),
// so a lead counted/filtered here as "Disqualified" always matches what the Leads page
// shows as disqualified (a lead whose status is one of these reject-reason labels).
// Feature 47: one reader for leads and the discipline rules (services/leads/leadDiscipline.js).
const getDisqualifyReasons = (companyId = null) => rejectReasons(companyId);

// Generate a unique leadCode safely (avoids E11000 duplicate key errors) —
// reads the real highest existing code for this company instead of a plain
// count, since a deleted lead drops the count and the next save can land on
// a code that's still in use. Scoped by companyId, matching the schema's own
// compound unique index ({ companyId, leadCode } — Lead.js). The highest
// number is compared NUMERICALLY (sorting the codes as text would rank
// "LD-9999" above "LD-10000" and keep proposing a code already in use). The
// existence-check retry loop covers a same-instant race between two creates.
async function generateLeadCode(companyId) {
  // Aggregation $match isn't auto-cast like find() is, so an id that arrives
  // as a string must be converted to an ObjectId here.
  const companyObjectId = new mongoose.Types.ObjectId(String(companyId));
  const [agg] = await Lead.aggregate([
    { $match: { companyId: companyObjectId, leadCode: /^LD-\d+$/ } },
    { $group: { _id: null, max: { $max: { $toLong: { $substrCP: ['$leadCode', 3, 20] } } } } },
  ]);
  const lastNumber = agg?.max || 0;
  let attempts = 0;
  while (attempts < 20) {
    const candidate = `LD-${String(lastNumber + 1 + attempts).padStart(4, '0')}`;
    const exists = await Lead.findOne({ companyId, leadCode: candidate }).select('_id').lean();
    if (!exists) return candidate;
    attempts++;
  }
  return `LD-${Date.now().toString().slice(-6)}`;
}

// Push-style integrations (Website/IndiaMART/Google Ads/Facebook webhooks,
// plus the background IndiaMART/IVR poll) are configured ONCE, globally, and
// each names the subset of companies that should receive what it produces
// (ApiSettings.<type>.assignedCompanyIds). A single inbound lead is therefore
// fanned out into one Lead document per selected company — never shared
// across companies, and never created for a company that wasn't selected.
//
// `assignedUserIds` on the same settings is also a flat, cross-company list
// (the picker has no per-company grouping), so the random-assignee pick for
// each company is restricted to the users that actually belong to it —
// otherwise a Samtek Biosciences lead could land on a Samtek Machinery
// salesperson's desk by chance.
//
// dedupeQuery: extra Lead filter (merged with companyId) to skip a lead
// that's already been created for that company, e.g. { indiamartQueryId }.
// buildFields(companyId): returns the rest of the Lead's fields.
// Feature 49 (10 Dec 2026): `door` says how the lead arrived (By source in auto-assign). When the company has
// auto-assign on, the old random pick from the integration's people list is skipped: the Lead save hook decides.
// Feature 50 part (b): with onError, a company whose lead can't be saved is passed to it (the webhooks keep the lead
// for retry) and the others still get theirs; without it, the error is thrown as before.
export async function fanOutLeadToCompanies({ companyIds, assignedUserIds, dedupeQuery, buildFields, door = null, onError = null }) {
  const created = [];
  for (const companyId of (companyIds || [])) {
   try {
    if (dedupeQuery) {
      const exists = await Lead.findOne({ companyId, ...dedupeQuery }).select('_id').lean();
      if (exists) continue;
    }

    const usersForCompany = (assignedUserIds || []).filter(
      (u) => u?.companyId && String(u.companyId) === String(companyId)
    );
    const autoOn = (await autoAssignSettings(companyId)).mode !== 'off';
    const assignedTo = !autoOn && usersForCompany.length > 0
      ? usersForCompany[Math.floor(Math.random() * usersForCompany.length)]._id
      : null;

    const leadCode = await generateLeadCode(companyId);
    const newLead = new Lead({ ...buildFields(companyId), leadCode, companyId, assignedTo });
    if (door) newLead.$locals.door = door;
    await newLead.save();
    created.push(newLead);
   } catch (e) {
    if (!onError) throw e;
    await onError(companyId, e);
   }
  }
  return created;
}

// Feature 50 part (b): onError for the webhooks: the company's failure is logged and its lead kept for retry.
function keepOnError(channel, info, failed, extra = {}) {
  return async (companyId, e) => {
    failed.add(String(companyId));
    console.error(`[${channel}] lead not saved for company ${companyId}, kept for retry:`, e.message);
    await recordRun({ companyIds: [companyId], channel, how: 'push', ok: false, error: `The lead could not be saved: ${e.message}`, ...extra });
    await keepFailed({ companyId, channel, error: e.message, ...info });
  };
}
const notFailed = (ids, failed) => (ids || []).filter((c) => !failed.has(String(c)));

// Create new lead
export const createLead = async (req, res) => {
  try {
    // Security row 16 (V2, 15 Dec 2026): only the Add Lead form's fields (pickCreate). Before, the whole body was kept, so a
    // Sales Employee could send "paid", "Won", amounts, another company's owner, import marks … The campaign, the ad ids
    // and the labels (features 47 / 55) were never taken and still aren't (the save hook sets them).
    const leadData = pickCreate(req.body);
    // Feature 68: the picker's picks by id, rebuilt from the database (a wrong one → 400).
    if (leadData.productPicks !== undefined) {
      try { leadData.productPicks = await cleanProductPicks(req.user.companyId?._id || req.user.companyId, leadData.productPicks); }
      catch (e) { if (e instanceof PicksError) return res.status(400).json({ success: false, message: e.message }); throw e; }
    }

    // ─── Server-side Validation ──────────────────────────────────
    const errors = [];

    // Required fields
    if (!leadData.productRequired || !leadData.productRequired.trim()) {
      errors.push('Product / Service Required field fill karein');
    }
    if (!leadData.contactPerson || !leadData.contactPerson.trim()) {
      errors.push('Contact Person fill karein');
    }
    if (!leadData.companyName || !leadData.companyName.trim()) {
      errors.push('Company Name fill karein');
    }
    if (!leadData.source || !leadData.source.trim()) {
      errors.push('Source field fill karein');
    }
    // Mobile required, email optional
    if (!leadData.mobile || !leadData.mobile.trim()) {
      errors.push('Mobile number enter karein');
    }
    // Email format
    if (leadData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(leadData.email.trim())) {
      errors.push('Sahi email format enter karein');
    }
    // Mobile: 10 digits only
    if (leadData.mobile && !/^[0-9]{10}$/.test(leadData.mobile.trim())) {
      errors.push('Mobile number sirf 10 digits ka hona chahiye');
    } else if (leadData.mobile && leadData.mobile.trim() && isNoNumber(leadData.mobile)) {
      errors.push(FAKE_NUMBER_MESSAGE); // F2 decision A: hand entry needs a real number
    }
    // Alternate mobile
    if (leadData.alternateMobile && !/^[0-9]{10}$/.test(leadData.alternateMobile.trim())) {
      errors.push('Alternate Mobile sirf 10 digits ka hona chahiye');
    }
    // Alternate email
    if (leadData.alternateEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(leadData.alternateEmail.trim())) {
      errors.push('Sahi alternate email format enter karein');
    }
    // Pincode: max 6 digits
    if (leadData.pincode && !/^[0-9]{1,6}$/.test(leadData.pincode.trim())) {
      errors.push('Pincode mein sirf numbers enter karein (max 6 digits)');
    }
    // GST: 15 alphanumeric
    if (leadData.gstNumber && !/^[0-9A-Z]{15}$/.test(leadData.gstNumber.trim().toUpperCase())) {
      errors.push('GST Number 15 characters ka hona chahiye');
    }
    // PAN: ABCDE1234F format
    if (leadData.pan && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(leadData.pan.trim().toUpperCase())) {
      errors.push('PAN format sahi nahi hai (e.g. ABCDE1234F)');
    }
    // Text-only fields
    const textOnlyFields = { contactPerson: 'Contact Person', designation: 'Designation', state: 'State', city: 'City', profile: 'Profile' };
    for (const [field, label] of Object.entries(textOnlyFields)) {
      if (leadData[field] && /[0-9]/.test(leadData[field])) {
        errors.push(`${label} mein sirf text enter karein (numbers allowed nahi)`);
      }
    }

    if (errors.length > 0) {
      return res.status(400).json({ success: false, message: errors[0], errors });
    }
    // F1 (19 Dec 2026): the form's "Enquiry Received Date" is a day ("2026-12-19"). Today → now (the real time); a past
    // day → 12:00 India time; a future day refused. A full date-time is kept as sent. It was saved as midnight UTC (5:30 AM).
    let leadDateIn;
    if (leadData.enquiryDate) {
      const raw = String(leadData.enquiryDate).trim();
      const todayIn = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        const asDay = new Date(`${raw}T00:00:00Z`); // "2026-02-31" would roll over to 3 March: refused instead
        if (Number.isNaN(asDay.getTime()) || asDay.toISOString().slice(0, 10) !== raw) return res.status(400).json({ success: false, message: 'The enquiry date is not a valid date.' });
        if (raw > todayIn) return res.status(400).json({ success: false, message: 'The lead date cannot be in the future.' });
        leadDateIn = raw === todayIn ? new Date() : new Date(`${raw}T12:00:00+05:30`);
      } else {
        const d = new Date(raw);
        if (Number.isNaN(d.getTime())) return res.status(400).json({ success: false, message: 'The enquiry date is not a valid date.' });
        if (d.getTime() > Date.now() + 60000) return res.status(400).json({ success: false, message: 'The lead date cannot be in the future.' });
        leadDateIn = d;
      }
    }
    // Security row 16 (V2): the owner is someone the form's list offers: an active person of this company in the list's
    // roles (getAssignableUsers), or with the Leads page. No owner sent = the person adding it, as before.
    if (leadData.assignedTo) {
      const owner = /^[0-9a-f]{24}$/i.test(String(leadData.assignedTo))
        ? await User.collection.findOne({ _id: new mongoose.Types.ObjectId(String(leadData.assignedTo)), companyId: { $in: [new mongoose.Types.ObjectId(String(req.user.companyId)), String(req.user.companyId)] }, isActive: true }, { projection: { role: 1, permissions: 1 } }) : null;
      if (!owner || !(OWNER_ROLES.includes(owner.role) || hasLeadsPage(owner))) {
        return res.status(400).json({ success: false, message: 'Pick the owner from the list.' });
      }
    }
    // ─────────────────────────────────────────────────────────────

    // Auto-generate lead code (e.g., LD-0001)
    const leadCode = await generateLeadCode(req.user.companyId);

    const newLead = new Lead({
      ...leadData,
      leadCode,
      companyId: req.user.companyId,
      assignedTo: leadData.assignedTo || req.user._id,
      // Frontend's "Enquiry Received Date" field (enquiryDate) maps onto the
      // schema's leadDate — that field doesn't exist on Lead, so without this
      // it would be silently dropped and leadDate would default to "now".
      leadDate: leadDateIn, // F1: see above (undefined → the schema's default, now)
      history: [{
        action: 'Lead Created',
        notes: 'Initial lead entry',
        performedBy: req.user._id
      }]
    });

    await newLead.save();

    // 🔔 Notify Sales Head when new lead created
    try {
      await notificationService.triggerSalesNotification({
        action: 'lead_created',
        orderData: { _id: newLead._id, leadCode: newLead.leadCode, companyName: newLead.companyName },
        targetCompanyId: req.user.companyId,
      });
    } catch (e) { console.error('Lead create notification error:', e); }

    res.status(201).json({ success: true, message: 'Lead created successfully', lead: newLead });
  } catch (error) {
    console.error('Error creating lead:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// Get all leads for a company with filtering
// 16 Dec 2026 (the client: "YouTube source doesn't filter"): the list's filters, checked one by one.
//   Source: the lead's source with case and spaces ignored (sourceKey, as the Sales Funnel and campaigns compare) —
//   production's list says "Youtube" / "IndiaMART" while its leads say "YouTube" / "IndiaMart".
//   Dates: whole days in India time (a picked day was taken as 05:30 India time, so one day found nothing).
//   Search / state / city: typed text is plain text (a "+" or a bracket gave a server error); a mobile with +91 also
//   finds the 10-digit number.
const escRe = (s) => String(s ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const sourceRe = (s) => new RegExp(`^\\s*${String(s).trim().split(/\s+/).map(escRe).join('\\s+')}\\s*$`, 'i');
const IST_DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayStartIST = (v) => (IST_DAY.test(String(v)) ? new Date(`${v}T00:00:00+05:30`) : new Date(v));
const dayEndIST = (v) => (IST_DAY.test(String(v)) ? new Date(`${v}T23:59:59.999+05:30`) : new Date(v));
// Feature 72 (17 Dec 2026): "today" for the follow-up tabs and cards is the India day, as follow-up dates are saved
// (India midnight). The server's own clock (setHours) is UTC on production: today ran 05:30–05:30 India time, so a lead
// moved to tomorrow still counted as today. → { today, tomorrow } as Dates.
const followUpDays = () => { const today = dayStartIST(todayIndia()); return { today, tomorrow: new Date(today.getTime() + 86400000) }; };
// Feature 72: a new lead = nobody has changed its stage or its status yet (decision D), and it is open.
const NEW_LEAD = { status: 'New', stage: { $in: ['N/A', '', null] } };

// GET /api/leads/sources-in-use: every source written on the company's leads (for the list's Source filter, next to
// the company's source list). One index walk (companyId + source).
export const getLeadSourcesInUse = async (req, res) => {
  try {
    const list = await Lead.distinct('source', { companyId: req.user.companyId });
    res.json({ success: true, sources: list.map((s) => String(s ?? '').trim()).filter(Boolean) });
  } catch (error) {
    console.error('Error fetching lead sources in use:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

export const getLeads = async (req, res) => {
  try {
    const {
      status,
      stage,
      assignedTo,
      search,
      page = 1,
      limit = 20,
      sortBy = 'createdAt',
      order = 'desc',
      state,
      city,
      source,
      customerType,
      enquiryDateFrom,
      enquiryDateTo,
      nextFollowUpDateFrom,
      nextFollowUpDateTo,
      leadStatus,
      paymentCheckRequested,
      paymentCheckStatusFilter
    } = req.query;

    let parsedLimit = parseInt(limit);
    if (paymentCheckRequested === 'true' && !req.query.limit) {
      parsedLimit = 1000;
    }
    const parsedPage = parseInt(page) || 1;
    const skip = (parsedPage - 1) * parsedLimit;

    const query = { companyId: req.user.companyId };
    const andConditions = [];

    if (paymentCheckRequested === 'true') {
      // Payment Verifications' own status filter (Paid/Pending/Partially
      // Paid/Rejected) narrows further than the base "has a payment check
      // request at all" set.
      if (paymentCheckStatusFilter && paymentCheckStatusFilter !== 'all') {
        query.paymentCheckStatus = paymentCheckStatusFilter;
      } else {
        query.paymentCheckStatus = { $in: ['Pending', 'Paid', 'Partially Paid', 'Rejected'] };
      }
    }

    // ðŸŽ¯ NEW ROLE-BASED ACCESS CONTROL
    const currentUser = await User.findById(req.user._id).populate('designationId');
    
    // Check if user is Cruncher (can see ALL leads + assign)
    const isCruncher = currentUser?.designationId?.name === 'Cruncher' || 
                      currentUser?.designation?.name === 'Cruncher' ||
                      (currentUser?.role === 'Sales Employee' && currentUser?.designation === 'Cruncher');
    
    // Check if user is Sales Head (can see ALL leads + assign)
    const isSalesHead = ['Sales Head', 'Manager', 'Super Admin', 'Superadmin'].includes(req.user.role);
    
    // Check if user is Accounts (for payment verification)
    const isAccounts = ['Accounts', 'Accounts Head', 'Account Employee', 'Finance Manager'].includes(req.user.role);
    
    // Check if user is regular Sales Employee (can see ONLY assigned leads)
    const isSalesEmployee = ['Sales', 'Sales Employee'].includes(req.user.role) && !isCruncher;

    console.log(`ðŸ” Lead Access Control - User: ${req.user.username}, Role: ${req.user.role}, Designation: ${currentUser?.designationId?.name || currentUser?.designation}, isCruncher: ${isCruncher}, isSalesHead: ${isSalesHead}, isSalesEmployee: ${isSalesEmployee}`);

    // ðŸš« VISIBILITY RULES:
    // - Cruncher: Can see ALL leads
    // - Sales Head: Can see ALL leads  
    // - Sales Employee (Non-Cruncher): Can see ONLY assigned leads
    // - Accounts: Can see leads sent to account
    
    if (isSalesEmployee && !isCruncher) {
      // Sales Employee (Non-Cruncher) - Only assigned leads
      andConditions.push({ 
        $or: [
          { assignedTo: req.user._id }, 
          { observer: req.user._id }
        ] 
      });
      console.log(`ðŸ”’ Restricted access for Sales Employee: ${req.user.username} - Only assigned leads`);
    } else if (isAccounts && !isSalesHead) {
      // Accounts can see leads sent to account or payment check requested
      andConditions.push({
        $or: [
          { sentToAccount: true },
          { paymentCheckStatus: { $in: ['Pending', 'Paid', 'Partially Paid', 'Rejected'] } }
        ]
      });
      console.log(`ðŸ’° Accounts access for: ${req.user.username} - Payment related leads only`);
    }
    // Cruncher and Sales Head get full access (no additional conditions)

    // Basic filters
    if (status && status !== 'all' && status !== 'All Active Leads') {
      if (status === "Unassigned Leads") {
        // Cruncher/Sales Head sees leads with no assignee — IndiaMART + other unassigned
        query.assignedTo = { $in: [null, undefined] };
      } else if (status === "Today's Follow-up") {
        const { today, tomorrow } = followUpDays(); // feature 72: India days
        query.nextFollowUpDate = { $gte: today, $lt: tomorrow };
      } else if (status === "Pending Follow-up") {
        const { today } = followUpDays();
        query.nextFollowUpDate = { $lt: today };
      } else if (status === "Upcoming Follow-up") {
        const { tomorrow } = followUpDays();
        query.nextFollowUpDate = { $gte: tomorrow };
      } else if (status === "Lead Observer") {
        query.observer = req.user._id;
      } else if (status === "Customer") {
        query.customerType = 'Customer';
      } else if (status === "Dealer") {
        query.customerType = 'Dealer';
      } else if (status === "New Leads") {
        Object.assign(query, NEW_LEAD); // feature 72: stage and status untouched, open
        andConditions.push(resultFilter('Open', await getDisqualifyReasons(req.user.companyId)));
      } else if (status === "Disqualified" || status === "Lost") {
        andConditions.push(resultFilter('Lost', await getDisqualifyReasons(req.user.companyId))); // feature 47
      } else if (status === "Nurture") {
        andConditions.push(resultFilter('Nurture'));
      } else {
        query.status = status;
      }
    }

    if (stage && stage !== 'all') query.stage = stage;
    if (assignedTo && assignedTo !== 'all') {
      if (assignedTo.toLowerCase() === 'unassigned') {
        query.assignedTo = { $in: [null, undefined] };
      } else {
        query.assignedTo = assignedTo;
      }
    }

    // Advanced filters
    if (state) query.state = { $regex: escRe(state), $options: 'i' };
    if (city) query.city = { $regex: escRe(city), $options: 'i' };
    if (source && String(source).trim()) query.source = sourceRe(source); // any case / spaces (16 Dec)
    if (customerType) query.customerType = customerType;
    // Feature 77: the AI Bot's leads — by the AI's label, or every lead the bot delivered ("any").
    const aiLabelQ = String(req.query.aiLabel || '');
    if (['Hot', 'Warm', 'Cold'].includes(aiLabelQ)) query.aiLabel = aiLabelQ;
    else if (aiLabelQ === 'any') query.viaBot = true;
    // Feature 65: one import's leads (the import page's "See in Leads"), whatever their result.
    const importFilter = /^[0-9a-f]{24}$/i.test(String(req.query.leadImport || '')) ? new mongoose.Types.ObjectId(String(req.query.leadImport)) : null;
    if (importFilter) query.leadImport = importFilter;
    // Advanced Filters' Lead Status (Hot/Warm/Cold/Pending/Star Lead/Followup)
    // — independent of the tab bar's status special-cases above, and takes
    // precedence over whatever tab set query.status if both are active.
    if (leadStatus) query.status = leadStatus;

    // Feature 45 (5 Dec 2026): the open-work tabs don't show disqualified leads (with the old system's 12,695 they
    // would be mostly dead leads). They stay in the Disqualified tab; a search still finds any lead.
    const OPEN_TABS = ['All Active Leads', 'Unassigned Leads', "Today's Follow-up", 'Pending Follow-up', 'Upcoming Follow-up'];
    // Feature 47: "open" is the lead's result (Open), so Lost, Nurture and Won leads stay out of these tabs.
    if ((!status || OPEN_TABS.includes(status)) && query.status === undefined && !String(search || '').trim() && !importFilter) {
      andConditions.push(resultFilter('Open', await getDisqualifyReasons(req.user.companyId)));
    }

    // Date range filters — "Enquiry Date" in the UI maps to the Lead
    // schema's leadDate field (there is no separate enquiryDate field).
    if (enquiryDateFrom || enquiryDateTo) {
      query.leadDate = {};
      if (enquiryDateFrom) query.leadDate.$gte = dayStartIST(enquiryDateFrom); // whole days, India time (16 Dec)
      if (enquiryDateTo) query.leadDate.$lte = dayEndIST(enquiryDateTo);
    }

    if (nextFollowUpDateFrom || nextFollowUpDateTo) {
      query.nextFollowUpDate = {};
      if (nextFollowUpDateFrom) query.nextFollowUpDate.$gte = dayStartIST(nextFollowUpDateFrom); // whole days, India time (16 Dec)
      if (nextFollowUpDateTo) query.nextFollowUpDate.$lte = dayEndIST(nextFollowUpDateTo);
    }

    if (search) {
      // Plain text, never a pattern (16 Dec); a mobile typed with +91 / spaces also finds its last 10 digits.
      const s = escRe(String(search).trim());
      const digits = String(search).replace(/\D/g, '');
      andConditions.push({
        $or: [
          { companyName: { $regex: s, $options: 'i' } },
          { contactPerson: { $regex: s, $options: 'i' } },
          { mobile: { $regex: s, $options: 'i' } },
          ...(digits.length >= 10 ? [{ mobile: { $regex: escRe(digits.slice(-10)) } }] : []),
          { email: { $regex: s, $options: 'i' } },
          { leadCode: { $regex: s, $options: 'i' } },
          ...(/^\d+$/.test(String(search).trim()) ? [{ legacyLeadId: Number(String(search).trim()) }] : []), // the old system's lead number (feature 45)
          { productRequired: { $regex: s, $options: 'i' } },
          ...['campaignName', 'adSetName', 'adName', 'formName'].map((k) => ({ [`adRef.${k}`]: { $regex: s, $options: 'i' } })) // the ad it came from (26 Dec 2026)
        ]
      });
    }

    if (andConditions.length > 0) {
      query.$and = andConditions;
    }

    // Sorting
    let sortOptions = {};
    if (paymentCheckRequested === 'true') {
      // Payment verifications queue: newest request first (LIFO)
      sortOptions.paymentCheckRequestedAt = -1;
      sortOptions.createdAt = -1;
    } else if (sortBy === 'date' || sortBy === 'createdAt') {
      sortOptions.createdAt = order === 'asc' ? 1 : -1;
    } else if (sortBy === 'value') {
      sortOptions.dealValue = order === 'asc' ? 1 : -1;
    } else {
      sortOptions[sortBy] = order === 'asc' ? 1 : -1;
    }

    const [leadsDocs, total] = await Promise.all([
      Lead.find(query)
        .select('-quotation -deliveryEstimateHistory') // the estimate history is only for the estimate dialog (2026-11-18)
        .populate('assignedTo', 'fullName username')
        .populate('observer', 'fullName username')
        .populate('history.performedBy', 'fullName username')
        .sort(sortOptions)
        .skip(skip)
        .limit(parsedLimit),
      Lead.countDocuments(query),
    ]);

    // Efficiently check which leads have a quotation
    const leadIds = leadsDocs.map(l => l._id);
    const quotes = await Lead.find({ _id: { $in: leadIds }, quotation: { $exists: true, $ne: "" } }).select('_id');
    const quoteSet = new Set(quotes.map(q => q._id.toString()));

    // Efficiently check Order Form status per lead (Not Filled / Submitted / Returned) —
    // drives the "Fill Order Form" button on the Leads page. No field stored on Lead
    // itself; computed here the same way hasQuotation is, to avoid a second source of truth.
    const OrderForm = (await import('../models/OrderForm.js')).default;
    const forms = await OrderForm.find({ leadId: { $in: leadIds } }).select('leadId status');
    const formStatusMap = new Map(forms.map(f => [f.leadId.toString(), f.status]));

    // How many times a quotation has been sent per lead — powers the count
    // badge next to "View" on the Leads page. Computed from the separate
    // LeadQuotationHistory log (see sendQuotationEmailHandler in
    // salesController.js), not stored on Lead itself.
    const LeadQuotationHistory = (await import('../models/LeadQuotationHistory.js')).default;
    const quotationCountsAgg = await LeadQuotationHistory.aggregate([
      { $match: { leadId: { $in: leadIds } } },
      { $group: { _id: '$leadId', count: { $sum: 1 } } },
    ]);
    const quotationCountMap = new Map(quotationCountsAgg.map(q => [q._id.toString(), q.count]));

    // R&D product requests raised from a lead card — drives the colour of the
    // "Add Request" pill on the Leads page. leadIds is already company-scoped
    // upstream, and SalesItemRequest is indexed on leadId.
    const SalesItemRequest = (await import('../models/SalesItemRequest.js')).default;
    const itemReqAgg = await SalesItemRequest.aggregate([
      { $match: { leadId: { $in: leadIds } } },
      { $group: { _id: { leadId: '$leadId', status: '$status' }, count: { $sum: 1 } } },
    ]);
    const itemReqMap = new Map();
    itemReqAgg.forEach(({ _id, count }) => {
      const k = _id.leadId.toString();
      const entry = itemReqMap.get(k) || { Pending: 0, Approved: 0, Rejected: 0 };
      entry[_id.status] = count;
      itemReqMap.set(k, entry);
    });

    // Feature 51: how many later leads the same buyer has ("Came again N"), one query for the page's buyers.
    const pageKeys = [...new Set(leadsDocs.map((l) => l.mobileKey).filter(Boolean))];
    const sameBuyer = pageKeys.length
      ? await Lead.find({ companyId: new mongoose.Types.ObjectId(String(req.user.companyId)), mobileKey: { $in: pageKeys } }).select('mobileKey createdAt').lean()
      : [];

    // Feature 57: the Money strip, only for those who may see it, never on the payment lists. A failure leaves it out.
    const moneyIds = paymentCheckRequested === 'true' ? [] : leadsDocs.filter((l) => seesLeadMoney(req.user, l)).map((l) => l._id);
    let money = new Map();
    try { money = await moneyOf(req.user.companyId, moneyIds, { quoted: quoteSet }); }
    catch (e) { console.error('[leads] money strip failed:', e.message); }

    const leads = leadsDocs.map(l => {
      const doc = l.toObject();
      const idStr = doc._id.toString();
      if (money.has(idStr)) doc.money = money.get(idStr);
      doc.laterCount = doc.mobileKey ? sameBuyer.filter((x) => x.mobileKey === doc.mobileKey && x.createdAt > doc.createdAt).length : 0;
      doc.hasQuotation = quoteSet.has(idStr);
      doc.orderFormStatus = formStatusMap.get(idStr) || null;
      // Fallback to 1 for leads that already had a quotation sent before this
      // history log existed — so the count never reads as 0 when a quotation
      // is clearly present.
      doc.quotationCount = quotationCountMap.get(idStr) || (doc.hasQuotation ? 1 : 0);
      // Pending wins (still waiting on R&D); then Rejected (needs a re-request)
      // over Approved (done, no action); Approved only when every request is approved.
      const ir = itemReqMap.get(idStr);
      doc.itemRequestCounts = ir || { Pending: 0, Approved: 0, Rejected: 0 };
      doc.itemRequestStatus = !ir ? null
        : ir.Pending > 0 ? 'Pending'
        : ir.Rejected > 0 ? 'Rejected'
        : 'Approved';
      return doc;
    });

    // Payment Verifications' 4 stat cards (Total/Pending/Verified/Rejected)
    // need to reflect every payment-check-requested lead, not just the
    // current page — computed here via a small aggregate, independent of
    // paymentCheckStatusFilter, same "always show all statuses" convention
    // used by the Orders/Job Cards stat bars elsewhere in this app.
    let paymentCheckSummary;
    if (paymentCheckRequested === 'true') {
      const statusAgg = await Lead.aggregate([
        { $match: { companyId: new mongoose.Types.ObjectId(req.user.companyId), paymentCheckStatus: { $in: ['Pending', 'Paid', 'Partially Paid', 'Rejected'] } } },
        { $group: { _id: '$paymentCheckStatus', count: { $sum: 1 } } },
      ]);
      const countFrom = (key) => (statusAgg.find(a => a._id === key)?.count) || 0;
      paymentCheckSummary = {
        total: statusAgg.reduce((sum, a) => sum + a.count, 0),
        pending: countFrom('Pending'),
        verified: countFrom('Paid') + countFrom('Partially Paid'),
        rejected: countFrom('Rejected'),
      };
    }

    res.json({
      success: true,
      count: leads.length,
      leads,
      pagination: { page: parsedPage, limit: parsedLimit, total, pages: Math.ceil(total / parsedLimit) },
      ...(paymentCheckSummary ? { paymentCheckSummary } : {}),
    });
  } catch (error) {
    console.error('Error fetching leads:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// Lead counts for the Sales Dashboard's "Leads Overview" cards — reuses the exact
// same role-based visibility rules as getLeads (Sales Employee sees only their
// assigned/observed leads; Cruncher/Sales Head see the whole company) and the same
// status/date semantics as the Leads page tabs (Won, Disqualified, Today's Follow-up),
// so each card's count matches what the user lands on after clicking through.
export const getLeadDashboardStats = async (req, res) => {
  try {
    const currentUser = await User.findById(req.user._id).populate('designationId');
    const isCruncher = currentUser?.designationId?.name === 'Cruncher' ||
                      currentUser?.designation?.name === 'Cruncher' ||
                      (currentUser?.role === 'Sales Employee' && currentUser?.designation === 'Cruncher');
    const isSalesEmployee = ['Sales', 'Sales Employee'].includes(req.user.role) && !isCruncher;
    const isSalesHead = ['Sales Head', 'Manager', 'Super Admin', 'Superadmin'].includes(req.user.role);
    const isAccounts = ['Accounts', 'Accounts Head', 'Account Employee', 'Finance Manager'].includes(req.user.role);

    const query = { companyId: req.user.companyId };
    if (isSalesEmployee) {
      query.$or = [{ assignedTo: req.user._id }, { observer: req.user._id }];
    } else if (isAccounts && !isSalesHead) {
      // 5 Dec 2026: the same rule as getLeads, so the Leads page's tab counts match its lists for Accounts too.
      query.$or = [{ sentToAccount: true }, { paymentCheckStatus: { $in: ['Pending', 'Paid', 'Partially Paid', 'Rejected'] } }];
    }
    // Cruncher / Sales Head / other roles: full company visibility (same as getLeads)

    const { today, tomorrow } = followUpDays(); // feature 72: India days, the same as the tabs

    const disqualifyReasons = await getDisqualifyReasons(req.user.companyId);
    // Feature 45 (5 Dec 2026): like the tabs, the active and follow-up cards leave disqualified leads out.
    // Feature 47: by the lead's result (Open); Lost and Nurture have their own counts.
    const withResult = (r) => ({ ...query, $and: [...(query.$and || []), resultFilter(r, disqualifyReasons)] });
    const active = withResult('Open');

    // 5 Dec 2026: also every Leads-page tab's count (the tab bar shows them), each with its tab's own rule.
    const [total, won, disqualified, todayFollowUp, pendingFollowUp, upcomingFollowUp, unassigned, newLeads, observer, customer, dealer] = await Promise.all([
      Lead.countDocuments(active),
      Lead.countDocuments({ ...query, status: 'Won' }),
      Lead.countDocuments(withResult('Lost')),
      Lead.countDocuments({ ...active, nextFollowUpDate: { $gte: today, $lt: tomorrow } }),
      Lead.countDocuments({ ...active, nextFollowUpDate: { $lt: today } }),
      Lead.countDocuments({ ...active, nextFollowUpDate: { $gte: tomorrow } }),
      Lead.countDocuments({ ...active, assignedTo: { $in: [null, undefined] } }),
      Lead.countDocuments({ ...active, ...NEW_LEAD }), // feature 72: the New Leads tab's rule
      Lead.countDocuments({ ...query, observer: req.user._id }),
      Lead.countDocuments({ ...query, customerType: 'Customer' }),
      Lead.countDocuments({ ...query, customerType: 'Dealer' }),
    ]);
    const nurture = await Lead.countDocuments(withResult('Nurture'));

    res.json({
      success: true,
      stats: { total, won, disqualified, lost: disqualified, nurture, todayFollowUp, pendingFollowUp, upcomingFollowUp, unassigned, newLeads, observer, customer, dealer },
    });
  } catch (error) {
    console.error('Error fetching lead dashboard stats:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// Get single lead by ID
export const getLeadById = async (req, res) => {
  try {
    // 1 Dec 2026 (feature 37): a malformed id is "not found", not a 500 (GET /leads/api-settings, a
    // removed address, now falls through to here).
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: 'Lead not found' });
    const lead = await Lead.findById(req.params.id)
      .populate('assignedTo', 'fullName username')
      .populate('observer', 'fullName username')
      .populate('history.performedBy', 'fullName username');

    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });
    res.json({ success: true, lead });
  } catch (error) {
    console.error('Error fetching lead:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// Get only the quotation PDF for a lead (lightweight endpoint) — always the
// latest one, same as before this feature; unaffected by quotation history.
export const getLeadQuotation = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id).select('quotation leadCode');
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });
    if (!lead.quotation) return res.status(404).json({ success: false, message: 'No quotation found for this lead' });
    res.json({ success: true, quotation: lead.quotation, leadCode: lead.leadCode });
  } catch (error) {
    console.error('Error fetching lead quotation:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// List every quotation ever sent for a lead (metadata only, no PDF content —
// keeps this list call light even with many sends). Powers the "View All
// Quotations" history modal on both Leads.jsx and Quotation.jsx.
export const getLeadQuotationHistory = async (req, res) => {
  try {
    const LeadQuotationHistory = (await import('../models/LeadQuotationHistory.js')).default;
    const history = await LeadQuotationHistory.find({ leadId: req.params.id })
      .select('-quotation')
      .populate('sentBy', 'fullName username')
      .sort({ sentAt: -1 });
    res.json({ success: true, history });
  } catch (error) {
    console.error('Error fetching lead quotation history:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// Fetch one specific past quotation's full PDF content, on demand — only
// called when the user actually opens that entry from the history list.
export const getLeadQuotationHistoryItem = async (req, res) => {
  try {
    const LeadQuotationHistory = (await import('../models/LeadQuotationHistory.js')).default;
    const entry = await LeadQuotationHistory.findOne({ _id: req.params.historyId, leadId: req.params.id }).select('quotation leadCode sentAt');
    if (!entry) return res.status(404).json({ success: false, message: 'Quotation history entry not found' });
    res.json({ success: true, quotation: entry.quotation, leadCode: entry.leadCode, sentAt: entry.sentAt });
  } catch (error) {
    console.error('Error fetching lead quotation history item:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// Update lead
// Feature 47 (8 Dec 2026): what a screen may change on a lead. Before, the whole body was copied onto the lead, so
// a request could also set its company, code, payment check, documents or history.
const LEAD_EDITABLE = [
  'companyName', 'country', 'contactPerson', 'designation', 'mobile', 'alternateMobile', 'phone', 'alternatePhone',
  'email', 'alternateEmail', 'address', 'state', 'city', 'pincode', 'customerType', 'gstNumber', 'pan', 'iec', 'tan',
  'cin', 'website', 'profile', 'reference', 'productRequired', 'describeRequirements', 'industry', 'capacity', 'budget',
  'purchaseTimeline', 'source', 'assignedTo', 'assignReason', 'observer', 'status', 'stage', 'nextFollowUpDate', 'notes',
  'contacts', 'closureDate', 'dealValue', 'leadDate', 'qualification', 'quotationItems', 'quotationCharges',
  'productPicks', // feature 68: checked and rebuilt by cleanProductPicks before saving
];
// F2 (21 Dec 2026): a lead with no number (none, or a made-up 0000000000 … 9999999999) can't be Won or sent for a
// payment: the customer and the order need a number. docs/client-features-2026-12/lead-no-number-logic-2026-12-21.md
const noNumber = (res) => res.status(400).json({ success: false, message: NO_NUMBER_MESSAGE });
const FAKE_NUMBER_MESSAGE = "This isn't a real mobile number (one digit repeated). Leave it empty if the buyer gave none.";

const pickEditable = (body = {}) => Object.fromEntries(LEAD_EDITABLE.filter((k) => body[k] !== undefined).map((k) => [k, body[k]]));
// Security row 16 (V2, 15 Dec 2026): a new lead's fields — the edit's list without the outcome / money / second-owner
// fields the Add Lead form never sends, plus its enquiry date (saved as the lead date).
const NOT_ON_CREATE = ['status', 'stage', 'closureDate', 'dealValue', 'observer', 'assignReason', 'qualification', 'quotationItems', 'quotationCharges', 'leadDate'];
const LEAD_CREATE = [...LEAD_EDITABLE.filter((k) => !NOT_ON_CREATE.includes(k)), 'enquiryDate'];
const pickCreate = (body) => { const b = body && typeof body === 'object' ? body : {}; return Object.fromEntries(LEAD_CREATE.filter((k) => b[k] !== undefined).map((k) => [k, b[k]])); };
const OWNER_ROLES = ['Sales', 'Sales Employee', 'Sales Head', 'Manager', 'HR-Admin']; // the Add Lead owner list (getAssignableUsers)
const ruleError = (res, e) => res.status(e.status).json({ success: false, message: e.message });

export const updateLead = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id);
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });

    const updates = pickEditable(req.body);
    // F2: a number can be changed or added, never removed; a new one is 10 digits and real. The same value sent back
    // (an old spelling) is accepted as it is.
    if (updates.mobile !== undefined) {
      // Cleaned first (feature 51: "+91 98765-43210" → 9876543210), then checked (f53-audit found the order, 21 Dec).
      const m = String(cleanMobile(String(updates.mobile ?? '')) ?? '').trim();
      if (!m) {
        if (!isNoNumber(lead.mobile)) return res.status(400).json({ success: false, message: "A lead's mobile number can be changed, not removed." });
        if (lead.mobile) updates.mobile = ''; else delete updates.mobile; // a made-up one is emptied by the save hook
      } else if (m !== String(lead.mobile || '').trim()) {
        if (!/^[0-9]{10}$/.test(m)) return res.status(400).json({ success: false, message: 'Mobile number sirf 10 digits ka hona chahiye' });
        if (isNoNumber(m)) return res.status(400).json({ success: false, message: FAKE_NUMBER_MESSAGE });
        updates.mobile = m;
      } else delete updates.mobile;
    }
    // Feature 68: the picker's picks by id, rebuilt from the database (a wrong one → 400).
    if (updates.productPicks !== undefined) {
      try { updates.productPicks = await cleanProductPicks(lead.companyId, updates.productPicks); }
      catch (e) { if (e instanceof PicksError) return res.status(400).json({ success: false, message: e.message }); throw e; }
    }

    // Browser test 14 Dec (the user): only a head or a Cruncher gives a lead to someone (the lead card's list is theirs
    // only). The same owner sent back is fine.
    const moves = updates.assignedTo !== undefined && String(updates.assignedTo || '') !== String(lead.assignedTo || '');
    const byCruncher = moves && !HEAD_ROLES.includes(req.user.role) && await isCruncherUser(req.user);
    if (moves && !HEAD_ROLES.includes(req.user.role) && !byCruncher) {
      return res.status(403).json({ success: false, message: 'Only the Sales Head can give a lead to someone else.' });
    }

    // Feature 52: the source and lead date are locked; a head's correction is recorded (old → new). A non-head's real
    // change refuses the whole save, before anything is changed.
    let lock;
    try { lock = applySourceLock(lead, updates, req.user); } catch (e) { if (e instanceof LeadRuleError) return ruleError(res, e); throw e; }
    for (const line of lock.lines) lead.history.push(line);
    if (lock.sourceChanged && lead.campaignBy !== 'hand') {
      // The automatic campaign follows the corrected source (a hand-picked one stays).
      const before = lead.campaignId ? String(lead.campaignId) : '';
      lead.campaignId = undefined; lead.campaignBy = undefined; lead.campaignAt = undefined;
      lead.source = updates.source;
      await pickCampaign(lead);
      const after = lead.campaignId ? String(lead.campaignId) : '';
      if (after !== before) {
        const name = after ? (await Campaign.findById(after).select('name').lean())?.name || 'a campaign' : 'No campaign';
        lead.history.push({ action: 'Campaign Changed', notes: `${name} (source corrected)`, performedBy: req.user._id, byName: req.user.fullName || req.user.username });
      }
    }

    // Deal Won requires Accounts-verified payment (full or partial) — same rule as markLeadAsWon
    const wantsWon = (updates.status === 'Won' && lead.status !== 'Won') ||
                     (updates.stage === 'Deal Won' && lead.stage !== 'Deal Won');
    if (wantsWon && isNoNumber(updates.mobile ?? lead.mobile)) return noNumber(res); // F2 decision D
    if (wantsWon && lead.paymentCheckStatus !== 'Paid' && lead.paymentCheckStatus !== 'Partially Paid') {
      return res.status(400).json({ success: false, message: 'Deal cannot be won until payment is verified by Accounts (partial payment is also accepted).' });
    }

    // Log history if status changed
    if (updates.status && updates.status !== lead.status) {
      lead.history.push({
        action: 'Lead Status Updated',
        notes: `Lead status changed from '${lead.status || 'N/A'}' to '${updates.status}'`,
        performedBy: req.user._id
      });
    }

    // Log history if stage changed
    if (updates.stage && updates.stage !== lead.stage) {
      lead.history.push({
        action: 'Lead Stage Updated',
        notes: `Lead stage changed from '${lead.stage || 'N/A'}' to '${updates.stage}'`,
        performedBy: req.user._id
      });
    }

    // Log history if notes are added
    if (updates.notes && Array.isArray(updates.notes) && updates.notes.length > (lead.notes || []).length) {
      const newNote = updates.notes[updates.notes.length - 1];
      lead.history.push({
        action: 'Note Added',
        notes: `Added note: "${newNote.content}"`,
        performedBy: req.user._id
      });
    }

    // Check if lead is being assigned to a new person
    const isNewAssignment = updates.assignedTo && String(updates.assignedTo) !== String(lead.assignedTo);

    // Feature 47: result, owner, stage, follow-up date and qualification follow the discipline rules.
    try {
      // A cruncher passing on their own lead is doing their job: no reason asked (the user, 14 Dec).
      const passesOn = byCruncher && !!lead.assignedTo && String(lead.assignedTo) === String(req.user._id);
      await applyLeadChange(lead, updates, req.user, { ...(await disciplineContext(lead.companyId)), passesOn });
    } catch (e) { if (e instanceof LeadRuleError) return ruleError(res, e); throw e; }
    if (updates.status === 'Won' && lead.status !== 'Won') lead.result = 'Won';

    // Feature 53: old → new for the important fields (one line per save; long text only "edited").
    const details = detailsLine(lead, updates, req.user);
    if (details) lead.history.push(details);

    Object.assign(lead, updates);
    await lead.save();

    // 🔔 Notify if lead assigned to someone
    if (isNewAssignment) {
      try {
        await notificationService.triggerSalesNotification({
          action: 'lead_assigned',
          orderData: { _id: lead._id, leadCode: lead.leadCode, assignedTo: lead.assignedTo },
          targetCompanyId: req.user.companyId,
        });
      } catch (e) { console.error('Lead assign notification error:', e); }
    }


    res.json({ success: true, message: 'Lead updated successfully', lead });
  } catch (error) {
    console.error('Error updating lead:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// ── Feature 47 slice 1 (8 Dec 2026): Mark as Lost / Nurture / Reopen, the rules' settings, the team panel ──
// Feature 47 slice 3 (decision H): a head picks (or clears) a lead's campaign by hand; the automatic rule never
// changes it afterwards. PUT /api/leads/:id/campaign { campaignId | null }
const CAMPAIGN_PICKERS = ['Company Admin', 'Sales Head', 'Marketing Head', 'Super Admin', 'Superadmin'];
export const setLeadCampaign = async (req, res) => {
  try {
    if (!CAMPAIGN_PICKERS.includes(req.user.role)) return res.status(403).json({ success: false, message: 'Only the heads change a lead\u2019s campaign.' });
    const lead = await Lead.findOne({ _id: req.params.id, companyId: req.user.companyId });
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });
    const raw = req.body?.campaignId;
    let campaign = null;
    if (raw) {
      if (!mongoose.isValidObjectId(String(raw))) return res.status(400).json({ success: false, message: 'Unknown campaign.' });
      campaign = await Campaign.findOne({ _id: raw, companyId: lead.companyId }).select('name').lean();
      if (!campaign) return res.status(400).json({ success: false, message: 'Not one of your company\u2019s campaigns.' });
    }
    lead.campaignId = campaign ? campaign._id : undefined;
    lead.campaignBy = 'hand';
    lead.campaignAt = new Date();
    lead.history.push({ action: 'Campaign Changed', notes: campaign ? `${campaign.name} (by hand)` : 'No campaign (by hand)', performedBy: req.user._id, byName: req.user.fullName || req.user.username });
    await lead.save();
    res.json({ success: true, campaignId: lead.campaignId || null, campaignBy: 'hand', name: campaign?.name || null });
  } catch (error) {
    console.error('Error setting lead campaign:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

export const setLeadResultHandler = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id);
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });
    try {
      await setLeadResult(lead, req.body || {}, req.user, await disciplineContext(lead.companyId));
    } catch (e) { if (e instanceof LeadRuleError) return ruleError(res, e); throw e; }
    await lead.save();
    res.json({ success: true, lead });
  } catch (error) {
    console.error('Error setting lead result:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const DISCIPLINE_EDITORS = ['Company Admin', 'Super Admin', 'Superadmin'];
/** Feature 47 slice 2: product groups as saved, or null when not acceptable. Keywords: plain text, lower case. */
function cleanProductGroups(list) {
  if (!Array.isArray(list) || !list.length || list.length > 30) return null;
  const out = [];
  for (const g of list) {
    const name = String(g?.name ?? '').trim();
    const raw = Array.isArray(g?.keywords) ? g.keywords : String(g?.keywords ?? '').split(',');
    const keywords = [...new Set(raw.map((k) => String(k ?? '').trim().toLowerCase()).filter(Boolean))];
    if (!name || name.length > 40 || !keywords.length || keywords.length > 20 || keywords.some((k) => k.length > 40)) return null;
    if (out.some((o) => o.name.toLowerCase() === name.toLowerCase()) || name.toLowerCase() === 'other') return null;
    out.push({ name, keywords });
  }
  return out;
}
export const getLeadDiscipline = async (req, res) => {
  try {
    const { settings, reasons, stages } = await disciplineContext(req.user.companyId);
    res.json({ success: true, settings, reasons, stages, canEdit: DISCIPLINE_EDITORS.includes(req.user.role) });
  } catch (error) { res.status(500).json({ success: false, message: 'Server error' }); }
};
export const saveLeadDiscipline = async (req, res) => {
  try {
    if (!DISCIPLINE_EDITORS.includes(req.user.role)) return res.status(403).json({ success: false, message: 'Only the Company Admin changes these.' });
    const b = req.body || {};
    const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
    const time = (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v)) ? String(v) : null);
    const set = {
      firstContactHours: num(b.firstContactHours, 1, 72), staleDays: num(b.staleDays, 1, 90),
      officeStart: time(b.officeStart), officeEnd: time(b.officeEnd), qualifiedStage: String(b.qualifiedStage || '').trim().slice(0, 80),
    };
    if (Object.values(set).some((v) => v === null || v === '')) return res.status(400).json({ success: false, message: 'First contact 1–72 hours, stale 1–90 days, office hours like 09:30, and a stage.' });
    if (set.officeStart >= set.officeEnd) return res.status(400).json({ success: false, message: 'The office day must start before it ends.' });
    const industries = Array.isArray(b.industries) ? [...new Set(b.industries.map((x) => String(x || '').trim()).filter(Boolean).map((x) => x.slice(0, 60)))].slice(0, 40) : undefined;
    const $set = Object.fromEntries(Object.entries(set).map(([k, v]) => [`leadDiscipline.${k}`, v]));
    if (industries) $set['leadDiscipline.industries'] = industries;
    // Feature 47 slice 2 (9 Dec 2026): the funnel's contact / quotation stages ('' = found by name) and product groups
    // (null = back to the defaults). Left out of the body = unchanged.
    const { stages } = await disciplineContext(req.user.companyId);
    for (const k of ['contactStage', 'quotationStage']) {
      if (b[k] === undefined) continue;
      const v = String(b[k] ?? '').trim();
      if (v && !stages.includes(v)) return res.status(400).json({ success: false, message: "Pick one of the company's lead stages." });
      $set[`leadDiscipline.${k}`] = v;
    }
    // Feature 47 slice 4: the campaign bells' settings (left out = unchanged).
    for (const [k, lo, hi] of [['campaignNoLeadDays', 1, 90], ['cplJumpPct', 10, 500], ['cplJumpMinLeads', 1, 1000]]) {
      if (b[k] === undefined || b[k] === '') continue;
      const v = num(b[k], lo, hi);
      if (v === null) return res.status(400).json({ success: false, message: 'Campaign bells: no leads 1–90 days, CPL jump 10–500%, at least 1–1000 leads.' });
      $set[`leadDiscipline.${k}`] = v;
    }
    // Feature 66 slice 3: the Google Ads delivery-dropped bell (left out = unchanged).
    for (const [k, lo, hi] of [['adsDropPct', 10, 90], ['adsDropMinImpressions', 1, 100000]]) {
      if (b[k] === undefined || b[k] === '') continue;
      const v = num(b[k], lo, hi);
      if (v === null) return res.status(400).json({ success: false, message: 'Google Ads delivery dropped: below 10–90% of the week before, campaigns averaging at least 1–100,000 impressions a day.' });
      $set[`leadDiscipline.${k}`] = v;
    }
    // Feature 58: the low lead quality bell (left out = unchanged).
    for (const [k, lo, hi] of [['qualityFloorPct', 1, 90], ['qualityDropPct', 5, 90], ['qualityMinLeads', 1, 1000]]) {
      if (b[k] === undefined || b[k] === '') continue;
      const v = num(b[k], lo, hi);
      if (v === null) return res.status(400).json({ success: false, message: 'Low lead quality: good leads below 1–90%, fallen by 5–90%, at least 1–1000 leads.' });
      $set[`leadDiscipline.${k}`] = v;
    }
    // Feature 54: the Nurture reasons and the lost-reason groups (left out = unchanged; null = back to the defaults).
    if (b.nurtureReasons !== undefined && b.nurtureReasons !== null) {
      const list = Array.isArray(b.nurtureReasons) ? [...new Set(b.nurtureReasons.map((x) => String(x || '').trim()).filter((x) => x && x.toLowerCase() !== 'other'))] : null;
      if (!list || !list.length || list.length > 15 || list.some((x) => x.length > 60)) return res.status(400).json({ success: false, message: 'Nurture reasons: 1–15, each up to 60 letters ("Other" is always there).' });
      $set['leadDiscipline.nurtureReasons'] = list;
    }
    if (b.lostGroups !== undefined && b.lostGroups !== null) {
      // A list of { reason, group }, or the map the GET returns ({ reason: group }) sent back as it was read.
      const raw = Array.isArray(b.lostGroups) ? b.lostGroups : b.lostGroups && typeof b.lostGroups === 'object' ? Object.entries(b.lostGroups).map(([reason, group]) => ({ reason, group })) : null;
      const rows = raw ? raw.map((g) => ({ reason: String(g?.reason || '').trim(), group: String(g?.group || '') })) : null;
      if (!rows || rows.length > 100 || rows.some((g) => !g.reason || g.reason.length > 100 || !LOST_GROUPS.includes(g.group))) return res.status(400).json({ success: false, message: 'Lost reason groups: each reason with one of the 4 groups.' });
      $set['leadDiscipline.lostGroups'] = rows;
    }
    // Feature 50: the lead connections' bells (left out = unchanged).
    for (const [k, lo, hi] of [['integrationFailRuns', 1, 10], ['integrationQuietHours', 12, 168], ['integrationQuietMinLeads', 1, 100]]) {
      if (b[k] === undefined || b[k] === '') continue;
      const v = num(b[k], lo, hi);
      if (v === null) return res.status(400).json({ success: false, message: 'Lead connections: not working after 1–10 failures, quiet after 12–168 hours, at least 1–100 leads a month.' });
      $set[`leadDiscipline.${k}`] = v;
    }
    const $unset = {};
    if (b.productGroups === null) $unset['leadDiscipline.productGroups'] = '';
    else if (b.productGroups !== undefined) {
      const groups = cleanProductGroups(b.productGroups);
      if (!groups) return res.status(400).json({ success: false, message: 'Product groups: up to 30, each with a name (40 letters) and 1–20 keywords (40 letters each), names not repeated.' });
      $set['leadDiscipline.productGroups'] = groups;
    }
    if (b.nurtureReasons === null) $unset['leadDiscipline.nurtureReasons'] = ''; // feature 54: back to the defaults
    if (b.lostGroups === null) $unset['leadDiscipline.lostGroups'] = '';
    await AdminSettings.updateOne({ companyId: req.user.companyId }, Object.keys($unset).length ? { $set, $unset } : { $set }, { upsert: true });
    const ctx = await disciplineContext(req.user.companyId);
    res.json({ success: true, settings: ctx.settings });
  } catch (error) {
    console.error('Error saving lead discipline:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// ─── Feature 49 (10 Dec 2026): auto-assign new leads (the Sales Head / Company Admin) ──────────────────────
const AUTO_ASSIGN_EDITORS = ['Sales Head', 'Company Admin', 'Super Admin', 'Superadmin'];
async function autoAssignView(companyId) {
  const C = companyId;
  const [doc, { settings }, crunchers] = await Promise.all([
    AdminSettings.findOne({ companyId: C }).select('leadAutoAssign').lean(),
    disciplineContext(C),
    crunchersOf(C),
  ]);
  const people = await User.find({ companyId: { $in: [C, String(C)] }, role: 'Sales Employee', isActive: { $ne: false } })
    .select('fullName username role permissions').sort({ fullName: 1 }).lean();
  const away = await onLeave(people.map((u) => String(u._id)), todayIndia());
  const cr = new Set(crunchers);
  const s = doc?.leadAutoAssign || {};
  return {
    mode: s.mode || 'off',
    rows: (s.rows || []).map((r) => ({ key: r.key, to: r.to || 'team', team: (r.team || []).map(String) })),
    people: people.map((u) => ({ _id: String(u._id), name: u.fullName || u.username, cruncher: cr.has(String(u._id)), onLeave: away.has(String(u._id)), noLeads: !hasLeadsPage(u) })), // noLeads: skipped, the page shows why
    doors: DOORS,
    productGroups: settings.productGroups.map((g) => ({ name: g.name, keywords: g.keywords })),
    history: (s.history || []).slice(-10).reverse(),
  };
}
// ─── Feature 50 part (b) (12 Dec 2026): Failed leads — the Company Admin and the Sales Head (decision F) ───────────
const FAILED_ROLES = ['Company Admin', 'Sales Head'];
function failedGuard(req, res) {
  if (FAILED_ROLES.includes(req.user?.role)) return true;
  res.status(403).json({ success: false, message: 'Only the Company Admin or the Sales Head can see failed leads.' });
  return false;
}
function failedErr(res, e) {
  if (e instanceof FailedLeadError) return res.status(e.status).json({ success: false, message: e.message });
  console.error('[failed leads]', e);
  return res.status(500).json({ success: false, message: 'Server error' });
}
export const getFailedLeads = async (req, res) => {
  if (!failedGuard(req, res)) return;
  try { res.json({ success: true, ...(await listFailed(req.user.companyId, req.query || {})) }); } catch (e) { failedErr(res, e); }
};
export const retryFailedLead = async (req, res) => {
  if (!failedGuard(req, res)) return;
  try {
    const r = await retryNow(req.user.companyId, req.params.fid, req.user);
    res.json({ success: true, ...r, message: r.saved ? `Saved as ${r.leadCode}` : `Still failing: ${r.error}` });
  } catch (e) { failedErr(res, e); }
};
export const dismissFailedLead = async (req, res) => {
  if (!failedGuard(req, res)) return;
  try { res.json({ success: true, ...(await dismissFailed(req.user.companyId, req.params.fid, req.user, req.body?.reason)) }); } catch (e) { failedErr(res, e); }
};

export const getAutoAssign = async (req, res) => {
  try {
    if (!AUTO_ASSIGN_EDITORS.includes(req.user.role)) return res.status(403).json({ success: false, message: 'Only the Sales Head or the Company Admin sees this.' });
    if (!req.user.companyId) return res.status(400).json({ success: false, message: 'Your account has no company.' });
    res.json({ success: true, ...(await autoAssignView(req.user.companyId)) });
  } catch (error) {
    console.error('Error reading auto-assign:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
export const saveAutoAssign = async (req, res) => {
  try {
    if (!AUTO_ASSIGN_EDITORS.includes(req.user.role)) return res.status(403).json({ success: false, message: 'Only the Sales Head or the Company Admin changes this.' });
    const C = req.user.companyId;
    if (!C) return res.status(400).json({ success: false, message: 'Your account has no company.' });
    const b = req.body || {};
    if (!AUTO_ASSIGN_MODES.includes(b.mode)) return res.status(400).json({ success: false, message: 'Pick Off, Equally, By source or By product.' });
    const { settings } = await disciplineContext(C);
    const allowedKeys = new Set([AUTO_ASSIGN_ALL, AUTO_ASSIGN_ELSE, ...DOORS.map((d) => d.key), ...settings.productGroups.map((g) => g.name), 'Other']);
    const rawRows = Array.isArray(b.rows) ? b.rows.slice(0, 60) : [];
    const ids = [...new Set(rawRows.flatMap((r) => (Array.isArray(r?.team) ? r.team : []).map(String)))];
    if (ids.some((id) => !mongoose.isValidObjectId(id))) return res.status(400).json({ success: false, message: 'A team holds someone unknown.' });
    const ok = new Set((await User.find({ _id: { $in: ids }, companyId: { $in: [C, String(C)] }, role: 'Sales Employee' }).select('_id').lean()).map((u) => String(u._id)));
    if (ids.some((id) => !ok.has(id))) return res.status(400).json({ success: false, message: "Teams can hold only this company's Sales Employees." });
    const seen = new Set();
    const rows = [];
    for (const r of rawRows) {
      const key = String(r?.key ?? '').trim();
      if (!allowedKeys.has(key) || seen.has(key)) return res.status(400).json({ success: false, message: `Unknown or repeated row: ${key || '(blank)'}.` });
      seen.add(key);
      const to = r.to === 'crunchers' ? 'crunchers' : 'team';
      const team = to === 'team' ? [...new Set((r.team || []).map(String))] : [];
      if (to === 'team' && !team.length) continue; // an empty team row = no row (its leads go to "Everyone else")
      rows.push({ key, to, team: team.map((id) => new mongoose.Types.ObjectId(id)) });
    }
    const before = (await AdminSettings.findOne({ companyId: C }).select('leadAutoAssign.mode leadAutoAssign.rows').lean())?.leadAutoAssign || {};
    const summary = (mode, list) => `${mode}${mode === 'off' ? '' : `: ${(list || []).map((r) => `${r.key}→${r.to === 'crunchers' ? 'crunchers' : (r.team || []).length}`).join(', ')}`}`;
    const entry = { at: new Date(), by: req.user._id, byName: req.user.fullName || req.user.username || '', from: summary(before.mode || 'off', before.rows), to: summary(b.mode, rows) };
    await AdminSettings.updateOne({ companyId: C }, {
      $set: { 'leadAutoAssign.mode': b.mode, 'leadAutoAssign.rows': rows },
      $push: { 'leadAutoAssign.history': { $each: [entry], $slice: -50 } },
    }, { upsert: true });
    clearAutoAssignCache(C);
    res.json({ success: true, ...(await autoAssignView(C)) });
  } catch (error) {
    console.error('Error saving auto-assign:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const TEAM_VIEWERS = ['Sales Head', 'Manager', 'Company Admin', 'Super Admin', 'Superadmin'];
/** Per salesperson: open leads, overdue, no follow-up date, not yet contacted, this month's average response. */
export const getTeamFollowups = async (req, res) => {
  try {
    if (!TEAM_VIEWERS.includes(req.user.role)) return res.status(403).json({ success: false, message: 'Only the Sales Head sees the team panel.' });
    const C = new mongoose.Types.ObjectId(String(req.user.companyId));
    const reasons = await getDisqualifyReasons(req.user.companyId);
    const monthStart = new Date(`${new Date(Date.now() + 19800000).toISOString().slice(0, 7)}-01T00:00:00+05:30`);
    // Feature 47 slice 2: the open-lead figures are shared with the Sales Funnel dashboard (openLeadsByOwner).
    const [allOpen, month] = await Promise.all([
      openLeadsByOwner(C, reasons),
      Lead.aggregate([
        { $match: { companyId: C, firstContactAt: { $gte: monthStart }, responseMinutes: { $ne: null } } },
        { $group: { _id: '$assignedTo', avg: { $avg: '$responseMinutes' }, n: { $sum: 1 } } },
      ]),
    ]);
    const open = allOpen.filter((r) => r._id);
    const ids = [...new Set([...open, ...month].map((r) => String(r._id)))];
    const users = await User.find({ _id: { $in: ids }, companyId: req.user.companyId }).select('fullName username').lean();
    const name = new Map(users.map((u) => [String(u._id), u.fullName || u.username]));
    const avg = new Map(month.map((m) => [String(m._id), { avg: Math.round(m.avg), n: m.n }]));
    const rows = ids.filter((id) => name.has(id)).map((id) => {
      const o = open.find((r) => String(r._id) === id) || {};
      return { person: id, name: name.get(id), open: o.open || 0, overdue: o.overdue || 0, noDate: o.noDate || 0, notContacted: o.notContacted || 0, avgResponseMinutes: avg.get(id)?.avg ?? null, contactedThisMonth: avg.get(id)?.n || 0 };
    }).sort((a, b) => b.overdue - a.overdue || a.name.localeCompare(b.name));
    res.json({ success: true, rows });
  } catch (error) {
    console.error('Error building team follow-ups:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Feature 64 (15 Dec 2026, security row 16): deleteLead removed with its route. A lead is only ever marked Lost.

// Feature 51 (12 Dec 2026): hand entry's check — the company's leads with this mobile (by its last 10 digits) or this
// real email. Only what the warning shows (decision F): before, it sent back the WHOLE lead of any owner.
export const checkExistingLead = async (req, res) => {
  try {
    const { email, mobile } = req.query;
    if (!email && !mobile) return res.status(400).json({ success: false, message: 'Email or Mobile required' });
    res.json({ success: true, ...(await buyerCheck(req.user.companyId, { mobile, email }, req.user)) });
  } catch (error) {
    console.error('Error checking lead:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// Feature 51: the same buyer's earlier and later leads (the lead card's "Repeat" / "Came again" dialog).
// router.param('id', ownLeadParam) already keeps a Sales Employee to their own lead.
export const getRelatedLeads = async (req, res) => {
  try {
    const lead = await Lead.findOne({ _id: req.params.id, companyId: req.user.companyId }).select('_id companyId mobile mobileKey createdAt').lean();
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });
    res.json({ success: true, ...(await relatedOf(lead, req.user)) });
  } catch (error) {
    console.error('Error reading related leads:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Get users assignable to leads
export const getAssignableUsers = async (req, res) => {
  try {
    const currentUser = await User.findById(req.user._id).populate('designationId');
    const isCruncher = currentUser?.designationId?.name === 'Cruncher' || currentUser?.designation?.name === 'Cruncher';

    let rolesAllowed = ['Sales', 'Sales Employee', 'Sales Head', 'Manager', 'HR-Admin'];
    if (isCruncher) {
      rolesAllowed = ['Sales Employee'];
    }

    const users = await User.find({
      companyId: req.user.companyId,
      role: { $in: rolesAllowed },
      isActive: true
    }).select('fullName username role employeeId');

    res.json({ success: true, users });
  } catch (error) {
    console.error('Error fetching assignable users:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// Feature 43 (2 Dec 2026): the warranty of the product this lead names, for the Deal Won form (pre-filled there).
// product: null when the lead names no single product (a plant / free text): each machine keeps its own warranty.
export const getLeadProductWarranty = async (req, res) => {
  try {
    const lead = req.lead || await Lead.findById(req.params.id).select('productRequired companyId').lean();
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });
    const companyId = String(lead.companyId?._id || lead.companyId || req.user.companyId);
    const { resolveLeadProduct, warrantyOf } = await import('../services/warranty/productWarranty.js');
    const item = await resolveLeadProduct(lead, companyId);
    res.json({ success: true, product: item ? { code: item.code, name: item.name } : null, warranty: item ? warrantyOf(item) : null });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Mark lead as won and convert to customer/order
export const markLeadAsWon = async (req, res) => {
  try {
    const { salesChecklist } = req.body;
    console.log(`[Deal Won] Starting conversion for Lead: ${req.params.id}, checklist:`, salesChecklist);
    const lead = await Lead.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({ success: false, message: 'Lead not found' });
    }

    if (lead.status === 'Won') {
      return res.status(400).json({ success: false, message: 'Lead already marked as won' });
    }
    if (isNoNumber(lead.mobile)) return noNumber(res); // F2 decision D: the customer needs a real number

    if (lead.paymentCheckStatus !== 'Paid' && lead.paymentCheckStatus !== 'Partially Paid') {
      return res.status(400).json({ success: false, message: 'Deal cannot be won until payment is verified by Accounts.' });
    }

    // Every point on the company's (dynamic, Settings-configured) Sales
    // Checklist must be declared before the deal can be won — the Service
    // team verifies each declared point afterward (see Order.salesChecklist),
    // so an unconfirmed point here would leave them nothing to check against.
    // Re-checked server-side, not just in the modal, since this is a real
    // gate on the deal-won flow.
    const { getOrCreateSettings } = await import('./adminSettingsController.js');
    const companySettingsForChecklist = await getOrCreateSettings(req.user.companyId);
    const checklistConfig = companySettingsForChecklist.salesChecklist || [];
    const uncheckedPoints = checklistConfig.filter(cfg => !salesChecklist?.[cfg.key]?.checked);
    if (uncheckedPoints.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Please confirm all checklist points before marking the deal as Won: ${uncheckedPoints.map(c => c.label).join(', ')}`
      });
    }

    const companyId = (lead.companyId?._id || lead.companyId || req.user.companyId)?.toString();
    const salesPersonId = (lead.assignedTo?._id || lead.assignedTo || req.user._id)?.toString();
    const unit = lead.unit || req.user.unit;

    console.log(`[Deal Won] Using CompanyId: ${companyId}, SalesPersonId: ${salesPersonId}, Unit: ${unit}`);

    const { Item } = await import('../models/Inventory.js');
    // Feature 43 (2 Dec 2026): the lookup moved unchanged into services/warranty/productWarranty.js, shared with
    // GET /:id/product-warranty, so the warranty Sales sees is the one this deal keeps.
    const { resolveLeadProduct, readPromise, snapshotFor, warrantyOf } = await import('../services/warranty/productWarranty.js');
    const item = await resolveLeadProduct(lead, companyId);

    // Feature 43: the warranty point (key 'warranty', when the company's checklist has it). A promise different from
    // the product's warranty needs a reason; the deal keeps the agreed warranty (decisions C, D).
    const { promise, error: warrantyError } = readPromise(salesChecklist?.warranty, item ? warrantyOf(item).months : null);
    if (warrantyError) return res.status(400).json({ success: false, message: warrantyError });
    if (promise && salesChecklist?.warranty) {
      salesChecklist.warranty.months = promise.months;
      salesChecklist.warranty.reason = promise.reason;
      if (!salesChecklist.warranty.value) salesChecklist.warranty.value = `${promise.months} months`;
    }
    const dealWarranty = snapshotFor(item, promise);

    const orderProducts = [];
    if (item) {
      orderProducts.push({ product: item._id, quantity: 1, price: lead.dealValue || item.salePrice || 0, total: lead.dealValue || item.salePrice || 0 });
    } else {
      const genericItem = await Item.findOne({ $or: [{ companyId: companyId }, { store: companyId.toString() }] });
      if (genericItem) {
        orderProducts.push({ product: genericItem._id, quantity: 1, price: lead.dealValue || 0, total: lead.dealValue || 0 });
      } else {
        throw new Error('No items found in inventory to create an order. Please add products first.');
      }
    }

    const totalAmount = orderProducts.reduce((sum, p) => sum + (p.total || 0), 0);

    let customer = await Customer.findOne({
      companyId: companyId,
      $or: [{ email: lead.email }, { mobile: lead.mobile }]
    });

    if (!customer) {
      console.log(`[Deal Won] Creating new customer for Lead: ${lead.leadCode}`);
      customer = new Customer({
        name: lead.companyName,
        contactPerson: lead.contactPerson,
        designation: lead.designation,
        mobile: lead.mobile,
        email: lead.email,
        address1: lead.address,
        city: lead.city,
        state: lead.state,
        pin: lead.pincode,
        country: lead.country,
        category: lead.customerType === 'Dealer' ? 'Distributor' : 'End User',
        companyId: companyId,
        salesContact: salesPersonId,
        active: 'Yes',
        advancePayment: lead.advancedPaymentAmount || 0,
        // Outstanding starts at 0 — it's populated once the salesperson
        // submits the Sales Order Form (see orderFormController.js:
        // upsertOrderForm), using the Order Form's Bill Amount minus this
        // lead's advance payment, not the quotation amount.
        outstandingAmount: 0
      });
      await customer.save();
    } else {
      // Existing customer — advance payment is still tracked at Deal Won time;
      // Outstanding itself is populated later, at Order Form submission.
      if (lead.advancedPaymentAmount > 0) {
        customer.advancePayment = (customer.advancePayment || 0) + lead.advancedPaymentAmount;
      }
      await customer.save();
    }

    const Order = (await import('../models/Order.js')).default;
    let orderCode;
    let isUnique = false;
    let attempts = 0;

    while (!isUnique && attempts < 10) {
      const globalOrderCount = await Order.countDocuments();
      orderCode = `ORD-${String(globalOrderCount + 1 + attempts).padStart(4, '0')}`;
      const existingOrder = await Order.findOne({ orderCode });
      if (!existingOrder) { isUnique = true; } else { attempts++; }
    }
    if (!isUnique) orderCode = `ORD-L-${Date.now().toString().slice(-6)}`;

    const newOrder = new Order({
      orderCode,
      customer: customer._id,
      salesPerson: salesPersonId,
      companyId: companyId,
      unit: unit,
      orderDate: new Date(),
      products: orderProducts,
      totalAmount: totalAmount,
      status: 'pending_service_approval',
      leadId: lead._id,
      serviceVerification: { status: 'pending', remarks: 'Awaiting service team verification for deal won from lead' },
      notes: `Order generated from Lead ${lead.leadCode}. Deal Value: ₹${lead.dealValue || 0}`,
      quotation: lead.quotation,
      salesChecklist: salesChecklist || {},
      warranty: dealWarranty, // feature 43: the warranty agreed at Deal Won
    });

    await newOrder.save();

    lead.status = 'Won';
    lead.result = 'Won'; lead.resultAt = new Date(); lead.lostReason = ''; lead.nurtureUntil = null; // feature 47
    lead.history.push({
      action: 'Deal Won',
      notes: `Lead converted to customer and order created (${orderCode}). Advanced payment: ₹${lead.advancedPaymentAmount || 0}`,
      performedBy: req.user._id
    });
    await lead.save();

    // 🔔 Notify Complaint Management team for Deal Verification
    try {
      await notificationService.triggerComplaintNotification({
        action: 'deal_verification_required',
        data: {
          leadId: lead._id,
          leadCode: lead.leadCode,
          orderId: newOrder._id,
          orderCode: newOrder.orderCode,
          customerName: customer.name || lead.companyName,
          dealValue: lead.dealValue || 0,
        },
        targetCompanyId: companyId,
      });
    } catch (e) { console.error('Deal won - complaint notification error:', e); }

    res.json({ success: true, message: 'Lead successfully converted to customer and order created', customer, order: newOrder, advancedPaymentTransferred: lead.advancedPaymentAmount || 0 });
  } catch (error) {
    console.error('[Deal Won] Error marking lead as won:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// Request Payment Check
export const requestPaymentCheck = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id);
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });
    if (!lead.quotation) return res.status(400).json({ success: false, message: 'Please send Quotation first.' });
    if (isNoNumber(lead.mobile)) return noNumber(res); // F2 decision D
    // Same one-request-at-a-time rule as uploadLeadDocuments (which the Leads
    // page calls first) — guards a direct call too.
    if (lead.paymentCheckStatus === 'Pending') {
      return res.status(400).json({ success: false, message: 'A payment is already waiting for Accounts to verify. You can send the next one once Accounts has decided on it.' });
    }

    const LeadPayment = (await import('../models/LeadPayment.js')).default;
    const verifiedPayments = await LeadPayment.find({ leadId: req.params.id, status: 'Verified' });
    const totalAdvancedPayment = verifiedPayments.reduce((sum, p) => sum + p.amount, 0);

    lead.paymentCheckStatus = 'Pending';
    lead.paymentCheckRequestedAt = new Date();
    lead.advancedPaymentAmount = totalAdvancedPayment;
    lead.history.push({
      action: 'Payment Check Requested',
      notes: `Sales requested account verification for payment. Advanced payment: â‚¹${totalAdvancedPayment}`,
      performedBy: req.user._id
    });
    await lead.save();

    // 🔔 Notify Accounts about payment check request
    try {
      await notificationService.triggerSalesNotification({
        action: 'payment_check_requested',
        orderData: { _id: lead._id, leadCode: lead.leadCode },
        targetCompanyId: req.user.companyId,
      });
    } catch (e) { console.error('Payment check notification error:', e); }

    res.json({ success: true, message: 'Payment check requested', lead, advancedPayment: totalAdvancedPayment });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// Update Payment Check Status (By Accounts) — this is the single "Verify"
// action left on the Accounts side. It reviews the LeadPayment Sales
// submitted with the request (see uploadLeadDocuments) and only here does
// that payment actually get verified: ledger entry posted, lead's advanced
// payment total updated. A Rejected decision leaves the ledger untouched.
export const updatePaymentCheckStatus = async (req, res) => {
  try {
    const { status, remarks } = req.body;
    const lead = await Lead.findById(req.params.id);
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });

    const LeadPayment = (await import('../models/LeadPayment.js')).default;
    const pendingPayment = await LeadPayment.findOne({ leadId: lead._id, status: 'Pending' }).sort({ createdAt: -1 });

    if (pendingPayment && (status === 'Paid' || status === 'Partially Paid')) {
      pendingPayment.status = 'Verified';
      pendingPayment.verifiedBy = req.user._id;
      pendingPayment.verifiedDate = new Date();
      if (remarks) pendingPayment.remarks = remarks;
      await pendingPayment.save();

      try {
        const { createLedgerTransaction } = await import('../utils/leadPaymentLedger.js');
        const { findMyAccount } = await import('../utils/booksScope.js');
        // Within the verifier's company's books (security A1).
        const bankAccountObj = pendingPayment.bankAccount ? await findMyAccount(req.user, pendingPayment.bankAccount) : null;
        await createLedgerTransaction(pendingPayment, bankAccountObj, req.user);
      } catch (ledgerError) {
        console.error('⚠️ Ledger transaction creation failed on payment-check verify (payment still saved):', ledgerError.message);
      }

      const verifiedPayments = await LeadPayment.find({ leadId: lead._id, status: 'Verified' });
      lead.advancedPaymentAmount = verifiedPayments.reduce((sum, p) => sum + p.amount, 0);
    } else if (pendingPayment && status === 'Rejected') {
      pendingPayment.status = 'Rejected';
      if (remarks) pendingPayment.remarks = remarks;
      await pendingPayment.save();
    }

    lead.paymentCheckStatus = status;
    lead.history.push({
      action: 'Payment Check Updated',
      notes: `Account updated payment status to ${status}. Remarks: ${remarks || ''}`,
      performedBy: req.user._id
    });

    await lead.save();

    // 🔔 Notify Sales that payment status was updated
    try {
      await notificationService.triggerSalesNotification({
        action: 'payment_verified',
        orderData: { _id: lead._id, leadCode: lead.leadCode, status },
        targetCompanyId: req.user.companyId,
      });
    } catch (e) { console.error('Payment verified notification error:', e); }

    res.json({ success: true, message: 'Payment status updated', lead });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// Send Lead to Account for Advanced Payment
export const sendLeadToAccount = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id);
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });

    if (lead.sentToAccount) {
      return res.status(400).json({ success: false, message: 'Lead already sent to account' });
    }

    lead.sentToAccount = true;
    lead.sentToAccountDate = new Date();
    lead.history.push({
      action: 'Sent to Account',
      notes: 'Lead sent to Account for advanced payment processing',
      performedBy: req.user._id
    });

    await lead.save();

    // 🔔 Notify Accounts that lead is sent for payment
    try {
      await notificationService.triggerSalesNotification({
        action: 'lead_sent_to_account',
        orderData: { _id: lead._id, leadCode: lead.leadCode },
        targetCompanyId: req.user.companyId,
      });
    } catch (e) { console.error('Lead to account notification error:', e); }

    res.json({ success: true, message: 'Lead sent to Account successfully', lead });
  } catch (error) {
    console.error('Error sending lead to account:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// Add a single document to lead's documents array (Manage Document List modal)
export const addLeadDocument = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id);
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    const { docType } = req.body;
    if (!docType) {
      return res.status(400).json({ success: false, message: 'Document type is required' });
    }

    const newDoc = {
      type: docType,
      name: req.file.originalname,
      url: `/uploads/lead-documents/${req.file.filename}`,
      uploadedAt: new Date()
    };

    lead.documents = [...(lead.documents || []), newDoc];
    lead.history.push({
      action: 'Document Uploaded',
      notes: `Document uploaded: ${docType} (${req.file.originalname})`,
      performedBy: req.user._id
    });

    await lead.save();

    res.json({
      success: true,
      message: 'Document uploaded successfully',
      document: newDoc,
      documents: lead.documents
    });
  } catch (error) {
    console.error('Error adding lead document:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// Upload Documents for Lead (PO, Payment Proof, Quotation) — called before Go to Account
export const uploadLeadDocuments = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id);
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });
    // One request at a time (2026-09-25): Accounts' Verify
    // (updatePaymentCheckStatus) acts on the lead's single newest Pending
    // LeadPayment — a second submission while one is still waiting left the
    // earlier one Pending forever, never verified, never in the advance total
    // (found live: LD-0072). Checked here, before any file/payment is saved,
    // since this is the step that creates the LeadPayment.
    if (lead.paymentCheckStatus === 'Pending') {
      return res.status(400).json({ success: false, message: 'A payment is already waiting for Accounts to verify. You can send the next one once Accounts has decided on it.' });
    }
    if (isNoNumber(lead.mobile)) return noNumber(res); // F2 decision D: checked before any file is saved

    const files = req.files; // { po: [...], paymentProof: [...], quotation: [...] }
    if (!files || Object.keys(files).length === 0) {
      return res.status(400).json({ success: false, message: 'No files uploaded' });
    }

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const newDocs = [];

    const fieldDocTypeMap = {
      po: 'Purchase Order',
      paymentProof: 'Payment Proof',
      quotation: 'Quotation'
    };

    for (const [fieldName, docType] of Object.entries(fieldDocTypeMap)) {
      const filesForField = files[fieldName];
      if (filesForField && filesForField.length > 0) {
        for (const file of filesForField) {
          newDocs.push({
            docType,
            originalName: file.originalname,
            fileName: file.filename,
            url: `${baseUrl}/uploads/lead-documents/${file.filename}`,
            mimeType: file.mimetype,
            uploadedBy: req.user._id,
            uploadedAt: new Date()
          });
        }
      }
    }

    if (newDocs.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid files found in upload' });
    }

    lead.leadDocuments = [...(lead.leadDocuments || []), ...newDocs];
    lead.history.push({
      action: 'Documents Uploaded',
      notes: `${newDocs.length} document(s) uploaded before sending to account: ${newDocs.map(d => d.docType).join(', ')}`,
      performedBy: req.user._id
    });

    // Payment details — Sales now submits these alongside the documents
    // (previously typed in separately by Accounts' "Add Payment"). Created
    // Pending: no ledger entry and no effect on lead.advancedPaymentAmount
    // until Accounts verifies it (see updatePaymentCheckStatus below).
    const { amount, paymentDate, paymentMethod, bankAccount, transactionId, remarks } = req.body;
    let leadPayment = null;
    if (amount && !isNaN(parseFloat(amount))) {
      const LeadPayment = (await import('../models/LeadPayment.js')).default;
      const { Account } = await import('../models/Account.js');

      let selectedBankAccount = null;
      if (bankAccount) {
        selectedBankAccount = await Account.findOne({ _id: bankAccount, unit: req.user.unit, isBankOrCash: true });
      }
      // Include the account number so Accounts' Verify screen (which only
      // shows this denormalized label, not a live Account lookup) has enough
      // to tell same-named accounts apart.
      const bankAccountName = selectedBankAccount
        ? `${selectedBankAccount.bankDetails?.bankName ? selectedBankAccount.bankDetails.bankName + ' - ' : ''}${selectedBankAccount.accountName} (${selectedBankAccount.accountNumber})`
        : null;

      leadPayment = new LeadPayment({
        leadId: lead._id,
        leadCode: lead.leadCode,
        companyName: lead.companyName,
        contactPerson: lead.contactPerson,
        mobile: lead.mobile,
        email: lead.email,
        amount: parseFloat(amount),
        paymentDate: paymentDate || new Date(),
        paymentMethod: paymentMethod || 'Bank Transfer',
        bankAccount: selectedBankAccount ? selectedBankAccount._id : null,
        bankAccountName,
        transactionId,
        remarks,
        status: 'Pending',
        companyId: req.user.companyId,
        addedBy: req.user._id
      });
      await leadPayment.save();

      lead.history.push({
        action: 'Payment Details Submitted',
        notes: `Sales submitted payment details for account verification: ₹${amount} via ${paymentMethod || 'Bank Transfer'}.`,
        performedBy: req.user._id
      });
    }

    await lead.save();

    res.json({
      success: true,
      message: 'Documents uploaded successfully',
      documents: newDocs,
      payment: leadPayment,
      lead
    });
  } catch (error) {
    console.error('Error uploading lead documents:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};
// GET API SETTINGS
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// Feature 37 (1 Dec 2026): the old shared getApiSettings / saveApiSettings were removed. They were
// reachable by any Sales user (GET showed every integration secret, POST overwrote them for every
// company). The Company Admin's own: GET/PUT /api/admin-settings/integrations (adminSettingsController).

// ═══════════════════════════════════════════════════════════════
// SYNC INDIAMART LEADS
// ═══════════════════════════════════════════════════════════════
export const syncIndiamartLeads = async (req, res) => {
  try {
    // Feature 37: the caller's company's own IndiaMART accounts; leads go into that company only.
    const settings = await integrationsOf(req.user.companyId, { populate: ['indiamart.assignedUserIds'] });

    if (!settings?.indiamart?.enabled) {
      return res.status(400).json({ success: false, message: 'IndiaMART API integration is disabled. Please enable it in API Settings.' });
    }

    let activeAccounts = [];
    if (settings.indiamart.accounts && settings.indiamart.accounts.length > 0) {
      activeAccounts = settings.indiamart.accounts.filter(acc => acc.sellerMobile && acc.authKey);
    } else if (settings.indiamart.sellerMobile && settings.indiamart.authKey) {
      activeAccounts = [{
        apiName: 'Primary Account',
        sellerMobile: settings.indiamart.sellerMobile,
        authKey: settings.indiamart.authKey,
        _id: null
      }];
    }

    if (activeAccounts.length === 0) {
      return res.status(400).json({ success: false, message: 'No active IndiaMART accounts (Seller Mobile & Auth Key) configured. Please configure in API Settings.' });
    }

    let imported = 0;
    let skipped = 0;
    let errors = [];

    for (const account of activeAccounts) {
      try {
        const { sellerMobile, authKey, apiName } = account;
        // 2 Dec 2026: the current Pull API (crmListing/v2 + CRM key) — services/integrations/indiamartLeads.js
        const pulled = await fetchIndiamartLeads(authKey, apiName || sellerMobile);
        // Feature 50: every pull is logged (the health card, the "not working" bell).
        const runLog = { companyIds: [req.user.companyId], channel: 'indiamart', account: sellerMobile, accountName: apiName, how: 'button' };
        if (!pulled.ok) {
          errors.push(`Account ${apiName || sellerMobile}: ${pulled.message}`);
          await recordRun({ ...runLog, ok: false, error: pulled.message });
          continue;
        }
        const importedBefore = imported, skippedBefore = skipped;

        if (pulled.leads.length) {
          for (const lead of pulled.leads) {
            const queryId = indiamartQueryIdOf(lead);
            if (!queryId) continue;

            // Check duplicate using fast indexed field first
            let exists = await Lead.findOne({ companyId: req.user.companyId, indiamartQueryId: queryId });
            if (!exists) {
              // Fallback legacy check to avoid duplicates for older imported leads
              exists = await Lead.findOne({ 
                companyId: req.user.companyId, 
                describeRequirements: { $regex: `QueryID:${queryId}`, $options: 'i' } 
              });
              // Auto-migrate legacy lead to populate indiamartQueryId
              if (exists) {
                exists.indiamartQueryId = queryId;
                await exists.save();
              }
            }
            if (exists) { skipped++; continue; }

            // 🎯 CRUNCHER FLOW: IndiaMART leads are always UNASSIGNED (the shared fields set assignedTo null)
            // Cruncher will review and manually assign to Sales Employees
            const leadCode = await generateLeadCode(req.user.companyId);

            const newLead = new Lead({
              ...indiamartLeadFields(lead, { apiName: apiName || 'Default', via: 'Sync IndiaMart', performedBy: req.user._id }),
              leadCode,
              companyId: req.user.companyId,
            });
            newLead.$locals.door = 'indiamart'; // feature 49

            await newLead.save();
            imported++;
          }
        }

        // Update lastSyncedAt for this specific account
        if (account._id && settings.indiamart.accounts) {
          const accDoc = settings.indiamart.accounts.id(account._id);
          if (accDoc) accDoc.lastSyncedAt = new Date();
        }
        await recordRun({ ...runLog, ok: true, saved: imported - importedBefore, skipped: skipped - skippedBefore });
      } catch (accErr) {
        console.error(`[IndiaMART] Sync error for account ${account.apiName || account.sellerMobile}:`, accErr);
        errors.push(`Account ${account.apiName || account.sellerMobile}: ${accErr.message}`);
        await recordRun({ companyIds: [req.user.companyId], channel: 'indiamart', account: account.sellerMobile, accountName: account.apiName, how: 'button', ok: false, error: accErr.message });
      }
    }

    // Update global sync time for IndiaMART
    settings.indiamart.lastSyncedAt = new Date();
    await settings.save();

    if (errors.length > 0 && imported === 0) {
      return res.status(502).json({ success: false, message: `Failed to sync IndiaMART leads: ${errors.join(' | ')}` });
    }

    res.json({
      success: true,
      message: `IndiaMART sync complete. Imported: ${imported}, Skipped (duplicates): ${skipped} across ${activeAccounts.length} account(s).${errors.length > 0 ? ` Errors: ${errors.join(' | ')}` : ''}`,
      imported,
      skipped
    });
  } catch (error) {
    console.error('Error syncing IndiaMART leads:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// SYNC IVR LEADS (Acefone)
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
export const syncIvrLeads = async (req, res) => {
  try {
    // Feature 37: the caller's company's own Acefone settings; leads go into that company only.
    const settings = await integrationsOf(req.user.companyId, { populate: ['ivr.assignedUserIds'] });

    if (!settings?.ivr?.enabled || !settings.ivr.apiKey) {
      return res.status(400).json({ success: false, message: 'IVR API not configured or disabled. Please configure in API Settings.' });
    }

    const { apiKey, assignmentRule, assignedUserIds, lastAssignedIndex } = settings.ivr;
    const users = assignedUserIds || [];
    let assignIdx = lastAssignedIndex || 0;

    let data;
    try {
      const response = await fetch(`https://api.acefone.in/get_leads?api_key=${encodeURIComponent(apiKey)}`);
      data = await response.json();
    } catch (fetchErr) {
      return res.status(502).json({ success: false, message: 'Failed to connect to Acefone IVR API. Check API key.' });
    }

    const leads = data?.data || (Array.isArray(data) ? data : []);
    if (!leads.length) {
      return res.json({ success: true, message: 'No new IVR leads found', imported: 0 });
    }

    let imported = 0;
    let skipped = 0;

    for (const ivrLead of leads) {
      const callerNumber = (ivrLead.caller_number || '').trim();
      if (!callerNumber) continue;

      // Check duplicate by mobile
      const exists = await Lead.findOne({ companyId: req.user.companyId, mobile: callerNumber, source: 'IVR' });
      if (exists) { skipped++; continue; }

      // Feature 49: with auto-assign on, the Lead save hook decides (no fallback to the person pressing Sync).
      const autoOn = (await autoAssignSettings(req.user.companyId)).mode !== 'off';
      let assignedTo = autoOn ? null : req.user._id;
      if (!autoOn && users.length > 0) {
        if (assignmentRule === 1) { // Random
          assignedTo = users[Math.floor(Math.random() * users.length)]._id;
        } else if (assignmentRule === 2) { // Round Robin
          assignedTo = users[assignIdx % users.length]._id;
          assignIdx++;
        }
      }

      const leadCode = await generateLeadCode(req.user.companyId);

      const newLead = new Lead({
        leadCode,
        companyId: req.user.companyId,
        source: 'IVR',
        status: 'New',
        stage: 'N/A',
        productRequired: ivrLead.ivr_option || ivrLead.subject || 'IVR Call Enquiry',
        describeRequirements: ivrLead.message || `Inbound IVR call from ${callerNumber}`,
        companyName: ivrLead.company_name || ivrLead.caller_name || 'IVR Caller',
        contactPerson: ivrLead.caller_name || `Caller_${callerNumber.slice(-4)}`,
        mobile: callerNumber,
        email: ivrLead.email || `ivr_${callerNumber}@noemail.com`,
        address: ivrLead.address || '',
        assignedTo,
        history: [{
          action: 'Lead Created',
          notes: `Auto-imported from IVR / Acefone (Caller: ${callerNumber})`,
          performedBy: req.user._id
        }]
      });
      newLead.$locals.door = 'ivr';

      await newLead.save();
      imported++;
    }

    await ApiSettings.updateOne(
      { _id: settings._id },
      { 'ivr.lastAssignedIndex': assignIdx, 'ivr.lastSyncedAt': new Date() }
    );

    res.json({ success: true, message: `IVR sync complete. Imported: ${imported}, Skipped: ${skipped}`, imported, skipped });
  } catch (error) {
    console.error('Error syncing IVR leads:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// IVR CALL LOG WEBHOOK (No Auth â€” called by Acefone)
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// Security S1 (30 Nov 2026): a webhook key must be text. A JSON body could send {"$ne": "x"}, which the database
// reads as "not equal to x" and which matched every company's settings (the website form let anyone create leads).
const textKey = (v) => (typeof v === 'string' ? v.trim() : '');

export const receiveIvrCallLog = async (req, res) => {
  try {
    const q = textKey(req.query.q);
    if (!q) return res.status(400).json({ success: false, message: 'Missing API token' });

    // Feature 37: every company that saved this Acefone key (a shared number logs to each).
    const ivrDocs = await companiesWithKey({ 'ivr.apiKey': q });
    if (!ivrDocs.length) return res.status(401).json({ success: false, message: 'Unauthorized token' });
    const targetCompanyIds = ivrDocs.map((d) => d.companyId);

    const data = req.body;
    const callId = data.call_id || '';
    if (!callId) return res.status(400).json({ success: false, message: 'Missing call_id' });

    const direction = data.direction || 'inbound';
    const cleanNum = (n) => n ? (n.replace(/\D/g, '')).slice(-10) : '';
    const clientNumber = direction === 'inbound'
      ? cleanNum(data.caller_id_number || data.customer_no_without_prefix)
      : cleanNum(data.call_to_number || data.customer_no_without_prefix);

    let agentName = data?.answered_agent?.name || data.answered_agent_name || '';
    agentName = agentName.replace(/-?\s*Extension/i, '').trim();

    // A shared IVR number can serve several companies at once, so the call
    // itself isn't inherently "for" one of them — log it (and try to match an
    // existing lead by mobile) under every company this IVR account serves.
    const savedLogs = [];
    for (const companyId of targetCompanyIds) {
      const exists = await CallLog.findOne({ companyId, callId }).select('_id').lean();
      if (exists) continue;

      const linkedLead = await Lead.findOne({ companyId, mobile: clientNumber }).select('_id').lean();

      const callLog = new CallLog({
        companyId,
        leadId: linkedLead?._id || null,
        callId,
        uuid: data.uuid || '',
        direction,
        status: data.call_status || '',
        description: data.reason_key || '',
        recordingUrl: data.recording_url || '',
        service: direction === 'clicktocall' ? 'ClickToCall' : 'Inbound',
        clientNumber,
        didNumber: cleanNum(data.call_to_number || data.did_no_without_prefix),
        agentNumber: data?.answered_agent?.agent_number || '',
        agentName,
        callDate: new Date(),
        callDuration: parseFloat(data.duration || 0),
        answeredSeconds: parseFloat(data.billsec || 0),
        minutesConsumed: Math.round(parseFloat(data.billsec || 0) / 60 * 100) / 100,
        hangupCause: data.hangup_cause || '',
        reason: data.reason_key || '',
        source: 'IVR'
      });
      await callLog.save();
      savedLogs.push({ callLogId: callLog._id, companyId, linkedLeadId: linkedLead?._id || null });
    }

    res.json({
      success: true,
      message: savedLogs.length ? 'Call log saved' : 'Duplicate call ignored',
      callLogs: savedLogs
    });
  } catch (error) {
    console.error('Error receiving IVR call log:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// WEBSITE WEBHOOK (No Auth â€” called by website forms)
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
export const receiveWebsiteWebhook = async (req, res) => {
  let logTo = []; // feature 50: the companies this call is for (logged on success and failure)
  try {
    const apiKey = textKey(req.query.q) || textKey(req.query.api_key) || textKey(req.body?.api_key);
    if (!apiKey) return res.status(400).json({ success: false, message: 'API Key Missing' });

    // Feature 37: every company that saved this website key (decision D), each with its own assignees.
    const websiteDocs = await companiesWithKey({ 'website.apiKey': apiKey, 'website.enabled': true }, { populate: ['website.assignedUserIds'] });
    if (!websiteDocs.length) return res.status(401).json({ success: false, message: 'Invalid API Key' });
    const targetCompanyIds = websiteDocs.map((d) => d.companyId);
    logTo = targetCompanyIds;
    const websiteAssignees = websiteDocs.flatMap((d) => d.website.assignedUserIds || []);

    const input = req.body || {};
    // Feature 50 part (b): the fields come from the shared builder (a retry uses the same code).
    const { name, mobile, email } = websiteLeadFields(input);

    if (!mobile && !email) {
      await recordRun({ companyIds: logTo, channel: 'website', how: 'push', ok: false, error: 'A form was sent with no mobile and no email' });
      return res.status(400).json({ success: false, message: 'Mobile or Email required' });
    }

    // No duplicate skip — same as the PHP website webhook: every form submission creates its own lead, even from a
    // repeat visitor. Applies per company too: every selected company gets its own lead.
    const failed = new Set();
    const created = await fanOutLeadToCompanies({
      companyIds: targetCompanyIds,
      assignedUserIds: websiteAssignees,
      dedupeQuery: null,
      door: 'website',
      buildFields: () => websiteLeadFields(input).fields,
      onError: keepOnError('website', { payload: websitePayload(input), buyer: { name, mobile } }, failed),
    });

    await recordRun({ companyIds: notFailed(logTo, failed), channel: 'website', how: 'push', ok: true, created });
    res.json({
      success: true,
      message: `Lead created from website in ${created.length} compan${created.length === 1 ? 'y' : 'ies'}${failed.size ? `; received for ${failed.size} more, saved shortly` : ''}`,
      leads: created.map(l => ({ leadId: l._id, companyId: l.companyId, leadCode: l.leadCode }))
    });
  } catch (error) {
    console.error('Error receiving website webhook:', error);
    await recordRun({ companyIds: logTo, channel: 'website', how: 'push', ok: false, error: error.message });
    // Feature 50 part (b): keep it for retry and say it was received, so the page doesn't send it a second time.
    const input = req.body || {};
    const { name, mobile, email } = websiteLeadFields(input);
    if (logTo.length && (mobile || email)) {
      for (const C of logTo) await keepFailed({ companyId: C, channel: 'website', payload: websitePayload(input), buyer: { name, mobile }, error: error.message });
      return res.json({ success: true, message: 'Received; it will be saved shortly', leads: [] });
    }
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// GET CALL LOGS FOR A LEAD
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// ─── AI BOT WEBHOOK (feature 77, 18 Dec 2026; no login — the company's AI Bot pushes the leads it reviewed) ───
// The contract: docs/client-features-2026-12/77-ai-bot-webhook-guide.html (1.2). The key: X-Api-Key or ?q=; one key =
// one company. Body: one lead, or { leads: [...] } (≤ 100). Each lead → created | exists (same botLeadId) | failed
// (its data) | queued (couldn't save now; kept and retried, feature 50). 200 with the results in the order sent.
// Guide 1.2 (26 Dec 2026): a lead may carry its `ad`. Its answer then says adSaved, and warnings name what was left out;
// a lead sent again gets the ad details it still misses.
export const receiveAiBotWebhook = async (req, res) => {
  let C = null;
  try {
    const apiKey = textKey(req.get('x-api-key')) || textKey(req.query.q);
    if (!apiKey) return res.status(401).json({ success: false, message: 'API key missing (X-Api-Key header or ?q=)' });
    const docs = await companiesWithKey({ 'aiBot.apiKey': apiKey, 'aiBot.enabled': true }, { populate: ['aiBot.assignedUserIds'] });
    if (!docs.length) return res.status(401).json({ success: false, message: 'Invalid or switched-off AI Bot key' });
    if (docs.length > 1) return res.status(401).json({ success: false, message: 'This key is saved by more than one company: generate a new key' });
    C = docs[0].companyId;
    const people = docs[0].aiBot?.assignedUserIds || [];

    const body = req.body;
    const list = Array.isArray(body) ? body
      : Array.isArray(body?.leads) ? body.leads
      : (body && typeof body === 'object' && Object.keys(body).length ? [body] : []);
    if (!list.length) return res.status(400).json({ success: false, message: 'No lead in the request (send one lead, or { "leads": [ ... ] })' });
    if (list.length > AI_BOT_MAX) return res.status(413).json({ success: false, message: `At most ${AI_BOT_MAX} leads in one call: split them` });

    const match = await productMatcher(C);
    const results = [], made = [];
    let failedCount = 0;
    const existing = async (botLeadId) => Lead.findOne({ companyId: C, botLeadId }).select('_id leadCode adRef').lean();
    const answer = (b, r, { saved, warning } = {}) => {
      const warnings = [...b.warnings, ...(warning ? [warning] : [])];
      results.push({ botLeadId: b.botLeadId, ...r, ...(b.adSent && saved !== undefined ? { adSaved: saved } : {}), ...(warnings.length ? { warnings } : {}) });
    };
    const answerExists = async (b, lead) => answer(b, { result: 'exists', leadCode: lead.leadCode }, b.fields.adRef ? await addMissingAd(lead, b.fields.adRef) : { saved: false });
    for (const raw of list) {
      const sentId = typeof raw?.botLeadId === 'string' || typeof raw?.botLeadId === 'number' ? String(raw.botLeadId).trim() : '';
      const b = aiBotLead(raw);
      if (!b.ok) { failedCount++; results.push({ botLeadId: sentId, result: 'failed', message: b.error }); continue; }
      const there = await existing(b.botLeadId);
      if (there) { await answerExists(b, there); continue; }
      const picks = match(b.fields.productRequired);
      const fields = picks.length ? { ...b.fields, productPicks: picks } : b.fields;
      try {
        const [lead] = await fanOutLeadToCompanies({ companyIds: [C], assignedUserIds: people, dedupeQuery: null, door: 'aibot', buildFields: () => fields });
        made.push(lead);
        answer(b, { result: 'created', leadCode: lead.leadCode }, { saved: !!b.fields.adRef });
      } catch (e) {
        // Two calls with the same bot id at once: the unique index lets one through; the other is "exists".
        const again = e?.code === 11000 ? await existing(b.botLeadId) : null;
        if (again) { await answerExists(b, again); continue; }
        console.error(`[ai-bot] lead ${b.botLeadId} not saved for company ${C}, kept for retry:`, e.message);
        const { api_key, q, ...payload } = raw; // eslint-disable-line no-unused-vars
        await keepFailed({ companyId: C, channel: 'aiBot', externalId: b.botLeadId, payload, buyer: { name: b.fields.contactPerson, mobile: b.fields.mobile }, error: e.message });
        await recordRun({ companyIds: [C], channel: 'aiBot', how: 'push', ok: false, error: `The lead could not be saved: ${e.message}` });
        answer(b, { result: 'queued', message: 'Received; it will be saved shortly' });
      }
    }
    await recordRun({ companyIds: [C], channel: 'aiBot', how: 'push', ok: true, created: made, skipped: failedCount });
    res.json({ success: true, results });
  } catch (error) {
    console.error('Error receiving AI Bot webhook:', error);
    if (C) await recordRun({ companyIds: [C], channel: 'aiBot', how: 'push', ok: false, error: error.message });
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

export const receiveIndiamartWebhook = async (req, res) => {
  let logTo = [], pushMobile = ''; // feature 50
  try {
    const authKey = textKey(req.query.q) || textKey(req.query.key);
    if (!authKey) return res.status(400).json({ success: false, message: 'Missing API key (?q=...)' });

    // Match either the legacy single-account fields or one of the
    // multi-account entries — same dual shape syncIndiamartLeads reads.
    // Feature 37: every company that saved this IndiaMART account (decision D: an account two
    // companies both added sends its leads to both, as the old "several companies" did).
    const imDocs = await companiesWithKey({ 'indiamart.enabled': true, $or: [{ 'indiamart.authKey': authKey }, { 'indiamart.accounts.authKey': authKey }] });
    if (!imDocs.length) return res.status(401).json({ success: false, message: 'Invalid or inactive IndiaMART API key' });
    const apiName = imDocs.map((d) => (d.indiamart.accounts || []).find((a) => a.authKey === authKey)?.apiName).find(Boolean) || 'Primary Account';
    const targetCompanyIds = imDocs.map((d) => d.companyId);
    logTo = targetCompanyIds;
    pushMobile = imDocs.map((d) => (d.indiamart.accounts || []).find((a) => a.authKey === authKey)?.sellerMobile || d.indiamart.sellerMobile).find(Boolean) || '';

    // IndiaMART posts either { RESPONSE: {...one lead...} } or
    // { RESPONSE: [...several...] } — normalise both to an array.
    const payload = req.body || {};
    let items = [];
    if (Array.isArray(payload.RESPONSE)) items = payload.RESPONSE;
    else if (payload.RESPONSE && typeof payload.RESPONSE === 'object') items = [payload.RESPONSE];
    else if (Array.isArray(payload)) items = payload;
    else if (payload.UNIQUE_QUERY_ID || payload.QUERY_ID) items = [payload];

    if (!items.length) {
      await recordRun({ companyIds: logTo, channel: 'indiamart', account: pushMobile, how: 'push', ok: false, error: 'IndiaMART sent a push with no lead in it', streak: false });
      return res.status(400).json({ success: false, message: 'No lead data found in webhook payload' });
    }

    let imported = 0;
    const made = [];
    const failed = new Set();

    for (const item of items) {
      const queryId = indiamartQueryIdOf(item);
      if (!queryId) continue;

      // 🎯 CRUNCHER FLOW: same as the polling sync (syncIndiamartLeads /
      // runBackgroundApiSync) — IndiaMART leads are always UNASSIGNED so all
      // three ingestion paths behave identically; Cruncher assigns manually.
      // Dedup (indiamartQueryId) is checked per company — same queryId the
      // polling sync uses, so a lead pushed by the webhook is never
      // re-imported later if polling ever runs for the same company too.
      const created = await fanOutLeadToCompanies({
        companyIds: targetCompanyIds,
        assignedUserIds: null,
        dedupeQuery: { indiamartQueryId: queryId },
        door: 'indiamart',
        buildFields: () => indiamartLeadFields(item, { apiName, via: 'IndiaMART webhook' }),
        onError: keepOnError('indiamart', { account: pushMobile, externalId: queryId, payload: { ...item, __apiName: apiName }, buyer: { name: item.SENDER_NAME, mobile: item.SENDER_MOBILE } }, failed, { account: pushMobile, streak: false }),
      });
      imported += created.length;
      made.push(...created);
    }

    for (const d of imDocs) {
      const acc = (d.indiamart.accounts || []).find((a) => a.authKey === authKey);
      if (acc) acc.lastSyncedAt = new Date();
      d.indiamart.lastSyncedAt = new Date();
      await d.save();
    }

    await recordRun({ companyIds: notFailed(logTo, failed), channel: 'indiamart', account: pushMobile, how: 'push', ok: true, created: made, streak: false });
    res.json({ success: true, message: `IndiaMART webhook processed. Leads created: ${imported} (across ${targetCompanyIds.length} compan${targetCompanyIds.length === 1 ? 'y' : 'ies'}, duplicates skipped automatically)` });
  } catch (error) {
    console.error('Error receiving IndiaMART webhook:', error);
    await recordRun({ companyIds: logTo, channel: 'indiamart', account: pushMobile, how: 'push', ok: false, error: error.message, streak: false });
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// ═══════════════════════════════════════════════════════════════
// GOOGLE ADS LEAD FORM WEBHOOK (No Auth — Google Ads pushes each Lead
// Form submission here in real time. Google's protocol is different
// from IndiaMART/Website: it (1) sends a "google_key" field in every
// payload that must match what's configured in Google Ads, and (2)
// requires the response body to be exactly {"google_key": "<same key>"}
// with HTTP 200 — that's how Google verifies the endpoint, both for the
// one-time test call made when the webhook is saved (is_test) and for
// every real lead after. Lead fields arrive as a user_column_data array
// of { column_id, column_name, string_value } — not fixed top-level keys.
// ═══════════════════════════════════════════════════════════════
export const receiveGoogleAdsWebhook = async (req, res) => {
  let logTo = []; // feature 50
  try {
    const payload = req.body || {};
    const googleKey = textKey(req.query.q) || textKey(payload.google_key);

    if (!googleKey) {
      return res.status(400).json({ success: false, message: 'Missing key' });
    }

    // Feature 37: every company that saved this Google Ads key (decision D), each with its own assignees.
    const gaDocs = await companiesWithKey({ 'googleAds.webhookKey': googleKey, 'googleAds.enabled': true }, { populate: ['googleAds.assignedUserIds'] });

    // Google's own key check — the payload's google_key must match what
    // this company configured, independent of the ?q= tenant lookup above.
    if (!gaDocs.length || payload.google_key !== googleKey) {
      // Still echo the contract shape back so Google's own key-mismatch
      // diagnostics work, just without ever creating a lead.
      return res.status(401).json({ google_key: payload.google_key || '' });
    }

    // Google sends a one-time verification call with is_test truthy when
    // the webhook is first saved (and whenever it's re-validated) — must
    // be acknowledged without creating a real lead.
    const isTest = String(payload.is_test || '').toLowerCase();
    if (isTest === '1' || isTest === 'true') {
      return res.status(200).json({ google_key: googleKey });
    }

    const targetCompanyIds = gaDocs.map((d) => d.companyId);
    logTo = targetCompanyIds;

    // Feature 50 part (b): the fields come from the shared builder (a retry uses the same code).
    const { leadId, name, mobile } = googleAdsLeadFields(payload);
    const { google_key: _gk, ...keptPayload } = payload;
    const failed = new Set();
    const created = await fanOutLeadToCompanies({
      companyIds: targetCompanyIds,
      assignedUserIds: gaDocs.flatMap((d) => d.googleAds.assignedUserIds || []),
      dedupeQuery: leadId ? { googleAdsLeadId: leadId } : null,
      door: 'googleads',
      buildFields: () => googleAdsLeadFields(payload).fields,
      onError: keepOnError('googleAds', { externalId: leadId, payload: keptPayload, buyer: { name, mobile } }, failed),
    });

    for (const d of gaDocs) { d.googleAds.lastSyncedAt = new Date(); await d.save(); }
    await recordRun({ companyIds: notFailed(logTo, failed), channel: 'googleAds', how: 'push', ok: true, created });

    // Google requires exactly this response shape to consider delivery successful
    return res.status(200).json({ google_key: googleKey });
  } catch (error) {
    console.error('Error receiving Google Ads webhook:', error);
    await recordRun({ companyIds: logTo, channel: 'googleAds', how: 'push', ok: false, error: error.message });
    // Feature 50 part (b): keep it for retry (Google's lead id is the resend check).
    try {
      const p = req.body || {};
      const { leadId, name, mobile } = googleAdsLeadFields(p);
      const { google_key: _gk, ...keptPayload } = p;
      for (const C of logTo) await keepFailed({ companyId: C, channel: 'googleAds', externalId: leadId, payload: keptPayload, buyer: { name, mobile }, error: error.message });
    } catch (e) { console.error('[googleAds] could not keep the lead:', e.message); }
    res.status(500).json({ google_key: req.query.q || req.body?.google_key || '' });
  }
};

// ═══════════════════════════════════════════════════════════════
// FACEBOOK / META LEAD ADS WEBHOOK — two very different steps, unlike
// IndiaMART/Website/Google Ads:
//
// 1. GET  — Facebook's one-time (and periodic re-)verification handshake.
//    It sends hub.mode/hub.verify_token/hub.challenge and expects the raw
//    hub.challenge string echoed back as plain text with HTTP 200 — NOT
//    JSON. This must match before Facebook will ever call the POST side.
//
// 2. POST — sent every time a lead form is submitted. Unlike the others,
//    this payload does NOT contain the lead's actual answers — only a
//    leadgen_id. We must call back out to the Graph API ourselves with a
//    stored Page Access Token to fetch the real field_data. If that token
//    is missing/expired, the webhook still succeeds (Facebook only cares
//    that we returned 200 fast) but no Lead gets created — check server
//    logs for "[Facebook]" errors if leads aren't appearing.
//
// No HMAC (X-Hub-Signature-256) check here — the real security boundary
// is that lead field data is always pulled server-side from Facebook's
// Graph API using our own Page Access Token, so a forged POST can't
// inject fake lead data even without a signature check.
// ═══════════════════════════════════════════════════════════════
export const verifyFacebookWebhook = async (req, res) => {
  try {
    const mode = req.query['hub.mode'];
    const token = textKey(req.query['hub.verify_token']);
    const challenge = req.query['hub.challenge'];

    if (mode !== 'subscribe' || !token) {
      return res.status(400).send('Bad Request');
    }

    // hub.verify_token IS our tenant/security identifier here — Facebook's
    // protocol already gives us a shared secret round-trip, so no separate
    // ?q= param is needed the way the other webhooks use one.
    // Feature 37: any company that saved this verify token.
    const fbDocs = await companiesWithKey({ 'facebook.verifyToken': token, 'facebook.enabled': true });
    if (!fbDocs.length) {
      return res.status(403).send('Verification token mismatch');
    }

    // Must be the RAW challenge string, plain text, not JSON-wrapped
    return res.status(200).send(challenge);
  } catch (error) {
    console.error('Error verifying Facebook webhook:', error);
    res.status(500).send('Server error');
  }
};

export const receiveFacebookWebhook = async (req, res) => {
  const body = facebookBody(req); // its long numbers (lead, form, ad) as text, digit for digit

  // Facebook needs HTTP 200 back within a few seconds or it treats the
  // subscription as failing — acknowledge immediately, then process.
  res.status(200).json({ received: true });

  if (body.object !== 'page') return;

  try {
    for (const entry of (body.entry || [])) {
      const pageId = entry.id;
      for (const change of (entry.changes || [])) {
        if (change.field !== 'leadgen') continue;
        const leadgenId = change.value?.leadgen_id;
        if (!leadgenId) continue;
        await processFacebookLead(pageId, leadgenId, change.value || {});
      }
    }
  } catch (error) {
    console.error('[Facebook] Error processing lead webhook:', error);
  }
};

async function processFacebookLead(pageId, leadgenId, changeValue) {
  // Feature 37: every company that saved this page (matched by the page id Facebook sends).
  if (!pageId) { console.error(`[Facebook] Lead ${leadgenId} came without a page id — dropped.`); return; }
  const fbDocs = await companiesWithKey({ 'facebook.enabled': true, 'facebook.pageId': String(pageId) }, { populate: ['facebook.assignedUserIds'] });
  if (!fbDocs.length) {
    console.error(`[Facebook] No company has page ${pageId} switched on — lead ${leadgenId} dropped.`);
    return;
  }
  const targetCompanyIds = fbDocs.map((d) => d.companyId);

  // The lead is fetched once, with the first saved page token.
  const pageAccessToken = fbDocs.map((d) => d.facebook.pageAccessToken).find(Boolean);
  // Feature 50: a lead that can't be fetched is logged as a failure (the bell, the health card) and, part (b), kept
  // per company for retry: Facebook keeps it ~90 days, so it can be fetched again once the token is fixed.
  const fbPayload = { pageId: String(pageId), changeValue };
  const got = await fetchFacebookLead(leadgenId, pageAccessToken);
  if (!got.ok) {
    console.error(`[Facebook] Lead ${leadgenId} could not be fetched, kept for retry: ${got.error}`);
    await recordRun({ companyIds: targetCompanyIds, channel: 'facebook', how: 'push', ok: false, error: got.error });
    for (const C of targetCompanyIds) await keepFailed({ companyId: C, channel: 'facebook', externalId: leadgenId, payload: fbPayload, error: got.error });
    return;
  }
  const { name, mobile } = facebookLeadFields(got.leadData, leadgenId, changeValue);
  const failed = new Set();
  const created = await fanOutLeadToCompanies({
    companyIds: targetCompanyIds,
    assignedUserIds: fbDocs.flatMap((d) => d.facebook.assignedUserIds || []),
    dedupeQuery: { facebookLeadId: leadgenId },
    door: 'facebook',
    buildFields: () => facebookLeadFields(got.leadData, leadgenId, changeValue).fields,
    onError: keepOnError('facebook', { externalId: leadgenId, payload: fbPayload, buyer: { name, mobile } }, failed),
  });

  for (const d of fbDocs) { d.facebook.lastSyncedAt = new Date(); await d.save(); }
  await recordRun({ companyIds: notFailed(targetCompanyIds, failed), channel: 'facebook', how: 'push', ok: true, created });
}

export const getCallLogs = async (req, res) => {
  try {
    const { id } = req.params;
    const lead = await Lead.findById(id);
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });

    // Find by leadId OR by clientNumber matching lead mobile
    const callLogs = await CallLog.find({
      companyId: req.user.companyId,
      $or: [
        { leadId: id },
        { clientNumber: lead.mobile?.replace(/\D/g, '').slice(-10) }
      ]
    }).sort({ createdAt: -1 }).limit(50);

    res.json({ success: true, callLogs });
  } catch (error) {
    console.error('Error fetching call logs:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// ═══════════════════════════════════════════════════════════════
// CLICK-TO-CALL (Acefone) — Agent ke phone pe call karo, phir customer se connect
// ═══════════════════════════════════════════════════════════════
export const clickToCall = async (req, res) => {
  try {
    const { customerNumber } = req.body;
    if (!customerNumber) {
      return res.status(400).json({ success: false, message: 'Customer number required' });
    }

    // Feature 37: the caller's company's own Acefone settings.
    const settings = await integrationsOf(req.user.companyId);
    if (!settings?.ivr?.enabled || !settings.ivr.apiKey) {
      return res.status(400).json({ success: false, message: 'IVR API not configured. Please configure in API Settings.' });
    }

    // Get current user's IVR extension number
    const currentUser = await User.findById(req.user._id);
    const agentNumber = currentUser?.ivrNumber;
    if (!agentNumber) {
      return res.status(400).json({ success: false, message: `Your IVR extension number is not set. Please contact admin to set your IVR Number in your profile.` });
    }

    const callerID = settings.ivr.callerID || agentNumber;
    const apiKey   = settings.ivr.apiKey;

    // Acefone Click-to-Call API
    // Docs: https://www.acefone.in/api-documentation
    const payload = {
      api_key:        apiKey,
      caller_id:      callerID,
      agent_number:   agentNumber,
      customer_number: customerNumber.replace(/\D/g, ''),
    };

    console.log('[ClickToCall] Initiating call:', { agentNumber, customerNumber, callerID });

    let acefoneRes;
    try {
      const response = await fetch('https://api.acefone.in/click_to_call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000)
      });
      acefoneRes = await response.json();
      console.log('[ClickToCall] Acefone response:', acefoneRes);
    } catch (fetchErr) {
      return res.status(502).json({ success: false, message: `Acefone API unreachable: ${fetchErr.message}` });
    }

    if (acefoneRes.status === 'success' || acefoneRes.success === true || acefoneRes.code === 200) {
      // Log the call attempt in CallLog
      const CallLog = (await import('../models/CallLog.js')).default;
      const lead = await Lead.findOne({ companyId: req.user.companyId, mobile: { $regex: customerNumber.replace(/\D/g, '').slice(-10) } });

      await CallLog.create({
        companyId: req.user.companyId,
        leadId: lead?._id || null,
        callId: acefoneRes.call_id || `ctc_${Date.now()}`,
        direction: 'outbound',
        status: 'initiated',
        service: 'ClickToCall',
        clientNumber: customerNumber.replace(/\D/g, '').slice(-10),
        agentNumber,
        agentName: currentUser?.fullName || '',
        callDate: new Date(),
        source: 'IVR'
      });

      // Feature 47: a call to an open lead's number by its owner counts as contact.
      const digits = String(customerNumber).replace(/\D/g, '').slice(-10);
      if (digits.length === 10) {
        const called = await Lead.findOne({ companyId: req.user.companyId, assignedTo: req.user._id, mobile: new RegExp(`${digits}$`) }).select('_id').lean();
        if (called) await markContact(called._id, req.user);
      }
      return res.json({ success: true, message: 'Call initiated! Your phone will ring first, then connect to customer.', callId: acefoneRes.call_id });
    } else {
      return res.status(400).json({ success: false, message: acefoneRes.message || acefoneRes.error || 'Acefone call failed', raw: acefoneRes });
    }
  } catch (error) {
    console.error('[ClickToCall] Error:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};
export const runBackgroundApiSync = async () => {
  console.log('🔄 [CRON] Starting background IndiaMART & IVR Lead Sync...');
  try {
    // Feature 37 (1 Dec 2026): each company has its own accounts. An account (or Acefone key) that
    // several companies saved is pulled ONCE (IndiaMART limits how often an account may be pulled)
    // and its leads go to each of those companies (decision D).
    // 1. IndiaMART: group every company's active accounts by the account (mobile + key).
    const imDocs = await companiesWith({ 'indiamart.enabled': true });
    const accountsByKey = new Map(); // `${mobile}|${key}` → { account, docs: [doc] }
    for (const d of imDocs) {
      for (const acc of (d.indiamart.accounts || []).filter((a) => a.sellerMobile && a.authKey)) {
        const k = `${acc.sellerMobile}|${acc.authKey}`;
        if (!accountsByKey.has(k)) accountsByKey.set(k, { account: acc, docs: [] });
        accountsByKey.get(k).docs.push(d);
      }
    }
    if (!accountsByKey.size) console.log('[CRON] IndiaMART: no company has an active account — skipping.');
    let imImported = 0;
    for (const { account, docs } of accountsByKey.values()) {
      try {
        const { sellerMobile, authKey, apiName } = account;
        // 2 Dec 2026: the current Pull API (crmListing/v2 + CRM key) — services/integrations/indiamartLeads.js
        const pulled = await fetchIndiamartLeads(authKey, `CRON ${apiName || sellerMobile}`);
        // Feature 50: every pull is logged per company (the health card, the "not working" bell).
        const runLog = { companyIds: docs.map((d) => d.companyId), channel: 'indiamart', account: sellerMobile, accountName: apiName, how: 'pull' };
        if (!pulled.ok) {
          console.error(`[CRON] IndiaMART sync error for account ${apiName || sellerMobile}: ${pulled.message}`);
          await recordRun({ ...runLog, ok: false, error: pulled.message });
          continue; // lastSyncedAt stays as it was: the pull didn't happen
        }
        const made = [];
        if (pulled.leads.length) {
          const companyIds = docs.map((d) => d.companyId);
          for (const lead of pulled.leads) {
            const queryId = indiamartQueryIdOf(lead);
            if (!queryId) continue;
            // 🎯 CRUNCHER FLOW: IndiaMART leads always UNASSIGNED — Cruncher assigns manually.
            // Dedup (indiamartQueryId) is per company, matching the push webhook's key.
            const created = await fanOutLeadToCompanies({
              companyIds,
              assignedUserIds: null,
              dedupeQuery: { indiamartQueryId: queryId },
              door: 'indiamart',
              buildFields: () => indiamartLeadFields(lead, { apiName: apiName || 'Default', via: 'background sync' }),
            });
            imImported += created.length;
            made.push(...created);
          }
        }
        await recordRun({ ...runLog, ok: true, created: made });
        for (const d of docs) {
          const acc = (d.indiamart.accounts || []).find((a) => a.sellerMobile === sellerMobile && a.authKey === authKey);
          if (acc) acc.lastSyncedAt = new Date();
        }
      } catch (accErr) {
        console.error(`[CRON] IndiaMART sync error for account ${account.apiName || account.sellerMobile}:`, accErr.message);
        await recordRun({ companyIds: docs.map((d) => d.companyId), channel: 'indiamart', account: account.sellerMobile, accountName: account.apiName, how: 'pull', ok: false, error: accErr.message });
      }
    }
    for (const d of imDocs) { d.indiamart.lastSyncedAt = new Date(); await d.save(); }
    if (accountsByKey.size) console.log(`[CRON] IndiaMART sync complete. Leads created: ${imImported} (${accountsByKey.size} account(s), ${imDocs.length} compan${imDocs.length === 1 ? 'y' : 'ies'}).`);

    // 2. Acefone: group the companies by API key; each company's leads go to its own people.
    const ivrDocs = await companiesWith({ 'ivr.enabled': true, 'ivr.apiKey': { $nin: ['', null] } }, { populate: ['ivr.assignedUserIds'] });
    const ivrByKey = new Map();
    for (const d of ivrDocs) {
      if (!ivrByKey.has(d.ivr.apiKey)) ivrByKey.set(d.ivr.apiKey, []);
      ivrByKey.get(d.ivr.apiKey).push(d);
    }
    if (!ivrByKey.size) console.log('[CRON] IVR: no company has Acefone switched on — skipping.');
    for (const [apiKey, docs] of ivrByKey) {
      try {
        const response = await fetch(`https://api.acefone.in/get_leads?api_key=${encodeURIComponent(apiKey)}`);
        const data = await response.json();
        const leads = data?.data || (Array.isArray(data) ? data : []);
        let ivrImported = 0;
        const companyIds = docs.map((d) => d.companyId);
        const assignedUserIds = docs.flatMap((d) => d.ivr.assignedUserIds || []);
        for (const ivrLead of leads) {
          const callerNumber = (ivrLead.caller_number || '').trim();
          if (!callerNumber) continue;
          // Each company's pick is random among its own people (fanOutLeadToCompanies filters by company);
          // round-robin still applies on the manual "Sync" button (syncIvrLeads).
          const created = await fanOutLeadToCompanies({
            companyIds,
            assignedUserIds,
            dedupeQuery: { mobile: callerNumber, source: 'IVR' },
            door: 'ivr',
            buildFields: () => ({
              source: 'IVR',
              status: 'New',
              stage: 'N/A',
              productRequired: ivrLead.ivr_option || ivrLead.subject || 'IVR Call Enquiry',
              describeRequirements: ivrLead.message || `Inbound IVR call from ${callerNumber}`,
              companyName: ivrLead.company_name || ivrLead.caller_name || 'IVR Caller',
              contactPerson: ivrLead.caller_name || `Caller_${callerNumber.slice(-4)}`,
              mobile: callerNumber,
              email: ivrLead.email || `ivr_${callerNumber}@noemail.com`,
              address: ivrLead.address || '',
              history: [{
                action: 'Lead Created',
                notes: `Auto-imported via scheduled background sync (Caller: ${callerNumber})`,
                performedBy: null
              }]
            })
          });
          ivrImported += created.length;
        }
        for (const d of docs) await ApiSettings.updateOne({ _id: d._id }, { $set: { 'ivr.lastSyncedAt': new Date() } });
        if (leads.length) console.log(`[CRON] IVR sync complete. Leads created: ${ivrImported} across ${docs.length} compan${docs.length === 1 ? 'y' : 'ies'}.`);
      } catch (ivrErr) {
        console.error('[CRON] IVR sync error:', ivrErr.message);
      }
    }
  } catch (globalErr) {
    console.error('[CRON] Lead Sync job failed:', globalErr);
  }
};
