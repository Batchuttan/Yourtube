import mongoose from "mongoose";

const editHistorySchema = new mongoose.Schema(
  {
    commentbody: { type: String, required: true },
    editedAt: { type: Date, default: Date.now },
    editedBy: { type: String },
    version: { type: Number, default: 1 },
  },
  { _id: true }
);

const commentschema = new mongoose.Schema(
  {
    userid: {
      type: String,
      required: true,
      default: "guest",
    },
    videoid: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "videofiles",
      required: true,
    },
    commentbody: {
      type: String,
      required: true,
    },
    usercommented: {
      type: String,
      default: "Anonymous User",
    },
    userimage: {
      type: String,
      default: "",
    },
    userlocation: {
      type: String,
      default: "Global",
    },
    // Threaded / nested replies
    parentCommentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "comment",
      default: null,
    },
    // Reactions
    likes: {
      type: [String],
      default: [],
    },
    dislikes: {
      type: [String],
      default: [],
    },
    // Edit tracking & Concurrency control
    isEdited: {
      type: Boolean,
      default: false,
    },
    editedAt: {
      type: Date,
      default: null,
    },
    version: {
      type: Number,
      default: 1,
    },
    editHistory: {
      type: [editHistorySchema],
      default: [],
    },
    // Soft deletion tombstone for parent comments with replies
    isDeleted: {
      type: Boolean,
      default: false,
    },
    // Mentions (@username)
    mentions: {
      type: [String],
      default: [],
    },
    // Language detection
    detectedLanguage: {
      type: String,
      default: "en",
    },
    // Moderation and reporting
    isFlagged: {
      type: Boolean,
      default: false,
    },
    reportCount: {
      type: Number,
      default: 0,
    },
    commentedon: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for high performance querying & sorting
commentschema.index({ videoid: 1, parentCommentId: 1, commentedon: -1 });
commentschema.index({ isFlagged: 1 });

export default mongoose.model("comment", commentschema);
