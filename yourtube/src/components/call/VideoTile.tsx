"use client";

import React, { useEffect, useRef } from "react";
import {
  Mic,
  MicOff,
  VideoOff,
  Crown,
  Shield,
  Hand,
  Pin,
  PinOff,
  Monitor,
  Wifi,
  WifiOff,
  Lock,
  AlertTriangle,
} from "lucide-react";
import { CallParticipant } from "@/lib/callTypes";

interface VideoTileProps {
  participant: CallParticipant;
  stream: MediaStream | null;
  isLocal?: boolean;
  isMirror?: boolean;
  isPinned?: boolean;
  onTogglePin?: () => void;
  audioOutputId?: string;
  isReconnecting?: boolean;
  e2eeActive?: boolean;
  large?: boolean;
}

export default function VideoTile({
  participant,
  stream,
  isLocal = false,
  isMirror = false,
  isPinned = false,
  onTogglePin,
  audioOutputId,
  isReconnecting = false,
  e2eeActive = false,
  large = false,
}: VideoTileProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  const hasLiveVideoTrack = Boolean(
    stream &&
      stream
        .getVideoTracks()
        .some((t) => t.readyState === "live" && t.enabled)
  );

  const showVideo =
    hasLiveVideoTrack &&
    (participant.cameraEnabled || participant.isScreenSharing);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream || null;
    }
    if (stream && el.paused) {
      el.play().catch(() => {});
    }
  }, [stream, showVideo]);

  useEffect(() => {
    const el = videoRef.current as any;
    if (
      !isLocal &&
      el &&
      audioOutputId &&
      typeof el.setSinkId === "function"
    ) {
      el.setSinkId(audioOutputId).catch(() => {});
    }
  }, [audioOutputId, isLocal]);

  const qualityColor =
    participant.connectionQuality === "excellent"
      ? "text-emerald-400"
      : participant.connectionQuality === "good"
        ? "text-green-400"
        : participant.connectionQuality === "fair"
          ? "text-amber-400"
          : "text-red-500";

  const qualityLabel =
    participant.connectionQuality === "excellent"
      ? "Excellent connection"
      : participant.connectionQuality === "good"
        ? "Good connection"
        : participant.connectionQuality === "fair"
          ? "Fair connection"
          : "Poor connection";

  const initials = (participant.name || "U")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      className={`relative w-full h-full min-h-[200px] bg-zinc-900 rounded-2xl overflow-hidden flex items-center justify-center transition-all duration-200 group border ${
        participant.isSpeaking && participant.micEnabled
          ? "border-emerald-400 ring-2 ring-emerald-400/70 shadow-[0_0_24px_rgba(52,211,153,0.3)]"
          : "border-zinc-800"
      }`}
    >
      {/* Video / Screen Share Stream */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isLocal}
        className={`w-full h-full transition-opacity duration-200 ${
          participant.isScreenSharing ? "object-contain bg-black" : "object-cover"
        } ${isMirror && !participant.isScreenSharing ? "scale-x-[-1]" : ""} ${
          showVideo ? "opacity-100" : "opacity-0 absolute pointer-events-none"
        }`}
      />

      {/* Camera-Off Avatar Placeholder */}
      {!showVideo && (
        <div className="flex flex-col items-center justify-center gap-3 p-4 select-none">
          <div
            className={`relative rounded-full flex items-center justify-center font-bold text-white shadow-xl border-2 ${
              large ? "w-28 h-28 text-3xl" : "w-20 h-20 text-2xl"
            } ${
              participant.isSpeaking && participant.micEnabled
                ? "border-emerald-400 bg-gradient-to-br from-emerald-600 to-teal-700"
                : "border-zinc-700 bg-gradient-to-br from-zinc-700 to-zinc-800"
            }`}
          >
            {participant.avatar ? (
              <img
                src={participant.avatar}
                alt={participant.name}
                className="w-full h-full rounded-full object-cover"
              />
            ) : (
              initials
            )}
            {participant.isSpeaking && participant.micEnabled && (
              <span className="absolute -inset-1.5 rounded-full border-2 border-emerald-400 animate-ping opacity-40" />
            )}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <VideoOff size={13} />
            <span>
              {participant.permissionDenied
                ? "Listen-only (Camera denied)"
                : "Camera off"}
            </span>
          </div>
        </div>
      )}

      {/* Top Left Badges: Screen Sharing / Reconnecting / Permission Warning */}
      <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5 z-10">
        {participant.isScreenSharing && (
          <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-600/90 backdrop-blur text-white text-[11px] font-semibold shadow">
            <Monitor size={12} />
            <span>Presenting</span>
          </span>
        )}
        {isReconnecting && (
          <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-600/90 backdrop-blur text-white text-[11px] font-semibold animate-pulse">
            <WifiOff size={12} />
            <span>Reconnecting...</span>
          </span>
        )}
        {participant.permissionDenied && (
          <span
            title={participant.permissionDenied}
            className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600/80 backdrop-blur text-white text-[10px] font-medium"
          >
            <AlertTriangle size={11} />
            <span>Restricted Media</span>
          </span>
        )}
      </div>

      {/* Top Right Badges: Hand Raised, E2EE, Quality, Pin */}
      <div className="absolute top-3 right-3 flex items-center gap-1.5 z-10">
        {participant.handRaised && (
          <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500 text-black text-xs font-bold shadow-lg animate-bounce">
            <Hand size={13} />
            <span>Raised</span>
          </span>
        )}

        {e2eeActive && (
          <span
            title="End-to-End Encrypted"
            className="p-1.5 rounded-full bg-black/60 backdrop-blur text-emerald-400 border border-emerald-500/30"
          >
            <Lock size={12} />
          </span>
        )}

        <span
          title={qualityLabel}
          className={`p-1.5 rounded-full bg-black/60 backdrop-blur ${qualityColor}`}
        >
          <Wifi size={13} />
        </span>

        {onTogglePin && (
          <button
            onClick={onTogglePin}
            title={isPinned ? "Unpin tile" : "Pin to main stage"}
            className="p-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
          >
            {isPinned ? <PinOff size={13} /> : <Pin size={13} />}
          </button>
        )}
      </div>

      {/* Bottom Info Bar: Speaking Waveform, Name, Role, Mic State */}
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 z-10 pointer-events-none">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/65 backdrop-blur-md text-white text-xs font-medium max-w-[85%] shadow">
          {/* Mic Status */}
          {participant.micEnabled ? (
            participant.isSpeaking ? (
              <div className="flex items-end gap-[2px] h-3 shrink-0" title="Speaking">
                <span className="w-[3px] h-2 bg-emerald-400 rounded-full animate-pulse" />
                <span className="w-[3px] h-3 bg-emerald-400 rounded-full animate-bounce" />
                <span className="w-[3px] h-1.5 bg-emerald-400 rounded-full animate-pulse" />
              </div>
            ) : (
              <Mic size={13} className="text-emerald-400 shrink-0" />
            )
          ) : (
            <MicOff size={13} className="text-red-400 shrink-0" />
          )}

          {/* Participant Name */}
          <span className="truncate font-semibold">
            {participant.name} {isLocal ? "(You)" : ""}
          </span>

          {/* Role Badge */}
          {participant.role === "host" && (
            <span className="flex items-center gap-0.5 text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/40 px-1.5 py-0.2 rounded-full shrink-0">
              <Crown size={10} /> Host
            </span>
          )}
          {participant.role === "co-host" && (
            <span className="flex items-center gap-0.5 text-[10px] bg-blue-500/20 text-blue-300 border border-blue-500/40 px-1.5 py-0.2 rounded-full shrink-0">
              <Shield size={10} /> Co-Host
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

