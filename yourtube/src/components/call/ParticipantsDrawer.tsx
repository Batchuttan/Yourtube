"use client";

import React from "react";
import {
  X,
  Mic,
  MicOff,
  Video,
  VideoOff,
  Crown,
  Shield,
  Hand,
  Lock,
  Unlock,
  UserMinus,
  Monitor,
  MessageSquare,
  Wifi,
  ShieldAlert,
} from "lucide-react";
import { CallParticipant, RoomMetadata } from "@/lib/callTypes";

interface ParticipantsDrawerProps {
  peers: CallParticipant[];
  selfPeerId: string;
  myRole: "host" | "co-host" | "participant";
  room: RoomMetadata;
  onMuteParticipant: (targetPeerId: string | null, muteAll?: boolean) => void;
  onRemoveParticipant: (targetPeerId: string) => void;
  onToggleLock: (locked: boolean) => void;
  onAssignCoHost: (targetPeerId: string, makeCoHost: boolean) => void;
  onUpdatePermissions: (updates: {
    allowScreenShare?: boolean;
    allowChat?: boolean;
    allowCoHostRecording?: boolean;
    targetUserId?: string;
    canScreenShare?: boolean;
    canChat?: boolean;
  }) => void;
  onClose: () => void;
}

export default function ParticipantsDrawer({
  peers,
  selfPeerId,
  myRole,
  room,
  onMuteParticipant,
  onRemoveParticipant,
  onToggleLock,
  onAssignCoHost,
  onUpdatePermissions,
  onClose,
}: ParticipantsDrawerProps) {
  const isModerator = myRole === "host" || myRole === "co-host";
  const isPrimaryHost = myRole === "host";

  // Sort: Host -> Co-Host -> Hand Raised -> Alphabetical
  const sortedPeers = [...peers].sort((a, b) => {
    const rank = (r: string) => (r === "host" ? 0 : r === "co-host" ? 1 : 2);
    if (rank(a.role) !== rank(b.role)) return rank(a.role) - rank(b.role);
    if (a.handRaised !== b.handRaised) return a.handRaised ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return (
    <aside className="fixed inset-0 z-40 md:static md:w-80 lg:w-96 bg-zinc-900 border-l border-zinc-800 flex flex-col h-full shrink-0 text-white">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-zinc-800 flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-sm">
            Participants ({peers.length} / {room.maxParticipants})
          </h3>
          <p className="text-[11px] text-zinc-400">
            {room.isLocked ? "Meeting is locked to new arrivals" : "Open to authorized guests"}
          </p>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-full hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>

      {/* Host & Co-Host Moderation Control Bar */}
      {isModerator && (
        <div className="p-3.5 border-b border-zinc-800 bg-zinc-950/60 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
              <ShieldAlert size={13} /> Host Moderation Controls
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => onToggleLock(!room.isLocked)}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                room.isLocked
                  ? "bg-amber-500/20 border-amber-500/50 text-amber-300"
                  : "bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-white"
              }`}
            >
              {room.isLocked ? <Lock size={14} /> : <Unlock size={14} />}
              <span>{room.isLocked ? "Unlock Room" : "Lock Room"}</span>
            </button>

            <button
              onClick={() => onMuteParticipant(null, true)}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-white transition-colors cursor-pointer"
            >
              <MicOff size={14} className="text-red-400" />
              <span>Mute All</span>
            </button>
          </div>

          {/* Room-wide Permission Toggles */}
          <div className="space-y-2 pt-1 text-xs">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="flex items-center gap-2 text-zinc-300">
                <Monitor size={14} className="text-blue-400" />
                Allow screen sharing
              </span>
              <input
                type="checkbox"
                checked={room.permissions.allowScreenShare}
                onChange={(e) =>
                  onUpdatePermissions({ allowScreenShare: e.target.checked })
                }
                className="accent-blue-500 w-4 h-4 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer">
              <span className="flex items-center gap-2 text-zinc-300">
                <MessageSquare size={14} className="text-emerald-400" />
                Allow in-call chat
              </span>
              <input
                type="checkbox"
                checked={room.permissions.allowChat}
                onChange={(e) =>
                  onUpdatePermissions({ allowChat: e.target.checked })
                }
                className="accent-emerald-500 w-4 h-4 cursor-pointer"
              />
            </label>

            {isPrimaryHost && (
              <label className="flex items-center justify-between cursor-pointer">
                <span className="flex items-center gap-2 text-zinc-300">
                  <Crown size={14} className="text-amber-400" />
                  Allow co-host recording
                </span>
                <input
                  type="checkbox"
                  checked={room.permissions.allowCoHostRecording}
                  onChange={(e) =>
                    onUpdatePermissions({ allowCoHostRecording: e.target.checked })
                  }
                  className="accent-amber-500 w-4 h-4 cursor-pointer"
                />
              </label>
            )}
          </div>
        </div>
      )}

      {/* Participant List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {sortedPeers.map((p) => {
          const isSelf = p.peerId === selfPeerId;
          const userPerms = room.perUserPermissions?.[p.userId] || p.permissions || {
            canScreenShare: true,
            canChat: true,
          };

          const qualityColor =
            p.connectionQuality === "excellent" || p.connectionQuality === "good"
              ? "text-emerald-400"
              : p.connectionQuality === "fair"
                ? "text-amber-400"
                : "text-red-400";

          return (
            <div
              key={p.peerId}
              className="p-2.5 rounded-xl bg-zinc-800/70 border border-zinc-700/60 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      p.isSpeaking && p.micEnabled
                        ? "bg-emerald-600 ring-2 ring-emerald-400"
                        : "bg-zinc-700"
                    }`}
                  >
                    {p.avatar ? (
                      <img
                        src={p.avatar}
                        alt={p.name}
                        className="w-full h-full rounded-full object-cover"
                      />
                    ) : (
                      p.name?.[0]?.toUpperCase() || "U"
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold truncate max-w-[115px]">
                        {p.name} {isSelf ? "(You)" : ""}
                      </span>
                      {p.role === "host" && (
                        <Crown size={12} className="text-amber-400 shrink-0" />
                      )}
                      {p.role === "co-host" && (
                        <Shield size={12} className="text-blue-400 shrink-0" />
                      )}
                    </div>
                    <div className="text-[10px] text-zinc-400 capitalize flex items-center gap-1.5">
                      <span>{p.role}</span>
                      {p.handRaised && (
                        <span className="text-amber-400 font-semibold flex items-center gap-0.5">
                          • <Hand size={10} /> Hand raised
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Status Icons */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <Wifi size={13} className={qualityColor} />
                  {p.micEnabled ? (
                    <Mic size={14} className="text-emerald-400" />
                  ) : (
                    <MicOff size={14} className="text-red-400" />
                  )}
                  {p.cameraEnabled ? (
                    <Video size={14} className="text-emerald-400" />
                  ) : (
                    <VideoOff size={14} className="text-zinc-500" />
                  )}
                </div>
              </div>

              {/* Individual Participant Moderation Controls */}
              {isModerator && !isSelf && p.role !== "host" && (
                <div className="pt-2 border-t border-zinc-700/60 flex flex-wrap items-center gap-1.5 text-[11px]">
                  {p.micEnabled && (
                    <button
                      onClick={() => onMuteParticipant(p.peerId)}
                      className="px-2 py-1 rounded bg-zinc-700 hover:bg-zinc-600 text-white flex items-center gap-1 cursor-pointer"
                    >
                      <MicOff size={11} /> Mute
                    </button>
                  )}

                  {isPrimaryHost && (
                    <button
                      onClick={() =>
                        onAssignCoHost(p.peerId, p.role !== "co-host")
                      }
                      className="px-2 py-1 rounded bg-blue-600/20 hover:bg-blue-600/40 text-blue-300 border border-blue-500/30 flex items-center gap-1 cursor-pointer"
                    >
                      <Shield size={11} />
                      {p.role === "co-host" ? "Revoke Co-Host" : "Make Co-Host"}
                    </button>
                  )}

                  <button
                    onClick={() =>
                      onUpdatePermissions({
                        targetUserId: p.userId,
                        canScreenShare: userPerms.canScreenShare === false,
                      })
                    }
                    className={`px-2 py-1 rounded border flex items-center gap-1 cursor-pointer ${
                      userPerms.canScreenShare === false
                        ? "bg-red-500/20 border-red-500/40 text-red-300"
                        : "bg-zinc-700/70 border-zinc-600 text-zinc-200 hover:bg-zinc-600"
                    }`}
                    title="Toggle participant screen share permission"
                  >
                    <Monitor size={11} />
                    {userPerms.canScreenShare === false ? "Share Off" : "Share On"}
                  </button>

                  <button
                    onClick={() =>
                      onUpdatePermissions({
                        targetUserId: p.userId,
                        canChat: userPerms.canChat === false,
                      })
                    }
                    className={`px-2 py-1 rounded border flex items-center gap-1 cursor-pointer ${
                      userPerms.canChat === false
                        ? "bg-red-500/20 border-red-500/40 text-red-300"
                        : "bg-zinc-700/70 border-zinc-600 text-zinc-200 hover:bg-zinc-600"
                    }`}
                    title="Toggle participant chat permission"
                  >
                    <MessageSquare size={11} />
                    {userPerms.canChat === false ? "Chat Off" : "Chat On"}
                  </button>

                  <button
                    onClick={() => onRemoveParticipant(p.peerId)}
                    className="ml-auto px-2 py-1 rounded bg-red-600/20 hover:bg-red-600/40 text-red-300 border border-red-500/30 flex items-center gap-1 cursor-pointer"
                  >
                    <UserMinus size={11} /> Remove
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}

