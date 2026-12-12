"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import {
  Video,
  Users,
  UserPlus,
  ShieldCheck,
  Copy,
  Check,
  ArrowRight,
  Film,
  Download,
  Trash2,
  Clock,
  KeyRound,
  LogIn,
  Play,
  X,
} from "lucide-react";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

function formatDuration(sec = 0) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

function formatBytes(bytes = 0) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function VideoCallLobbyPage() {
  const router = useRouter();
  const { user, openLoginModal } = useUser();
  const [mounted, setMounted] = useState(false);

  // Create Form State
  const [title, setTitle] = useState("Team Sync Video Call");
  const [callType, setCallType] = useState<"one-to-one" | "group">("group");
  const [maxParticipants, setMaxParticipants] = useState(8);
  const [passcode, setPasscode] = useState("");
  const [requiresAuth, setRequiresAuth] = useState(true);
  const [e2eeEnabled, setE2eeEnabled] = useState(true);
  const [creating, setCreating] = useState(false);
  const [createdRoom, setCreatedRoom] = useState<any>(null);
  const [copied, setCopied] = useState(false);

  // Join Form State
  const [joinInput, setJoinInput] = useState("");

  // User Meetings & Host Recordings
  const [recentMeetings, setRecentMeetings] = useState<any[]>([]);
  const [recordings, setRecordings] = useState<any[]>([]);
  const [previewRecording, setPreviewRecording] = useState<any>(null);

  const backendUrl =
    process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";

  useEffect(() => {
    setMounted(true);
  }, []);

  const fetchLobbyData = async () => {
    if (!user?._id) return;
    try {
      const [meetRes, recRes] = await Promise.all([
        axiosInstance.get(`/call/my-meetings/${user._id}`),
        axiosInstance.get(
          `/call/recordings/host/${user._id}?requesterId=${user._id}`
        ),
      ]);
      setRecentMeetings(meetRes.data || []);
      setRecordings(recRes.data || []);
    } catch { }
  };

  useEffect(() => {
    if (mounted && user?._id) {
      fetchLobbyData();
    }
  }, [mounted, user?._id]);

  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?._id) {
      toast.info("Please sign in to host a new meeting.");
      openLoginModal();
      return;
    }
    setCreating(true);
    try {
      const res = await axiosInstance.post("/call/create", {
        hostId: user._id,
        hostName: user.name || user.channelname || "Host",
        title,
        callType,
        maxParticipants: callType === "one-to-one" ? 2 : maxParticipants,
        passcode,
        requiresAuth,
        e2eeEnabled,
      });
      setCreatedRoom(res.data);
      toast.success("Video meeting created!");
      fetchLobbyData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to create meeting.");
    } finally {
      setCreating(false);
    }
  };

  const handleJoinMeeting = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = joinInput.trim();
    if (!raw) {
      toast.error("Enter a meeting link or Room ID.");
      return;
    }
    // Extract room ID whether user pasted full URL or plain ID
    let extracted = raw;
    if (raw.includes("/call/")) {
      extracted = raw.split("/call/").pop()?.split("?")[0] || "";
    }
    extracted = extracted.replace(/[^a-zA-Z0-9_-]/g, "");
    if (!extracted) {
      toast.error("Invalid meeting Room ID.");
      return;
    }
    router.push(`/call/${extracted}`);
  };

  const copyMeetingLink = (roomId: string) => {
    const link = `${window.location.origin}/call/${roomId}`;
    navigator.clipboard.writeText(link);
    setCopied(true);
    toast.success("Meeting link copied to clipboard!");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDeleteRecording = async (recordingId: string) => {
    if (!user?._id) return;
    try {
      await axiosInstance.delete(
        `/call/recording/${recordingId}?userId=${user._id}`
      );
      setRecordings((prev) => prev.filter((r) => r._id !== recordingId));
      toast.success("Recording deleted.");
    } catch {
      toast.error("Failed to delete recording.");
    }
  };

  return (
    <div className="flex-1 min-h-screen bg-gray-50 dark:bg-[#0f0f0f] text-gray-900 dark:text-white p-4 sm:p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Hero Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b dark:border-zinc-800">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">
              YourTube Video Calls & Meetings
            </h1>
            <p className="text-sm text-gray-500 dark:text-zinc-400 mt-1">
              Start instant secure HD audio/video calls with screen sharing, in-call chat & file sharing, host moderation, noise suppression, and E2EE.
            </p>
          </div>
          {mounted && !user && (
            <Button
              onClick={openLoginModal}
              className="bg-blue-600 hover:bg-blue-700 text-white rounded-full px-6"
            >
              <LogIn size={16} className="mr-2" /> Sign in to Host
            </Button>
          )}
        </div>

        {/* Main Create & Join Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Create Meeting Card (3 cols) */}
          <div className="lg:col-span-3 bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-6 shadow-sm space-y-5">
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 rounded-xl bg-red-600/10 text-red-600 dark:text-red-400">
                <Video size={22} />
              </div>
              <div>
                <h2 className="text-lg font-bold">Start a New Video Call</h2>
                <p className="text-xs text-gray-500 dark:text-zinc-400">
                  Configure room capacity, security authentication & encryption
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateMeeting} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-zinc-300 mb-1.5">
                  Meeting Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter meeting title..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              {/* Call Type Toggle */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setCallType("one-to-one")}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${callType === "one-to-one"
                    ? "border-red-500 bg-red-500/10 text-red-600 dark:text-red-400"
                    : "border-gray-200 dark:border-zinc-700 hover:bg-gray-50 dark:hover:bg-zinc-800"
                    }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    <UserPlus size={16} /> One-to-One
                  </div>
                  <p className="text-[11px] opacity-75 mt-1">
                    Private direct call (max 2 participants)
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setCallType("group")}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${callType === "group"
                    ? "border-red-500 bg-red-500/10 text-red-600 dark:text-red-400"
                    : "border-gray-200 dark:border-zinc-700 hover:bg-gray-50 dark:hover:bg-zinc-800"
                    }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    <Users size={16} /> Group Meeting
                  </div>
                  <p className="text-[11px] opacity-75 mt-1">
                    Multi-participant call (up to 50)
                  </p>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {callType === "group" && (
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 dark:text-zinc-300 mb-1.5">
                      Maximum Participants
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={50}
                      value={maxParticipants}
                      onChange={(e) =>
                        setMaxParticipants(
                          Math.min(50, Math.max(2, Number(e.target.value) || 2))
                        )
                      }
                      className="w-full px-3.5 py-2 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-zinc-300 mb-1.5">
                    Meeting Passcode (Optional)
                  </label>
                  <div className="relative">
                    <KeyRound
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <input
                      type="text"
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      placeholder="Leave blank for open link"
                      className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                    />
                  </div>
                </div>
              </div>

              {/* Security Checkboxes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-gray-50 dark:bg-zinc-800/70 border border-gray-200 dark:border-zinc-700/70 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={requiresAuth}
                    onChange={(e) => setRequiresAuth(e.target.checked)}
                    className="accent-red-600 w-4 h-4"
                  />
                  <div>
                    <span className="font-semibold block">
                      Require Account Sign-In
                    </span>
                    <span className="text-[11px] text-gray-500 dark:text-zinc-400">
                      Block anonymous guests
                    </span>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-gray-50 dark:bg-zinc-800/70 border border-gray-200 dark:border-zinc-700/70 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={e2eeEnabled}
                    onChange={(e) => setE2eeEnabled(e.target.checked)}
                    className="accent-emerald-500 w-4 h-4"
                  />
                  <div>
                    <span className="font-semibold flex items-center gap-1">
                      <ShieldCheck size={13} className="text-emerald-500" />
                      End-to-End Encryption
                    </span>
                    <span className="text-[11px] text-gray-500 dark:text-zinc-400">
                      AES-GCM 256-bit Insertable Streams + DTLS-SRTP
                    </span>
                  </div>
                </label>
              </div>

              <Button
                type="submit"
                disabled={creating}
                className="w-full py-5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl cursor-pointer"
              >
                {creating ? "Creating Meeting Room..." : "Create Meeting & Get Link"}
              </Button>
            </form>

            {/* Created Room Share Banner */}
            {createdRoom && (
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-3 animate-in fade-in">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                    Meeting Ready
                  </span>
                  <span className="text-xs font-mono bg-black/20 px-2.5 py-0.5 rounded">
                    ID: {createdRoom.roomId}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    readOnly
                    value={`${typeof window !== "undefined" ? window.location.origin : ""}/call/${createdRoom.roomId}`}
                    className="flex-1 text-xs px-3 py-2 rounded-lg bg-white dark:bg-zinc-950 border dark:border-zinc-800 font-mono"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => copyMeetingLink(createdRoom.roomId)}
                    className="text-xs"
                  >
                    {copied ? (
                      <Check size={14} className="mr-1.5 text-emerald-500" />
                    ) : (
                      <Copy size={14} className="mr-1.5" />
                    )}
                    Copy Link
                  </Button>
                  <Button
                    type="button"
                    onClick={() => router.push(`/call/${createdRoom.roomId}`)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                  >
                    Join Now <ArrowRight size={14} className="ml-1.5" />
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Join Meeting Card (2 cols) */}
          <div className="lg:col-span-2 bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-6 shadow-sm flex flex-col justify-start space-y-6 h-fit">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400">
                  <UserPlus size={22} />
                </div>
                <div>
                  <h2 className="text-lg font-bold">Join a Meeting</h2>
                  <p className="text-xs text-gray-500 dark:text-zinc-400">
                    Paste a room link or Room ID code
                  </p>
                </div>
              </div>

              <form onSubmit={handleJoinMeeting} className="space-y-3">
                <input
                  type="text"
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value)}
                  placeholder="e.g. a1b-c2d3-e4f or full meeting URL"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                />
                <Button
                  type="submit"
                  className="w-full py-5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl cursor-pointer"
                >
                  Enter Waiting Room <ArrowRight size={16} className="ml-2" />
                </Button>
              </form>
            </div>
          </div>
        </div>

        {/* Host-Only Meeting Recordings Vault */}
        {mounted && user && (
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Film className="text-purple-500" size={20} />
                <div>
                  <h3 className="text-base font-bold">
                    Host Meeting Recordings Vault
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-zinc-400">
                    Recordings saved to the server are strictly restricted to you (the host) after the meeting ends.
                  </p>
                </div>
              </div>
            </div>

            {recordings.length === 0 ? (
              <p className="text-xs text-gray-400 italic py-2">
                No server recordings yet. As a host, click Record inside any meeting and choose "Save to Host Vault".
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {recordings.map((rec) => {
                  const downloadUrl = `${backendUrl}/call/recording/download/${rec._id}?userId=${user._id}`;
                  return (
                    <div
                      key={rec._id}
                      className="p-4 rounded-xl border dark:border-zinc-800 bg-gray-50 dark:bg-zinc-800/50 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-sm truncate">
                          {rec.meetingTitle}
                        </p>
                        <p className="text-[11px] text-gray-500 dark:text-zinc-400 mt-0.5">
                          Room: {rec.roomId} • {formatDuration(rec.durationSeconds)} •{" "}
                          {formatBytes(rec.fileSize)}
                        </p>
                        <span
                          className={`inline-block mt-1.5 text-[10px] font-bold px-2 py-0.5 rounded ${rec.availableToDownload
                            ? "bg-emerald-500/20 text-emerald-500"
                            : "bg-amber-500/20 text-amber-400"
                            }`}
                        >
                          {rec.availableToDownload
                            ? "Ready (Meeting Ended)"
                            : "Locked until meeting ends"}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {rec.availableToDownload && (
                          <>
                            <button
                              onClick={() =>
                                setPreviewRecording({ ...rec, url: downloadUrl })
                              }
                              title="Play Recording"
                              className="p-2 rounded-lg bg-purple-600/20 hover:bg-purple-600/30 text-purple-400 cursor-pointer"
                            >
                              <Play size={15} />
                            </button>
                            <a
                              href={downloadUrl}
                              download={rec.fileName}
                              title="Download Recording"
                              className="p-2 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-blue-400"
                            >
                              <Download size={15} />
                            </a>
                          </>
                        )}
                        <button
                          onClick={() => handleDeleteRecording(rec._id)}
                          title="Delete Recording"
                          className="p-2 rounded-lg bg-red-600/15 hover:bg-red-600/30 text-red-400 cursor-pointer"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Recent Meetings List */}
        {mounted && user && recentMeetings.length > 0 && (
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-6 shadow-sm space-y-4">
            <h3 className="text-base font-bold flex items-center gap-2">
              <Clock size={18} className="text-blue-500" /> Recent Meetings
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b dark:border-zinc-800 text-gray-500">
                  <tr>
                    <th className="py-2.5 pr-4">Title</th>
                    <th className="py-2.5 pr-4">Room ID</th>
                    <th className="py-2.5 pr-4">Type</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y dark:divide-zinc-800">
                  {recentMeetings.map((m) => (
                    <tr key={m._id}>
                      <td className="py-3 pr-4 font-semibold">{m.title}</td>
                      <td className="py-3 pr-4 font-mono">{m.roomId}</td>
                      <td className="py-3 pr-4 capitalize">{m.callType}</td>
                      <td className="py-3 pr-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${m.status === "active"
                            ? "bg-emerald-500/20 text-emerald-500"
                            : "bg-zinc-500/20 text-zinc-400"
                            }`}
                        >
                          {m.status} ({m.activeParticipants} live)
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        {m.status === "active" ? (
                          <Link
                            href={`/call/${m.roomId}`}
                            className="text-blue-500 hover:underline font-semibold"
                          >
                            Rejoin
                          </Link>
                        ) : (
                          <span className="text-gray-400">Ended</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Host Recording Player Modal */}
      {previewRecording && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 rounded-2xl max-w-4xl w-full p-4 border border-zinc-800 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-white text-sm">
                {previewRecording.meetingTitle} — Host Recording Playback
              </h4>
              <button
                onClick={() => setPreviewRecording(null)}
                className="p-1.5 rounded-full hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <video
              src={previewRecording.url}
              controls
              autoPlay
              className="w-full max-h-[70vh] rounded-xl bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
}

