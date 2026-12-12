import mongoose from "mongoose";

const chatMessageSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    senderId: { type: String, required: true },
    senderName: { type: String, required: true },
    senderAvatar: { type: String, default: "" },
    type: { type: String, enum: ["text", "emoji", "file", "system"], default: "text" },
    content: { type: String, default: "" },
    fileUrl: { type: String, default: "" },
    fileName: { type: String, default: "" },
    fileSize: { type: Number, default: 0 },
    fileMimeType: { type: String, default: "" },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const participantHistorySchema = new mongoose.Schema(
  {
    userId: String,
    name: String,
    avatar: String,
    role: { type: String, default: "participant" },
    joinedAt: { type: Date, default: Date.now },
    leftAt: { type: Date, default: null },
  },
  { _id: false }
);

const meetingSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, unique: true, index: true },
    title: { type: String, default: "YourTube Video Call" },
    callType: {
      type: String,
      enum: ["one-to-one", "group"],
      default: "group",
    },
    hostId: { type: String, required: true, index: true },
    hostName: { type: String, required: true },
    coHostIds: { type: [String], default: [] },
    passcodeHash: { type: String, default: null },
    requiresAuth: { type: Boolean, default: false },
    e2eeEnabled: { type: Boolean, default: false },
    isLocked: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ["scheduled", "active", "ended"],
      default: "active",
    },
    maxParticipants: { type: Number, default: 12, min: 2, max: 50 },
    permissions: {
      allowScreenShare: { type: Boolean, default: true },
      allowChat: { type: Boolean, default: true },
      allowParticipantUnmute: { type: Boolean, default: true },
      allowCoHostRecording: { type: Boolean, default: false },
    },
    perUserPermissions: {
      type: Map,
      of: new mongoose.Schema(
        {
          canScreenShare: { type: Boolean, default: true },
          canChat: { type: Boolean, default: true },
        },
        { _id: false }
      ),
      default: {},
    },
    kickedUsers: { type: [String], default: [] },
    activePeers: {
      type: [
        new mongoose.Schema(
          {
            peerId: { type: String, required: true },
            socketId: { type: String, default: "" },
            userId: { type: String, required: true },
            name: { type: String, default: "Participant" },
            avatar: { type: String, default: "" },
            role: { type: String, default: "participant" },
            micEnabled: { type: Boolean, default: true },
            cameraEnabled: { type: Boolean, default: true },
            isScreenSharing: { type: Boolean, default: false },
            handRaised: { type: Boolean, default: false },
            e2eeSupported: { type: Boolean, default: false },
            permissions: {
              canScreenShare: { type: Boolean, default: true },
              canChat: { type: Boolean, default: true },
            },
            joinedAt: { type: Date, default: Date.now },
            lastSeenAt: { type: Date, default: Date.now },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    gracePeers: {
      type: [
        new mongoose.Schema(
          {
            peerId: { type: String, required: true },
            expiresAt: { type: Date, required: true },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    startedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    chatMessages: { type: [chatMessageSchema], default: [] },
    participantsHistory: { type: [participantHistorySchema], default: [] },
  },
  { timestamps: true }
);

export default mongoose.model("Meeting", meetingSchema);

