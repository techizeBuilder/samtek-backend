/** @format */

import mongoose from "mongoose";
import LeaveType from "../models/LeaveType.js";
import { companyMatch } from "../utils/companyScope.js";

// Security E5 (30 Nov 2026): a form the database refuses (missing / wrong field) is 400 with the reason, not 500.
const serverError = (res, error) => (error?.name === 'ValidationError' || error?.name === 'CastError')
  ? res.status(400).json({ message: error.message })
  : res.status(500).json({ message: "Server Error", error: error.message });

// Security check day 3 (26 Nov 2026, finding 1): open / edit / delete by id were not limited to the
// caller's company, so HR in one company could change or delete another company's leave types.
// Now always within the company (the Super Admin: any). docs/security-checks/2026-11-26-hr-admin.md
const ownLeaveType = (req) => (mongoose.isValidObjectId(req.params.id) ? { _id: req.params.id, ...companyMatch(req.user) } : null);

// @desc    Add new Leave Type
// @route   POST /api/leave-types
export const addLeaveType = async (req, res) => {
  try {
    const { name, code, maxDays, paid, carryForward, isActive } = req.body;

    // Check duplicate code per company
    const existingLeaveType = await LeaveType.findOne({
      code,
      companyId: req.user.companyId || null,
    });
    if (existingLeaveType) {
      return res.status(400).json({ message: "Leave type with this code already exists" });
    }

    const leaveType = await LeaveType.create({
      name,
      code,
      maxDays,
      paid,
      carryForward,
      isActive,
      companyId: req.user.companyId || null,
    });

    res.status(201).json({ message: "Leave type created successfully", leaveType });
  } catch (error) {
    console.error("Error creating leave type:", error);
    return serverError(res, error);
  }
};

// @desc    Get all Leave Types
// @route   GET /api/leave-types
export const getAllLeaveTypes = async (req, res) => {
  try {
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

    const leaveTypes = await LeaveType.find(filter).sort({ createdAt: -1 });
    res.status(200).json(leaveTypes);
  } catch (error) {
    console.error("Error fetching leave types:", error);
    return serverError(res, error);
  }
};

// @desc    Get a single Leave Type by ID
// @route   GET /api/leave-types/:id
export const getLeaveTypeById = async (req, res) => {
  try {
    const q = ownLeaveType(req);
    const leaveType = q ? await LeaveType.findOne(q) : null;
    if (!leaveType) {
      return res.status(404).json({ message: "Leave type not found" });
    }
    res.status(200).json(leaveType);
  } catch (error) {
    console.error("Error fetching leave type by ID:", error);
    return serverError(res, error);
  }
};

// @desc    Update a Leave Type
// @route   PUT /api/leave-types/:id
export const updateLeaveType = async (req, res) => {
  try {
    const { name, code, maxDays, paid, carryForward, isActive } = req.body;

    const q = ownLeaveType(req);
    const leaveType = q ? await LeaveType.findOne(q) : null;
    if (!leaveType) {
      return res.status(404).json({ message: "Leave type not found" });
    }

    if (code && code !== leaveType.code) {
      // Codes are unique within a company (as on add), not across companies.
      const existingLeaveType = await LeaveType.findOne({ code, companyId: leaveType.companyId ?? null, _id: { $ne: leaveType._id } });
      if (existingLeaveType) {
        return res.status(400).json({ message: "Leave type with this code already exists" });
      }
    }

    leaveType.name = name !== undefined ? name : leaveType.name;
    leaveType.code = code !== undefined ? code : leaveType.code;
    leaveType.maxDays = maxDays !== undefined ? maxDays : leaveType.maxDays;
    leaveType.paid = paid !== undefined ? paid : leaveType.paid;
    leaveType.carryForward = carryForward !== undefined ? carryForward : leaveType.carryForward;
    leaveType.isActive = isActive !== undefined ? isActive : leaveType.isActive;

    const updatedLeaveType = await leaveType.save();

    res.status(200).json({ message: "Leave type updated successfully", leaveType: updatedLeaveType });
  } catch (error) {
    console.error("Error updating leave type:", error);
    return serverError(res, error);
  }
};

// @desc    Delete a Leave Type
// @route   DELETE /api/leave-types/:id
export const deleteLeaveTypeById = async (req, res) => {
  try {
    const q = ownLeaveType(req);
    const leaveType = q ? await LeaveType.findOneAndDelete(q) : null;
    if (!leaveType) {
      return res.status(404).json({ message: "Leave type not found" });
    }

    res.status(200).json({ message: "Leave type deleted successfully" });
  } catch (error) {
    console.error("Error deleting leave type:", error);
    return serverError(res, error);
  }
};
