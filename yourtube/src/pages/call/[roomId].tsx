"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/router";
import { io, Socket } from "socket.io-client";
import { upload as blobClientUpload } from "@vercel/blob/client";
import { RestCallSocket } from "@/lib/restCallSocket";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Monitor,
  MonitorOff,
  PhoneOff,
  Users,
  MessageSquare,
  Hand,
  SwitchCamera,
  SlidersHorizontal,
  Lock,
  Unlock,
  Copy,
  Check,
  ShieldCheck,
  Disc,
  StopCircle,
  Wifi,
  AlertTriangle,
  Sparkles,
  Volume2,
  X,
  RefreshCw,
  Crown,
  Download,
  CloudUpload,
} from "lucide-react";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import VideoTile from "@/components/call/VideoTile";
import InCallChatDrawer from "@/components/call/InCallChatDrawer";
import ParticipantsDrawer from "@/components/call/ParticipantsDrawer";
import {
  CallChatMessage,
  CallParticipant,
  RoomMetadata,
} from "@/lib/callTypes";
import {
  applyNoiseSuppressionConstraints,
  startSpeakingDetector,
} from "@/lib/audioProcessor";
import { CompositeCallRecorder } from "@/lib/callRecorder";
import {
  attachReceiverE2EETransform,
  attachSenderE2EETransform,
  deriveRoomKeyBytes,
  supportsEncodedInsertableStreams,
} from "@/lib/webrtcE2EE";

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
  ],
};

