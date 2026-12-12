import crypto from "crypto";
import fs from "fs";
import path from "path";
import { put, del } from "@vercel/blob";
import Meeting from "../Modals/Meeting.js";
import MeetingRecording from "../Modals/MeetingRecording.js";
import CallSignal from "../Modals/CallSignal.js";
import users from "../Modals/Auth.js";
import {
  getLiveParticipantCount,
  hashPasscode,
  liveRooms,
  signJoinToken,
  verifyJoinToken,
} from "../socket/callSocket.js";

function generateRoomId() {
  const part = (len) =>
    crypto
      .randomBytes(len)
      .toString("hex")
      .slice(0, len);
  return `${part(3)}-${part(4)}-${part(3)}`;
}

// 1. Create a 1-to-1 or Group Video Meeting
export const createMeeting = async (req, res) => {
  try {
    const {
      hostId,
      hostName,
      title = "YourTube Video Meeting",
      callType = "group",
      maxParticipants,
      passcode = "",
      requiresAuth = true,
      e2eeEnabled = true,
      allowScreenShare = true,
      allowChat = true,
    } = req.body;

    const effectiveHostId = req.userId || hostId;

    if (!effectiveHostId || !hostName) {
      return res.status(400).json({ message: "Host ID and name are required to create a call." });
    }

    const normalizedType = callType === "one-to-one" ? "one-to-one" : "group";
    const resolvedMax =
      normalizedType === "one-to-one"
        ? 2
        : Math.min(50, Math.max(2, Number(maxParticipants) || 12));

    let roomId = generateRoomId();
    while (await Meeting.exists({ roomId })) {
      roomId = generateRoomId();
    }

    const meeting = new Meeting({
      roomId,
      title: String(title).trim().slice(0, 120) || "YourTube Video Meeting",
      callType: normalizedType,
      hostId: String(effectiveHostId),
      hostName: String(hostName).trim(),
      coHostIds: [],
      passcodeHash: passcode && String(passcode).trim() ? hashPasscode(String(passcode).trim()) : null,
      requiresAuth: Boolean(requiresAuth),
      e2eeEnabled: Boolean(e2eeEnabled),
      maxParticipants: resolvedMax,
      permissions: {
        allowScreenShare: Boolean(allowScreenShare),
        allowChat: Boolean(allowChat),
        allowParticipantUnmute: true,
        allowCoHostRecording: false,
      },
      status: "active",
    });

    await meeting.save();

    return res.status(201).json({
      roomId: meeting.roomId,
      title: meeting.title,
      callType: meeting.callType,
      hostId: meeting.hostId,
      hostName: meeting.hostName,
      maxParticipants: meeting.maxParticipants,
      hasPasscode: Boolean(meeting.passcodeHash),
      requiresAuth: meeting.requiresAuth,
      e2eeEnabled: meeting.e2eeEnabled,
      permissions: meeting.permissions,
      status: meeting.status,
      joinPath: `/call/${meeting.roomId}`,
    });
  } catch (error) {
    console.error("createMeeting error:", error);
    return res.status(500).json({ message: "Failed to create meeting room." });
  }
};

// 2. Get Meeting Metadata (Public Preview before Joining)
export const getMeetingRoom = async (req, res) => {
  try {
    const { roomId } = req.params;
    const meeting = await Meeting.findOne({ roomId }).lean();
    if (!meeting) {
      return res.status(404).json({ message: "Meeting room not found." });
    }

    const liveMemCount = getLiveParticipantCount(roomId);
    const activeCutoff = Date.now() - 5 * 60 * 1000;
    const dbActiveCount = Array.isArray(meeting.activePeers)
      ? meeting.activePeers.filter((p) => !p.lastSeenAt || new Date(p.lastSeenAt).getTime() > activeCutoff).length
      : 0;
    const activeCount = Math.max(liveMemCount, dbActiveCount);

    return res.status(200).json({
      roomId: meeting.roomId,
      title: meeting.title,
      callType: meeting.callType,
      hostId: meeting.hostId,
      hostName: meeting.hostName,
      isLocked: meeting.isLocked,
      status: meeting.status,
      maxParticipants: meeting.maxParticipants,
      activeParticipants: activeCount,
      hasPasscode: Boolean(meeting.passcodeHash),
      requiresAuth: meeting.requiresAuth,
      e2eeEnabled: meeting.e2eeEnabled,
      startedAt: meeting.startedAt,
      endedAt: meeting.endedAt,
      permissions: meeting.permissions,
    });
  } catch (error) {
    console.error("getMeetingRoom error:", error);
    return res.status(500).json({ message: "Failed to fetch meeting metadata." });
  }
};

