import mongoose from "mongoose";

const moderationLogSchema = new mongoose.Schema(
  {
    commentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "comment",
    },
    commentSnippet: {
      type: String,
      default: "",
    },
    action: {
      type: String,
      enum: ["flagged", "reviewed", "approved_kept", "removed", "warning_issued", "dismissed_reports"],
      required: true,
    },
    moderatorId: {
      type: String,
      default: "system",
    },
    moderatorName: {
      type: String,
      default: "Automated Moderation / Admin",
    },
    reason: {
      type: String,
      default: "",
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model("moderationLog", moderationLogSchema);
