import mongoose from "mongoose";

const downloadSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
      index: true,
    },
    videoId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "videofiles",
      required: true,
      index: true,
    },
    videoTitle: {
      type: String,
      required: true,
    },
    videoThumbnail: {
      type: String,
      default: "",
    },
    fileSize: {
      type: Number,
      required: true,
      default: 0,
    },
    fileSizeFormatted: {
      type: String,
      default: "0 B",
    },
    downloadTimestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
    downloadStatus: {
      type: String,
      enum: ["completed", "in-progress", "interrupted", "failed"],
      default: "in-progress",
      index: true,
    },
    subscriptionPlan: {
      type: String,
      enum: ["Free", "Bronze", "Silver", "Gold"],
      required: true,
      default: "Free",
    },
    remainingQuota: {
      type: Number,
      required: true,
      default: 0,
    },
    dailyQuotaLimit: {
      type: Number,
      required: true,
      default: 1,
    },
    ipAddress: {
      type: String,
      required: true,
      default: "127.0.0.1",
    },
    deviceInfo: {
      deviceId: { type: String, default: "" },
      deviceType: { type: String, default: "Desktop" },
      deviceModel: { type: String, default: "Standard PC / Mac" },
      os: { type: String, default: "Unknown OS" },
    },
    browser: {
      type: String,
      required: true,
      default: "Unknown Browser",
    },
    isDuplicate: {
      type: Boolean,
      default: false,
    },
    duplicateOfDownloadId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Download",
      default: null,
    },
    downloadToken: {
      type: String,
      default: "",
      index: true,
    },
    tokenExpiresAt: {
      type: Date,
    },
    bytesTransferred: {
      type: Number,
      default: 0,
    },
    durationMs: {
      type: Number,
      default: 0,
    },
    errorMessage: {
      type: String,
      default: "",
    },
    clientAborted: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for fast quota lookup and audit history
downloadSchema.index({ userId: 1, downloadTimestamp: -1 });
downloadSchema.index({ userId: 1, videoId: 1, downloadTimestamp: -1 });

export default mongoose.model("Download", downloadSchema);
