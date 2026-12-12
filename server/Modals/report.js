import mongoose from "mongoose";

const reportSchema = new mongoose.Schema(
  {
    commentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "comment",
      required: true,
    },
    videoid: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "videofiles",
    },
    reportedBy: {
      type: String,
      required: true,
    },
    reportedByName: {
      type: String,
      default: "Anonymous User",
    },
    reason: {
      type: String,
      enum: [
        "spam",
        "harassment",
        "offensive",
        "malicious_links",
        "misinformation",
        "other",
      ],
      required: true,
    },
    reasonLabel: {
      type: String,
      default: "Inappropriate Content",
    },
    details: {
      type: String,
      default: "",
    },
    status: {
      type: String,
      enum: ["pending", "reviewed", "dismissed", "removed"],
      default: "pending",
    },
    moderatorNotes: {
      type: String,
      default: "",
    },
    moderatorId: {
      type: String,
    },
    reviewedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate reports on the same comment by the same user (Edge Case handling)
reportSchema.index({ commentId: 1, reportedBy: 1 }, { unique: true });

export default mongoose.model("report", reportSchema);
