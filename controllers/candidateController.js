/** @format */

import Candidate from "../models/Candidate.js";
import JobOpening from "../models/JobOpenings.js";
import { companyMatch, isPlatformAdmin } from "../utils/companyScope.js";
import { userHasPermission } from "../middleware/permissions.js";

// Security row 4 (28 Nov 2026): a Manager's "interviewFeedback" switch let them change ANY candidate in the
// company. HR (and holders of HR's own recruitment switches) keep that; a Manager changes only the
// candidates they interview: the candidate's or the job's recruiting manager.
const RECRUIT_HR_ROLES = ["HR-Admin", "Hr Admin", "Company Admin"];
const isRecruitHr = (u) => isPlatformAdmin(u) || RECRUIT_HR_ROLES.includes(u?.role)
  || ["candidates", "interviewPipeline"].some((f) => userHasPermission(u, "hrms", f, "edit"));

/**
 * ➕ Add Candidate
 */
export const addCandidate = async (req, res) => {
  try {
    const { name, email, mobile, jobId, jobTitle, recruitingManager, hiringDate, joiningDate } = req.body;

    if (!name || !email || !jobId || !jobTitle || !mobile || !req.file) {
      return res.status(400).json({
        message: "Name, Email, Mobile, Job, Title and Resume are required",
      });
    }

    const resumeUrl = `/uploads/resumes/${req.file.filename}`;

    const candidate = await Candidate.create({
      name,
      email,
      jobId,
      jobTitle,
      recruitingManager,
      mobile,
      resumeUrl,
      hiringDate,
      joiningDate,
      companyId: req.user.companyId || null,
    });

    res.status(201).json({
      message: "Candidate added successfully",
      candidate,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to add candidate",
      error: error.message,
    });
  }
};

/**
 * 🌐 Public: Candidate applies from the company website (no auth)
 */
export const applyToJob = async (req, res) => {
  try {
    // Pasted from a browser/Postman — strip stray whitespace/newlines before
    // it reaches Mongoose, same fix as the public job-openings endpoints.
    const jobId = (req.params.jobId || "").trim();
    if (!/^[0-9a-fA-F]{24}$/.test(jobId)) {
      return res.status(400).json({ success: false, message: "jobId is not a valid id — check for an extra space or line break from copy-paste" });
    }

    const job = await JobOpening.findById(jobId);
    if (!job) {
      return res.status(404).json({ success: false, message: "Job opening not found" });
    }
    if (job.status !== "Open") {
      return res.status(400).json({ success: false, message: "This job opening is no longer accepting applications" });
    }

    const { name, email, mobile } = req.body;
    if (!name || !email || !mobile || !req.file) {
      return res.status(400).json({ success: false, message: "Name, Email, Mobile and Resume are required" });
    }

    // A flaky network retry or a double-click on "Submit" shouldn't create a
    // second candidate for the same person + job — just confirm the existing one.
    const existing = await Candidate.findOne({ jobId: job._id, email: email.trim().toLowerCase() });
    if (existing) {
      return res.json({
        success: true,
        message: "You have already applied for this position",
        candidateId: existing._id,
      });
    }

    const resumeUrl = `/uploads/resumes/${req.file.filename}`;

    const candidate = await Candidate.create({
      name,
      email: email.trim().toLowerCase(),
      mobile,
      jobId: job._id,
      jobTitle: job.jobTitle,
      recruitingManager: job.recruitingManager,
      resumeUrl,
      companyId: job.companyId,
    });

    res.status(201).json({
      success: true,
      message: "Application submitted successfully",
      candidateId: candidate._id,
      jobTitle: candidate.jobTitle,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to submit application", error: error.message });
  }
};

/**
 * 📋 Get All Candidates
 */
export const getAllCandidates = async (req, res) => {
  try {
    const { search, page, limit } = req.query;
    const filter = {};

    if (req.user.role === 'Super Admin') {
      // Superadmin can optionally filter by companyId query param
      const { companyId } = req.query;
      if (companyId) filter.companyId = companyId;
    } else {
      // All other roles are strictly scoped to their own company
      if (req.user.companyId) {
        filter.companyId = req.user.companyId;
      }
    }

    if (search) {
      const re = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: re }, { email: re }, { jobTitle: re }];
    }

    const query = Candidate.find(filter)
      .populate({
        path: "jobId",
        populate: {
          path: "recruitingManager",
          select: "fullName username email",
        },
      })
      .sort({ createdAt: -1 });

    // Pagination is opt-in via `page` — InterviewPipeline.tsx needs the full
    // list for its status-grouped board and calls this with no params.
    if (page) {
      const pageNum = Math.max(1, parseInt(page) || 1);
      const limitNum = Math.max(1, parseInt(limit) || 15);
      const total = await Candidate.countDocuments(filter);
      const candidates = await query.skip((pageNum - 1) * limitNum).limit(limitNum);
      return res.json({
        data: candidates,
        pagination: { current: pageNum, total: Math.ceil(total / limitNum) || 1, count: total },
      });
    }

    const candidates = await query;
    res.json(candidates);
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch candidates",
      error: error.message,
    });
  }
};