// 3. Authenticate & Issue Signed Room Join Token
export const authenticateJoin = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { userId, name, passcode = "", peerId } = req.body;

    const meeting = await Meeting.findOne({ roomId });
    if (!meeting) {
      return res.status(404).json({ code: "NOT_FOUND", message: "Meeting room not found." });
    }
    if (meeting.status === "ended") {
      return res.status(410).json({ code: "ENDED", message: "This meeting has already ended." });
    }

    // Secure Meeting Authentication Check
    if (meeting.requiresAuth) {
      if (!userId || userId.startsWith("guest-")) {
        return res.status(401).json({
          code: "SIGNIN_REQUIRED",
          message: "Host requires participants to be signed in to join this meeting.",
        });
      }
      const userExists = await users.exists({ _id: userId }).catch(() => null);
      if (!userExists) {
        return res.status(401).json({
          code: "INVALID_ACCOUNT",
          message: "Verified YourTube account required to enter this meeting.",
        });
      }
    }

    const resolvedUserId = String(userId || peerId || `guest-${crypto.randomBytes(4).toString("hex")}`);
    const isHost = resolvedUserId === String(meeting.hostId);

    // Enforce Kicked Check
    if (
      meeting.kickedUsers.includes(resolvedUserId) ||
      (peerId && meeting.kickedUsers.includes(peerId))
    ) {
      return res.status(403).json({
        code: "KICKED",
        message: "You were removed from this meeting by the host and cannot rejoin.",
      });
    }

    // Verify Passcode if configured (Primary host can enter directly)
    if (meeting.passcodeHash && !isHost) {
      if (!passcode || hashPasscode(String(passcode).trim()) !== meeting.passcodeHash) {
        return res.status(401).json({
          code: "INVALID_PASSCODE",
          message: "Incorrect meeting passcode. Please verify and try again.",
        });
      }
    }

    const roomState = liveRooms.get(roomId);
    const dbGraceValid =
      peerId &&
      Array.isArray(meeting.gracePeers) &&
      meeting.gracePeers.some(
        (g) => g.peerId === peerId && new Date(g.expiresAt).getTime() > Date.now()
      );
    const dbPeerActive =
      peerId &&
      Array.isArray(meeting.activePeers) &&
      meeting.activePeers.some((p) => p.peerId === peerId);

    const inGrace =
      Boolean(dbGraceValid || dbPeerActive) ||
      Boolean(
        peerId &&
          roomState &&
          (roomState.peers.has(peerId) ||
            (roomState.gracePeers.has(peerId) && roomState.gracePeers.get(peerId) > Date.now()))
      );

    // Check Lock State
    if (meeting.isLocked && !isHost && !inGrace) {
      return res.status(423).json({
        code: "LOCKED",
        message: "This meeting is locked by the host.",
      });
    }

    // Check Maximum Participant Limit (using shared MongoDB activePeers + in-memory roomState)
    const memCount = roomState
      ? peerId && roomState.peers.has(peerId)
        ? roomState.peers.size - 1
        : roomState.peers.size
      : 0;
    const activeCutoff = Date.now() - 5 * 60 * 1000;
    const validDbPeers = (meeting.activePeers || []).filter(
      (p) => (!p.lastSeenAt || new Date(p.lastSeenAt).getTime() > activeCutoff) && p.peerId !== peerId
    );
    const liveCount = Math.max(memCount, validDbPeers.length);

    if (liveCount >= meeting.maxParticipants) {
      return res.status(403).json({
        code: "FULL",
        message: `Maximum participant limit (${meeting.maxParticipants}) has been reached.`,
      });
    }

    const role = isHost
      ? "host"
      : meeting.coHostIds.includes(resolvedUserId)
        ? "co-host"
        : "participant";

    const joinToken = signJoinToken({
      roomId,
      userId: resolvedUserId,
      name: name || "Participant",
      role,
      exp: Date.now() + 6 * 60 * 60 * 1000, // 6 hours
    });

    return res.status(200).json({
      authenticated: true,
      joinToken,
      role,
      resolvedUserId,
      e2eeEnabled: meeting.e2eeEnabled,
    });
  } catch (error) {
    console.error("authenticateJoin error:", error);
    return res.status(500).json({ message: "Authentication check failed." });
  }
};

