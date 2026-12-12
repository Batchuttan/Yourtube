import mongoose from "mongoose";

const playerPreferenceSchema = new mongoose.Schema(
  {
    ownerKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    stableVolume: { type: Boolean, default: false },
    voiceBoost: { type: Boolean, default: false },
    ambientMode: { type: Boolean, default: false },
    autoplay: { type: Boolean, default: true },
    playbackSpeed: { type: Number, default: 1 },
    preferredQuality: { type: String, default: "Auto" },
    sleepTimerOption: { type: mongoose.Schema.Types.Mixed, default: null },
    sleepTimerEndsAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.model("PlayerPreference", playerPreferenceSchema);

