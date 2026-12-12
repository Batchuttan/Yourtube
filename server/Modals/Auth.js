import mongoose from "mongoose";

const userschema = mongoose.Schema({
  email: { type: String },
  mobile: { type: String },
  name: { type: String },
  channelname: { type: String },
  description: { type: String },
  image: { type: String },
  joinedon: { type: Date, default: Date.now },
  subscribers: { type: Number, default: 0 },
  subscribedChannels: [{ type: mongoose.Schema.Types.ObjectId, ref: "user" }],

  // Personalization & player settings
  theme: { type: String, enum: ["light", "dark", "system"], default: "system" },
  themeManualOverride: { type: Boolean, default: false },
  completionThreshold: { type: Number, default: 90 }, // Percentage to mark video completed (e.g. 90 = 90%)
  playerPreferences: {
    stableVolume: { type: Boolean, default: false },
    voiceBoost: { type: Boolean, default: false },
    ambientMode: { type: Boolean, default: false },
    autoplay: { type: Boolean, default: true },
    playbackSpeed: { type: Number, default: 1 },
    preferredQuality: { type: String, default: "Auto" },
    sleepTimerOption: { type: mongoose.Schema.Types.Mixed, default: null },
    sleepTimerEndsAt: { type: Date, default: null },
  },
  otp: { type: String },
  otpExpires: { type: Date },

  loginHistory: [
    {
      ip: String,
      browser: String,
      os: String,
      deviceType: String,
      deviceModel: String,
      city: String,
      state: String,
      country: String,
      locationString: String,
      timestamp: { type: Date, default: Date.now },
      status: { type: String, enum: ["Success", "Failed OTP", "Pending OTP"] },
    },
  ],

  trustedDevices: [
    {
      deviceId: String,
      browser: String,
      os: String,
      deviceType: String,
      deviceModel: String,
      ip: String,
      city: String,
      state: String,
      country: String,
      locationString: String,
      addedOn: { type: Date, default: Date.now },
      expiresOn: { type: Date },
    },
  ],

  // Subscription plan & download limits
  subscription: {
    plan: {
      type: String,
      enum: ["Free", "Bronze", "Silver", "Gold"],
      default: "Free",
    },
    status: {
      type: String,
      enum: ["active", "expired", "cancelled"],
      default: "active",
    },
    startDate: { type: Date, default: Date.now },
    expiresAt: { type: Date, default: null },
    billingCycle: { type: String, default: "monthly" },
    autoRenew: { type: Boolean, default: true },
  },

  // Device registration restriction for downloads
  enforceDeviceRegistration: { type: Boolean, default: false },
  registeredDevices: [
    {
      deviceId: String,
      deviceToken: String,
      serverDeviceHash: String,
      deviceName: String,
      browser: String,
      os: String,
      deviceType: String,
      registeredAt: { type: Date, default: Date.now },
    },
  ],
});

export default mongoose.model("user", userschema);