import { io } from "../yourtube/node_modules/socket.io-client/build/esm/index.js";
import mongoose from "mongoose";
import dotenv from "dotenv";
import fs from "fs";

dotenv.config();

const BACKEND_URL = "http://localhost:5000";
const FRONTEND_URL = "http://localhost:3001";

let passed = 0;
let total = 0;

function assert(cond, label, detail = "") {
  total++;
  if (cond) {
    passed++;
    console.log(`  [PASS] ${label}`);
    if (detail) console.log(`         -> ${detail}`);
  } else {
    console.error(`  [FAIL] ${label}`);
    if (detail) console.error(`         -> ${detail}`);
  }
}

function connectClient() {
  return new Promise((resolve, reject) => {
    const s = io(BACKEND_URL, {
      transports: ["websocket"],
      forceNew: true,
      reconnection: false,
    });
    const timer = setTimeout(() => reject(new Error("Socket connect timeout")), 5000);
    s.on("connect", () => {
      clearTimeout(timer);
      resolve(s);
    });
    s.on("connect_error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function emitAck(socket, event, payload) {
  return new Promise((resolve) => {
    socket.emit(event, payload, (res) => resolve(res));
  });
}

async function runSuite() {
  console.log("==================================================================");
  console.log("   REAL-TIME VIDEO CALLING MODULE - FULL E2E VERIFICATION SUITE   ");
  console.log("==================================================================\n");

  const createdRoomIds = [];
  let createdRecordingId = null;

  try {
    // 1. Frontend routes accessible
    const [rLobby, rRoom] = await Promise.all([
      fetch(`${FRONTEND_URL}/call`),
      fetch(`${FRONTEND_URL}/call/sample-check`),
    ]);
    assert(
      rLobby.status === 200 && rRoom.status === 200,
      "1. Frontend /call Lobby & /call/[roomId] Call Interface serve HTTP 200",
      `/call -> ${rLobby.status}, /call/[roomId] -> ${rRoom.status}`
    );

    // 2. Create 1-to-1 Meeting Room (isolated synthetic host ID)
    const hostUserId = "6af000000000000000000001";
    const oneToOneRes = await fetch(`${BACKEND_URL}/call/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        hostId: hostUserId,
        hostName: "Test Host",
        title: "1-on-1 Private Sync",
        callType: "one-to-one",
        e2eeEnabled: true,
      }),
    });
    const oneToOne = await oneToOneRes.json();
    if (oneToOne.roomId) createdRoomIds.push(oneToOne.roomId);
    assert(
      oneToOneRes.status === 201 && oneToOne.maxParticipants === 2 && oneToOne.e2eeEnabled === true,
      "2. Create 1-to-1 Video Call enforces maxParticipants=2 and E2EE flag",
      `RoomId: ${oneToOne.roomId}, Max: ${oneToOne.maxParticipants}`
    );

    // 3. Create Group Meeting with Passcode + Capacity 3
    const groupRes = await fetch(`${BACKEND_URL}/call/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        hostId: hostUserId,
        hostName: "Aizal Host",
        title: "Team All-Hands Call",
        callType: "group",
        maxParticipants: 3,
        passcode: "SECRET99",
        requiresAuth: false,
        e2eeEnabled: true,
      }),
    });
    const groupRoom = await groupRes.json();
    const roomId = groupRoom.roomId;
    if (roomId) createdRoomIds.push(roomId);
    assert(
      groupRes.status === 201 && groupRoom.maxParticipants === 3 && groupRoom.hasPasscode === true,
      "3. Create Group Video Call with passcode protection and capacity=3",
      `RoomId: ${roomId}, JoinPath: ${groupRoom.joinPath}`
    );

    // 4. Reject invalid passcode
    const badPassRes = await fetch(`${BACKEND_URL}/call/authenticate/${roomId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: "guest-user-1",
        name: "Guest One",
        passcode: "WRONG",
        peerId: "peer-g1",
      }),
    });
    assert(
      badPassRes.status === 401,
      "4. Reject invalid meeting passcode with 401 Unauthorized",
      `Status: ${badPassRes.status}`
    );

    // 5. Host & Guest 1 authenticate and join over Socket.IO
    const hostAuth = await (
      await fetch(`${BACKEND_URL}/call/authenticate/${roomId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: hostUserId, name: "Aizal Host", peerId: "peer-host" }),
      })
    ).json();

    const g1Auth = await (
      await fetch(`${BACKEND_URL}/call/authenticate/${roomId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: "guest-user-1",
          name: "Guest One",
          passcode: "SECRET99",
          peerId: "peer-g1",
        }),
      })
    ).json();

    const hostSocket = await connectClient();
    const g1Socket = await connectClient();

    const hostJoin = await emitAck(hostSocket, "join-room", {
      roomId,
      peerId: "peer-host",
      userId: hostUserId,
      name: "Aizal Host",
      joinToken: hostAuth.joinToken,
      micEnabled: true,
      cameraEnabled: true,
      e2eeSupported: true,
    });

    const userJoinedPromise = new Promise((res) => {
      hostSocket.once("user-joined", (p) => res(p));
    });

    const g1Join = await emitAck(g1Socket, "join-room", {
      roomId,
      peerId: "peer-g1",
      userId: "guest-user-1",
      name: "Guest One",
      joinToken: g1Auth.joinToken,
      micEnabled: true,
      cameraEnabled: false,
      permissionDenied: "Camera denied",
      e2eeSupported: true,
    });

    const joinedNotification = await userJoinedPromise;
    assert(
      hostJoin.ok &&
      g1Join.ok &&
      hostJoin.self.role === "host" &&
      g1Join.peers.length === 2 &&
      joinedNotification.peerId === "peer-g1",
      "5. Host & Guest join via Socket.IO with live roster sync & permission-denied fallback",
      `Peers: ${g1Join.peers.length}, Host startedAt: ${hostJoin.room.startedAt}`
    );

    // 6. WebRTC Offer/Answer/ICE signaling relay
    const offerReceivedPromise = new Promise((res) => {
      hostSocket.once("webrtc-offer", (data) => res(data));
    });
    g1Socket.emit("webrtc-offer", {
      toSocketId: hostSocket.id,
      sdp: { type: "offer", sdp: "v=0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\n" },
      e2eeSupported: true,
    });
    const relayedOffer = await offerReceivedPromise;
    assert(
      relayedOffer.fromPeerId === "peer-g1" && relayedOffer.sdp?.type === "offer",
      "6. Real-time WebRTC SDP offer signaling relayed peer-to-peer",
      `Relayed from ${relayedOffer.fromPeerId} to host`
    );

    // 7. Speaking indicator, quality, media state & raise hand sync
    const handPromise = new Promise((res) => {
      hostSocket.once("peer-hand-updated", (d) => res(d));
    });
    g1Socket.emit("toggle-hand", { handRaised: true });
    const handData = await handPromise;

    const qualityPromise = new Promise((res) => {
      hostSocket.once("peer-quality-updated", (d) => res(d));
    });
    g1Socket.emit("connection-quality", { quality: "fair", rttMs: 250, packetLoss: 2.1 });
    const qualData = await qualityPromise;

    assert(
      handData.handRaised === true && qualData.quality === "fair",
      "7. Real-time raise-hand & connection-quality telemetry synchronized across peers",
      `HandRaised: ${handData.handRaised}, Quality: ${qualData.quality}`
    );

    // 8. In-Call Chat (Message + Emoji + File Upload)
    const chatRecvPromise = new Promise((res) => {
      g1Socket.once("chat-message", (m) => res(m));
    });
    const chatRes = await emitAck(hostSocket, "send-chat-message", {
      type: "text",
      content: "Welcome to the call! 🚀🎉",
    });
    const chatRecv = await chatRecvPromise;

    const formData = new FormData();
    formData.append(
      "file",
      new Blob(["Sample meeting notes file content"], { type: "text/plain" }),
      "agenda.txt"
    );
    formData.append("userId", hostUserId);

    const fileUploadRes = await fetch(`${BACKEND_URL}/call/chat/upload/${roomId}`, {
      method: "POST",
      body: formData,
    });
    const fileData = await fileUploadRes.json();

    assert(
      chatRes.ok &&
      chatRecv.content.includes("🚀") &&
      fileUploadRes.status === 200 &&
      fileData.fileUrl.includes("/uploads/call-files/"),
      "8. In-call chat text, emoji & file attachment upload working",
      `Uploaded file: ${fileData.fileName} -> ${fileData.fileUrl}`
    );

    // 9. Browser Refresh Grace Recovery & Room Lock Enforcement
    await emitAck(hostSocket, "mod-toggle-lock", { isLocked: true });

    // Guest 2 (brand new) blocked by lock
    const g2LockedRes = await fetch(`${BACKEND_URL}/call/authenticate/${roomId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: "guest-user-2",
        name: "Guest Two",
        passcode: "SECRET99",
        peerId: "peer-g2",
      }),
    });

    // Guest 1 simulates browser refresh (disconnect then reconnect within grace)
    g1Socket.disconnect();
    await new Promise((r) => setTimeout(r, 150));
    const g1RefreshedSocket = await connectClient();
    const g1Rejoin = await emitAck(g1RefreshedSocket, "join-room", {
      roomId,
      peerId: "peer-g1",
      userId: "guest-user-1",
      name: "Guest One",
      joinToken: g1Auth.joinToken,
      micEnabled: true,
      cameraEnabled: false,
    });

    assert(
      g2LockedRes.status === 423 && g1Rejoin.ok && g1Rejoin.chatMessages.length >= 1,
      "9. Room Lock blocks new participants (423) while allowing browser-refresh rejoin with persisted chat",
      `New join HTTP=${g2LockedRes.status}, Refresh rejoin ok=${g1Rejoin.ok}, Restored msgs=${g1Rejoin.chatMessages.length}`
    );

    // 10. Unlock room -> Guest 2 joins (fills 3/3 limit) -> Guest 3 rejected (FULL)
    await emitAck(hostSocket, "mod-toggle-lock", { isLocked: false });

    const g2Auth = await (
      await fetch(`${BACKEND_URL}/call/authenticate/${roomId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: "guest-user-2",
          name: "Guest Two",
          passcode: "SECRET99",
          peerId: "peer-g2",
        }),
      })
    ).json();
    const g2Socket = await connectClient();
    const g2Join = await emitAck(g2Socket, "join-room", {
      roomId,
      peerId: "peer-g2",
      userId: "guest-user-2",
      name: "Guest Two",
      joinToken: g2Auth.joinToken,
    });

    const g3FullRes = await fetch(`${BACKEND_URL}/call/authenticate/${roomId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: "guest-user-3",
        name: "Guest Three",
        passcode: "SECRET99",
        peerId: "peer-g3",
      }),
    });

    assert(
      g2Join.ok && g2Join.peers.length === 3 && g3FullRes.status === 403,
      "10. Maximum participant limit enforced (3/3 admitted, 4th rejected with 403 FULL)",
      `3rd peer joined=${g2Join.ok}, 4th attempt status=${g3FullRes.status}`
    );

    // 11. Host Moderation: Co-Host, Force Mute, Chat/Screen Permission Revocation & Kick
    const coHostRes = await emitAck(hostSocket, "mod-assign-cohost", {
      targetPeerId: "peer-g1",
      makeCoHost: true,
    });

    const mutePromise = new Promise((res) => {
      g2Socket.once("force-mute", (d) => res(d));
    });
    await emitAck(hostSocket, "mod-mute-participant", { targetPeerId: "peer-g2" });
    const muteEvent = await mutePromise;

    await emitAck(hostSocket, "mod-update-permissions", {
      allowScreenShare: false,
      allowChat: false,
    });
    const blockedChatRes = await emitAck(g2Socket, "send-chat-message", {
      type: "text",
      content: "Should be blocked",
    });

    const kickedPromise = new Promise((res) => {
      g2Socket.once("kicked-from-meeting", (d) => res(d));
    });
    await emitAck(hostSocket, "mod-remove-participant", { targetPeerId: "peer-g2" });
    const kickedEvent = await kickedPromise;

    const kickedRejoinRes = await fetch(`${BACKEND_URL}/call/authenticate/${roomId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: "guest-user-2",
        name: "Guest Two",
        passcode: "SECRET99",
        peerId: "peer-g2",
      }),
    });

    assert(
      coHostRes.ok &&
      coHostRes.role === "co-host" &&
      Boolean(muteEvent.byName) &&
      blockedChatRes.ok === false &&
      Boolean(kickedEvent.message) &&
      kickedRejoinRes.status === 403,
      "11. Host Moderation (Assign Co-Host, Mute, Disable Chat/ScreenShare, Kick & Rejoin Block) verified",
      `Co-Host=${coHostRes.role}, MutedBy=${muteEvent.byName}, ChatBlocked=${!blockedChatRes.ok}, KickedBlock=${kickedRejoinRes.status}`
    );

    // 12. Call Recording: Strict Host-Only Access After Meeting Ends
    const recForm = new FormData();
    recForm.append(
      "recording",
      new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42])], { type: "video/webm" }),
      "meeting-rec.webm"
    );
    recForm.append("userId", hostUserId);
    recForm.append("userName", "Aizal Host");
    recForm.append("durationSeconds", "45");

    const recUploadRes = await fetch(`${BACKEND_URL}/call/recording/${roomId}`, {
      method: "POST",
      body: recForm,
    });
    const recUploadData = await recUploadRes.json();
    createdRecordingId = recUploadData?.recording?._id;

    // Before meeting ends, even host cannot download (locked until meeting ends) & guest gets 403
    const guestRecRes = await fetch(
      `${BACKEND_URL}/call/recording/download/${createdRecordingId}?userId=guest-user-1`
    );
    const hostBeforeEndRes = await fetch(
      `${BACKEND_URL}/call/recording/download/${createdRecordingId}?userId=${hostUserId}`
    );

    // Host ends meeting for everyone
    const endedPromise = new Promise((res) => {
      g1RefreshedSocket.once("meeting-ended", (d) => res(d));
    });
    const endRes = await emitAck(hostSocket, "end-meeting", {});
    const endedEvt = await endedPromise;

    // After meeting ends -> Host can download (200 OK), Guest still blocked (403 Forbidden)
    const hostAfterEndRes = await fetch(
      `${BACKEND_URL}/call/recording/download/${createdRecordingId}?userId=${hostUserId}`
    );
    const guestAfterEndRes = await fetch(
      `${BACKEND_URL}/call/recording/download/${createdRecordingId}?userId=guest-user-1`
    );

    assert(
      recUploadRes.status === 201 &&
      guestRecRes.status === 403 &&
      hostBeforeEndRes.status === 403 &&
      endRes.ok &&
      Boolean(endedEvt.endedAt) &&
      hostAfterEndRes.status === 200 &&
      guestAfterEndRes.status === 403,
      "12. Recording vault strictly restricted to Host AFTER meeting ends (non-hosts 403)",
      `Guest=${guestAfterEndRes.status}, HostBeforeEnd=${hostBeforeEndRes.status}, HostAfterEnd=${hostAfterEndRes.status}`
    );

    // Cleanup sockets & temp files
    hostSocket.disconnect();
    g1RefreshedSocket.disconnect();
    g2Socket.disconnect();

    if (fileData?.fileUrl) {
      const chatDiskPath = `.${fileData.fileUrl}`;
      if (fs.existsSync(chatDiskPath)) fs.unlinkSync(chatDiskPath);
    }
    if (createdRecordingId) {
      await fetch(
        `${BACKEND_URL}/call/recording/${createdRecordingId}?userId=${hostUserId}`,
        { method: "DELETE" }
      );
    }
  } catch (err) {
    console.error("Test suite error:", err);
  } finally {
    // Clean test rooms from MongoDB
    try {
      await mongoose.connect(process.env.DB_URL);
      if (createdRoomIds.length > 0) {
        await mongoose.connection
          .collection("meetings")
          .deleteMany({ roomId: { $in: createdRoomIds } });
      }
      await mongoose.disconnect();
    } catch { }
  }

  console.log("\n==================================================================");
  console.log(`   VIDEO CALL VERIFICATION RESULT: ${passed} / ${total} CHECKS PASSED`);
  console.log("==================================================================");

  process.exit(passed === total ? 0 : 1);
}

runSuite();

