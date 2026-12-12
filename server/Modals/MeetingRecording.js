import mongoose from "mongoose";

const meetingRecordingSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, index: true },
    meetingTitle: { type: String, default: "Video Meeting Recording" },
    hostId: { type: String, required: true, index: true },
    recordedById: { type: String, required: true },
    recordedByName: { type: String, default: "Host" },
    fileName: { type: String, required: true },
    filePath: { type: String, required: true },
    blobUrl: { type: String, default: "" },
    fileSize: { type: Number, default: 0 },
    durationSeconds: { type: Number, default: 0 },
    mimeType: { type: String, default: "video/webm" },
    hostOnlyAfterEnd: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model("MeetingRecording", meetingRecordingSchema);

