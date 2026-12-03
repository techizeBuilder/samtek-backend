/** @format */

import mongoose, { Schema } from "mongoose";

const LeaveSchema = new Schema(
  {
    employee: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    leaveType: {
      type: String,
      required: true,
    },

    fromDate: {
      type: Date,
      required: true,
    },

    toDate: {
      type: Date,
      required: true,
    },

    totalDays: {
      type: Number,
      required: true,
    },

    reason: {
      type: String,
      required: true,
    },

    status: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED"],
      default: "PENDING",
    },

    // HR who added it for the person, already approved (2026-11-11).
    addedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },

    remainingLeaves: {
      type: Number,
      default: 12, // static for now
    },
  },
  { timestamps: true }
);

// Feature 42 (2 Dec 2026): who's on approved leave today (the Company Admin's dashboard), by the company's people.
LeaveSchema.index({ employee: 1, status: 1, fromDate: 1 });

export default mongoose.model("Leave", LeaveSchema);
