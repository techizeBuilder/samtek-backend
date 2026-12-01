/** @format */

import TravelRequest from "../models/TravelRequest.js";
import User from "../models/User.js";
import { canApprove } from "../utils/companyScope.js";
import fs from "fs";

// A refused upload removes the file multer already stored (E3, 28 Nov 2026): refusals mustn't leave files on disk.
const dropFile = (req) => { if (req?.file?.path) fs.unlink(req.file.path, () => {}); };

/* ================= CREATE ================= */
export const createTravelRequest = async (req, res) => {
  try {
    const { purpose, destination, fromDate, toDate, budget, remarks } =
      req.body;

    const request = await TravelRequest.create({
      employee: req.user._id,
      purpose,
      destination,
      fromDate,
      toDate,
      budget,
      remarks,

      // 👇 initially finance fields empty
      payable: undefined,
      paymentStatus: "UNPAID",

      // 👇 if receipt uploaded
      receiptUrl: req.file ? `/uploads/travel/${req.file.filename}` : undefined,

      status: "PENDING",
    });

    res.status(201).json(request);
  } catch (error) {
    console.error(error);
    if (error?.name === "ValidationError" || error?.name === "CastError") return res.status(400).json({ message: error.message }); // security row 4 (28 Nov): bad input is 400, not 500
    res.status(500).json({
      message: "Failed to create travel request",
    });
  }
};

