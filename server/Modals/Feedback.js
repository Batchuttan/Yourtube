import mongoose from "mongoose";

const FeedbackSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      default: "Anonymous",
    },
    userEmail: {
      type: String,
      default: "",
    },
    userName: {
      type: String,
      default: "Anonymous User",
    },
    feedback: {
      type: String,
      required: true,
      trim: true,
    },
    url: {
      type: String,
      default: "",
    },
    browser: {
      type: String,
      default: "Unknown",
    },
    os: {
      type: String,
      default: "Unknown",
    },
    deviceInfo: {
      type: String,
      default: "Standard Web Client",
    },
    ip: {
      type: String,
      default: "",
    },
    includeScreenshot: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model("Feedback", FeedbackSchema);

