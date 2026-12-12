import mongoose from "mongoose";

const videochema = mongoose.Schema(
  {
    videotitle: {
      type: String,
      required: true,
    },

    filename: {
      type: String,
      required: true,
    },

    filetype: {
      type: String,
      required: true,
    },

    filepath: {
      type: String,
      required: true,
    },

    blobUrl: {
      type: String,
      default: "",
    },

    filesize: {
      type: Number,
      required: true,
    },

    videochanel: {
      type: String,
      required: true,
    },

    Like: {
      type: Number,
      default: 0,
    },

    views: {
      type: Number,
      default: 0,
    },

    uploader: {
      type: String,
    },

    subtitlepath: {
      type: String,
      default: "",
    },
    subtitleBlobUrl: {
      type: String,
      default: "",
    },
    transcodingStatus: {
      type: String,
      default: "pending",
    },
    isPremium: {
      type: Boolean,
      default: false,
    },
    isCourse: {
      type: Boolean,
      default: false,
    },
    requiredPlan: {
      type: String,
      enum: ["Free", "Bronze", "Silver", "Gold"],
      default: "Free",
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model("videofiles", videochema);