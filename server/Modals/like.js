import mongoose from "mongoose";
const likeschema = mongoose.Schema(
  {
    viewer: {
      type: String,
    },
    videoid: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "videofiles",
      required: true,
    },
    likedon: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model("like", likeschema);
