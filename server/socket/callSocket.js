import crypto from "crypto";
import { Server } from "socket.io";
import Meeting from "../Modals/Meeting.js";

const CALL_TOKEN_SECRET =
  process.env.CALL_TOKEN_SECRET ||
  process.env.JWT_SECRET ||
  "yourtube_webrtc_call_secret_2026";

/**
 * Live room state in memory:
 * Map<roomId, {
 *   peers: Map<peerId, PeerState>,
 *   gracePeers: Map<peerId, number> // expiry timestamp allowing locked-room rejoin on refresh
 * }>
 */
export const liveRooms = new Map();

function getOrCreateRoomState(roomId) {
  if (!liveRooms.has(roomId)) {
    liveRooms.set(roomId, {
      peers: new Map(),
      gracePeers: new Map(),
    });
  }
  return liveRooms.get(roomId);
}

export function getLiveParticipantCount(roomId) {
  const room = liveRooms.get(roomId);
  return room ? room.peers.size : 0;
}

export function signJoinToken(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", CALL_TOKEN_SECRET)
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

export function verifyJoinToken(token) {
  if (!token || typeof token !== "string" || !token.includes(".")) {
    return null;
  }
  const [data, sig] = token.split(".");
  const expected = crypto
    .createHmac("sha256", CALL_TOKEN_SECRET)
    .update(data)
    .digest("base64url");
  if (sig !== expected) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function hashPasscode(passcode) {
  return crypto.createHash("sha256").update(String(passcode)).digest("hex");
}

function serializePerUserPerms(mapOrObj) {
  if (!mapOrObj) return {};
  if (mapOrObj instanceof Map) {
    return Object.fromEntries(mapOrObj.entries());
  }
  return mapOrObj;
}

function resolveRole(meeting, userId) {
  if (String(meeting.hostId) === String(userId)) return "host";
  if (Array.isArray(meeting.coHostIds) && meeting.coHostIds.includes(String(userId))) {
    return "co-host";
  }
  return "participant";
}

export function initCallSocket(httpServer) {
  const envOrigins = (process.env.FRONTEND_URL || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  const allowedOrigins = [
    ...envOrigins,
    "https://yourtube-live.vercel.app",
    "http://localhost:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3001",
  ];

  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`CORS blocked: Origin ${origin} is not allowed`));
      },
      methods: ["GET", "POST"],
      credentials: true,
    },
    maxHttpBufferSize: 5e6,
    pingTimeout: 25000,
    pingInterval: 10000,
  });

  io.on("connection", (socket) => {
    let joinedRoomId = null;
    let joinedPeerId = null;

    socket.on("join-room", async (payload, callback) => {
      const ack = typeof callback === "function" ? callback : () => { };
      try {
        const {
          roomId,
          peerId,
          userId,
          name,
          avatar = "",
          joinToken,
          micEnabled = true,
          cameraEnabled = true,
          permissionDenied = null,
          e2eeSupported = false,
        } = payload || {};

        if (!roomId || !peerId || !name) {
          return ack({ ok: false, code: "INVALID_PARAMS", message: "Missing room ID or participant details." });
        }

        const meeting = await Meeting.findOne({ roomId });
        if (!meeting) {
          return ack({ ok: false, code: "NOT_FOUND", message: "Meeting room not found." });
        }
        if (meeting.status === "ended") {
          return ack({ ok: false, code: "ENDED", message: "This meeting has already ended." });
        }

        // Verify token authentication when required or passcode protected
        const decodedToken = joinToken ? verifyJoinToken(joinToken) : null;
        if ((meeting.requiresAuth || meeting.passcodeHash) && (!decodedToken || decodedToken.roomId !== roomId)) {
          return ack({
            ok: false,
            code: "AUTH_REQUIRED",
            message: "Meeting authentication token missing or expired.",
          });
        }

        const resolvedUserId = String(decodedToken?.userId || userId || peerId);

        // Enforce kicked user block
        if (
          meeting.kickedUsers.includes(resolvedUserId) ||
          meeting.kickedUsers.includes(peerId)
        ) {
          return ack({
            ok: false,
            code: "KICKED",
            message: "You have been removed from this meeting by the host.",
          });
        }

        const roomState = getOrCreateRoomState(roomId);
        const now = Date.now();
        // Clean expired grace tokens
        for (const [gPeerId, exp] of roomState.gracePeers.entries()) {
          if (now > exp) roomState.gracePeers.delete(gPeerId);
        }

        const isDbGrace =
          Array.isArray(meeting.gracePeers) &&
          meeting.gracePeers.some(
            (g) => g.peerId === peerId && new Date(g.expiresAt).getTime() > now
          );
        const isDbActive =
          Array.isArray(meeting.activePeers) &&
          meeting.activePeers.some((p) => p.peerId === peerId);

        const isReconnectingInGrace =
          roomState.gracePeers.has(peerId) ||
          roomState.peers.has(peerId) ||
          isDbGrace ||
          isDbActive;
        const isPrimaryHost = String(meeting.hostId) === resolvedUserId;

        // Enforce room lock (hosts and refreshing/reconnecting peers bypass)
        if (meeting.isLocked && !isPrimaryHost && !isReconnectingInGrace) {
          return ack({
            ok: false,
            code: "LOCKED",
            message: "This meeting is locked by the host. New participants cannot join.",
          });
        }

        // Enforce maximum participant limit (exclude existing same peerId on refresh)
        const existingPeer = roomState.peers.get(peerId);
        const memOccupancy = existingPeer ? roomState.peers.size - 1 : roomState.peers.size;
        const activeCutoff = now - 5 * 60 * 1000;
        const dbOccupancy = (meeting.activePeers || []).filter(
          (p) => (!p.lastSeenAt || new Date(p.lastSeenAt).getTime() > activeCutoff) && p.peerId !== peerId
        ).length;
        const currentOccupancy = Math.max(memOccupancy, dbOccupancy);
        if (currentOccupancy >= meeting.maxParticipants) {
          return ack({
            ok: false,
            code: "FULL",
            message: `Meeting is full (maximum ${meeting.maxParticipants} participants allowed).`,
          });
        }

        // If peerId already had a stale socket (e.g. fast F5 refresh), replace cleanly
        if (existingPeer && existingPeer.socketId !== socket.id) {
          const oldSocket = io.sockets.sockets.get(existingPeer.socketId);
          if (oldSocket) {
            oldSocket.leave(roomId);
          }
          socket.to(roomId).emit("user-left", {
            peerId,
            socketId: existingPeer.socketId,
            reason: "reconnecting",
          });
        }

        // Initialize meeting start timer on first entry
        if (!meeting.startedAt) {
          meeting.startedAt = new Date();
          await meeting.save();
        }

        const role = resolveRole(meeting, resolvedUserId);
        const userPerms = meeting.perUserPermissions?.get(resolvedUserId) || {
          canScreenShare: true,
          canChat: true,
        };

        const peerInfo = {
          socketId: socket.id,
          peerId,
          userId: resolvedUserId,
          name: String(name).trim().slice(0, 60),
          avatar,
          role,
          micEnabled: Boolean(micEnabled),
          cameraEnabled: Boolean(cameraEnabled),
          isScreenSharing: false,
          handRaised: false,
          isSpeaking: false,
          isRecording: false,
          connectionQuality: "excellent",
          e2eeSupported: Boolean(e2eeSupported),
          permissionDenied: permissionDenied || null,
          permissions: {
            canScreenShare: userPerms.canScreenShare !== false,
            canChat: userPerms.canChat !== false,
          },
          joinedAt: existingPeer?.joinedAt || new Date().toISOString(),
        };

        roomState.peers.set(peerId, peerInfo);
        roomState.gracePeers.delete(peerId);

        joinedRoomId = roomId;
        joinedPeerId = peerId;
        socket.join(roomId);

        // Sync multi-instance activePeers / gracePeers & history in MongoDB
        const cleanActive = (meeting.activePeers || []).filter(
          (p) => p.peerId !== peerId && (!p.lastSeenAt || new Date(p.lastSeenAt).getTime() > now - 5 * 60 * 1000)
        );
        cleanActive.push({
          peerId,
          userId: resolvedUserId,
          name: peerInfo.name,
          role,
          joinedAt: existingPeer?.joinedAt ? new Date(existingPeer.joinedAt) : new Date(),
          lastSeenAt: new Date(),
        });
        const cleanGrace = (meeting.gracePeers || []).filter(
          (g) => g.peerId !== peerId && new Date(g.expiresAt).getTime() > now
        );

        const updateQuery = {
          $set: { activePeers: cleanActive, gracePeers: cleanGrace },
        };
        if (!existingPeer) {
          updateQuery.$push = {
            participantsHistory: {
              userId: resolvedUserId,
              name: peerInfo.name,
              avatar,
              role,
              joinedAt: new Date(),
            },
          };
        }
        await Meeting.updateOne({ roomId }, updateQuery);

        const allPeers = Array.from(roomState.peers.values());

        // Notify other participants
        socket.to(roomId).emit("user-joined", peerInfo);

        // Send full authoritative room snapshot to joining client
        return ack({
          ok: true,
          room: {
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
            perUserPermissions: serializePerUserPerms(meeting.perUserPermissions),
            status: meeting.status,
          },
          peers: allPeers,
          self: peerInfo,
          chatMessages: meeting.chatMessages || [],
        });
      } catch (err) {
        console.error("join-room error:", err);
        return ack({ ok: false, code: "SERVER_ERROR", message: "Failed to join meeting room." });
      }
    });

    // =========================================================================
    // WebRTC Peer Signaling
    // =========================================================================
    socket.on("webrtc-offer", ({ toSocketId, sdp, iceRestart = false, e2eeSupported = false }) => {
      if (!joinedRoomId || !toSocketId || !sdp) return;
      io.to(toSocketId).emit("webrtc-offer", {
        fromSocketId: socket.id,
        fromPeerId: joinedPeerId,
        sdp,
        iceRestart,
        e2eeSupported,
      });
    });

    socket.on("webrtc-answer", ({ toSocketId, sdp, e2eeSupported = false }) => {
      if (!joinedRoomId || !toSocketId || !sdp) return;
      io.to(toSocketId).emit("webrtc-answer", {
        fromSocketId: socket.id,
        fromPeerId: joinedPeerId,
        sdp,
        e2eeSupported,
      });
    });

    socket.on("webrtc-ice-candidate", ({ toSocketId, candidate }) => {
      if (!joinedRoomId || !toSocketId || !candidate) return;
      io.to(toSocketId).emit("webrtc-ice-candidate", {
        fromSocketId: socket.id,
        fromPeerId: joinedPeerId,
        candidate,
      });
    });

    // =========================================================================
    // Live Media, Speaking, Quality, Hand & Recording Status
    // =========================================================================
    socket.on("media-state-change", (updates) => {
      if (!joinedRoomId || !joinedPeerId) return;
      const roomState = liveRooms.get(joinedRoomId);
      const peer = roomState?.peers.get(joinedPeerId);
      if (!peer) return;

      if (typeof updates.micEnabled === "boolean") peer.micEnabled = updates.micEnabled;
      if (typeof updates.cameraEnabled === "boolean") peer.cameraEnabled = updates.cameraEnabled;
      if (typeof updates.isScreenSharing === "boolean") peer.isScreenSharing = updates.isScreenSharing;
      if (updates.permissionDenied !== undefined) peer.permissionDenied = updates.permissionDenied;

      io.to(joinedRoomId).emit("peer-media-updated", {
        peerId: joinedPeerId,
        socketId: socket.id,
        micEnabled: peer.micEnabled,
        cameraEnabled: peer.cameraEnabled,
        isScreenSharing: peer.isScreenSharing,
        permissionDenied: peer.permissionDenied,
      });
    });

    socket.on("speaking-state", ({ isSpeaking }) => {
      if (!joinedRoomId || !joinedPeerId) return;
      const roomState = liveRooms.get(joinedRoomId);
      const peer = roomState?.peers.get(joinedPeerId);
      if (!peer) return;
      peer.isSpeaking = Boolean(isSpeaking);
      socket.to(joinedRoomId).emit("peer-speaking-updated", {
        peerId: joinedPeerId,
        isSpeaking: peer.isSpeaking,
      });
    });

    socket.on("connection-quality", ({ quality, rttMs = 0, packetLoss = 0 }) => {
      if (!joinedRoomId || !joinedPeerId) return;
      const roomState = liveRooms.get(joinedRoomId);
      const peer = roomState?.peers.get(joinedPeerId);
      if (!peer) return;
      peer.connectionQuality = quality || "good";
      io.to(joinedRoomId).emit("peer-quality-updated", {
        peerId: joinedPeerId,
        quality: peer.connectionQuality,
        rttMs,
        packetLoss,
      });
    });

    socket.on("toggle-hand", ({ handRaised }) => {
      if (!joinedRoomId || !joinedPeerId) return;
      const roomState = liveRooms.get(joinedRoomId);
      const peer = roomState?.peers.get(joinedPeerId);
      if (!peer) return;
      peer.handRaised = Boolean(handRaised);
      io.to(joinedRoomId).emit("peer-hand-updated", {
        peerId: joinedPeerId,
        name: peer.name,
        handRaised: peer.handRaised,
      });
    });

    socket.on("recording-state-change", ({ isRecording }) => {
      if (!joinedRoomId || !joinedPeerId) return;
      const roomState = liveRooms.get(joinedRoomId);
      const peer = roomState?.peers.get(joinedPeerId);
      if (!peer || (peer.role !== "host" && peer.role !== "co-host")) return;
      peer.isRecording = Boolean(isRecording);
      io.to(joinedRoomId).emit("recording-updated", {
        isRecording: Boolean(isRecording),
        recordedByName: peer.name,
      });
    });

    // =========================================================================
    // In-Call Chat (Messages, Emojis & File Metadata)
    // =========================================================================
    socket.on("send-chat-message", async (msgPayload, callback) => {
      const ack = typeof callback === "function" ? callback : () => { };
      if (!joinedRoomId || !joinedPeerId) {
        return ack({ ok: false, message: "Not connected to a room." });
      }
      try {
        const roomState = liveRooms.get(joinedRoomId);
        const peer = roomState?.peers.get(joinedPeerId);
        if (!peer) return ack({ ok: false, message: "Participant not found." });

        const meeting = await Meeting.findOne({ roomId: joinedRoomId });
        if (!meeting) return ack({ ok: false, message: "Meeting not found." });

        const isModerator = peer.role === "host" || peer.role === "co-host";
        const perUser = meeting.perUserPermissions?.get(peer.userId);
        const userChatAllowed = perUser ? perUser.canChat !== false : true;

        if (!isModerator && (!meeting.permissions.allowChat || !userChatAllowed)) {
          return ack({ ok: false, message: "Chat is disabled for participants by the host." });
        }

        const msg = {
          id: crypto.randomUUID(),
          senderId: peer.userId,
          senderName: peer.name,
          senderAvatar: peer.avatar,
          type: ["text", "emoji", "file", "system"].includes(msgPayload?.type)
            ? msgPayload.type
            : "text",
          content: String(msgPayload?.content || "").slice(0, 2000),
          fileUrl: msgPayload?.fileUrl || "",
          fileName: msgPayload?.fileName || "",
          fileSize: Number(msgPayload?.fileSize || 0),
          fileMimeType: msgPayload?.fileMimeType || "",
          timestamp: new Date(),
        };

        meeting.chatMessages.push(msg);
        await meeting.save();

        io.to(joinedRoomId).emit("chat-message", msg);
        return ack({ ok: true, message: msg });
      } catch (err) {
        console.error("send-chat-message error:", err);
        return ack({ ok: false, message: "Failed to send message." });
      }
    });

    // =========================================================================
    // Host & Co-Host Moderation Controls
    // =========================================================================
    async function verifyModerator(requirePrimaryHost = false) {
      if (!joinedRoomId || !joinedPeerId) return null;
      const roomState = liveRooms.get(joinedRoomId);
      const actor = roomState?.peers.get(joinedPeerId);
      if (!actor) return null;
      const meeting = await Meeting.findOne({ roomId: joinedRoomId });
      if (!meeting) return null;
      const actualRole = resolveRole(meeting, actor.userId);
      if (requirePrimaryHost && actualRole !== "host") return null;
      if (!requirePrimaryHost && actualRole !== "host" && actualRole !== "co-host") return null;
      return { roomState, actor, meeting, actualRole };
    }

    socket.on("mod-mute-participant", async ({ targetPeerId, muteAll = false }, callback) => {
      const ack = typeof callback === "function" ? callback : () => { };
      const ctx = await verifyModerator(false);
      if (!ctx) return ack({ ok: false, message: "Moderator privileges required." });

      if (muteAll) {
        for (const peer of ctx.roomState.peers.values()) {
          if (peer.peerId !== joinedPeerId && peer.role !== "host") {
            peer.micEnabled = false;
            io.to(peer.socketId).emit("force-mute", { byName: ctx.actor.name });
            io.to(joinedRoomId).emit("peer-media-updated", {
              peerId: peer.peerId,
              socketId: peer.socketId,
              micEnabled: false,
              cameraEnabled: peer.cameraEnabled,
              isScreenSharing: peer.isScreenSharing,
            });
          }
        }
        return ack({ ok: true });
      }

      const target = ctx.roomState.peers.get(targetPeerId);
      if (!target) return ack({ ok: false, message: "Participant not found." });
      if (target.role === "host" && ctx.actualRole !== "host") {
        return ack({ ok: false, message: "Cannot mute the primary host." });
      }

      target.micEnabled = false;
      io.to(target.socketId).emit("force-mute", { byName: ctx.actor.name });
      io.to(joinedRoomId).emit("peer-media-updated", {
        peerId: target.peerId,
        socketId: target.socketId,
        micEnabled: false,
        cameraEnabled: target.cameraEnabled,
        isScreenSharing: target.isScreenSharing,
      });
      return ack({ ok: true });
    });

    socket.on("mod-remove-participant", async ({ targetPeerId }, callback) => {
      const ack = typeof callback === "function" ? callback : () => { };
      const ctx = await verifyModerator(false);
      if (!ctx) return ack({ ok: false, message: "Moderator privileges required." });

      const target = ctx.roomState.peers.get(targetPeerId);
      if (!target) return ack({ ok: false, message: "Participant not found." });
      if (target.role === "host") {
        return ack({ ok: false, message: "The primary host cannot be removed." });
      }

      // Persist kick block in DB
      await Meeting.updateOne(
        { roomId: joinedRoomId },
        { $addToSet: { kickedUsers: { $each: [target.userId, target.peerId] } } }
      );

      io.to(target.socketId).emit("kicked-from-meeting", {
        byName: ctx.actor.name,
        message: `You were removed from the meeting by ${ctx.actor.name}.`,
      });

      const targetSocket = io.sockets.sockets.get(target.socketId);
      if (targetSocket) {
        targetSocket.leave(joinedRoomId);
      }

      ctx.roomState.peers.delete(targetPeerId);
      ctx.roomState.gracePeers.delete(targetPeerId);
      io.to(joinedRoomId).emit("user-left", {
        peerId: targetPeerId,
        socketId: target.socketId,
        reason: "kicked",
      });
      return ack({ ok: true });
    });

    socket.on("mod-toggle-lock", async ({ isLocked }, callback) => {
      const ack = typeof callback === "function" ? callback : () => { };
      const ctx = await verifyModerator(false);
      if (!ctx) return ack({ ok: false, message: "Moderator privileges required." });

      ctx.meeting.isLocked = Boolean(isLocked);
      await ctx.meeting.save();

      io.to(joinedRoomId).emit("room-lock-updated", {
        isLocked: ctx.meeting.isLocked,
        byName: ctx.actor.name,
      });
      return ack({ ok: true, isLocked: ctx.meeting.isLocked });
    });

    socket.on("mod-assign-cohost", async ({ targetPeerId, makeCoHost }, callback) => {
      const ack = typeof callback === "function" ? callback : () => { };
      const ctx = await verifyModerator(true); // Only primary host manages co-hosts
      if (!ctx) return ack({ ok: false, message: "Only the primary host can assign co-hosts." });

      const target = ctx.roomState.peers.get(targetPeerId);
      if (!target) return ack({ ok: false, message: "Participant not found." });
      if (target.userId === ctx.meeting.hostId) {
        return ack({ ok: false, message: "Host already has full privileges." });
      }

      if (makeCoHost) {
        if (!ctx.meeting.coHostIds.includes(target.userId)) {
          ctx.meeting.coHostIds.push(target.userId);
        }
        target.role = "co-host";
      } else {
        ctx.meeting.coHostIds = ctx.meeting.coHostIds.filter((id) => id !== target.userId);
        target.role = "participant";
      }
      await ctx.meeting.save();

      io.to(joinedRoomId).emit("role-updated", {
        peerId: target.peerId,
        userId: target.userId,
        role: target.role,
        coHostIds: ctx.meeting.coHostIds,
      });
      return ack({ ok: true, role: target.role });
    });

    socket.on("mod-update-permissions", async (updates, callback) => {
      const ack = typeof callback === "function" ? callback : () => { };
      const ctx = await verifyModerator(false);
      if (!ctx) return ack({ ok: false, message: "Moderator privileges required." });

      if (typeof updates.allowScreenShare === "boolean") {
        ctx.meeting.permissions.allowScreenShare = updates.allowScreenShare;
      }
      if (typeof updates.allowChat === "boolean") {
        ctx.meeting.permissions.allowChat = updates.allowChat;
      }
      if (typeof updates.allowCoHostRecording === "boolean" && ctx.actualRole === "host") {
        ctx.meeting.permissions.allowCoHostRecording = updates.allowCoHostRecording;
      }

      // Optional per-user permission update
      if (updates.targetUserId) {
        const existing = ctx.meeting.perUserPermissions.get(updates.targetUserId) || {
          canScreenShare: true,
          canChat: true,
        };
        if (typeof updates.canScreenShare === "boolean") {
          existing.canScreenShare = updates.canScreenShare;
        }
        if (typeof updates.canChat === "boolean") {
          existing.canChat = updates.canChat;
        }
        ctx.meeting.perUserPermissions.set(updates.targetUserId, existing);

        for (const p of ctx.roomState.peers.values()) {
          if (p.userId === updates.targetUserId) {
            p.permissions = {
              canScreenShare: existing.canScreenShare,
              canChat: existing.canChat,
            };
          }
        }
      }

      await ctx.meeting.save();

      io.to(joinedRoomId).emit("permissions-updated", {
        permissions: ctx.meeting.permissions,
        perUserPermissions: serializePerUserPerms(ctx.meeting.perUserPermissions),
        byName: ctx.actor.name,
      });
      return ack({ ok: true });
    });

    socket.on("end-meeting", async (_, callback) => {
      const ack = typeof callback === "function" ? callback : () => { };
      const ctx = await verifyModerator(true);
      if (!ctx) return ack({ ok: false, message: "Only the host can end the meeting for everyone." });

      ctx.meeting.status = "ended";
      ctx.meeting.endedAt = new Date();
      ctx.meeting.activePeers = [];
      ctx.meeting.gracePeers = [];
      await ctx.meeting.save();

      io.to(joinedRoomId).emit("meeting-ended", {
        byName: ctx.actor.name,
        endedAt: ctx.meeting.endedAt,
      });

      liveRooms.delete(joinedRoomId);
      return ack({ ok: true });
    });

    // =========================================================================
    // Leave & Disconnect Cleanup (With Refresh Grace Window)
    // =========================================================================
    async function handleLeave(isExplicitLeave) {
      if (!joinedRoomId || !joinedPeerId) return;
      const roomId = joinedRoomId;
      const peerId = joinedPeerId;
      joinedRoomId = null;
      joinedPeerId = null;

      const roomState = liveRooms.get(roomId);
      if (!roomState) return;

      const peer = roomState.peers.get(peerId);
      if (!peer || peer.socketId !== socket.id) return;

      roomState.peers.delete(peerId);
      socket.leave(roomId);

      // On unexpected disconnect (refresh / network blip), give 20s grace to bypass lock
      if (!isExplicitLeave) {
        roomState.gracePeers.set(peerId, Date.now() + 20000);
      } else {
        roomState.gracePeers.delete(peerId);
      }

      io.to(roomId).emit("user-left", {
        peerId,
        socketId: socket.id,
        reason: isExplicitLeave ? "left" : "disconnected",
      });

      try {
        const pullUpdate = {
          $pull: {
            activePeers: { peerId },
            gracePeers: { peerId },
          },
          $set: { "participantsHistory.$[elem].leftAt": new Date() },
        };
        await Meeting.updateOne(
          { roomId },
          pullUpdate,
          { arrayFilters: [{ "elem.userId": peer.userId, "elem.leftAt": null }] }
        ).catch(() => {});

        if (!isExplicitLeave) {
          await Meeting.updateOne(
            { roomId },
            { $push: { gracePeers: { peerId, expiresAt: new Date(Date.now() + 20000) } } }
          ).catch(() => {});
        }
      } catch { }

      if (roomState.peers.size === 0 && roomState.gracePeers.size === 0) {
        liveRooms.delete(roomId);
      }
    }

    socket.on("leave-room", () => handleLeave(true));
    socket.on("disconnect", () => handleLeave(false));
  });

  return io;
}