function formatTimer(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function VideoCallRoomPage() {
  const router = useRouter();
  const roomId = typeof router.query.roomId === "string" ? router.query.roomId : "";
  const { user, openLoginModal } = useUser();

  const backendUrl =
    process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";

  // Room & Join Lifecycle
  const [phase, setPhase] = useState<"loading" | "prejoin" | "incall" | "ended" | "error">("loading");
  const [errorReason, setErrorReason] = useState("");
  const [roomPreview, setRoomPreview] = useState<any>(null);
  const [room, setRoom] = useState<RoomMetadata | null>(null);

  // Join Credentials
  const [displayName, setDisplayName] = useState("");
  const [passcodeInput, setPasscodeInput] = useState("");
  const [e2eePassphrase, setE2eePassphrase] = useState("yourtube-default-e2ee");
  const [joining, setJoining] = useState(false);

  // Local Media & Hardware Devices
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const prejoinVideoRef = useRef<HTMLVideoElement>(null);

  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [isSpeakingSelf, setIsSpeakingSelf] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [permissionWarning, setPermissionWarning] = useState<string | null>(null);

  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [videoInputs, setVideoInputs] = useState<MediaDeviceInfo[]>([]);
  const [audioOutputs, setAudioOutputs] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState("");
  const [selectedCamId, setSelectedCamId] = useState("");
  const [selectedSpeakerId, setSelectedSpeakerId] = useState("");

  // Quality, Noise Suppression, Bandwidth & E2EE
  const [noiseSuppression, setNoiseSuppression] = useState(true);
  const [lowBandwidthMode, setLowBandwidthMode] = useState(false);
  const [autoBandwidthActive, setAutoBandwidthActive] = useState(false);
  const [selfQuality, setSelfQuality] = useState<"excellent" | "good" | "fair" | "poor">("excellent");
  const [netStats, setNetStats] = useState<{ rttMs: number; packetLoss: number }>({
    rttMs: 0,
    packetLoss: 0,
  });
  const [e2eeTransformSupported, setE2eeTransformSupported] = useState(false);
  const e2eeKeyBytesRef = useRef<Uint8Array | null>(null);

  // Call Peers & Streams
  const [selfPeerId, setSelfPeerId] = useState<string>("");
  const selfPeerIdRef = useRef<string>("");
  const [selfUserId, setSelfUserId] = useState<string>("");
  const [peers, setPeers] = useState<CallParticipant[]>([]);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [reconnectingPeers, setReconnectingPeers] = useState<Record<string, boolean>>({});
  const [pinnedPeerId, setPinnedPeerId] = useState<string | null>(null);

  // UI Drawers & Modals
  const [activeDrawer, setActiveDrawer] = useState<"none" | "participants" | "chat">("none");
  const [chatMessages, setChatMessages] = useState<CallChatMessage[]>([]);
  const [unreadChat, setUnreadChat] = useState(0);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showEndMenu, setShowEndMenu] = useState(false);
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [callDurationSec, setCallDurationSec] = useState(0);

  // Recording State
  const [isRecording, setIsRecording] = useState(false);
  const [roomRecordingActive, setRoomRecordingActive] = useState(false);
  const [recordingTarget, setRecordingTarget] = useState<"local" | "server">("server");
  const recorderRef = useRef<CompositeCallRecorder | null>(null);

  // Socket & WebRTC Refs
  const socketRef = useRef<Socket | RestCallSocket | null>(null);
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map()); // key = remote peerId
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const peersRef = useRef<CallParticipant[]>([]);
  const activeDrawerRef = useRef(activeDrawer);
  const joinTokenRef = useRef<string>("");
  const remoteStreamsRef = useRef<Record<string, MediaStream>>({});

  useEffect(() => {
    peersRef.current = peers;
  }, [peers]);

  useEffect(() => {
    activeDrawerRef.current = activeDrawer;
    if (activeDrawer === "chat") setUnreadChat(0);
  }, [activeDrawer]);

  useEffect(() => {
    remoteStreamsRef.current = remoteStreams;
  }, [remoteStreams]);

  useEffect(() => {
    setE2eeTransformSupported(supportsEncodedInsertableStreams());
  }, []);

  // Initialize display name from logged-in user
  useEffect(() => {
    if (user?.name && !displayName) {
      setDisplayName(user.name || user.channelname || "");
    }
  }, [user]);

  // Enumerate hardware devices safely
  const refreshDevices = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) {
      return;
    }
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const mics = list.filter((d) => d.kind === "audioinput");
      const cams = list.filter((d) => d.kind === "videoinput");
      const speakers = list.filter((d) => d.kind === "audiooutput");
      setAudioInputs(mics);
      setVideoInputs(cams);
      setAudioOutputs(speakers);
      if (!selectedMicId && mics[0]) setSelectedMicId(mics[0].deviceId);
      if (!selectedCamId && cams[0]) setSelectedCamId(cams[0].deviceId);
      if (!selectedSpeakerId && speakers[0]) setSelectedSpeakerId(speakers[0].deviceId);
    } catch { }
  }, [selectedMicId, selectedCamId, selectedSpeakerId]);

  // Acquire Media gracefully (handles permission denial & missing camera/mic -> Listen-Only fallback)
  const initializeLocalMedia = useCallback(
    async (opts?: { audioDeviceId?: string; videoDeviceId?: string; facing?: "user" | "environment" }) => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setPermissionWarning("Browser does not support camera/microphone access.");
        setMicEnabled(false);
        setCameraEnabled(false);
        return null;
      }

      // Clean stop old tracks before requesting new hardware tracks
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }

      const audioConstraint: MediaTrackConstraints = {
        noiseSuppression,
        echoCancellation: true,
        autoGainControl: noiseSuppression,
        ...(opts?.audioDeviceId ? { deviceId: { exact: opts.audioDeviceId } } : {}),
      };

      const videoConstraint: MediaTrackConstraints = {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30 },
        ...(opts?.videoDeviceId
          ? { deviceId: { exact: opts.videoDeviceId } }
          : { facingMode: opts?.facing || facingMode }),
      };

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraint,
          video: videoConstraint,
        });
        localStreamRef.current = stream;
        setLocalStream(stream);
        setMicEnabled(true);
        setCameraEnabled(true);
        setPermissionWarning(null);
        refreshDevices();
        return stream;
      } catch (err: any) {
        // Camera denied/missing -> try audio-only fallback
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({
            audio: audioConstraint,
            video: false,
          });
          localStreamRef.current = audioOnly;
          setLocalStream(audioOnly);
          setMicEnabled(true);
          setCameraEnabled(false);
          const msg =
            err?.name === "NotAllowedError"
              ? "Camera permission denied — continuing with microphone only."
              : "Camera unavailable — continuing with microphone only.";
          setPermissionWarning(msg);
          refreshDevices();
          return audioOnly;
        } catch (audioErr: any) {
          // Try video-only fallback
          try {
            const videoOnly = await navigator.mediaDevices.getUserMedia({
              audio: false,
              video: videoConstraint,
            });
            localStreamRef.current = videoOnly;
            setLocalStream(videoOnly);
            setMicEnabled(false);
            setCameraEnabled(true);
            setPermissionWarning("Microphone permission denied — continuing with camera only.");
            refreshDevices();
            return videoOnly;
          } catch {
            // Both denied -> Listen-only mode (still allowed to enter meeting!)
            const emptyStream = new MediaStream();
            localStreamRef.current = emptyStream;
            setLocalStream(emptyStream);
            setMicEnabled(false);
            setCameraEnabled(false);
            setPermissionWarning(
              "Microphone & camera permissions denied or unavailable. Entering in Listen-Only mode."
            );
            refreshDevices();
            return emptyStream;
          }
        }
      }
    },
    [noiseSuppression, facingMode, refreshDevices]
  );

  // Sync prejoin local preview video element
  useEffect(() => {
    if (prejoinVideoRef.current && localStream) {
      prejoinVideoRef.current.srcObject = localStream;
    }
  }, [localStream, phase]);

  // Real-Time Call Duration Timer anchored to room.startedAt
  useEffect(() => {
    if (phase !== "incall" || !room?.startedAt) return;
    const startMs = new Date(room.startedAt).getTime();
    const update = () => {
      setCallDurationSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [phase, room?.startedAt]);

  // Local Speaking Detector via Web Audio AnalyserNode
  useEffect(() => {
    if (phase !== "incall" || !localStream) return;
    const detector = startSpeakingDetector(localStream, (speaking) => {
      setIsSpeakingSelf(speaking);
      setPeers((prev) =>
        prev.map((p) =>
          p.peerId === selfPeerIdRef.current ? { ...p, isSpeaking: speaking } : p
        )
      );
      socketRef.current?.emit("speaking-state", { isSpeaking: speaking });
    });
    return () => detector.stop();
  }, [phase, localStream]);

  // Apply Low-Bandwidth Bitrate Parameters across active senders
  const applyBandwidthSettings = useCallback(async (reduceBandwidth: boolean) => {
    for (const pc of pcsRef.current.values()) {
      for (const sender of pc.getSenders()) {
        if (sender.track?.kind === "video") {
          try {
            const params = sender.getParameters();
            if (!params.encodings || params.encodings.length === 0) {
              params.encodings = [{}];
            }
            if (reduceBandwidth) {
              params.encodings[0].maxBitrate = 240_000;
              params.encodings[0].scaleResolutionDownBy = 2;
            } else {
              delete params.encodings[0].maxBitrate;
              params.encodings[0].scaleResolutionDownBy = 1;
            }
            await sender.setParameters(params);
          } catch { }
        }
      }
    }
  }, []);

  useEffect(() => {
    if (phase === "incall") {
      applyBandwidthSettings(lowBandwidthMode || autoBandwidthActive);
    }
  }, [lowBandwidthMode, autoBandwidthActive, phase, applyBandwidthSettings]);

  // Monitor WebRTC Connection Quality via RTCPeerConnection.getStats()
  useEffect(() => {
    if (phase !== "incall") return;
    const interval = setInterval(async () => {
      let worstRtt = 0;
      let highestLossPct = 0;
      let sampleCount = 0;

      for (const pc of pcsRef.current.values()) {
        if (pc.connectionState !== "connected" && pc.iceConnectionState !== "connected") {
          continue;
        }
        try {
          const stats = await pc.getStats();
          let packetsLost = 0;
          let packetsTotal = 0;

          stats.forEach((report) => {
            if (
              report.type === "candidate-pair" &&
              report.state === "succeeded" &&
              typeof report.currentRoundTripTime === "number"
            ) {
              const rttMs = Math.round(report.currentRoundTripTime * 1000);
              if (rttMs > worstRtt) worstRtt = rttMs;
              sampleCount++;
            }
            if (report.type === "inbound-rtp") {
              packetsLost += report.packetsLost || 0;
              packetsTotal += (report.packetsReceived || 0) + (report.packetsLost || 0);
            }
          });

          if (packetsTotal > 0) {
            const lossPct = Math.round((packetsLost / packetsTotal) * 1000) / 10;
            if (lossPct > highestLossPct) highestLossPct = lossPct;
          }
        } catch { }
      }

      let computed: "excellent" | "good" | "fair" | "poor" = "excellent";
      if (worstRtt > 450 || highestLossPct > 5) {
        computed = "poor";
      } else if (worstRtt > 220 || highestLossPct > 2) {
        computed = "fair";
      } else if (worstRtt > 100) {
        computed = "good";
      }

      setSelfQuality(computed);
      setNetStats({ rttMs: worstRtt, packetLoss: highestLossPct });

      // Automatic Low-Bandwidth Network Adaptation
      if (computed === "poor" && !autoBandwidthActive) {
        setAutoBandwidthActive(true);
        toast.warning("Poor network detected — adapting video bitrate automatically.");
      } else if ((computed === "excellent" || computed === "good") && autoBandwidthActive) {
        setAutoBandwidthActive(false);
      }

      socketRef.current?.emit("connection-quality", {
        quality: computed,
        rttMs: worstRtt,
        packetLoss: highestLossPct,
      });
    }, 3500);

    return () => clearInterval(interval);
  }, [phase, autoBandwidthActive]);

  // Cleanup helpers
  const closePeerConnection = useCallback((remotePeerId: string) => {
    const pc = pcsRef.current.get(remotePeerId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.oniceconnectionstatechange = null;
      pc.close();
      pcsRef.current.delete(remotePeerId);
    }
    pendingIceRef.current.delete(remotePeerId);
    setRemoteStreams((prev) => {
      const next = { ...prev };
      delete next[remotePeerId];
      return next;
    });
    setReconnectingPeers((prev) => {
      const next = { ...prev };
      delete next[remotePeerId];
      return next;
    });
  }, []);

  const cleanupAllMediaAndSocket = useCallback(() => {
    for (const pid of Array.from(pcsRef.current.keys())) {
      closePeerConnection(pid);
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
  }, [closePeerConnection]);

  // Create WebRTC PeerConnection to a specific remote peer
  const createPeerConnection = useCallback(
    (remotePeer: CallParticipant, isInitiator: boolean, roomE2EE: boolean) => {
      if (pcsRef.current.has(remotePeer.peerId)) {
        closePeerConnection(remotePeer.peerId);
      }

      const useInsertable = roomE2EE && supportsEncodedInsertableStreams();
      const rtcConfig: RTCConfiguration & { encodedInsertableStreams?: boolean } = {
        ...ICE_SERVERS,
        ...(useInsertable ? { encodedInsertableStreams: true } : {}),
      };

      const pc = new RTCPeerConnection(rtcConfig);
      pcsRef.current.set(remotePeer.peerId, pc);

      // Add active local audio & video tracks
      const stream = localStreamRef.current;
      const activeScreen = screenStreamRef.current;

      if (stream) {
        stream.getAudioTracks().forEach((track) => {
          const sender = pc.addTrack(track, stream);
          if (useInsertable && e2eeKeyBytesRef.current) {
            attachSenderE2EETransform(sender, e2eeKeyBytesRef.current, true);
          }
        });
      }

      // Send screen video track if currently presenting, else camera video track
      const activeVideoTrack =
        activeScreen?.getVideoTracks()[0] || stream?.getVideoTracks()[0];
      if (activeVideoTrack) {
        const videoOwnerStream = activeScreen?.getVideoTracks()[0] ? activeScreen : stream!;
        const sender = pc.addTrack(activeVideoTrack, videoOwnerStream);
        if (useInsertable && e2eeKeyBytesRef.current) {
          attachSenderE2EETransform(sender, e2eeKeyBytesRef.current, true);
        }
      }

      // Ensure transceivers exist even if joining in Listen-Only mode (so we can receive remote audio/video!)
      if (!stream || stream.getAudioTracks().length === 0) {
        const audioTransceiver = pc.addTransceiver("audio", { direction: "recvonly" });
        if (useInsertable && e2eeKeyBytesRef.current) {
          attachSenderE2EETransform(audioTransceiver.sender, e2eeKeyBytesRef.current, true);
        }
      }
      if (!activeVideoTrack) {
        const videoTransceiver = pc.addTransceiver("video", { direction: "recvonly" });
        if (useInsertable && e2eeKeyBytesRef.current) {
          attachSenderE2EETransform(videoTransceiver.sender, e2eeKeyBytesRef.current, true);
        }
      }

      pc.ontrack = (event) => {
        if (useInsertable && e2eeKeyBytesRef.current && event.receiver) {
          attachReceiverE2EETransform(event.receiver, e2eeKeyBytesRef.current, true);
        }

        const inboundStream = event.streams?.[0] || new MediaStream([event.track]);
        setRemoteStreams((prev) => ({
          ...prev,
          [remotePeer.peerId]: inboundStream,
        }));
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socketRef.current?.emit("webrtc-ice-candidate", {
            toSocketId: remotePeer.socketId,
            toPeerId: remotePeer.peerId,
            candidate: event.candidate,
          });
        }
      };

      pc.oniceconnectionstatechange = async () => {
        const state = pc.iceConnectionState;
        if (state === "disconnected" || state === "failed") {
          setReconnectingPeers((prev) => ({ ...prev, [remotePeer.peerId]: true }));
          // Polite deterministic ICE restart triggered by initiator
          if (isInitiator && state === "failed") {
            try {
              pc.restartIce();
              const offer = await pc.createOffer({ iceRestart: true });
              await pc.setLocalDescription(offer);
              socketRef.current?.emit("webrtc-offer", {
                toSocketId: remotePeer.socketId,
                toPeerId: remotePeer.peerId,
                sdp: offer,
                iceRestart: true,
                e2eeSupported: useInsertable,
              });
            } catch { }
          }
        } else if (state === "connected" || state === "completed") {
          setReconnectingPeers((prev) => {
            const next = { ...prev };
            delete next[remotePeer.peerId];
            return next;
          });
        }
      };

      if (isInitiator) {
        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer).then(() => offer))
          .then((offer) => {
            socketRef.current?.emit("webrtc-offer", {
              toSocketId: remotePeer.socketId,
              toPeerId: remotePeer.peerId,
              sdp: offer,
              e2eeSupported: useInsertable,
            });
          })
          .catch((err) => console.error("Offer error:", err));
      }

      return pc;
    },
    [closePeerConnection]
  );

  // Connect & Authenticate into Meeting Room
  const enterCallRoom = useCallback(
    async (opts: {
      nameToUse: string;
      passcodeToUse: string;
      e2eeKeyPass: string;
      persistedPeerId?: string;
      existingStream?: MediaStream | null;
    }) => {
      if (!roomId) return;
      setJoining(true);
      try {
        const peerId =
          opts.persistedPeerId ||
          `peer-${Math.random().toString(36).slice(2, 10)}`;
        selfPeerIdRef.current = peerId;
        setSelfPeerId(peerId);

        const resolvedUserId = user?._id || `guest-${peerId}`;
        setSelfUserId(resolvedUserId);

        // 1. Secure Authentication & Token Issuance
        const authRes = await axiosInstance.post(`/call/authenticate/${roomId}`, {
          userId: resolvedUserId,
          name: opts.nameToUse,
          passcode: opts.passcodeToUse,
          peerId,
        });

        joinTokenRef.current = authRes.data.joinToken;
        const roomE2EE = Boolean(authRes.data.e2eeEnabled);

        if (roomE2EE) {
          e2eeKeyBytesRef.current = await deriveRoomKeyBytes(
            roomId,
            opts.e2eeKeyPass || "yourtube-default-e2ee"
          );
        }

        // 2. Acquire Media if not already acquired
        let stream = opts.existingStream ?? localStreamRef.current;
        if (!stream) {
          stream = await initializeLocalMedia();
        }

        const hasAudio = Boolean(stream && stream.getAudioTracks().length > 0);
        const hasVideo = Boolean(stream && stream.getVideoTracks().length > 0);

        // 3. Open Signaling Channel (Socket.IO on persistent hosts, auto-fallback to REST relay on Serverless)
        if (socketRef.current) {
          socketRef.current.disconnect();
        }

        const isServerlessBackend =
          backendUrl.includes("vercel.app") ||
          (typeof window !== "undefined" &&
            window.location.hostname.includes("vercel.app") &&
            !backendUrl.includes("localhost"));

        let fallbackActivated = false;

        const attachSignalingListeners = (socket: any, isRestFallback: boolean) => {
          const performJoinEmit = () => {
            const curStream = localStreamRef.current;
            const micLive = Boolean(curStream?.getAudioTracks()[0]?.enabled);
            const camLive = Boolean(curStream?.getVideoTracks()[0]?.enabled);

            socket.emit(
              "join-room",
              {
                roomId,
                peerId,
                userId: resolvedUserId,
                name: opts.nameToUse,
                avatar: user?.image || "",
                joinToken: joinTokenRef.current,
                micEnabled: micLive && hasAudio,
                cameraEnabled: camLive && hasVideo,
                permissionDenied: permissionWarning,
                e2eeSupported: supportsEncodedInsertableStreams(),
              },
              (res: any) => {
                setJoining(false);
                if (!res?.ok) {
                  setErrorReason(res?.message || "Unable to join meeting.");
                  if (res?.code === "ENDED") setPhase("ended");
                  else {
                    toast.error(res?.message || "Unable to join meeting.");
                  }
                  return;
                }

                // Persist session in sessionStorage for seamless browser refresh recovery!
                try {
                  sessionStorage.setItem(
                    `yourtube_call_session_${roomId}`,
                    JSON.stringify({
                      peerId,
                      name: opts.nameToUse,
                      passcode: opts.passcodeToUse,
                      e2eePassphrase: opts.e2eeKeyPass,
                      timestamp: Date.now(),
                    })
                  );
                } catch { }

                setRoom(res.room);
                setPeers(res.peers || []);
                setChatMessages(res.chatMessages || []);
                setMicEnabled(res.self.micEnabled);
                setCameraEnabled(res.self.cameraEnabled);
                setPhase("incall");

                // Initiate WebRTC PeerConnections to all existing peers in room
                const others = (res.peers || []).filter(
                  (p: CallParticipant) => p.peerId !== peerId
                );
                for (const remote of others) {
                  createPeerConnection(remote, true, Boolean(res.room.e2eeEnabled));
                }
              }
            );
          };

          socket.on("connect", () => {
            performJoinEmit();
          });

          if (!isRestFallback && socket.io?.on) {
            socket.io.on("reconnect", () => {
              toast.success("Network reconnected! Restoring call session...");
            });
            socket.on("disconnect", (reason: any) => {
              if (reason !== "io client disconnect") {
                toast.warning("Connection interrupted. Attempting to reconnect...");
              }
            });
          }

        // Room Events
        socket.on("user-joined", (newPeer: CallParticipant) => {
          if (newPeer.peerId === selfPeerIdRef.current) return;
          toast.info(`${newPeer.name} joined the meeting`);
          setPeers((prev) => {
            const exists = prev.some((p) => p.peerId === newPeer.peerId);
            return exists
              ? prev.map((p) => (p.peerId === newPeer.peerId ? newPeer : p))
              : [...prev, newPeer];
          });
        });

        socket.on("user-left", ({ peerId: leftPeerId, reason }: any) => {
          const departing = peersRef.current.find((p) => p.peerId === leftPeerId);
          if (departing && reason !== "reconnecting") {
            toast.info(`${departing.name} left the call`);
          }
          closePeerConnection(leftPeerId);
          setPeers((prev) => prev.filter((p) => p.peerId !== leftPeerId));
        });

        // WebRTC SDP / ICE Signaling
        socket.on("webrtc-offer", async ({ fromSocketId, fromPeerId, sdp }: any) => {
          let remotePeer = peersRef.current.find((p) => p.peerId === fromPeerId);
          if (!remotePeer) {
            remotePeer = {
              socketId: fromSocketId,
              peerId: fromPeerId,
              userId: fromPeerId,
              name: "Participant",
              role: "participant",
              micEnabled: true,
              cameraEnabled: true,
              isScreenSharing: false,
              handRaised: false,
              isSpeaking: false,
              connectionQuality: "good",
              permissions: { canScreenShare: true, canChat: true },
              joinedAt: new Date().toISOString(),
            };
          }

          let pc = pcsRef.current.get(fromPeerId);
          if (!pc) {
            pc = createPeerConnection(remotePeer, false, roomE2EE);
          }

          try {
            await pc.setRemoteDescription(new RTCSessionDescription(sdp));
            const queued = pendingIceRef.current.get(fromPeerId) || [];
            for (const c of queued) {
              await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => { });
            }
            pendingIceRef.current.delete(fromPeerId);

            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            socket.emit("webrtc-answer", {
              toSocketId: fromSocketId || fromPeerId,
              toPeerId: fromPeerId,
              sdp: answer,
              e2eeSupported: supportsEncodedInsertableStreams(),
            });
          } catch (err) {
            console.error("Error handling webrtc-offer:", err);
          }
        });

        socket.on("webrtc-answer", async ({ fromPeerId, sdp }: any) => {
          const pc = pcsRef.current.get(fromPeerId);
          if (!pc) return;
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(sdp));
            const queued = pendingIceRef.current.get(fromPeerId) || [];
            for (const c of queued) {
              await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => { });
            }
            pendingIceRef.current.delete(fromPeerId);
          } catch (err) {
            console.error("Error handling webrtc-answer:", err);
          }
        });

        socket.on("webrtc-ice-candidate", async ({ fromPeerId, candidate }: any) => {
          const pc = pcsRef.current.get(fromPeerId);
          if (!pc || !pc.remoteDescription) {
            const list = pendingIceRef.current.get(fromPeerId) || [];
            list.push(candidate);
            pendingIceRef.current.set(fromPeerId, list);
            return;
          }
          try {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          } catch { }
        });

        // Media & Status Broadcasts
        socket.on("peer-media-updated", (update: any) => {
          setPeers((prev) =>
            prev.map((p) =>
              p.peerId === update.peerId
                ? {
                  ...p,
                  micEnabled: update.micEnabled,
                  cameraEnabled: update.cameraEnabled,
                  isScreenSharing: update.isScreenSharing,
                }
                : p
            )
          );
        });

        socket.on("peer-speaking-updated", ({ peerId: pid, isSpeaking }: any) => {
          setPeers((prev) =>
            prev.map((p) => (p.peerId === pid ? { ...p, isSpeaking } : p))
          );
        });

        socket.on("peer-quality-updated", ({ peerId: pid, quality }: any) => {
          setPeers((prev) =>
            prev.map((p) =>
              p.peerId === pid ? { ...p, connectionQuality: quality } : p
            )
          );
        });

        socket.on("peer-hand-updated", ({ peerId: pid, name: pName, handRaised: hr }: any) => {
          if (hr && pid !== selfPeerIdRef.current) {
            toast.info(`${pName} raised their hand ✋`);
          }
          setPeers((prev) =>
            prev.map((p) => (p.peerId === pid ? { ...p, handRaised: hr } : p))
          );
        });

        socket.on("recording-updated", ({ isRecording: rec, recordedByName }: any) => {
          setRoomRecordingActive(rec);
          if (rec) {
            toast.info(`Recording started by ${recordedByName}`);
          } else {
            toast.info("Call recording stopped");
          }
        });

        // Chat
        socket.on("chat-message", (msg: CallChatMessage) => {
          setChatMessages((prev) => {
            if (prev.some((m) => m.id === msg.id)) return prev;
            return [...prev, msg];
          });
          if (activeDrawerRef.current !== "chat") {
            setUnreadChat((c) => c + 1);
          }
        });

        // Moderation Events
        socket.on("force-mute", ({ byName }: any) => {
          if (localStreamRef.current) {
            localStreamRef.current.getAudioTracks().forEach((t) => {
              t.enabled = false;
            });
          }
          setMicEnabled(false);
          toast.warning(`Your microphone was muted by ${byName}.`);
        });

        socket.on("kicked-from-meeting", ({ message }: any) => {
          try {
            sessionStorage.removeItem(`yourtube_call_session_${roomId}`);
          } catch { }
          cleanupAllMediaAndSocket();
          setErrorReason(message || "You were removed from the meeting by the host.");
          setPhase("error");
        });

        socket.on("room-lock-updated", ({ isLocked, byName }: any) => {
          setRoom((prev) => (prev ? { ...prev, isLocked } : prev));
          toast.info(
            isLocked
              ? `Meeting locked by ${byName}. New participants blocked.`
              : `Meeting unlocked by ${byName}.`
          );
        });

        socket.on("role-updated", ({ peerId: pid, role, coHostIds }: any) => {
          if (pid === selfPeerIdRef.current) {
            toast.success(
              role === "co-host"
                ? "You were promoted to Co-Host!"
                : "Your Co-Host privileges were revoked."
            );
          }
          setPeers((prev) =>
            prev.map((p) => (p.peerId === pid ? { ...p, role } : p))
          );
          setRoom((prev) => (prev ? { ...prev, coHostIds } : prev));
        });

        socket.on("permissions-updated", ({ permissions, perUserPermissions }: any) => {
          setRoom((prev) =>
            prev ? { ...prev, permissions, perUserPermissions } : prev
          );
          toast.info("Host updated meeting permissions.");
        });

        socket.on("meeting-ended", ({ byName }: any) => {
          try {
            sessionStorage.removeItem(`yourtube_call_session_${roomId}`);
          } catch { }
          cleanupAllMediaAndSocket();
          setErrorReason(`Meeting was ended by ${byName}.`);
          setPhase("ended");
        });
        };

        if (isServerlessBackend) {
          const restSock = new RestCallSocket(roomId, peerId);
          socketRef.current = restSock;
          attachSignalingListeners(restSock, true);
        } else {
          const liveSocket = io(backendUrl, {
            transports: ["websocket", "polling"],
            reconnection: true,
            reconnectionAttempts: 5,
            reconnectionDelay: 800,
            timeout: 3500,
          });
          socketRef.current = liveSocket;
          attachSignalingListeners(liveSocket, false);

          const activateRestFallback = () => {
            if (fallbackActivated || liveSocket.connected) return;
            fallbackActivated = true;
            try {
              liveSocket.disconnect();
            } catch { }
            const restSock = new RestCallSocket(roomId, peerId);
            socketRef.current = restSock;
            attachSignalingListeners(restSock, true);
          };

          liveSocket.on("connect_error", activateRestFallback);
          setTimeout(activateRestFallback, 3500);
        }
      } catch (err: any) {
        setJoining(false);
        const msg =
          err?.response?.data?.message || "Failed to authenticate for meeting.";
        toast.error(msg);
        if (err?.response?.status === 403 || err?.response?.status === 410) {
          setErrorReason(msg);
        }
      }
    },
    [
      roomId,
      user,
      backendUrl,
      permissionWarning,
      initializeLocalMedia,
      createPeerConnection,
      closePeerConnection,
      cleanupAllMediaAndSocket,
    ]
  );

  // Initial Room Load + Automatic Browser Refresh Session Recovery
  useEffect(() => {
    if (!roomId) return;
    let active = true;

    (async () => {
      try {
        const res = await axiosInstance.get(`/call/room/${roomId}`);
        if (!active) return;
        const meta = res.data;
        setRoomPreview(meta);

        if (meta.status === "ended") {
          setErrorReason("This meeting has ended.");
          setPhase("ended");
          return;
        }

        // Check if user refreshed the browser mid-call
        let savedSession: any = null;
        try {
          const raw = sessionStorage.getItem(`yourtube_call_session_${roomId}`);
          if (raw) savedSession = JSON.parse(raw);
        } catch { }

        if (savedSession && Date.now() - savedSession.timestamp < 6 * 3600 * 1000) {
          const stream = await initializeLocalMedia();
          await enterCallRoom({
            nameToUse: savedSession.name,
            passcodeToUse: savedSession.passcode || "",
            e2eeKeyPass: savedSession.e2eePassphrase || "yourtube-default-e2ee",
            persistedPeerId: savedSession.peerId,
            existingStream: stream,
          });
        } else {
          setPhase("prejoin");
          await initializeLocalMedia();
        }
      } catch (err: any) {
        if (!active) return;
        setErrorReason(
          err?.response?.data?.message || "Meeting room could not be found."
        );
        setPhase("error");
      }
    })();

    return () => {
      active = false;
    };
  }, [roomId]);

  // Cleanup on page navigation away
  useEffect(() => {
    return () => {
      cleanupAllMediaAndSocket();
    };
  }, [cleanupAllMediaAndSocket]);

  // Helper: Replace audio/video track in all active peer connections & renegotiate if upgrading from recvonly
  const replaceTrackAcrossPeers = useCallback(
    async (kind: "audio" | "video", newTrack: MediaStreamTrack | null) => {
      if (!newTrack) return;
      for (const [remotePeerId, pc] of pcsRef.current.entries()) {
        const transceiver = pc
          .getTransceivers()
          .find((t) => t.receiver.track?.kind === kind);

        if (transceiver) {
          const needsRenegotiation =
            transceiver.direction === "recvonly" || transceiver.direction === "inactive";
          if (needsRenegotiation) {
            transceiver.direction = "sendrecv";
          }
          if (room?.e2eeEnabled && e2eeKeyBytesRef.current) {
            attachSenderE2EETransform(transceiver.sender, e2eeKeyBytesRef.current, true);
          }
          await transceiver.sender.replaceTrack(newTrack).catch(() => { });

          if (needsRenegotiation) {
            const remotePeer = peersRef.current.find((p) => p.peerId === remotePeerId);
            if (remotePeer) {
              try {
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                socketRef.current?.emit("webrtc-offer", {
                  toSocketId: remotePeer.socketId,
                  toPeerId: remotePeer.peerId,
                  sdp: offer,
                  iceRestart: false,
                  e2eeSupported: supportsEncodedInsertableStreams(),
                });
              } catch { }
            }
          }
        } else {
          const stream = localStreamRef.current || new MediaStream([newTrack]);
          pc.addTrack(newTrack, stream);
          const remotePeer = peersRef.current.find((p) => p.peerId === remotePeerId);
          if (remotePeer) {
            try {
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              socketRef.current?.emit("webrtc-offer", {
                toSocketId: remotePeer.socketId,
                toPeerId: remotePeer.peerId,
                sdp: offer,
                iceRestart: false,
                e2eeSupported: supportsEncodedInsertableStreams(),
              });
            } catch { }
          }
        }
      }
    },
    [room?.e2eeEnabled]
  );

  const replaceVideoTrackAcrossPeers = useCallback(
    async (newTrack: MediaStreamTrack | null) => {
      await replaceTrackAcrossPeers("video", newTrack);
    },
    [replaceTrackAcrossPeers]
  );

  // Controls: Toggle Mic
  const handleToggleMic = async () => {
    if (!localStreamRef.current || localStreamRef.current.getAudioTracks().length === 0) {
      // Attempt to re-request audio if permission was previously denied
      const newStream = await initializeLocalMedia({
        audioDeviceId: selectedMicId,
        videoDeviceId: selectedCamId,
      });
      if (!newStream || newStream.getAudioTracks().length === 0) {
        toast.error("Microphone permission required. Allow mic access in browser settings.");
        return;
      }
      const newAudioTrack = newStream.getAudioTracks()[0];
      await replaceTrackAcrossPeers("audio", newAudioTrack);
      socketRef.current?.emit("media-state-change", {
        micEnabled: true,
        cameraEnabled: Boolean(newStream.getVideoTracks()[0]),
        isScreenSharing,
      });
      return;
    }

    const next = !micEnabled;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    setMicEnabled(next);
    setPeers((prev) =>
      prev.map((p) =>
        p.peerId === selfPeerId ? { ...p, micEnabled: next } : p
      )
    );
    socketRef.current?.emit("media-state-change", {
      micEnabled: next,
      cameraEnabled,
      isScreenSharing,
    });
  };

  // Controls: Toggle Camera
  const handleToggleCamera = async () => {
    if (!localStreamRef.current || localStreamRef.current.getVideoTracks().length === 0) {
      const newStream = await initializeLocalMedia({
        audioDeviceId: selectedMicId,
        videoDeviceId: selectedCamId,
      });
      if (!newStream || newStream.getVideoTracks().length === 0) {
        toast.error("Camera permission required. Allow camera access in browser settings.");
        return;
      }
      await replaceVideoTrackAcrossPeers(newStream.getVideoTracks()[0]);
      socketRef.current?.emit("media-state-change", {
        micEnabled,
        cameraEnabled: true,
        isScreenSharing,
      });
      return;
    }

    const next = !cameraEnabled;
    localStreamRef.current.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    setCameraEnabled(next);
    setPeers((prev) =>
      prev.map((p) =>
        p.peerId === selfPeerId ? { ...p, cameraEnabled: next } : p
      )
    );
    socketRef.current?.emit("media-state-change", {
      micEnabled,
      cameraEnabled: next,
      isScreenSharing,
    });
  };

  // Controls: Switch Front / Rear Camera (Mobile + Multi-Cam Desktop)
  const handleSwitchFrontRearCamera = async () => {
    if (isScreenSharing) {
      toast.info("Stop screen sharing before switching cameras.");
      return;
    }
    const nextFacing = facingMode === "user" ? "environment" : "user";

    // Stop current video tracks cleanly first (required for Android/iOS camera release!)
    localStreamRef.current?.getVideoTracks().forEach((t) => t.stop());

    try {
      let videoStream: MediaStream;
      if (videoInputs.length > 1) {
        const currentIdx = videoInputs.findIndex((d) => d.deviceId === selectedCamId);
        const nextDevice = videoInputs[(currentIdx + 1) % videoInputs.length];
        try {
          videoStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { exact: nextFacing } },
          });
        } catch {
          videoStream = await navigator.mediaDevices.getUserMedia({
            video: { deviceId: { exact: nextDevice.deviceId } },
          });
          setSelectedCamId(nextDevice.deviceId);
        }
      } else {
        videoStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: nextFacing },
        });
      }

      const newVideoTrack = videoStream.getVideoTracks()[0];
      if (newVideoTrack) {
        const existingAudio = localStreamRef.current?.getAudioTracks() || [];
        const updatedStream = new MediaStream([...existingAudio, newVideoTrack]);
        localStreamRef.current = updatedStream;
        setLocalStream(updatedStream);
        setFacingMode(nextFacing);
        setCameraEnabled(true);
        await replaceVideoTrackAcrossPeers(newVideoTrack);
        toast.success(
          nextFacing === "environment"
            ? "Switched to rear camera"
            : "Switched to front camera"
        );
      }
    } catch {
      toast.error("Unable to switch camera on this device.");
      await initializeLocalMedia({ audioDeviceId: selectedMicId });
    }
  };

  // Controls: Switch Audio/Video Input Device Mid-Call
  const handleDeviceSwitch = async (
    kind: "audioinput" | "videoinput" | "audiooutput",
    deviceId: string
  ) => {
    if (kind === "audiooutput") {
      setSelectedSpeakerId(deviceId);
      toast.success("Audio output speaker updated.");
      return;
    }

    if (kind === "audioinput") {
      setSelectedMicId(deviceId);
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId: { exact: deviceId },
            noiseSuppression,
            echoCancellation: true,
            autoGainControl: noiseSuppression,
          },
        });
        const newTrack = s.getAudioTracks()[0];
        localStreamRef.current?.getAudioTracks().forEach((t) => t.stop());
        const vids = localStreamRef.current?.getVideoTracks() || [];
        const merged = new MediaStream([newTrack, ...vids]);
        localStreamRef.current = merged;
        setLocalStream(merged);
        setMicEnabled(true);

        await replaceTrackAcrossPeers("audio", newTrack);
        toast.success("Microphone switched seamlessly.");
      } catch {
        toast.error("Failed to switch microphone.");
      }
    }

    if (kind === "videoinput") {
      setSelectedCamId(deviceId);
      try {
        localStreamRef.current?.getVideoTracks().forEach((t) => t.stop());
        const s = await navigator.mediaDevices.getUserMedia({
          video: { deviceId: { exact: deviceId } },
        });
        const newTrack = s.getVideoTracks()[0];
        const auds = localStreamRef.current?.getAudioTracks() || [];
        const merged = new MediaStream([...auds, newTrack]);
        localStreamRef.current = merged;
        setLocalStream(merged);
        setCameraEnabled(true);
        if (!isScreenSharing) {
          await replaceVideoTrackAcrossPeers(newTrack);
        }
        toast.success("Camera switched seamlessly.");
      } catch {
        toast.error("Failed to switch camera.");
      }
    }
  };

  // Controls: Toggle Background Noise Suppression
  const handleToggleNoiseSuppression = async (enabled: boolean) => {
    setNoiseSuppression(enabled);
    const track = localStreamRef.current?.getAudioTracks()[0] || null;
    await applyNoiseSuppressionConstraints(track, enabled);
    toast.success(
      enabled
        ? "Background noise suppression enabled"
        : "Background noise suppression disabled"
    );
  };

  // Enforce host permission revocation on active screen share
  const selfParticipant = peers.find((p) => p.peerId === selfPeerId);
  const myRole = selfParticipant?.role || "participant";
  const isModerator = myRole === "host" || myRole === "co-host";
  const isPrimaryHost = myRole === "host";
  const myUserPerm = room?.perUserPermissions?.[selfUserId];

  const canShareScreen =
    isModerator ||
    (Boolean(room?.permissions.allowScreenShare) &&
      myUserPerm?.canScreenShare !== false);

  const canSendChat =
    isModerator ||
    (Boolean(room?.permissions.allowChat) && myUserPerm?.canChat !== false);

  const canRecord =
    isPrimaryHost ||
    (myRole === "co-host" && Boolean(room?.permissions.allowCoHostRecording));

  const stopScreenShare = useCallback(async () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    setIsScreenSharing(false);
    const camTrack = localStreamRef.current?.getVideoTracks()[0];
    if (camTrack) {
      camTrack.enabled = cameraEnabled;
      await replaceVideoTrackAcrossPeers(camTrack);
    }
    setPeers((prev) =>
      prev.map((p) =>
        p.peerId === selfPeerId ? { ...p, isScreenSharing: false } : p
      )
    );
    socketRef.current?.emit("media-state-change", {
      micEnabled,
      cameraEnabled,
      isScreenSharing: false,
    });
  }, [cameraEnabled, micEnabled, replaceVideoTrackAcrossPeers, selfPeerId]);

  useEffect(() => {
    if (isScreenSharing && !canShareScreen) {
      stopScreenShare();
      toast.warning("Screen sharing was disabled by the host.");
    }
  }, [canShareScreen, isScreenSharing, stopScreenShare]);

  const handleToggleScreenShare = async () => {
    if (isScreenSharing) {
      await stopScreenShare();
      return;
    }
    if (!canShareScreen) {
      toast.error("Host has disabled screen sharing for participants.");
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 30 },
        audio: false,
      });
      screenStreamRef.current = displayStream;
      const screenTrack = displayStream.getVideoTracks()[0];
      screenTrack.onended = () => {
        stopScreenShare();
      };
      setIsScreenSharing(true);
      await replaceVideoTrackAcrossPeers(screenTrack);
      setPeers((prev) =>
        prev.map((p) =>
          p.peerId === selfPeerId ? { ...p, isScreenSharing: true } : p
        )
      );
      socketRef.current?.emit("media-state-change", {
        micEnabled,
        cameraEnabled,
        isScreenSharing: true,
      });
    } catch {
      toast.info("Screen share cancelled.");
    }
  };

  // Raise Hand
  const handleToggleHand = () => {
    const next = !handRaised;
    setHandRaised(next);
    setPeers((prev) =>
      prev.map((p) =>
        p.peerId === selfPeerId ? { ...p, handRaised: next } : p
      )
    );
    socketRef.current?.emit("toggle-hand", { handRaised: next });
  };

  // Start / Stop Recording (Local OR Host-Only Server Vault)
  const handleStartRecording = (target: "local" | "server") => {
    if (!canRecord) return;
    setRecordingTarget(target);
    setShowRecordModal(false);

    const recorder = new CompositeCallRecorder(() => {
      const list: Array<{ name: string; stream: MediaStream | null; isScreenSharing?: boolean }> = [];
      const selfDisplayStream = isScreenSharing
        ? screenStreamRef.current
        : localStreamRef.current;
      list.push({
        name: displayName || "Host",
        stream: selfDisplayStream,
        isScreenSharing,
      });
      for (const p of peersRef.current) {
        if (p.peerId !== selfPeerId) {
          list.push({
            name: p.name,
            stream: remoteStreamsRef.current[p.peerId] || null,
            isScreenSharing: p.isScreenSharing,
          });
        }
      }
      return list;
    });

    recorder.start();
    recorderRef.current = recorder;
    setIsRecording(true);
    socketRef.current?.emit("recording-state-change", { isRecording: true });
    toast.success(
      target === "local"
        ? "Recording started (will save locally on stop)"
        : "Recording started (private to Host Vault after meeting ends)"
    );
  };

  const handleStopRecording = async () => {
    if (!recorderRef.current) return;
    setIsRecording(false);
    socketRef.current?.emit("recording-state-change", { isRecording: false });
    const result = await recorderRef.current.stop();
    recorderRef.current = null;

    if (recordingTarget === "local") {
      const url = URL.createObjectURL(result.blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `YourTube-Call-${roomId}-${Date.now()}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      toast.success("Recording downloaded locally!");
    } else {
      try {
        if (result.blob.size > 4 * 1024 * 1024 && !backendUrl.includes("localhost")) {
          const uploadedRec = await blobClientUpload(
            `recordings/rec-${roomId}-${Date.now()}.webm`,
            result.blob,
            {
              access: "public",
              handleUploadUrl: `${backendUrl}/video/blob-upload`,
              multipart: true,
              contentType: "video/webm",
            }
          );
          await axiosInstance.post(`/call/recording/register-blob/${roomId}`, {
            userId: selfUserId,
            userName: displayName,
            durationSeconds: result.durationSeconds,
            blobUrl: uploadedRec.url,
            fileName: `rec-${roomId}.webm`,
            fileSize: result.blob.size,
            mimeType: "video/webm",
          });
        } else {
          const fd = new FormData();
          fd.append("recording", result.blob, `rec-${roomId}.webm`);
          fd.append("userId", selfUserId);
          fd.append("userName", displayName);
          fd.append("durationSeconds", String(result.durationSeconds));

          await axiosInstance.post(`/call/recording/${roomId}`, fd, {
            headers: { "Content-Type": "multipart/form-data" },
          });
        }
        toast.success(
          "Recording saved! Available exclusively in your Host Vault after the meeting ends."
        );
      } catch (err: any) {
        toast.error(
          err?.response?.data?.message || "Failed to upload recording to host vault."
        );
      }
    }
  };

  // Leave / End Meeting (automatically finalizes active recording first if running)
  const handleLeaveCall = async () => {
    if (isRecording && recorderRef.current) {
      await handleStopRecording();
    }
    try {
      sessionStorage.removeItem(`yourtube_call_session_${roomId}`);
    } catch { }
    socketRef.current?.emit("leave-room");
    cleanupAllMediaAndSocket();
    router.push("/call");
  };

  const handleEndMeetingForAll = async () => {
    if (isRecording && recorderRef.current) {
      await handleStopRecording();
    }
    socketRef.current?.emit("end-meeting", {}, (res: any) => {
      if (!res?.ok) {
        toast.error(res?.message || "Only host can end the meeting.");
        return;
      }
      try {
        sessionStorage.removeItem(`yourtube_call_session_${roomId}`);
      } catch { }
      cleanupAllMediaAndSocket();
      router.push("/call");
    });
  };

  // Chat send handler
  const handleSendChat = (payload: any): Promise<void> => {
    return new Promise((resolve, reject) => {
      socketRef.current?.emit("send-chat-message", payload, (res: any) => {
        if (res?.ok) resolve();
        else reject(new Error(res?.message || "Failed to send chat"));
      });
    });
  };

  const copyInviteLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    toast.success("Meeting link copied!");
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // =========================================================================
  // RENDER STATES: LOADING / ERROR / ENDED
  // =========================================================================
  if (phase === "loading") {
    return (
      <div className="flex-1 min-h-screen bg-[#0b0f19] text-white flex flex-col items-center justify-center p-6">
        <RefreshCw size={36} className="animate-spin text-red-500 mb-4" />
        <p className="text-sm text-zinc-400">Connecting to meeting room {roomId}...</p>
      </div>
    );
  }

  if (phase === "error" || phase === "ended") {
    return (
      <div className="flex-1 min-h-screen bg-[#0b0f19] text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-8 space-y-4">
          <div className="w-14 h-14 mx-auto rounded-full bg-red-600/20 text-red-500 flex items-center justify-center">
            {phase === "ended" ? <PhoneOff size={28} /> : <AlertTriangle size={28} />}
          </div>
          <h2 className="text-xl font-bold">
            {phase === "ended" ? "Meeting Ended" : "Unable to Join Call"}
          </h2>
          <p className="text-sm text-zinc-400">{errorReason}</p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Button
              onClick={() => router.push("/call")}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              Back to Meetings Lobby
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // RENDER STATE: PRE-JOIN GREENROOM
  // =========================================================================
  if (phase === "prejoin") {
    const isAuthBlocked = roomPreview?.requiresAuth && !user;
    return (
      <div className="flex-1 min-h-screen bg-[#0b0f19] text-white flex items-center justify-center p-4 sm:p-8">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-5 gap-6 bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-2xl">
          {/* Camera Preview Column (3 cols) */}
          <div className="lg:col-span-3 space-y-4">
            <div className="relative aspect-video bg-black rounded-2xl overflow-hidden border border-zinc-800 flex items-center justify-center">
              <video
                ref={prejoinVideoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover scale-x-[-1] ${cameraEnabled && localStream?.getVideoTracks()[0]?.enabled
                  ? "opacity-100"
                  : "opacity-0 absolute"
                  }`}
              />
              {(!cameraEnabled || !localStream?.getVideoTracks()[0]?.enabled) && (
                <div className="text-center space-y-2">
                  <div className="w-20 h-20 rounded-full bg-zinc-800 flex items-center justify-center mx-auto text-2xl font-bold">
                    {(displayName || "U")[0]?.toUpperCase()}
                  </div>
                  <p className="text-xs text-zinc-400">Camera is off</p>
                </div>
              )}

              {/* Prejoin Hardware Controls */}
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-black/70 backdrop-blur px-4 py-2 rounded-full border border-white/10">
                <button
                  onClick={handleToggleMic}
                  className={`p-2.5 rounded-full cursor-pointer transition-colors ${micEnabled ? "bg-zinc-800 hover:bg-zinc-700 text-white" : "bg-red-600 text-white"
                    }`}
                >
                  {micEnabled ? <Mic size={18} /> : <MicOff size={18} />}
                </button>
                <button
                  onClick={handleToggleCamera}
                  className={`p-2.5 rounded-full cursor-pointer transition-colors ${cameraEnabled ? "bg-zinc-800 hover:bg-zinc-700 text-white" : "bg-red-600 text-white"
                    }`}
                >
                  {cameraEnabled ? <Video size={18} /> : <VideoOff size={18} />}
                </button>
              </div>
            </div>

            {permissionWarning && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={16} className="shrink-0" />
                  <span>{permissionWarning}</span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => initializeLocalMedia()}
                  className="text-xs h-7 border-amber-500/40 text-amber-300"
                >
                  Retry Access
                </Button>
              </div>
            )}

            {/* Audio/Video Quick Toggles */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-400 px-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={noiseSuppression}
                  onChange={(e) => handleToggleNoiseSuppression(e.target.checked)}
                  className="accent-emerald-500 w-4 h-4"
                />
                <span>Background Noise Suppression</span>
              </label>

              <span className="flex items-center gap-1.5 text-emerald-400">
                <ShieldCheck size={14} />
                {roomPreview?.e2eeEnabled
                  ? e2eeTransformSupported
                    ? "DTLS-SRTP + E2EE Frame Cipher Ready"
                    : "DTLS-SRTP Transport Encryption Ready"
                  : "DTLS-SRTP Transport Encryption Ready"}
              </span>
            </div>
          </div>

          {/* Join Details Column (2 cols) */}
          <div className="lg:col-span-2 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                  Room ID: {roomId}
                </span>
                <h2 className="text-2xl font-bold mt-0.5">
                  {roomPreview?.title || "Join Meeting"}
                </h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Hosted by <strong>{roomPreview?.hostName}</strong> •{" "}
                  {roomPreview?.activeParticipants || 0} /{" "}
                  {roomPreview?.maxParticipants || 12} active
                </p>
              </div>

              {roomPreview?.isLocked && (
                <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
                  <Lock size={15} />
                  <span>This meeting is locked by the host (only host may enter).</span>
                </div>
              )}

              {isAuthBlocked ? (
                <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/30 space-y-3 text-xs">
                  <p className="text-blue-300 font-medium">
                    This meeting requires an authenticated YourTube account to join.
                  </p>
                  <Button
                    onClick={openLoginModal}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    Sign in to Continue
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">
                      Your Name
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Enter display name"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-800 border border-zinc-700 text-sm focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  {roomPreview?.hasPasscode && (
                    <div>
                      <label className="block text-xs font-semibold text-zinc-300 mb-1">
                        Meeting Passcode
                      </label>
                      <input
                        type="password"
                        value={passcodeInput}
                        onChange={(e) => setPasscodeInput(e.target.value)}
                        placeholder="Enter room passcode"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-800 border border-zinc-700 text-sm focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  )}

                  {roomPreview?.e2eeEnabled && (
                    <div>
                      <label className="block text-xs font-semibold text-zinc-300 mb-1">
                        E2EE Secret Key (Optional Custom)
                      </label>
                      <input
                        type="text"
                        value={e2eePassphrase}
                        onChange={(e) => setE2eePassphrase(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl bg-zinc-800 border border-zinc-700 text-xs font-mono focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {!isAuthBlocked && (
              <div className="space-y-2.5 pt-2">
                <Button
                  disabled={joining || !displayName.trim()}
                  onClick={() =>
                    enterCallRoom({
                      nameToUse: displayName.trim(),
                      passcodeToUse: passcodeInput,
                      e2eeKeyPass: e2eePassphrase,
                      existingStream: localStreamRef.current,
                    })
                  }
                  className="w-full py-5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl cursor-pointer"
                >
                  {joining ? "Authenticating & Joining..." : "Join Meeting Now"}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => router.push("/call")}
                  className="w-full text-xs text-zinc-400 hover:text-white"
                >
                  Cancel & Return to Lobby
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // RENDER STATE: ACTIVE VIDEO CALL ROOM
  // =========================================================================
  const localParticipantObj: CallParticipant = selfParticipant || {
    socketId: socketRef.current?.id || "self",
    peerId: selfPeerId,
    userId: selfUserId,
    name: displayName || "You",
    avatar: user?.image,
    role: "participant",
    micEnabled,
    cameraEnabled,
    isScreenSharing,
    handRaised,
    isSpeaking: isSpeakingSelf,
    connectionQuality: selfQuality,
    permissions: { canScreenShare: canShareScreen, canChat: canSendChat },
    joinedAt: new Date().toISOString(),
  };

  const displayLocalStream = isScreenSharing ? screenStreamRef.current : localStream;

  // Determine presentation / pinned stage
  const presenterPeer = peers.find((p) => p.isScreenSharing);
  const stagePeerId = pinnedPeerId || presenterPeer?.peerId || null;
  const stagePeer = stagePeerId ? peers.find((p) => p.peerId === stagePeerId) : null;
  const sideGridPeers = stagePeer
    ? peers.filter((p) => p.peerId !== stagePeer.peerId)
    : peers;

  const gridColsClass =
    sideGridPeers.length === 1
      ? "grid-cols-1 max-w-4xl mx-auto"
      : sideGridPeers.length === 2
        ? "grid-cols-1 md:grid-cols-2"
        : sideGridPeers.length <= 4
          ? "grid-cols-1 sm:grid-cols-2"
          : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-56px)] bg-[#0b0f19] text-white overflow-hidden select-none">
      {/* Top Call Bar: Title, Duration, E2EE Badge, Quality Meter, Recording Pill */}
      <header className="px-4 py-2.5 bg-zinc-950/90 border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-3 shrink-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <h1 className="font-bold text-sm truncate max-w-[200px] sm:max-w-xs">
              {room?.title}
            </h1>
          </div>

          {/* Live Call Duration Timer */}
          <span className="px-2.5 py-0.5 rounded-full bg-zinc-800 border border-zinc-700 font-mono text-xs text-zinc-200">
            {formatTimer(callDurationSec)}
          </span>

          {/* Copy Invite Link */}
          <button
            onClick={copyInviteLink}
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-300 cursor-pointer"
          >
            {copiedLink ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
            <span className="font-mono">{roomId}</span>
          </button>

          {room?.isLocked && (
            <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[11px] font-semibold">
              <Lock size={11} /> Locked
            </span>
          )}

          {(isRecording || roomRecordingActive) && (
            <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-600/90 text-white text-[11px] font-bold animate-pulse">
              <Disc size={12} /> REC
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs">
          {/* Encryption Status Pill */}
          <span
            title={
              room?.e2eeEnabled && e2eeTransformSupported
                ? "WebRTC DTLS-SRTP + Encoded Insertable Streams Frame Encryption Active"
                : "WebRTC DTLS-SRTP Transport Encryption Active"
            }
            className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-medium"
          >
            <ShieldCheck size={13} />
            <span>
              {room?.e2eeEnabled && e2eeTransformSupported ? "E2EE Active" : "Encrypted"}
            </span>
          </span>

          {/* Connection Quality & Bandwidth Pill */}
          <button
            onClick={() => setShowSettingsModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs cursor-pointer"
          >
            <Wifi
              size={13}
              className={
                selfQuality === "excellent" || selfQuality === "good"
                  ? "text-emerald-400"
                  : selfQuality === "fair"
                    ? "text-amber-400"
                    : "text-red-500"
              }
            />
            <span className="capitalize hidden sm:inline">{selfQuality}</span>
            {netStats.rttMs > 0 && (
              <span className="text-[10px] text-zinc-400 font-mono">
                {netStats.rttMs}ms
              </span>
            )}
            {(lowBandwidthMode || autoBandwidthActive) && (
              <span className="text-[10px] px-1.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                Low BW
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Permission Warning Banner (if Listen-Only) */}
      {permissionWarning && (
        <div className="px-4 py-1.5 bg-amber-500/15 border-b border-amber-500/30 text-amber-300 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} />
            <span>{permissionWarning}</span>
          </div>
          <button
            onClick={() => initializeLocalMedia()}
            className="underline font-semibold hover:text-white cursor-pointer"
          >
            Retry Mic/Camera
          </button>
        </div>
      )}

      {/* Main Call Stage + Optional Side Drawers */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Video Stage Grid */}
        <main className="flex-1 p-3 sm:p-4 overflow-y-auto flex flex-col gap-3">
          {stagePeer ? (
            <div className="flex-1 flex flex-col lg:flex-row gap-3 min-h-0">
              {/* Spotlight / Presenting Tile */}
              <div className="flex-1 min-h-[300px]">
                <VideoTile
                  participant={
                    stagePeer.peerId === selfPeerId
                      ? localParticipantObj
                      : stagePeer
                  }
                  stream={
                    stagePeer.peerId === selfPeerId
                      ? displayLocalStream
                      : remoteStreams[stagePeer.peerId] || null
                  }
                  isLocal={stagePeer.peerId === selfPeerId}
                  isMirror={stagePeer.peerId === selfPeerId && facingMode === "user"}
                  isPinned={pinnedPeerId === stagePeer.peerId}
                  onTogglePin={() =>
                    setPinnedPeerId(
                      pinnedPeerId === stagePeer.peerId ? null : stagePeer.peerId
                    )
                  }
                  audioOutputId={selectedSpeakerId}
                  isReconnecting={Boolean(reconnectingPeers[stagePeer.peerId])}
                  e2eeActive={Boolean(room?.e2eeEnabled)}
                  large
                />
              </div>

              {/* Filmstrip of remaining participants */}
              {sideGridPeers.length > 0 && (
                <div className="lg:w-72 flex lg:flex-col gap-2.5 overflow-x-auto lg:overflow-y-auto shrink-0">
                  {sideGridPeers.map((p) => {
                    const isSelf = p.peerId === selfPeerId;
                    return (
                      <div key={p.peerId} className="w-48 lg:w-full h-36 lg:h-44 shrink-0">
                        <VideoTile
                          participant={isSelf ? localParticipantObj : p}
                          stream={
                            isSelf
                              ? displayLocalStream
                              : remoteStreams[p.peerId] || null
                          }
                          isLocal={isSelf}
                          isMirror={isSelf && facingMode === "user"}
                          isPinned={false}
                          onTogglePin={() => setPinnedPeerId(p.peerId)}
                          audioOutputId={selectedSpeakerId}
                          isReconnecting={Boolean(reconnectingPeers[p.peerId])}
                          e2eeActive={Boolean(room?.e2eeEnabled)}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className={`grid ${gridColsClass} gap-3 flex-1 auto-rows-fr`}>
              {peers.map((p) => {
                const isSelf = p.peerId === selfPeerId;
                return (
                  <VideoTile
                    key={p.peerId}
                    participant={isSelf ? localParticipantObj : p}
                    stream={
                      isSelf
                        ? displayLocalStream
                        : remoteStreams[p.peerId] || null
                    }
                    isLocal={isSelf}
                    isMirror={isSelf && facingMode === "user"}
                    isPinned={false}
                    onTogglePin={() => setPinnedPeerId(p.peerId)}
                    audioOutputId={selectedSpeakerId}
                    isReconnecting={Boolean(reconnectingPeers[p.peerId])}
                    e2eeActive={Boolean(room?.e2eeEnabled)}
                    large={peers.length <= 2}
                  />
                );
              })}
            </div>
          )}
        </main>

        {/* Active Side Drawer: Participants OR In-Call Chat */}
        {activeDrawer === "participants" && room && (
          <ParticipantsDrawer
            peers={peers}
            selfPeerId={selfPeerId}
            myRole={myRole}
            room={room}
            onMuteParticipant={(targetPeerId, muteAll) => {
              socketRef.current?.emit(
                "mod-mute-participant",
                { targetPeerId, muteAll },
                (res: any) => {
                  if (!res?.ok) toast.error(res?.message || "Failed to mute.");
                  else toast.success(muteAll ? "Muted all participants." : "Participant muted.");
                }
              );
            }}
            onRemoveParticipant={(targetPeerId) => {
              socketRef.current?.emit(
                "mod-remove-participant",
                { targetPeerId },
                (res: any) => {
                  if (!res?.ok) toast.error(res?.message || "Failed to remove participant.");
                  else toast.success("Participant removed from meeting.");
                }
              );
            }}
            onToggleLock={(locked) => {
              socketRef.current?.emit(
                "mod-toggle-lock",
                { isLocked: locked },
                (res: any) => {
                  if (!res?.ok) toast.error(res?.message || "Failed to toggle room lock.");
                }
              );
            }}
            onAssignCoHost={(targetPeerId, makeCoHost) => {
              socketRef.current?.emit(
                "mod-assign-cohost",
                { targetPeerId, makeCoHost },
                (res: any) => {
                  if (!res?.ok) toast.error(res?.message || "Failed to update co-host role.");
                  else toast.success(makeCoHost ? "Assigned Co-Host privileges." : "Revoked Co-Host privileges.");
                }
              );
            }}
            onUpdatePermissions={(updates) => {
              socketRef.current?.emit(
                "mod-update-permissions",
                updates,
                (res: any) => {
                  if (!res?.ok) toast.error(res?.message || "Failed to update permissions.");
                }
              );
            }}
            onClose={() => setActiveDrawer("none")}
          />
        )}

        {activeDrawer === "chat" && (
          <InCallChatDrawer
            roomId={roomId}
            userId={selfUserId}
            messages={chatMessages}
            canSendChat={canSendChat}
            onSendMessage={handleSendChat}
            onClose={() => setActiveDrawer("none")}
          />
        )}
      </div>

      {/* Bottom Interactive Call Controls Dock */}
      <footer className="px-2 sm:px-4 py-2 sm:py-3 bg-zinc-950 border-t border-zinc-800/80 flex flex-wrap items-center justify-center gap-1.5 sm:gap-3 shrink-0 z-20">
        {/* Mic Toggle */}
        <button
          onClick={handleToggleMic}
          title={micEnabled ? "Mute Microphone" : "Unmute Microphone"}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${micEnabled
            ? "bg-zinc-800 hover:bg-zinc-700 text-white"
            : "bg-red-600 hover:bg-red-700 text-white shadow-lg"
            }`}
        >
          {micEnabled ? <Mic size={18} /> : <MicOff size={18} />}
          <span className="hidden md:inline">{micEnabled ? "Mute" : "Unmute"}</span>
        </button>

        {/* Camera Toggle */}
        <button
          onClick={handleToggleCamera}
          title={cameraEnabled ? "Turn Camera Off" : "Turn Camera On"}
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${cameraEnabled
            ? "bg-zinc-800 hover:bg-zinc-700 text-white"
            : "bg-red-600 hover:bg-red-700 text-white shadow-lg"
            }`}
        >
          {cameraEnabled ? <Video size={18} /> : <VideoOff size={18} />}
          <span className="hidden md:inline">{cameraEnabled ? "Stop Video" : "Start Video"}</span>
        </button>

        {/* Switch Front / Rear Camera (Mobile & Multi-cam) */}
        <button
          onClick={handleSwitchFrontRearCamera}
          title="Switch Front / Rear Camera"
          className="p-2.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-white transition-colors cursor-pointer"
        >
          <SwitchCamera size={18} />
        </button>

        {/* Screen Share */}
        <button
          onClick={handleToggleScreenShare}
          title={
            !canShareScreen
              ? "Screen sharing disabled by host"
              : isScreenSharing
                ? "Stop Presenting"
                : "Share Screen"
          }
          className={`flex items-center gap-2 px-3.5 py-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${isScreenSharing
            ? "bg-blue-600 hover:bg-blue-700 text-white shadow-lg"
            : !canShareScreen
              ? "bg-zinc-900 text-zinc-600 border border-zinc-800 cursor-not-allowed"
              : "bg-zinc-800 hover:bg-zinc-700 text-white"
            }`}
        >
          {isScreenSharing ? <MonitorOff size={18} /> : <Monitor size={18} />}
          <span className="hidden md:inline">
            {isScreenSharing ? "Stop Share" : "Share Screen"}
          </span>
        </button>

        {/* Raise Hand */}
        <button
          onClick={handleToggleHand}
          title={handRaised ? "Lower Hand" : "Raise Hand"}
          className={`p-2.5 rounded-full transition-colors cursor-pointer ${handRaised
            ? "bg-amber-500 hover:bg-amber-600 text-black shadow-lg"
            : "bg-zinc-800 hover:bg-zinc-700 text-white"
            }`}
        >
          <Hand size={18} />
        </button>

        {/* Host Recording Control */}
        {canRecord && (
          <button
            onClick={() =>
              isRecording ? handleStopRecording() : setShowRecordModal(true)
            }
            title={isRecording ? "Stop Recording" : "Record Meeting"}
            className={`flex items-center gap-1.5 px-3 py-2.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${isRecording
              ? "bg-red-600 hover:bg-red-700 text-white animate-pulse"
              : "bg-zinc-800 hover:bg-zinc-700 text-white"
              }`}
          >
            {isRecording ? <StopCircle size={18} /> : <Disc size={18} className="text-red-400" />}
            <span className="hidden lg:inline">
              {isRecording ? "Stop Rec" : "Record"}
            </span>
          </button>
        )}

        {/* Participants List Button */}
        <button
          onClick={() =>
            setActiveDrawer(activeDrawer === "participants" ? "none" : "participants")
          }
          title="Participants & Host Controls"
          className={`relative flex items-center gap-1.5 px-3 py-2.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${activeDrawer === "participants"
            ? "bg-blue-600 text-white"
            : "bg-zinc-800 hover:bg-zinc-700 text-white"
            }`}
        >
          <Users size={18} />
          <span>{peers.length}</span>
        </button>

        {/* In-Call Chat Button */}
        <button
          onClick={() =>
            setActiveDrawer(activeDrawer === "chat" ? "none" : "chat")
          }
          title="In-Call Chat"
          className={`relative flex items-center gap-1.5 px-3 py-2.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${activeDrawer === "chat"
            ? "bg-blue-600 text-white"
            : "bg-zinc-800 hover:bg-zinc-700 text-white"
            }`}
        >
          <MessageSquare size={18} />
          {unreadChat > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
              {unreadChat}
            </span>
          )}
        </button>

        {/* Device & Network Settings Button */}
        <button
          onClick={() => setShowSettingsModal(true)}
          title="Audio, Video, Noise Suppression & Bandwidth Settings"
          className="p-2.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-white transition-colors cursor-pointer"
        >
          <SlidersHorizontal size={18} />
        </button>

        {/* Leave / End Call Button */}
        <div className="relative">
          {isPrimaryHost ? (
            <>
              <button
                onClick={() => setShowEndMenu((prev) => !prev)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-lg cursor-pointer"
              >
                <PhoneOff size={18} />
                <span className="hidden sm:inline">End / Leave</span>
              </button>
              {showEndMenu && (
                <div className="absolute bottom-full right-0 mb-2 w-56 bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl p-2 space-y-1 z-50">
                  <button
                    onClick={handleEndMeetingForAll}
                    className="w-full text-left px-3 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                  >
                    End Meeting for Everyone
                  </button>
                  <button
                    onClick={handleLeaveCall}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-zinc-800 text-zinc-200 text-xs font-medium cursor-pointer"
                  >
                    Leave Call (Keep Room Active)
                  </button>
                </div>
              )}
            </>
          ) : (
            <button
              onClick={handleLeaveCall}
              className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-lg cursor-pointer"
            >
              <PhoneOff size={18} />
              <span className="hidden sm:inline">Leave Call</span>
            </button>
          )}
        </div>
      </footer>

      {/* =================================================================== */}
      {/* MODAL: RECORDING DESTINATION CHOICE                                 */}
      {/* =================================================================== */}
      {showRecordModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Disc className="text-red-500" size={18} /> Record Meeting
              </h3>
              <button
                onClick={() => setShowRecordModal(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-zinc-400">
              Choose how you want to store this call recording:
            </p>
            <div className="space-y-2.5">
              <button
                onClick={() => handleStartRecording("server")}
                className="w-full p-3.5 rounded-xl border border-purple-500/40 bg-purple-500/10 hover:bg-purple-500/20 text-left flex items-start gap-3 cursor-pointer"
              >
                <CloudUpload size={20} className="text-purple-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-sm block">
                    Save to Host Vault (Server)
                  </span>
                  <span className="text-[11px] text-zinc-400">
                    Accessible strictly to the host after the meeting ends.
                  </span>
                </div>
              </button>

              <button
                onClick={() => handleStartRecording("local")}
                className="w-full p-3.5 rounded-xl border border-zinc-700 bg-zinc-800/70 hover:bg-zinc-800 text-left flex items-start gap-3 cursor-pointer"
              >
                <Download size={20} className="text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-sm block">
                    Save Locally to This Device
                  </span>
                  <span className="text-[11px] text-zinc-400">
                    Downloads a .webm video file directly when you stop recording.
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: DEVICE SWITCHING, NOISE SUPPRESSION & BANDWIDTH SETTINGS     */}
      {/* =================================================================== */}
      {showSettingsModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-lg w-full p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="font-bold text-base flex items-center gap-2">
                <SlidersHorizontal size={18} className="text-blue-400" />
                Call Audio, Video & Security Settings
              </h3>
              <button
                onClick={() => setShowSettingsModal(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Microphone Selector */}
              <div>
                <label className="block font-semibold text-zinc-300 mb-1.5">
                  Microphone Input (Switch seamlessly mid-call)
                </label>
                <select
                  value={selectedMicId}
                  onChange={(e) => handleDeviceSwitch("audioinput", e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-800 border border-zinc-700 text-white"
                >
                  {audioInputs.map((d, i) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || `Microphone ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>

              {/* Camera Selector */}
              <div>
                <label className="block font-semibold text-zinc-300 mb-1.5">
                  Camera Input
                </label>
                <select
                  value={selectedCamId}
                  onChange={(e) => handleDeviceSwitch("videoinput", e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-800 border border-zinc-700 text-white"
                >
                  {videoInputs.map((d, i) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || `Camera ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>

              {/* Speaker Output Selector */}
              {audioOutputs.length > 0 && (
                <div>
                  <label className="block font-semibold text-zinc-300 mb-1.5">
                    Audio Output Speaker
                  </label>
                  <select
                    value={selectedSpeakerId}
                    onChange={(e) => handleDeviceSwitch("audiooutput", e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-800 border border-zinc-700 text-white"
                  >
                    {audioOutputs.map((d, i) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || `Speaker ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Toggles */}
              <div className="space-y-2.5 pt-2 border-t border-zinc-800">
                <label className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-800/60 cursor-pointer">
                  <div>
                    <span className="font-semibold block">
                      Background Noise Suppression
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      Filters ambient fan/keyboard noise & echo cancellation
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={noiseSuppression}
                    onChange={(e) => handleToggleNoiseSuppression(e.target.checked)}
                    className="accent-emerald-500 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-800/60 cursor-pointer">
                  <div>
                    <span className="font-semibold block">
                      Low-Bandwidth Data Saver Mode
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      Caps outbound video bitrate (~240 kbps) & downscales resolution
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={lowBandwidthMode}
                    onChange={(e) => setLowBandwidthMode(e.target.checked)}
                    className="accent-amber-500 w-4 h-4"
                  />
                </label>
              </div>

              {/* Live Telemetry & Encryption Info */}
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-1">
                <div className="font-semibold text-emerald-400 flex items-center gap-1.5">
                  <ShieldCheck size={14} /> Security & Telemetry
                </div>
                <p className="text-[11px] text-zinc-300">
                  Transport: <strong>DTLS-SRTP Encrypted</strong> • End-to-End Frame Transform:{" "}
                  <strong>
                    {room?.e2eeEnabled
                      ? e2eeTransformSupported
                        ? "Supported & Active"
                        : "Not supported in this browser (DTLS-SRTP fallback)"
                      : "Disabled by host"}
                  </strong>
                </p>
                <p className="text-[11px] text-zinc-400 font-mono">
                  Quality: {selfQuality.toUpperCase()} • RTT: {netStats.rttMs} ms • Packet Loss:{" "}
                  {netStats.packetLoss}%
                </p>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                onClick={() => setShowSettingsModal(false)}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs"
              >
                Done
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