// 4. List User's Meetings
export const getUserMeetings = async (req, res) => {
  try {
    const { userId } = req.params;
    const meetings = await Meeting.find({
      $or: [{ hostId: userId }, { "participantsHistory.userId": userId }],
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .select("-passcodeHash -chatMessages")
      .lean();

    const enriched = meetings.map((m) => ({
      ...m,
      activeParticipants: getLiveParticipantCount(m.roomId),
    }));

    return res.status(200).json(enriched);
  } catch (error) {
    console.error("getUserMeetings error:", error);
    return res.status(500).json({ message: "Failed to fetch meeting history." });
  }
};

// 5. Upload In-Call Chat File Attachment
export const uploadChatFile = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { userId } = req.body;

    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded." });
    }

    const meeting = await Meeting.findOne({ roomId });
    if (!meeting) {
      fs.unlink(req.file.path, () => {});
      return res.status(404).json({ message: "Meeting not found." });
    }

    const isModerator =
      String(meeting.hostId) === String(userId) ||
      meeting.coHostIds.includes(String(userId));
    const userPerm = meeting.perUserPermissions?.get(String(userId));
    if (!isModerator && (!meeting.permissions.allowChat || (userPerm && userPerm.canChat === false))) {
      fs.unlink(req.file.path, () => {});
      return res.status(403).json({ message: "Chat sharing is disabled by the host." });
    }

    let fileUrl = `/uploads/call-files/${req.file.filename}`;
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      try {
        const fileBuf = fs.readFileSync(req.file.path);
        const safeName = (req.file.originalname || req.file.filename).replace(/[^a-zA-Z0-9._-]/g, "_");
        const uploaded = await put(`call-files/${roomId}/${Date.now()}-${safeName}`, fileBuf, {
          access: "public",
          contentType: req.file.mimetype || "application/octet-stream",
          addRandomSuffix: true,
        });
        fileUrl = uploaded.url;
        if (process.env.VERCEL) {
          fs.unlink(req.file.path, () => {});
        }
      } catch (blobErr) {
        console.warn("Call chat Blob upload fallback:", blobErr.message);
      }
    }

    return res.status(200).json({
      fileUrl,
      fileName: req.file.originalname,
      fileSize: req.file.size,
      fileMimeType: req.file.mimetype,
    });
  } catch (error) {
    console.error("uploadChatFile error:", error);
    return res.status(500).json({ message: "Failed to upload chat file." });
  }
};

// 6. Save Meeting Recording (Available strictly to Host after meeting ends)
export const uploadRecording = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { userId, userName = "Host", durationSeconds = 0 } = req.body;

    if (!req.file) {
      return res.status(400).json({ message: "Recording video file is required." });
    }

    const meeting = await Meeting.findOne({ roomId });
    if (!meeting) {
      fs.unlink(req.file.path, () => {});
      return res.status(404).json({ message: "Meeting room not found." });
    }

    const isHost = String(meeting.hostId) === String(userId);
    const isAllowedCoHost =
      meeting.coHostIds.includes(String(userId)) &&
      meeting.permissions?.allowCoHostRecording;

    if (!isHost && !isAllowedCoHost) {
      fs.unlink(req.file.path, () => {});
      return res.status(403).json({ message: "Only the meeting host can upload call recordings." });
    }

    let resolvedPath = req.file.path;
    let blobUrl = "";
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      try {
        const recBuf = fs.readFileSync(req.file.path);
        const safeRoom = String(roomId || "room").replace(/[^a-zA-Z0-9_-]/g, "");
        const uploaded = await put(`recordings/rec-${safeRoom}-${Date.now()}.webm`, recBuf, {
          access: "public",
          contentType: req.file.mimetype || "video/webm",
          addRandomSuffix: true,
        });
        blobUrl = uploaded.url;
        if (process.env.VERCEL) {
          resolvedPath = uploaded.url;
          fs.unlink(req.file.path, () => {});
        }
      } catch (blobErr) {
        console.warn("Recording Blob upload fallback:", blobErr.message);
      }
    }

    const recording = new MeetingRecording({
      roomId: meeting.roomId,
      meetingTitle: meeting.title,
      hostId: meeting.hostId, // Always owned by primary host!
      recordedById: String(userId),
      recordedByName: String(userName),
      fileName: req.file.originalname || `recording-${roomId}.webm`,
      filePath: resolvedPath,
      blobUrl,
      fileSize: req.file.size,
      durationSeconds: Number(durationSeconds) || 0,
      mimeType: req.file.mimetype || "video/webm",
      hostOnlyAfterEnd: true,
    });

    await recording.save();

    return res.status(201).json({
      message: "Recording saved securely to host vault. Available after meeting ends.",
      recording: {
        _id: recording._id,
        roomId: recording.roomId,
        meetingTitle: recording.meetingTitle,
        fileSize: recording.fileSize,
        durationSeconds: recording.durationSeconds,
        createdAt: recording.createdAt,
      },
    });
  } catch (error) {
    console.error("uploadRecording error:", error);
    return res.status(500).json({ message: "Failed to save meeting recording." });
  }
};

// 7. Get Recordings for Host Only
export const getHostRecordings = async (req, res) => {
  try {
    const { hostId } = req.params;
    const { requesterId } = req.query;

    if (requesterId && String(requesterId) !== String(hostId)) {
      return res.status(403).json({ message: "Access denied. Recordings are private to the host." });
    }

    const recordings = await MeetingRecording.find({ hostId: String(hostId) })
      .sort({ createdAt: -1 })
      .lean();

    const roomIds = [...new Set(recordings.map((r) => r.roomId))];
    const meetings = await Meeting.find({ roomId: { $in: roomIds } })
      .select("roomId status endedAt")
      .lean();
    const meetingMap = new Map(meetings.map((m) => [m.roomId, m]));

    const result = recordings.map((rec) => {
      const m = meetingMap.get(rec.roomId);
      const isAvailable = !m || m.status === "ended";
      return {
        _id: rec._id,
        roomId: rec.roomId,
        meetingTitle: rec.meetingTitle,
        fileName: rec.fileName,
        fileSize: rec.fileSize,
        durationSeconds: rec.durationSeconds,
        createdAt: rec.createdAt,
        meetingStatus: m?.status || "ended",
        availableToDownload: isAvailable,
      };
    });

    return res.status(200).json(result);
  } catch (error) {
    console.error("getHostRecordings error:", error);
    return res.status(500).json({ message: "Failed to fetch host recordings." });
  }
};