/**
 * 🔄 Update Candidate
 */
export const updateCandidate = async (req, res) => {
  try {
    const { name, email, mobile, jobId, jobTitle, recruitingManager, hiringDate, joiningDate } = req.body;

    const updateData = {
      name,
      email,
      jobId,
      jobTitle,
      recruitingManager,
      mobile,
      hiringDate,
      joiningDate,
    };

    if (req.file) {
      updateData.resumeUrl = `/uploads/resumes/${req.file.filename}`;
    }

    const candidate = await Candidate.findOneAndUpdate({ _id: req.params.id, ...companyMatch(req.user) }, updateData, {
      new: true,
    });

    if (!candidate) {
      return res.status(404).json({ message: "Candidate not found" });
    }

    res.json({ message: "Candidate updated successfully", candidate });
  } catch (error) {
    res.status(500).json({
      message: "Failed to update candidate",
      error: error.message,
    });
  }
};

/**
 * 🔄 Update Status
 */
export const updateCandidateStatus = async (req, res) => {
  try {
    const { status } = req.body;

    const candidate = await Candidate.findOneAndUpdate({ _id: req.params.id, ...companyMatch(req.user) },
      { status },
      { new: true }
    );

    if (!candidate) {
      return res.status(404).json({ message: "Candidate not found" });
    }

    res.json({ message: "Status updated", candidate });
  } catch (error) {
    res.status(500).json({
      message: "Failed to update status",
      error: error.message,
    });
  }
};

/**
 * 🗑️ Delete
 */
export const deleteCandidate = async (req, res) => {
  try {
    const candidate = await Candidate.findOneAndDelete({ _id: req.params.id, ...companyMatch(req.user) });
    if (!candidate) {
      return res.status(404).json({ message: "Candidate not found" });
    }
    res.json({ message: "Candidate deleted" });
  } catch (error) {
    res.status(500).json({
      message: "Failed to delete candidate",
      error: error.message,
    });
  }
};

/**
 * 📋 Get Candidates for a specific Manager
 */
export const getCandidatesForManager = async (req, res) => {
  try {
    const managerId = req.user._id;
    const { search, page, limit } = req.query;

    // Company-wise scope filter
    const companyFilter = {};
    if (req.user.companyId) {
      companyFilter.companyId = req.user.companyId;
    }

    // 1. Find jobs where this manager is the recruiting manager (within company)
    const jobs = await JobOpening.find({ recruitingManager: managerId, ...companyFilter }).select("_id");
    const jobIds = jobs.map((job) => job._id);

    // 2. Find candidates for these jobs OR directly assigned candidates (within company)
    const candidateFilter = {
      ...companyFilter,
      $or: [
        { jobId: { $in: jobIds } },
        { recruitingManager: managerId },
      ],
    };
    if (search) {
      const re = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      candidateFilter.$and = [{ $or: candidateFilter.$or }, { $or: [{ name: re }, { email: re }, { jobTitle: re }] }];
      delete candidateFilter.$or;
    }

    const query = Candidate.find(candidateFilter).populate("jobId").sort({ createdAt: -1 });

    if (page) {
      const pageNum = Math.max(1, parseInt(page) || 1);
      const limitNum = Math.max(1, parseInt(limit) || 15);
      const total = await Candidate.countDocuments(candidateFilter);
      const candidates = await query.skip((pageNum - 1) * limitNum).limit(limitNum);
      return res.json({
        data: candidates,
        pagination: { current: pageNum, total: Math.ceil(total / limitNum) || 1, count: total },
      });
    }

    const candidates = await query;
    res.json(candidates);
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch candidates for manager",
      error: error.message,
    });
  }
};

/**
 * 🔄 Update Interview Rounds & Feedback
 */
export const updateInterviewFeedback = async (req, res) => {
  try {
    const { 
      applied, 
      shortlisted, 
      hrRound, 
      techRound, 
      offer, 
      hired, 
      feedback,
      status 
    } = req.body;

    if (!isRecruitHr(req.user)) {
      const c = await Candidate.findOne({ _id: req.params.id, ...companyMatch(req.user) }).select("recruitingManager jobId").lean();
      if (!c) return res.status(404).json({ message: "Candidate not found" });
      const me = String(req.user._id);
      const job = !c.recruitingManager || String(c.recruitingManager) !== me
        ? await JobOpening.findById(c.jobId).select("recruitingManager").lean() : null;
      if (String(c.recruitingManager || "") !== me && String(job?.recruitingManager || "") !== me) {
        return res.status(403).json({ message: "You can give feedback only on candidates you interview." });
      }
    }

    const candidate = await Candidate.findOneAndUpdate({ _id: req.params.id, ...companyMatch(req.user) },
      { 
        applied, 
        shortlisted, 
        hrRound, 
        techRound, 
        offer, 
        hired, 
        feedback,
        status
      },
      { new: true }
    );

    if (!candidate) {
      return res.status(404).json({ message: "Candidate not found" });
    }

    res.json({ message: "Interview feedback updated", candidate });
  } catch (error) {
    res.status(500).json({
      message: "Failed to update interview feedback",
      error: error.message,
    });
  }
};
