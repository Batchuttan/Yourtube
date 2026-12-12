import express from "express";
import fs from "fs";
import path from "path";
import multer from "multer";
import {
  createMeeting,
  getMeetingRoom,
  authenticateJoin,
  getUserMeetings,
  uploadChatFile,
  uploadRecording,
  getHostRecordings,
  downloadRecording,
  deleteRecording,
  endMeetingRest,
  registerRecordingBlob,
  signalJoinRoom,
  postCallSignal,
  pollCallSignals,
} from "../controllers/call.js";

const uploadsBase = process.env.VERCEL
  ? path.join("/tmp", "uploads")
  : path.join(process.cwd(), "uploads");
const callFilesDir = path.join(uploadsBase, "call-files");
const recordingsDir = path.join(uploadsBase, "recordings");

try {
  fs.mkdirSync(callFilesDir, { recursive: true });
  fs.mkdirSync(recordingsDir, { recursive: true });
} catch (err) {
  console.warn("Could not initialize call upload directories:", err.message);
}

const chatFileStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, callFilesDir),
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    cb(null, `${Date.now()}-${safeName}`);
  },
});

const recordingStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, recordingsDir),
  filename: (req, file, cb) => {
    const safeRoom = String(req.params.roomId || "room").replace(/[^a-zA-Z0-9_-]/g, "");
    cb(null, `rec-${safeRoom}-${Date.now()}.webm`);
  },
});

const uploadChatMiddleware = multer({
  storage: chatFileStorage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB limit for in-call chat files
});

const uploadRecordingMiddleware = multer({
  storage: recordingStorage,
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB limit for recordings
});

const router = express.Router();

router.post("/create", createMeeting);
router.get("/room/:roomId", getMeetingRoom);
router.post("/authenticate/:roomId", authenticateJoin);
router.get("/my-meetings/:userId", getUserMeetings);
router.post("/end/:roomId", endMeetingRest);

// In-call chat file upload
router.post(
  "/chat/upload/:roomId",
  uploadChatMiddleware.single("file"),
  uploadChatFile
);

// Host-only meeting recordings
router.post(
  "/recording/:roomId",
  uploadRecordingMiddleware.single("recording"),
  uploadRecording
);
router.post("/recording/register-blob/:roomId", registerRecordingBlob);
router.get("/recordings/host/:hostId", getHostRecordings);
router.get("/recording/download/:recordingId", downloadRecording);
router.delete("/recording/:recordingId", deleteRecording);

// Serverless REST signaling relay endpoints (fallback when persistent Socket.IO WebSockets are unavailable)
router.post("/signal/join/:roomId", signalJoinRoom);
router.post("/signal/:roomId", postCallSignal);
router.get("/signal/:roomId", pollCallSignals);

export default router;