// 8. Stream / Download Host Recording (Strictly verifies Host + Ended status)
export const downloadRecording = async (req, res) => {
  try {
    const { recordingId } = req.params;
    const { userId } = req.query;

    const recording = await MeetingRecording.findById(recordingId);
    if (!recording) {
      return res.status(404).json({ message: "Recording not found." });
    }

    if (!userId || String(userId) !== String(recording.hostId)) {
      return res.status(403).json({
        message: "Forbidden: Call recordings are strictly restricted to the meeting host.",
      });
    }

    const meeting = await Meeting.findOne({ roomId: recording.roomId });
    if (meeting && meeting.status !== "ended") {
      return res.status(403).json({
        message: "Recording will become available immediately after the meeting ends.",
      });
    }

    const remoteUrl =
      recording.blobUrl ||
      (String(recording.filePath || "").startsWith("http") ? recording.filePath : "");
    const absPath = remoteUrl ? "" : path.resolve(recording.filePath);

    if ((!absPath || !fs.existsSync(absPath)) && remoteUrl) {
      const downloadUrl = remoteUrl.includes("?") ? `${remoteUrl}&download=1` : `${remoteUrl}?download=1`;
      return res.redirect(302, downloadUrl);
    }

    if (!absPath || !fs.existsSync(absPath)) {
      return res.status(404).json({ message: "Recording file missing from storage." });
    }

    const stat = fs.statSync(absPath);
    const range = req.headers.range;

    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      const chunksize = end - start + 1;

      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${stat.size}`,
        "Accept-Ranges": "bytes",
        "Content-Length": chunksize,
        "Content-Type": recording.mimeType || "video/webm",
      });
      fs.createReadStream(absPath, { start, end }).pipe(res);
    } else {
      res.writeHead(200, {
        "Content-Length": stat.size,
        "Content-Type": recording.mimeType || "video/webm",
        "Content-Disposition": `attachment; filename="${recording.fileName || "meeting-recording.webm"}"`,
      });
      fs.createReadStream(absPath).pipe(res);
    }
  } catch (error) {
    console.error("downloadRecording error:", error);
    return res.status(500).json({ message: "Failed to stream recording." });
  }
};

// 9. Delete Host Recording
export const deleteRecording = async (req, res) => {
  try {
    const { recordingId } = req.params;
    const { userId } = req.query;

    const recording = await MeetingRecording.findById(recordingId);
    if (!recording) {
      return res.status(404).json({ message: "Recording not found." });
    }
    if (!userId || String(userId) !== String(recording.hostId)) {
      return res.status(403).json({ message: "Only the host can delete this recording." });
    }

    if (recording.blobUrl && process.env.BLOB_READ_WRITE_TOKEN) {
      await del(recording.blobUrl).catch(() => {});
    }
    if (recording.filePath && !String(recording.filePath).startsWith("http") && fs.existsSync(recording.filePath)) {
      fs.unlinkSync(recording.filePath);
    }
    await MeetingRecording.findByIdAndDelete(recordingId);

    return res.status(200).json({ deleted: true });
  } catch (error) {
    console.error("deleteRecording error:", error);
    return res.status(500).json({ message: "Failed to delete recording." });
  }
};

// 10. End Meeting via REST fallback
export const endMeetingRest = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { userId } = req.body;
    const meeting = await Meeting.findOne({ roomId });
    if (!meeting) {
      return res.status(404).json({ message: "Meeting not found." });
    }
    if (String(meeting.hostId) !== String(userId)) {
      return res.status(403).json({ message: "Only the host can end the meeting." });
    }
    meeting.status = "ended";
    meeting.endedAt = new Date();
    await meeting.save();
    liveRooms.delete(roomId);
    return res.status(200).json({ status: "ended", endedAt: meeting.endedAt });
  } catch (error) {
    console.error("endMeetingRest error:", error);
    return res.status(500).json({ message: "Failed to end meeting." });
  }
};

// 11. Register Direct Blob Call Recording (bypasses 4.5 MB Serverless cap)
export const registerRecordingBlob = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { userId, userName = "Host", durationSeconds = 0, blobUrl, fileName, fileSize = 0, mimeType = "video/webm" } = req.body || {};

    if (!blobUrl || !String(blobUrl).startsWith("https://")) {
      return res.status(400).json({ message: "Valid Blob URL required." });
    }

    const meeting = await Meeting.findOne({ roomId });
    if (!meeting) {
      return res.status(404).json({ message: "Meeting room not found." });
    }

    const isHost = String(meeting.hostId) === String(userId);
    const isAllowedCoHost =
      meeting.coHostIds.includes(String(userId)) &&
      meeting.permissions?.allowCoHostRecording;
    if (!isHost && !isAllowedCoHost) {
      return res.status(403).json({ message: "Only the meeting host can upload call recordings." });
    }

    const recording = await MeetingRecording.create({
      roomId: meeting.roomId,
      meetingTitle: meeting.title,
      hostId: meeting.hostId,
      recordedById: String(userId),
      recordedByName: String(userName),
      fileName: fileName || `recording-${roomId}.webm`,
      filePath: blobUrl,
      blobUrl,
      fileSize: Number(fileSize) || 0,
      durationSeconds: Number(durationSeconds) || 0,
      mimeType,
      hostOnlyAfterEnd: true,
    });

    return res.status(201).json({
      message: "Recording saved securely to host vault. Available after meeting ends.",
      recording: {
        _id: recording._id,
        roomId: recording.roomId,
        meetingTitle: recording.meetingTitle,
        fileSize: recording.fileSize,
        durationSeconds: recording.durationSeconds,
        createdAt: recording.createdAt,
      },
    });
  } catch (error) {
    console.error("registerRecordingBlob error:", error);
    return res.status(500).json({ message: "Failed to register meeting recording." });
  }
};

// =========================================================================
// 12. SERVERLESS REST SIGNALING RELAY (Fallback for stateless cloud hosts)
// =========================================================================
const buildRestRoomSnapshot = (meeting) => {
  const permsObj =
    meeting.perUserPermissions instanceof Map
      ? Object.fromEntries(meeting.perUserPermissions.entries())
      : meeting.perUserPermissions || {};
  return {
    roomId: meeting.roomId,
    title: meeting.title,
    callType: meeting.callType,
    hostId: meeting.hostId,
    hostName: meeting.hostName,
    coHostIds: meeting.coHostIds || [],
    isLocked: meeting.isLocked,
    maxParticipants: meeting.maxParticipants,
    startedAt: meeting.startedAt,
    e2eeEnabled: meeting.e2eeEnabled,
    requiresAuth: meeting.requiresAuth,
    hasPasscode: Boolean(meeting.passcodeHash),
    permissions: meeting.permissions,
    perUserPermissions: permsObj,
    status: meeting.status,
  };
};

const formatRestPeer = (p) => ({
  socketId: p.socketId || p.peerId,
  peerId: p.peerId,
  userId: p.userId,
  name: p.name,
  avatar: p.avatar || "",
  role: p.role || "participant",
  micEnabled: p.micEnabled !== false,
  cameraEnabled: p.cameraEnabled !== false,
  isScreenSharing: Boolean(p.isScreenSharing),
  handRaised: Boolean(p.handRaised),
  isSpeaking: false,
  connectionQuality: "excellent",
  e2eeSupported: Boolean(p.e2eeSupported),
  permissions: p.permissions || { canScreenShare: true, canChat: true },
  joinedAt: p.joinedAt ? new Date(p.joinedAt).toISOString() : new Date().toISOString(),
});

export const signalJoinRoom = async (req, res) => {
  try {
    const { roomId } = req.params;
    const {
      peerId,
      userId,
      name,
      avatar = "",
      joinToken,
      micEnabled = true,
      cameraEnabled = true,
      e2eeSupported = false,
    } = req.body || {};

    if (!roomId || !peerId || !name) {
      return res.status(200).json({ ok: false, code: "INVALID_PARAMS", message: "Missing room ID or participant details." });
    }

    const meeting = await Meeting.findOne({ roomId });
    if (!meeting) {
      return res.status(200).json({ ok: false, code: "NOT_FOUND", message: "Meeting room not found." });
    }
    if (meeting.status === "ended") {
      return res.status(200).json({ ok: false, code: "ENDED", message: "This meeting has already ended." });
    }

    const decodedToken = joinToken ? verifyJoinToken(joinToken) : null;
    if ((meeting.requiresAuth || meeting.passcodeHash) && (!decodedToken || decodedToken.roomId !== roomId)) {
      return res.status(200).json({
        ok: false,
        code: "AUTH_REQUIRED",
        message: "Meeting authentication token missing or expired.",
      });
    }

    const resolvedUserId = String(decodedToken?.userId || userId || peerId);
    if (meeting.kickedUsers.includes(resolvedUserId) || meeting.kickedUsers.includes(peerId)) {
      return res.status(200).json({
        ok: false,
        code: "KICKED",
        message: "You have been removed from this meeting by the host.",
      });
    }

    const now = Date.now();
    const activeCutoff = now - 60 * 1000;
    const activeList = (meeting.activePeers || []).filter(
      (p) => p.peerId !== peerId && (!p.lastSeenAt || new Date(p.lastSeenAt).getTime() > activeCutoff)
    );
    const validGrace = (meeting.gracePeers || []).filter(
      (g) => new Date(g.expiresAt).getTime() > now
    );
    const isReconnectingInGrace =
      validGrace.some((g) => g.peerId === peerId) ||
      (meeting.activePeers || []).some((p) => p.peerId === peerId);
    const isPrimaryHost = String(meeting.hostId) === resolvedUserId;

    if (meeting.isLocked && !isPrimaryHost && !isReconnectingInGrace) {
      return res.status(200).json({
        ok: false,
        code: "LOCKED",
        message: "This meeting is locked by the host. New participants cannot join.",
      });
    }

    if (activeList.length >= meeting.maxParticipants) {
      return res.status(200).json({
        ok: false,
        code: "FULL",
        message: `Meeting is full (maximum ${meeting.maxParticipants} participants allowed).`,
      });
    }

    const role = isPrimaryHost
      ? "host"
      : meeting.coHostIds.includes(resolvedUserId)
        ? "co-host"
        : "participant";
    const userPerms = meeting.perUserPermissions?.get(resolvedUserId) || {
      canScreenShare: true,
      canChat: true,
    };

    const selfPeerDoc = {
      peerId,
      socketId: peerId,
      userId: resolvedUserId,
      name: String(name).trim().slice(0, 60),
      avatar,
      role,
      micEnabled: Boolean(micEnabled),
      cameraEnabled: Boolean(cameraEnabled),
      isScreenSharing: false,
      handRaised: false,
      e2eeSupported: Boolean(e2eeSupported),
      permissions: {
        canScreenShare: userPerms.canScreenShare !== false,
        canChat: userPerms.canChat !== false,
      },
      joinedAt: new Date(),
      lastSeenAt: new Date(),
    };

    activeList.push(selfPeerDoc);
    meeting.activePeers = activeList;
    meeting.gracePeers = validGrace.filter((g) => g.peerId !== peerId);
    if (!meeting.startedAt) meeting.startedAt = new Date();
    if (!isReconnectingInGrace) {
      meeting.participantsHistory.push({
        userId: resolvedUserId,
        name: selfPeerDoc.name,
        avatar,
        role,
        joinedAt: new Date(),
      });
    }
    await meeting.save();

    const selfFormatted = formatRestPeer(selfPeerDoc);
    await CallSignal.create({
      roomId,
      fromPeerId: peerId,
      toPeerId: null,
      event: "user-joined",
      payload: selfFormatted,
    });

    return res.status(200).json({
      ok: true,
      serverTime: now,
      room: buildRestRoomSnapshot(meeting),
      peers: activeList.map(formatRestPeer),
      self: selfFormatted,
      chatMessages: meeting.chatMessages || [],
    });
  } catch (error) {
    console.error("signalJoinRoom error:", error);
    return res.status(500).json({ ok: false, code: "SERVER_ERROR", message: "Failed to join meeting room." });
  }
};

export const postCallSignal = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { peerId, event, data = {} } = req.body || {};
    if (!roomId || !peerId || !event) {
      return res.status(400).json({ ok: false, message: "roomId, peerId, and event required." });
    }

    const meeting = await Meeting.findOne({ roomId });
    if (!meeting) return res.status(404).json({ ok: false, message: "Meeting not found." });

    const actorPeer = (meeting.activePeers || []).find((p) => p.peerId === peerId);

    // Direct WebRTC offer/answer/ICE candidate relay
    if (event === "webrtc-offer" || event === "webrtc-answer" || event === "webrtc-ice-candidate") {
      const targetPeerId = data.toPeerId || data.toSocketId || null;
      await CallSignal.create({
        roomId,
        fromPeerId: peerId,
        toPeerId: targetPeerId,
        event,
        payload: {
          ...data,
          fromPeerId: peerId,
          fromSocketId: peerId,
        },
      });
      return res.status(200).json({ ok: true });
    }

    if (event === "media-state-change") {
      await Meeting.updateOne(
        { roomId, "activePeers.peerId": peerId },
        {
          $set: {
            "activePeers.$.micEnabled": Boolean(data.micEnabled),
            "activePeers.$.cameraEnabled": Boolean(data.cameraEnabled),
            "activePeers.$.isScreenSharing": Boolean(data.isScreenSharing),
            "activePeers.$.lastSeenAt": new Date(),
          },
        }
      );
      await CallSignal.create({
        roomId,
        fromPeerId: peerId,
        event: "peer-media-updated",
        payload: {
          peerId,
          socketId: peerId,
          micEnabled: Boolean(data.micEnabled),
          cameraEnabled: Boolean(data.cameraEnabled),
          isScreenSharing: Boolean(data.isScreenSharing),
        },
      });
      return res.status(200).json({ ok: true });
    }

    if (event === "speaking-state") {
      await CallSignal.create({
        roomId,
        fromPeerId: peerId,
        event: "peer-speaking-updated",
        payload: { peerId, isSpeaking: Boolean(data.isSpeaking) },
      });
      return res.status(200).json({ ok: true });
    }

    if (event === "connection-quality") {
      await CallSignal.create({
        roomId,
        fromPeerId: peerId,
        event: "peer-quality-updated",
        payload: { peerId, quality: data.quality || "good" },
      });
      return res.status(200).json({ ok: true });
    }

    if (event === "toggle-hand") {
      await Meeting.updateOne(
        { roomId, "activePeers.peerId": peerId },
        { $set: { "activePeers.$.handRaised": Boolean(data.handRaised) } }
      );
      await CallSignal.create({
        roomId,
        fromPeerId: peerId,
        event: "peer-hand-updated",
        payload: { peerId, name: actorPeer?.name || "Participant", handRaised: Boolean(data.handRaised) },
      });
      return res.status(200).json({ ok: true });
    }

    if (event === "recording-state-change") {
      await CallSignal.create({
        roomId,
        fromPeerId: peerId,
        event: "recording-updated",
        payload: { isRecording: Boolean(data.isRecording), recordedByName: actorPeer?.name || "Host" },
      });
      return res.status(200).json({ ok: true });
    }

    if (event === "send-chat-message") {
      if (!actorPeer) return res.status(200).json({ ok: false, message: "Not active in room." });
      const isMod = String(meeting.hostId) === actorPeer.userId || meeting.coHostIds.includes(actorPeer.userId);
      const userPerm = meeting.perUserPermissions?.get(actorPeer.userId);
      if (!isMod && (!meeting.permissions?.allowChat || (userPerm && userPerm.canChat === false))) {
        return res.status(200).json({ ok: false, message: "Chat has been disabled by the host." });
      }
      const chatEntry = {
        id: data.id || `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        senderId: actorPeer.userId,
        senderName: actorPeer.name,
        senderAvatar: actorPeer.avatar || "",
        type: data.type || "text",
        content: String(data.content || "").slice(0, 2000),
        fileUrl: data.fileUrl || "",
        fileName: data.fileName || "",
        fileSize: Number(data.fileSize) || 0,
        fileMimeType: data.fileMimeType || "",
        timestamp: new Date(),
      };
      meeting.chatMessages.push(chatEntry);
      if (meeting.chatMessages.length > 250) {
        meeting.chatMessages = meeting.chatMessages.slice(-250);
      }
      await meeting.save();
      await CallSignal.create({
        roomId,
        fromPeerId: peerId,
        event: "chat-message",
        payload: chatEntry,
      });
      return res.status(200).json({ ok: true, message: chatEntry });
    }

    if (event === "leave-room") {
      await Meeting.updateOne(
        { roomId },
        {
          $pull: { activePeers: { peerId } },
          $set: { "participantsHistory.$[elem].leftAt": new Date() },
        },
        { arrayFilters: [{ "elem.userId": actorPeer?.userId || peerId, "elem.leftAt": null }] }
      ).catch(() => {});
      await CallSignal.create({
        roomId,
        fromPeerId: peerId,
        event: "user-left",
        payload: { peerId, socketId: peerId, reason: "left" },
      });
      return res.status(200).json({ ok: true });
    }

    // Moderator controls
    const isPrimaryHost = actorPeer && String(meeting.hostId) === actorPeer.userId;
    const isModerator = actorPeer && (isPrimaryHost || meeting.coHostIds.includes(actorPeer.userId));

    if (event === "end-meeting") {
      if (!isPrimaryHost) return res.status(200).json({ ok: false, message: "Only the host can end the meeting." });
      meeting.status = "ended";
      meeting.endedAt = new Date();
      meeting.activePeers = [];
      meeting.gracePeers = [];
      await meeting.save();
      await CallSignal.create({
        roomId,
        fromPeerId: peerId,
        event: "meeting-ended",
        payload: { byName: actorPeer.name, endedAt: meeting.endedAt },
      });
      return res.status(200).json({ ok: true });
    }

    if (!isModerator) {
      return res.status(200).json({ ok: false, message: "Moderator privileges required." });
    }

    if (event === "mod-toggle-lock") {
      meeting.isLocked = Boolean(data.isLocked);
      await meeting.save();
      await CallSignal.create({
        roomId,
        fromPeerId: peerId,
        event: "room-lock-updated",
        payload: { isLocked: meeting.isLocked, byName: actorPeer.name },
      });
      return res.status(200).json({ ok: true, isLocked: meeting.isLocked });
    }

    if (event === "mod-mute-participant") {
      if (data.muteAll) {
        const targets = (meeting.activePeers || []).filter(
          (p) => p.peerId !== peerId && p.userId !== meeting.hostId
        );
        for (const t of targets) {
          t.micEnabled = false;
          await CallSignal.create({
            roomId,
            fromPeerId: peerId,
            toPeerId: t.peerId,
            event: "force-mute",
            payload: { byName: actorPeer.name },
          });
          await CallSignal.create({
            roomId,
            fromPeerId: peerId,
            event: "peer-media-updated",
            payload: { peerId: t.peerId, micEnabled: false, cameraEnabled: t.cameraEnabled, isScreenSharing: t.isScreenSharing },
          });
        }
        await meeting.save();
        return res.status(200).json({ ok: true });
      }
      const target = (meeting.activePeers || []).find((p) => p.peerId === data.targetPeerId);
      if (!target) return res.status(200).json({ ok: false, message: "Participant not found." });
      target.micEnabled = false;
      await meeting.save();
      await CallSignal.create({
        roomId,
        fromPeerId: peerId,
        toPeerId: target.peerId,
        event: "force-mute",
        payload: { byName: actorPeer.name },
      });
      await CallSignal.create({
        roomId,
        fromPeerId: peerId,
        event: "peer-media-updated",
        payload: { peerId: target.peerId, micEnabled: false, cameraEnabled: target.cameraEnabled, isScreenSharing: target.isScreenSharing },
      });
      return res.status(200).json({ ok: true });
    }

    if (event === "mod-remove-participant") {
      const target = (meeting.activePeers || []).find((p) => p.peerId === data.targetPeerId);
      if (!target) return res.status(200).json({ ok: false, message: "Participant not found." });
      if (target.userId === meeting.hostId) {
        return res.status(200).json({ ok: false, message: "The primary host cannot be removed." });
      }
      meeting.kickedUsers.push(target.userId, target.peerId);
      meeting.activePeers = meeting.activePeers.filter((p) => p.peerId !== target.peerId);
      await meeting.save();
      await CallSignal.create({
        roomId,
        fromPeerId: peerId,
        toPeerId: target.peerId,
        event: "kicked-from-meeting",
        payload: { byName: actorPeer.name, message: `You were removed from the meeting by ${actorPeer.name}.` },
      });
      await CallSignal.create({
        roomId,
        fromPeerId: peerId,
        event: "user-left",
        payload: { peerId: target.peerId, reason: "kicked" },
      });
      return res.status(200).json({ ok: true });
    }

    if (event === "mod-assign-cohost") {
      if (!isPrimaryHost) return res.status(200).json({ ok: false, message: "Only the primary host can assign co-hosts." });
      const target = (meeting.activePeers || []).find((p) => p.peerId === data.targetPeerId);
      if (!target) return res.status(200).json({ ok: false, message: "Participant not found." });
      if (data.makeCoHost) {
        if (!meeting.coHostIds.includes(target.userId)) meeting.coHostIds.push(target.userId);
        target.role = "co-host";
      } else {
        meeting.coHostIds = meeting.coHostIds.filter((id) => id !== target.userId);
        target.role = "participant";
      }
      await meeting.save();
      await CallSignal.create({
        roomId,
        fromPeerId: peerId,
        event: "role-updated",
        payload: { peerId: target.peerId, userId: target.userId, role: target.role, coHostIds: meeting.coHostIds },
      });
      return res.status(200).json({ ok: true, role: target.role });
    }

    if (event === "mod-update-permissions") {
      if (typeof data.allowScreenShare === "boolean") meeting.permissions.allowScreenShare = data.allowScreenShare;
      if (typeof data.allowChat === "boolean") meeting.permissions.allowChat = data.allowChat;
      if (typeof data.allowParticipantUnmute === "boolean") meeting.permissions.allowParticipantUnmute = data.allowParticipantUnmute;
      await meeting.save();
      const permsObj =
        meeting.perUserPermissions instanceof Map
          ? Object.fromEntries(meeting.perUserPermissions.entries())
          : meeting.perUserPermissions || {};
      await CallSignal.create({
        roomId,
        fromPeerId: peerId,
        event: "permissions-updated",
        payload: { permissions: meeting.permissions, perUserPermissions: permsObj, byName: actorPeer.name },
      });
      return res.status(200).json({ ok: true });
    }

    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("postCallSignal error:", error);
    return res.status(500).json({ ok: false, message: "Signaling relay error." });
  }
};

export const pollCallSignals = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { peerId, since } = req.query;
    if (!roomId || !peerId) {
      return res.status(400).json({ ok: false, message: "roomId and peerId required." });
    }

    const now = Date.now();
    await Meeting.updateOne(
      { roomId, "activePeers.peerId": String(peerId) },
      { $set: { "activePeers.$.lastSeenAt": new Date(now) } }
    ).catch(() => {});

    const sinceDate = since ? new Date(Number(since) || since) : new Date(now - 5000);
    const events = await CallSignal.find({
      roomId,
      fromPeerId: { $ne: String(peerId) },
      $or: [{ toPeerId: null }, { toPeerId: String(peerId) }],
      createdAt: { $gt: sinceDate },
    })
      .sort({ createdAt: 1 })
      .limit(100)
      .lean();

    return res.status(200).json({
      ok: true,
      serverTime: events.length > 0 ? new Date(events[events.length - 1].createdAt).getTime() : now,
      events: events.map((e) => ({ event: e.event, payload: e.payload })),
    });
  } catch (error) {
    console.error("pollCallSignals error:", error);
    return res.status(500).json({ ok: false, message: "Failed to poll signals." });
  }
};