/* ================= GET MY REQUESTS (EMPLOYEE) ================= */
export const getMyTravelRequests = async (req, res) => {
  try {
    const { page, limit } = req.query;
    const query = { employee: req.user._id };

    if (page || limit) {
      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.max(1, parseInt(limit, 10) || 20);
      const [requests, total] = await Promise.all([
        TravelRequest.find(query).sort({ createdAt: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum),
        TravelRequest.countDocuments(query),
      ]);
      return res.json({
        data: requests,
        pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
      });
    }

    const requests = await TravelRequest.find(query).sort({ createdAt: -1 });
    res.json(requests);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch travel requests" });
  }
};

/* ================= GET ALL (HR / ADMIN) ================= */
export const getAllTravelRequests = async (req, res) => {
  try {
    const fetchedRequests = await TravelRequest.find()
      .populate("employee", "fullName username email")
      .sort({ createdAt: -1 })
      .lean();

    const requests = fetchedRequests.map(r => {
      if (r.employee) {
        r.employee.name = r.employee.fullName || r.employee.username || 'Unknown';
      }
      return r;
    });

    res.json(requests);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch requests" });
  }
};

/* ================= UPDATE (VIEW / EDIT) ================= */
// Security E1 (28 Nov 2026): this found the request by id alone and wrote the whole body onto it, so anyone
// could change any travel request in any company, including setting their own to APPROVED / PAID. Now the
// employee edits only their own request, only while it waits (PENDING), and only the form's fields. The
// status changes only through the manager's / HR's decision routes (canApprove).
const EDITABLE = ['purpose', 'destination', 'fromDate', 'toDate', 'budget', 'remarks'];
export const updateTravelRequest = async (req, res) => {
  try {
    const request = await TravelRequest.findOne({ _id: req.params.id, employee: req.user._id });
    if (!request) {
      dropFile(req);
      return res.status(404).json({ message: "Request not found" });
    }
    if (request.status !== "PENDING") {
      dropFile(req);
      return res.status(400).json({ message: "Only a request still waiting for a decision can be changed." });
    }
    const b = req.body || {};
    if (b.budget !== undefined && !(Number(b.budget) >= 0)) {
      return res.status(400).json({ message: "The budget must be a number, 0 or more." });
    }
    for (const k of EDITABLE) if (b[k] !== undefined) request[k] = k === 'budget' ? Number(b[k]) : b[k];
    if (req.file) request.receiptUrl = `/uploads/travel/${req.file.filename}`;
    if (request.fromDate && request.toDate && new Date(request.toDate) < new Date(request.fromDate)) {
      return res.status(400).json({ message: "The return date can't be before the start date." });
    }
    await request.save();
    res.json(request);
  } catch (error) {
    if (error?.name === "ValidationError" || error?.name === "CastError") return res.status(400).json({ message: error.message });
    res.status(500).json({ message: "Failed to update request" });
  }
};

/* ================= DELETE ================= */
export const deleteTravelRequest = async (req, res) => {
  try {
    const request = await TravelRequest.findOneAndDelete({
      _id: req.params.id,
      employee: req.user._id,
    });

    if (!request) {
      return res.status(404).json({ message: "Request not found" });
    }

    res.json({ message: "Travel request deleted" });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete request" });
  }
};

/* ================= APPROVE / REJECT (HR) ================= */
export const updateTravelRequestStatus = async (
  req,
  res,
) => {
  try {
    const { status } = req.body;

    const request = await TravelRequest.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true },
    );

    if (!request) {
      return res.status(404).json({ message: "Request not found" });
    }

    res.json(request);
  } catch (error) {
    res.status(500).json({ message: "Failed to update status" });
  }
};
export const getManagerTravelRequests = async (
  req,
  res,
) => {
  try {
    const managerId = req.user._id;
    const { search, status, page, limit } = req.query;

    const team = await User.find({ reportingManager: managerId }, "_id");
    const employeeIds = team.map((u) => u._id);

    const filter = { employee: { $in: employeeIds } };
    if (status && status !== 'all') filter.status = status;

    const fetchedRequests = await TravelRequest.find(filter)
      .populate("employee", "fullName username email")
      .sort({ createdAt: -1 })
      .lean();

    let requests = fetchedRequests.map(r => {
      if (r.employee) {
        r.employee.name = r.employee.fullName || r.employee.username || 'Unknown';
      }
      return r;
    });

    if (search) {
      const re = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      requests = requests.filter((r) => re.test(r.employee?.name || ''));
    }

    // Pagination is opt-in via `page`.
    if (page) {
      const pageNum = Math.max(1, parseInt(page) || 1);
      const limitNum = Math.max(1, parseInt(limit) || 15);
      const total = requests.length;
      const pageItems = requests.slice((pageNum - 1) * limitNum, pageNum * limitNum);
      return res.json({
        data: pageItems,
        pagination: { current: pageNum, total: Math.ceil(total / limitNum) || 1, count: total },
      });
    }

    res.json(requests);
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch manager travel requests",
    });
  }
};
export const updateManagerTravelStatus = async (
  req,
  res,
) => {
  try {
    const { status } = req.body;

    if (!["APPROVED", "REJECTED"].includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }

    const current = await TravelRequest.findById(req.params.id).select("employee").lean();
    if (current && !(await canApprove(req.user, current.employee, { features: ["travelRequests"] }))) {
      return res.status(403).json({ message: "You can't decide on this person's request." });
    }

    const request = await TravelRequest.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true },
    );

    if (!request) {
      return res.status(404).json({ message: "Request not found" });
    }

    res.json(request);
  } catch (error) {
    res.status(500).json({ message: "Failed to update status" });
  }
};
export const uploadTravelReceipt = async (req, res) => {
  try {

    // Security E3 (28 Nov 2026): only your own travel request (it found any request, in any company).
    const travel = await TravelRequest.findOne({ _id: req.params.id, employee: req.user._id });


    if (!travel) {
      dropFile(req);
      return res.status(404).json({ message: "Travel request not found" });
    }

    if (travel.status?.toUpperCase() !== "APPROVED") {
      dropFile(req);
      return res
        .status(400)
        .json({ message: "Receipt allowed only for approved travel" });
    }

    if (!req.file) {
      return res.status(400).json({ message: "Receipt file required" });
    }

    travel.receiptUrl = `/uploads/travel/${req.file.filename}`;
    await travel.save();

    res.json(travel);
  } catch (error) {
    res.status(500).json({
      message: error.message || "Failed to upload receipt",
    });
  }
};
