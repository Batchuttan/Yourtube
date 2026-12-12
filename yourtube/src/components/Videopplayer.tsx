"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import {
  Play,
  Pause,
  Volume2,
  Volume1,
  VolumeX,
  Maximize,
  Minimize,
  Settings,
  PictureInPicture,
  RotateCcw,
  RotateCw,
  RectangleHorizontal,
  Subtitles,
  Loader2,
  X,
  Check,
  SkipForward,
  Keyboard,
  Crown,
  Lock,
  ChevronRight,
  ChevronLeft,
  AudioWaveform,
  Tv,
  Moon,
  Gauge,
  SlidersHorizontal,
} from "lucide-react";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";
import { cleanVideoTitle } from "@/lib/formatDate";
import SubscriptionModal from "./SubscriptionModal";

// Custom YouTube-style circular Rewind 10s icon with "10" cleanly centered inside the ring
const Replay10Icon = ({ size = 24 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
    <text
      x="12"
      y="14.9"
      textAnchor="middle"
      fill="currentColor"
      stroke="none"
      fontSize="7.4"
      fontWeight="800"
      fontFamily="system-ui, -apple-system, sans-serif"
    >
      10
    </text>
  </svg>
);

// Custom YouTube-style circular Forward 10s icon with "10" cleanly centered inside the ring
const Forward10Icon = ({ size = 24 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
    <text
      x="12"
      y="14.9"
      textAnchor="middle"
      fill="currentColor"
      stroke="none"
      fontSize="7.4"
      fontWeight="800"
      fontFamily="system-ui, -apple-system, sans-serif"
    >
      10
    </text>
  </svg>
);

export interface VideoPlayerProps {
  video: {
    _id: string;
    videotitle: string;
    filepath: string;
    filetype?: string;
    subtitlepath?: string;
    videochanel?: string;
    uploader?: string;
  };
  nextVideo?: {
    _id: string;
    videotitle: string;
    videochanel?: string;
    filepath?: string;
  } | null;
  onVideoStart?: () => void;
  onNextVideo?: () => void;
  completionThreshold?: number;
  isTheaterMode?: boolean;
  onToggleTheaterMode?: () => void;
}

type SettingsView = "main" | "speed" | "quality" | "sleep";

export default function VideoPlayer({
  video,
  nextVideo,
  onVideoStart,
  onNextVideo,
  completionThreshold = 0.9,
  isTheaterMode: externalTheaterMode,
  onToggleTheaterMode,
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const ambientCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const osdTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const instanceIdRef = useRef<string>(
    typeof window !== "undefined"
      ? Math.random().toString(36).substring(2, 9)
      : "player"
  );

  // Web Audio processing refs (Stable Volume + Voice Boost)
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const compressorRef = useRef<DynamicsCompressorNode | null>(null);
  const voiceFilterRef = useRef<BiquadFilterNode | null>(null);
  const boostGainRef = useRef<GainNode | null>(null);

  // Playback & Audio State
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [volume, setVolume] = useState(1);
  const [prevVolume, setPrevVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);

  // Time & Progress State
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedProgress, setBufferedProgress] = useState(0);

  // Player Modes & YouTube-Style Settings State
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [internalTheaterMode, setInternalTheaterMode] = useState(false);
  const isTheater = externalTheaterMode !== undefined ? externalTheaterMode : internalTheaterMode;
  const [showControls, setShowControls] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsView, setSettingsView] = useState<SettingsView>("main");
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [videoQuality, setVideoQuality] = useState("Auto");
  const [renderedResolution, setRenderedResolution] = useState<{ width: number; height: number } | null>(null);
  const pendingPositionRef = useRef<number | null>(null);
  const pendingAutoPlayPositionRef = useRef<number | null>(null);
  const hasAutoPlayedRef = useRef<boolean>(false);
  const wasPlayingRef = useRef<boolean>(false);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(false);
  const [hasSubtitles, setHasSubtitles] = useState(false);

  // Authentic YouTube Settings Features + Backend Persistence
  const [stableVolume, setStableVolume] = useState(false);
  const [voiceBoost, setVoiceBoost] = useState(false);
  const [ambientMode, setAmbientMode] = useState(false);
  const [ambientGlow, setAmbientGlow] = useState<string>(
    "radial-gradient(circle at 30% 40%, rgba(220,38,38,0.28), rgba(37,99,235,0.22), transparent 72%)"
  );
  const [autoplayEnabled, setAutoplayEnabled] = useState(true);
  const [sleepTimerOption, setSleepTimerOption] = useState<number | "end_of_video" | null>(null);
  const [sleepSecondsLeft, setSleepSecondsLeft] = useState<number | null>(null);

  // Hover Timeline Preview
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPosition, setHoverPosition] = useState<number>(0);
  const [thumbnailTime, setThumbnailTime] = useState<number | null>(null);

  // User Subscription & Access Control
  const { user, login } = useUser();
  const [showSubModal, setShowSubModal] = useState(false);
  const [adDismissed, setAdDismissed] = useState(false);
  const activePlan =
    user?.subscription?.plan && user?.subscription?.status === "active"
      ? user.subscription.plan
      : "Free";
  const isPaidUser = activePlan !== "Free";
  const isSilverOrGold = activePlan === "Silver" || activePlan === "Gold";
  const isPremiumVideo = Boolean((video as any)?.isPremium);
  const isWatchRestricted = isPremiumVideo && !isPaidUser && currentTime >= 30;

  // Autoplay Countdown, End-Screen & Resume notification
  const [nextCountdown, setNextCountdown] = useState<number | null>(null);
  const [hasEndedOverlay, setHasEndedOverlay] = useState(false);
  const [nextVideoDuration, setNextVideoDuration] = useState<number>(0);
  const [nextThumbError, setNextThumbError] = useState(false);
  const [resumedFromTime, setResumedFromTime] = useState<number | null>(null);
  const [osdMessage, setOsdMessage] = useState<string | null>(null);
  const [doubleClickRipple, setDoubleClickRipple] = useState<"left" | "right" | null>(null);

  const speedOptions = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

  const backendUrl =
    process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";
  const videoUrl = `${backendUrl}/video/stream/${video._id}${videoQuality !== "Auto" ? `?quality=${videoQuality}` : ""
    }`;
  const subtitleUrl = `${backendUrl}/video/subtitles/${video._id}`;

  // Reset end-screen state when switching videos
  useEffect(() => {
    setHasEndedOverlay(false);
    setNextCountdown(null);
    setIsPlaying(false);
    setCurrentTime(0);
  }, [video._id]);

  // Fetch real next video metadata (duration) for the Up Next end-screen card
  useEffect(() => {
    let active = true;
    setNextThumbError(false);
    setNextVideoDuration(0);
    if (!nextVideo?._id) return;

    if (nextVideo._id === video._id && duration > 0) {
      setNextVideoDuration(duration);
      return;
    }

    fetch(`${backendUrl}/video/metadata/${nextVideo._id}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && typeof data.duration === "number") {
          setNextVideoDuration(data.duration);
        }
      })
      .catch(() => { });

    return () => {
      active = false;
    };
  }, [nextVideo?._id, video._id, duration, backendUrl]);

  // Helper: Trigger on-screen display pill
  const showOsd = useCallback((msg: string) => {
    setOsdMessage(msg);
    if (osdTimeoutRef.current) clearTimeout(osdTimeoutRef.current);
    osdTimeoutRef.current = setTimeout(() => {
      setOsdMessage(null);
    }, 1400);
  }, []);

  // Resolve consistent preference owner key (logged-in userId OR persistent browser deviceId)
  const getPreferenceOwnerId = useCallback(() => {
    if (user?._id) return user._id;
    if (typeof window === "undefined") return "guest-default";
    let devId = localStorage.getItem("deviceId");
    if (!devId) {
      devId = `dev_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem("deviceId", devId);
    }
    return devId;
  }, [user?._id]);

  // Helper to apply merged preferences safely
  const applyHydratedPrefs = useCallback(
    (merged: Record<string, any>) => {
      if (typeof merged.stableVolume === "boolean") setStableVolume(merged.stableVolume);
      if (typeof merged.voiceBoost === "boolean") setVoiceBoost(merged.voiceBoost);
      if (typeof merged.ambientMode === "boolean") setAmbientMode(merged.ambientMode);
      if (typeof merged.autoplay === "boolean") setAutoplayEnabled(merged.autoplay);
      if (typeof merged.playbackSpeed === "number") {
        setPlaybackSpeed(merged.playbackSpeed);
        if (videoRef.current) videoRef.current.playbackRate = merged.playbackSpeed;
      }
      if (typeof merged.preferredQuality === "string") {
        if (merged.preferredQuality === "1080p" && !isPaidUser) {
          setVideoQuality("Auto");
        } else {
          setVideoQuality(merged.preferredQuality);
        }
      }
      if (merged.sleepTimerOption !== undefined) {
        if (merged.sleepTimerOption === "end_of_video") {
          setSleepTimerOption("end_of_video");
          setSleepSecondsLeft(null);
        } else if (typeof merged.sleepTimerOption === "number" && merged.sleepTimerEndsAt) {
          const remaining = Math.floor(
            (new Date(merged.sleepTimerEndsAt).getTime() - Date.now()) / 1000
          );
          if (remaining > 0) {
            setSleepTimerOption(merged.sleepTimerOption);
            setSleepSecondsLeft(remaining);
          } else {
            setSleepTimerOption(null);
            setSleepSecondsLeft(null);
          }
        } else {
          setSleepTimerOption(null);
          setSleepSecondsLeft(null);
        }
      }
    },
    [isPaidUser]
  );

  // Load persisted player preferences from localStorage + live MongoDB backend
  useEffect(() => {
    let active = true;
    try {
      const localRaw = localStorage.getItem("yourtube_player_prefs");
      const localPrefs = localRaw ? JSON.parse(localRaw) : {};
      const userPrefs = user?.playerPreferences || {};
      applyHydratedPrefs({ ...localPrefs, ...userPrefs });
    } catch { }

    const ownerId = getPreferenceOwnerId();
    fetch(`${backendUrl}/user/player-preferences/${encodeURIComponent(ownerId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.playerPreferences) {
          applyHydratedPrefs(data.playerPreferences);
          try {
            localStorage.setItem(
              "yourtube_player_prefs",
              JSON.stringify(data.playerPreferences)
            );
          } catch { }
        }
      })
      .catch(() => { });

    return () => {
      active = false;
    };
  }, [user?._id, backendUrl, getPreferenceOwnerId, applyHydratedPrefs]);

  // Persist player preferences to localStorage + MongoDB backend (both logged-in & guest devices)
  const persistPlayerPref = useCallback(
    (patch: Record<string, any>) => {
      try {
        const raw = localStorage.getItem("yourtube_player_prefs");
        const prev = raw ? JSON.parse(raw) : {};
        localStorage.setItem("yourtube_player_prefs", JSON.stringify({ ...prev, ...patch }));
      } catch { }

      const ownerId = getPreferenceOwnerId();
      fetch(`${backendUrl}/user/player-preferences/${encodeURIComponent(ownerId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.user) {
            localStorage.setItem("user", JSON.stringify(data.user));
          }
        })
        .catch(() => { });
    },
    [backendUrl, getPreferenceOwnerId]
  );

  // Initialize / update Web Audio Graph when Stable Volume or Voice Boost is toggled
  const ensureAudioGraph = useCallback(() => {
    const vid = videoRef.current;
    if (!vid || typeof window === "undefined") return null;

    if (!audioCtxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(vid);
      const voiceFilter = ctx.createBiquadFilter();
      voiceFilter.type = "peaking";
      voiceFilter.frequency.value = 2100;
      voiceFilter.Q.value = 0.9;
      voiceFilter.gain.value = 0;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = 0;
      compressor.knee.value = 20;
      compressor.ratio.value = 1;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.25;

      const boostGain = ctx.createGain();
      boostGain.gain.value = 1.0;

      source.connect(voiceFilter);
      voiceFilter.connect(compressor);
      compressor.connect(boostGain);
      boostGain.connect(ctx.destination);

      audioCtxRef.current = ctx;
      sourceNodeRef.current = source;
      voiceFilterRef.current = voiceFilter;
      compressorRef.current = compressor;
      boostGainRef.current = boostGain;
    }

    if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume().catch(() => { });
    }
    return audioCtxRef.current;
  }, []);

  useEffect(() => {
    if (!stableVolume && !voiceBoost && !audioCtxRef.current) return;
    const ctx = ensureAudioGraph();
    if (!ctx) return;

    if (voiceFilterRef.current) {
      voiceFilterRef.current.gain.setTargetAtTime(voiceBoost ? 7.5 : 0, ctx.currentTime, 0.08);
    }
    if (boostGainRef.current) {
      boostGainRef.current.gain.setTargetAtTime(voiceBoost ? 1.18 : 1.0, ctx.currentTime, 0.08);
    }
    if (compressorRef.current) {
      compressorRef.current.threshold.setTargetAtTime(stableVolume ? -24 : 0, ctx.currentTime, 0.08);
      compressorRef.current.ratio.setTargetAtTime(stableVolume ? 8 : 1, ctx.currentTime, 0.08);
    }
  }, [stableVolume, voiceBoost, ensureAudioGraph]);

  // Ambient Mode Real-Time Canvas Color Sampling
  useEffect(() => {
    if (!ambientMode) return;
    if (!ambientCanvasRef.current && typeof document !== "undefined") {
      const c = document.createElement("canvas");
      c.width = 16;
      c.height = 9;
      ambientCanvasRef.current = c;
    }

    const sampleFrame = () => {
      const vid = videoRef.current;
      const canvas = ambientCanvasRef.current;
      if (!vid || !canvas || vid.readyState < 2) return;
      try {
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(vid, 0, 0, 16, 9);
        const tl = ctx.getImageData(2, 2, 1, 1).data;
        const mid = ctx.getImageData(8, 4, 1, 1).data;
        const br = ctx.getImageData(13, 6, 1, 1).data;
        const boostCh = (v: number) => Math.min(255, Math.max(48, Math.round(v * 1.25)));
        setAmbientGlow(
          `radial-gradient(ellipse at 25% 30%, rgba(${boostCh(tl[0])},${boostCh(tl[1])},${boostCh(tl[2])},0.62), transparent 65%), radial-gradient(ellipse at 50% 50%, rgba(${boostCh(mid[0])},${boostCh(mid[1])},${boostCh(mid[2])},0.48), transparent 70%), radial-gradient(ellipse at 78% 70%, rgba(${boostCh(br[0])},${boostCh(br[1])},${boostCh(br[2])},0.58), transparent 65%)`
        );
      } catch {
        // Fallback glow remains smoothly active
      }
    };

    sampleFrame();
    const interval = setInterval(sampleFrame, 350);
    return () => clearInterval(interval);
  }, [ambientMode, isPlaying]);

  // Sleep Timer Countdown
  useEffect(() => {
    if (typeof sleepSecondsLeft !== "number" || sleepSecondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSleepSecondsLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          if (videoRef.current && !videoRef.current.paused) {
            videoRef.current.pause();
            setIsPlaying(false);
          }
          setSleepTimerOption(null);
          persistPlayerPref({ sleepTimerOption: null, sleepTimerEndsAt: null });
          showOsd("Sleep timer ended — Video paused");
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [sleepSecondsLeft, showOsd, persistPlayerPref]);

  const formatSleepRemaining = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  // Format time (MM:SS or HH:MM:SS)
  const formatTime = (time: number) => {
    if (isNaN(time) || time < 0) return "0:00";
    const totalSeconds = Math.floor(time);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    if (hours > 0) {
      return `${hours}:${minutes < 10 ? "0" : ""}${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
    }
    return `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
  };

  // 1. Check Subtitles Availability
  useEffect(() => {
    let active = true;
    const checkSubtitles = async () => {
      try {
        const res = await fetch(subtitleUrl, { method: "HEAD" });
        if (active) setHasSubtitles(res.ok);
      } catch {
        if (active) setHasSubtitles(!!video.subtitlepath);
      }
    };
    checkSubtitles();
    return () => {
      active = false;
    };
  }, [subtitleUrl, video.subtitlepath]);

  // 2. Save Watch Progress Periodically & Mark Completed
  const saveProgress = useCallback(
    (timeToSave: number, isForceCompleted = false) => {
      if (duration <= 0 || isNaN(timeToSave)) return;
      const completed =
        isForceCompleted || timeToSave / duration >= completionThreshold;
      const percent = duration > 0 ? (timeToSave / duration) * 100 : 0;
      const finalPercent = completed ? 100 : Math.min(100, Math.max(0, percent));

      try {
        const progressObj = {
          progress: timeToSave,
          duration,
          percent: finalPercent,
          completed,
          updatedAt: Date.now(),
        };
        localStorage.setItem(
          `video-progress-${video._id}`,
          JSON.stringify(progressObj)
        );
      } catch { }

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("yourtube:progress-updated", {
            detail: {
              videoId: video._id,
              progress: timeToSave,
              duration,
              percent: finalPercent,
              completed,
            },
          })
        );
      }

      try {
        const userStr = localStorage.getItem("user");
        if (userStr) {
          const userObj = JSON.parse(userStr);
          const userId = userObj?._id;
          if (userId) {
            const payload = JSON.stringify({
              userId,
              progress: timeToSave,
              duration,
              percent: finalPercent,
              completed,
            });
            fetch(`${backendUrl}/history/progress/${video._id}`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: payload,
            }).catch(() => { });
          }
        }
      } catch { }
    },
    [duration, completionThreshold, video._id, backendUrl]
  );

  // Periodic Save Interval (every 4s) + Cleanup on Navigation/Unmount
  useEffect(() => {
    const interval = setInterval(() => {
      if (isPlaying && videoRef.current) {
        saveProgress(videoRef.current.currentTime);
      }
    }, 4000);

    const handleBeforeUnload = () => {
      if (videoRef.current && duration > 0) {
        const exitTime = videoRef.current.currentTime;
        const isCompleted = exitTime / duration >= completionThreshold;
        try {
          const userStr = localStorage.getItem("user");
          if (userStr) {
            const userObj = JSON.parse(userStr);
            const userId = userObj?._id;
            if (userId) {
              const payload = JSON.stringify({
                userId,
                progress: exitTime,
                duration,
                percent: isCompleted ? 100 : (exitTime / duration) * 100,
                completed: isCompleted,
              });
              const blob = new Blob([payload], { type: "text/plain" });
              if (navigator.sendBeacon) {
                navigator.sendBeacon(
                  `${backendUrl}/history/progress/${video._id}`,
                  blob
                );
              } else {
                fetch(`${backendUrl}/history/progress/${video._id}`, {
                  method: "POST",
                  body: payload,
                  headers: { "Content-Type": "text/plain" },
                  keepalive: true,
                }).catch(() => { });
              }
            }
          }
        } catch { }
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      clearInterval(interval);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      if (videoRef.current && duration > 0) {
        saveProgress(videoRef.current.currentTime);
      }
    };
  }, [isPlaying, duration, saveProgress, completionThreshold, video._id, backendUrl]);

  // 4. Prevent Multiple Videos From Playing Simultaneously
  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel("yourtube_playback_channel");
      channel.onmessage = (event) => {
        if (
          event.data?.type === "PLAYING" &&
          event.data?.instanceId !== instanceIdRef.current
        ) {
          if (videoRef.current && !videoRef.current.paused) {
            videoRef.current.pause();
            setIsPlaying(false);
          }
        }
      };
    } catch { }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === "yourtube_active_player" && e.newValue) {
        try {
          const data = JSON.parse(e.newValue);
          if (data.instanceId !== instanceIdRef.current) {
            if (videoRef.current && !videoRef.current.paused) {
              videoRef.current.pause();
              setIsPlaying(false);
            }
          }
        } catch { }
      }
    };
    window.addEventListener("storage", handleStorage);

    return () => {
      channel?.close();
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const broadcastPlayback = useCallback(() => {
    document.querySelectorAll("video").forEach((v) => {
      if (v !== videoRef.current) {
        v.pause();
      }
    });

    try {
      const channel = new BroadcastChannel("yourtube_playback_channel");
      channel.postMessage({
        type: "PLAYING",
        videoId: video._id,
        instanceId: instanceIdRef.current,
      });
      channel.close();
    } catch { }

    try {
      localStorage.setItem(
        "yourtube_active_player",
        JSON.stringify({
          instanceId: instanceIdRef.current,
          videoId: video._id,
          timestamp: Date.now(),
        })
      );
    } catch { }
  }, [video._id]);

  // 5. Controls Auto-Hide Inactivity Timer
  const resetControlsTimeout = useCallback(() => {
    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    if (isPlaying && !showSettings && !showShortcuts && nextCountdown === null) {
      controlsTimeoutRef.current = setTimeout(() => {
        setShowControls(false);
      }, 2500);
    }
  }, [isPlaying, showSettings, showShortcuts, nextCountdown]);

  useEffect(() => {
    const container = containerRef.current;
    const handleLeave = () => {
      if (isPlaying && !showSettings && !showShortcuts && nextCountdown === null) {
        setShowControls(false);
      }
    };
    if (container) {
      container.addEventListener("mousemove", resetControlsTimeout);
      container.addEventListener("mouseleave", handleLeave);
    }

    resetControlsTimeout();

    return () => {
      if (container) {
        container.removeEventListener("mousemove", resetControlsTimeout);
        container.removeEventListener("mouseleave", handleLeave);
      }
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    };
  }, [isPlaying, showSettings, showShortcuts, nextCountdown, resetControlsTimeout]);

  // Fullscreen sync
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  // Core unified playback launcher: handles seeking to target position, audio graph, and unmuted/muted autoplay
  const startPlayback = useCallback(
    (targetTime?: number) => {
      const v = videoRef.current;
      if (!v) return;

      setHasEndedOverlay(false);
      setNextCountdown(null);

      if (typeof targetTime === "number" && !isNaN(targetTime) && targetTime >= 0) {
        v.currentTime = targetTime;
        setCurrentTime(targetTime);
      }

      if (stableVolume || voiceBoost || audioCtxRef.current) {
        ensureAudioGraph();
      }
      broadcastPlayback();

      const playPromise = v.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            setIsPlaying(true);
            hasAutoPlayedRef.current = true;
            if (onVideoStart) onVideoStart();
          })
          .catch((err) => {
            console.warn("Unmuted autoplay restricted by browser policy. Retrying muted autoplay:", err);
            // Muted autoplay fallback is guaranteed to succeed across all browsers
            v.muted = true;
            setIsMuted(true);
            v.play()
              .then(() => {
                setIsPlaying(true);
                hasAutoPlayedRef.current = true;
                if (onVideoStart) onVideoStart();
              })
              .catch((e2) => {
                console.warn("Muted autoplay also blocked:", e2);
              });
          });
      }
    },
    [stableVolume, voiceBoost, ensureAudioGraph, broadcastPlayback, onVideoStart]
  );

  // Replay currently watched video from 0:00 cleanly
  const replayCurrentVideo = useCallback(() => {
    startPlayback(0);
    showOsd("Replaying video");
  }, [startPlayback, showOsd]);

  // Automatic Start / Resume on Video Open (From Checkpoint if Half-Played, From 0:00 if New or Completed)
  useEffect(() => {
    let active = true;
    hasAutoPlayedRef.current = false;

    const fetchProgressAndAutoPlay = async () => {
      let savedTime = 0;
      let isCompleted = false;

      try {
        const userStr = localStorage.getItem("user");
        if (userStr) {
          const userObj = JSON.parse(userStr);
          const userId = userObj?._id || userObj?.id;
          if (userId) {
            const res = await fetch(
              `${backendUrl}/history/progress/${userId}/${video._id}`
            );
            if (res.ok) {
              const data = await res.json();
              if (data?.completed || data?.status === "completed_before") {
                isCompleted = true;
                savedTime = 0; // Completed video restarts from beginning
              } else if (data && typeof data.progress === "number" && data.progress > 2) {
                savedTime = data.progress;
              }
            }
          }
        }
      } catch (e) {
        console.warn("Backend progress check failed:", e);
      }

      if (!isCompleted) {
        const localSaved = localStorage.getItem(`video-progress-${video._id}`);
        if (localSaved) {
          const localTime = parseFloat(localSaved);
          if (localTime > savedTime && localTime > 2) savedTime = localTime;
        }
      } else {
        localStorage.removeItem(`video-progress-${video._id}`);
      }

      if (!active) return;

      const targetPos = savedTime > 2 ? savedTime : 0;

      if (savedTime > 2) {
        setResumedFromTime(savedTime);
        setTimeout(() => setResumedFromTime(null), 4000);
      }

      // If video element is already ready to play, start immediately!
      if (videoRef.current && videoRef.current.readyState >= 2) {
        startPlayback(targetPos);
      } else {
        // Queue position and trigger autoplay as soon as metadata / canplay fires
        pendingAutoPlayPositionRef.current = targetPos;
      }
    };

    fetchProgressAndAutoPlay();
    return () => {
      active = false;
    };
  }, [video._id, backendUrl, startPlayback]);

  // Play next video cleanly (or replay seamlessly when playlist has 1 video)
  const handlePlayNextNow = useCallback(() => {
    setHasEndedOverlay(false);
    setNextCountdown(null);
    if (nextVideo && nextVideo._id === video._id) {
      replayCurrentVideo();
    } else if (onNextVideo) {
      onNextVideo();
    }
  }, [nextVideo, video._id, replayCurrentVideo, onNextVideo]);

  // Next Video Autoplay Countdown
  useEffect(() => {
    if (nextCountdown !== null && nextCountdown > 0) {
      const timer = setTimeout(() => {
        setNextCountdown(nextCountdown - 1);
      }, 1000);
      return () => clearTimeout(timer);
    } else if (nextCountdown === 0) {
      handlePlayNextNow();
    }
  }, [nextCountdown, handlePlayNextNow]);

  // Controls Handlers
  const togglePlay = useCallback(() => {
    if (!videoRef.current) return;
    if (hasEndedOverlay || videoRef.current.ended) {
      replayCurrentVideo();
      return;
    }
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
      saveProgress(videoRef.current.currentTime);
      showOsd("Paused");
    } else {
      startPlayback();
      showOsd("Playing");
    }
  }, [
    hasEndedOverlay,
    replayCurrentVideo,
    isPlaying,
    startPlayback,
    saveProgress,
    showOsd,
  ]);

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (val > 0) setPrevVolume(val);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
      setIsMuted(val === 0);
    }
  };

  const toggleMute = useCallback(() => {
    if (!videoRef.current) return;
    if (isMuted || volume === 0) {
      const restored = prevVolume > 0 ? prevVolume : 1;
      videoRef.current.muted = false;
      videoRef.current.volume = restored;
      setVolume(restored);
      setIsMuted(false);
      showOsd(`Volume: ${Math.round(restored * 100)}%`);
    } else {
      setPrevVolume(volume);
      videoRef.current.muted = true;
      videoRef.current.volume = 0;
      setVolume(0);
      setIsMuted(true);
      showOsd("Muted");
    }
  }, [isMuted, volume, prevVolume, showOsd]);

  const adjustVolume = useCallback(
    (delta: number) => {
      if (!videoRef.current) return;
      const current = isMuted ? 0 : volume;
      const newVol = Math.max(0, Math.min(1, current + delta));
      setVolume(newVol);
      if (newVol > 0) {
        setPrevVolume(newVol);
        setIsMuted(false);
        videoRef.current.muted = false;
      } else {
        setIsMuted(true);
        videoRef.current.muted = true;
      }
      videoRef.current.volume = newVol;
      showOsd(`Volume: ${Math.round(newVol * 100)}%`);
    },
    [isMuted, volume, showOsd]
  );

  const skipTime = useCallback(
    (amount: number) => {
      if (!videoRef.current) return;
      const newTime = Math.max(
        0,
        Math.min(videoRef.current.currentTime + amount, duration)
      );
      setHasEndedOverlay(false);
      setNextCountdown(null);
      videoRef.current.currentTime = newTime;
      setCurrentTime(newTime);
      showOsd(`${amount > 0 ? "+" : ""}${amount}s`);
    },
    [duration, showOsd]
  );

  const changePlaybackSpeed = useCallback(
    (speed: number) => {
      if (videoRef.current) {
        videoRef.current.playbackRate = speed;
      }
      setPlaybackSpeed(speed);
      persistPlayerPref({ playbackSpeed: speed });
      setSettingsView("main");
      setShowSettings(false);
      showOsd(`Speed: ${speed === 1 ? "Normal" : `${speed}x`}`);
    },
    [persistPlayerPref, showOsd]
  );

  const cyclePlaybackSpeed = useCallback(
    (forward = true) => {
      const idx = speedOptions.indexOf(playbackSpeed);
      let nextIdx = forward ? idx + 1 : idx - 1;
      if (nextIdx >= speedOptions.length) nextIdx = 0;
      if (nextIdx < 0) nextIdx = speedOptions.length - 1;
      changePlaybackSpeed(speedOptions[nextIdx]);
    },
    [playbackSpeed, speedOptions, changePlaybackSpeed]
  );

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch(() => { });
    } else {
      document.exitFullscreen().catch(() => { });
    }
  }, []);

  const toggleTheaterMode = useCallback(() => {
    if (onToggleTheaterMode) {
      onToggleTheaterMode();
    } else {
      setInternalTheaterMode(!internalTheaterMode);
    }
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => { });
    }
    showOsd(isTheater ? "Default View" : "Theater Mode");
  }, [onToggleTheaterMode, internalTheaterMode, isTheater, showOsd]);

  const togglePiP = useCallback(async () => {
    if (!videoRef.current) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        showOsd("Exit Picture-in-Picture");
      } else {
        await videoRef.current.requestPictureInPicture();
        showOsd("Picture-in-Picture");
      }
    } catch (e) {
      console.warn("PiP toggle error:", e);
    }
  }, [showOsd]);

  const toggleSubtitles = useCallback(() => {
    if (!videoRef.current) return;
    const tracks = videoRef.current.textTracks;
    const nextState = !subtitlesEnabled;
    setSubtitlesEnabled(nextState);

    for (let i = 0; i < tracks.length; i++) {
      tracks[i].mode = nextState ? "showing" : "hidden";
    }
    showOsd(
      nextState
        ? hasSubtitles
          ? "Subtitles: On"
          : "Subtitles: On (Default)"
        : "Subtitles: Off"
    );
  }, [subtitlesEnabled, hasSubtitles, showOsd]);

  const changeVideoQuality = (quality: string) => {
    if (quality === "1080p" && !isSilverOrGold) {
      showOsd("1080p Full HD requires Silver or Gold membership");
      setShowSettings(false);
      setSettingsView("main");
      setShowSubModal(true);
      return;
    }
    if (quality === "720p" && !isPaidUser) {
      showOsd("720p HD requires Bronze, Silver, or Gold membership");
      setShowSettings(false);
      setSettingsView("main");
      setShowSubModal(true);
      return;
    }

    if (videoRef.current) {
      pendingPositionRef.current = videoRef.current.currentTime;
      wasPlayingRef.current = !videoRef.current.paused;
      setIsBuffering(true);
    }
    setVideoQuality(quality);
    persistPlayerPref({ preferredQuality: quality });
    setSettingsView("main");
    setShowSettings(false);

    const clarityLabels: Record<string, string> = {
      "1080p": "1080p Full HD (1920×1080)",
      "720p": "720p HD (1280×720)",
      "480p": "480p SD (854×480)",
      "360p": "360p Low (640×360)",
      Auto: "Auto Clarity (Optimized)",
    };
    showOsd(`Clarity: ${clarityLabels[quality] || quality}`);
  };

  const toggleStableVolume = () => {
    const next = !stableVolume;
    ensureAudioGraph();
    setStableVolume(next);
    persistPlayerPref({ stableVolume: next });
    showOsd(`Stable volume: ${next ? "On" : "Off"}`);
  };

  const toggleVoiceBoost = () => {
    const next = !voiceBoost;
    ensureAudioGraph();
    setVoiceBoost(next);
    persistPlayerPref({ voiceBoost: next });
    showOsd(`Voice boost: ${next ? "On" : "Off"}`);
  };

  const toggleAmbientMode = () => {
    const next = !ambientMode;
    setAmbientMode(next);
    persistPlayerPref({ ambientMode: next });
    showOsd(`Ambient mode: ${next ? "On" : "Off"}`);
  };

  const toggleAutoplay = () => {
    const next = !autoplayEnabled;
    setAutoplayEnabled(next);
    persistPlayerPref({ autoplay: next });
    showOsd(`Autoplay: ${next ? "On" : "Off"}`);
  };

  const selectSleepTimer = (opt: number | "end_of_video" | null) => {
    setSleepTimerOption(opt);
    if (typeof opt === "number") {
      const endsAt = new Date(Date.now() + opt * 60 * 1000).toISOString();
      setSleepSecondsLeft(opt * 60);
      persistPlayerPref({ sleepTimerOption: opt, sleepTimerEndsAt: endsAt });
      showOsd(`Sleep timer set for ${opt} minutes`);
    } else if (opt === "end_of_video") {
      setSleepSecondsLeft(null);
      persistPlayerPref({ sleepTimerOption: "end_of_video", sleepTimerEndsAt: null });
      showOsd("Sleep timer: Stop at end of video");
    } else {
      setSleepSecondsLeft(null);
      persistPlayerPref({ sleepTimerOption: null, sleepTimerEndsAt: null });
      showOsd("Sleep timer: Off");
    }
    setSettingsView("main");
    setShowSettings(false);
  };

  // Timeline Scrubbing & Hover Previews
  const handleTimelineMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!duration || !timelineRef.current) return;
    const rect = timelineRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const percentage = x / rect.width;
    const time = percentage * duration;
    setHoverTime(time);
    setHoverPosition(percentage * 100);

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      setThumbnailTime(time);
    }, 150);
  };

  const handleTimelineMouseLeave = () => {
    setHoverTime(null);
    setThumbnailTime(null);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    if (videoRef.current) {
      setHasEndedOverlay(false);
      setNextCountdown(null);
      videoRef.current.currentTime = time;
      setCurrentTime(time);
      saveProgress(time);
    }
  };

  // Video Events
  const handleTimeUpdate = () => {
    if (videoRef.current) {
      const t = videoRef.current.currentTime;
      setCurrentTime(t);

      if (isPremiumVideo && !isPaidUser && t >= 30) {
        videoRef.current.pause();
        setIsPlaying(false);
      }
    }
  };

  const handleProgress = () => {
    if (videoRef.current && duration > 0) {
      const buffered = videoRef.current.buffered;
      if (buffered.length > 0) {
        const end = buffered.end(buffered.length - 1);
        setBufferedProgress((end / duration) * 100);
      }
    }
  };

  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      setDuration(videoRef.current.duration);
      if (videoRef.current.videoWidth > 0) {
        setRenderedResolution({
          width: videoRef.current.videoWidth,
          height: videoRef.current.videoHeight,
        });
      }
      if (pendingPositionRef.current !== null && pendingPositionRef.current > 0) {
        videoRef.current.currentTime = pendingPositionRef.current;
        setCurrentTime(pendingPositionRef.current);
      }
      videoRef.current.playbackRate = playbackSpeed;
      if (subtitlesEnabled) {
        for (let i = 0; i < videoRef.current.textTracks.length; i++) {
          videoRef.current.textTracks[i].mode = "showing";
        }
      }
      if (pendingAutoPlayPositionRef.current !== null) {
        const pos = pendingAutoPlayPositionRef.current;
        pendingAutoPlayPositionRef.current = null;
        startPlayback(pos);
      }
    }
  };

  const handleCanPlay = () => {
    setIsBuffering(false);
    if (videoRef.current) {
      if (videoRef.current.videoWidth > 0) {
        setRenderedResolution({
          width: videoRef.current.videoWidth,
          height: videoRef.current.videoHeight,
        });
      }
      if (pendingPositionRef.current !== null) {
        videoRef.current.currentTime = pendingPositionRef.current;
        setCurrentTime(pendingPositionRef.current);
        pendingPositionRef.current = null;
        if (wasPlayingRef.current) {
          videoRef.current.play().catch(() => { });
        }
      }
      if (pendingAutoPlayPositionRef.current !== null) {
        const pos = pendingAutoPlayPositionRef.current;
        pendingAutoPlayPositionRef.current = null;
        startPlayback(pos);
      }
    }
  };

  const handleEnded = () => {
    setIsPlaying(false);
    setHasEndedOverlay(true);
    saveProgress(duration, true);
    if (sleepTimerOption === "end_of_video") {
      setSleepTimerOption(null);
      setNextCountdown(null);
      persistPlayerPref({ sleepTimerOption: null, sleepTimerEndsAt: null });
      showOsd("Sleep timer ended at end of video");
      return;
    }
    if ((nextVideo || onNextVideo) && autoplayEnabled) {
      setNextCountdown(8);
    } else {
      setNextCountdown(null);
    }
  };

  // Double Click Screen Interactions
  const handleVideoAreaDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const width = rect.width;

    if (clickX < width * 0.35) {
      skipTime(-10);
      setDoubleClickRipple("left");
      setTimeout(() => setDoubleClickRipple(null), 500);
    } else if (clickX > width * 0.65) {
      skipTime(10);
      setDoubleClickRipple("right");
      setTimeout(() => setDoubleClickRipple(null), 500);
    } else {
      toggleFullscreen();
    }
  };

  // Desktop Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (
        activeTag === "INPUT" ||
        activeTag === "TEXTAREA" ||
        (document.activeElement as HTMLElement)?.isContentEditable
      ) {
        return;
      }

      if (
        (activeTag === "BUTTON" || activeTag === "A" || activeTag === "SELECT") &&
        (e.key === " " || e.key === "Enter")
      ) {
        return;
      }

      const key = e.key.toLowerCase();

      switch (key) {
        case " ":
        case "k":
          e.preventDefault();
          togglePlay();
          break;
        case "arrowleft":
        case "j":
          e.preventDefault();
          skipTime(e.shiftKey ? -30 : -10);
          break;
        case "arrowright":
        case "l":
          e.preventDefault();
          skipTime(e.shiftKey ? 30 : 10);
          break;
        case "arrowup":
          e.preventDefault();
          adjustVolume(e.shiftKey ? 0.1 : 0.05);
          break;
        case "arrowdown":
          e.preventDefault();
          adjustVolume(e.shiftKey ? -0.1 : -0.05);
          break;
        case "m":
          e.preventDefault();
          toggleMute();
          break;
        case "f":
          e.preventDefault();
          toggleFullscreen();
          break;
        case "t":
          e.preventDefault();
          toggleTheaterMode();
          break;
        case "c":
          e.preventDefault();
          toggleSubtitles();
          break;
        case "p":
        case "i":
          e.preventDefault();
          togglePiP();
          break;
        case "s":
          e.preventDefault();
          cyclePlaybackSpeed(!e.shiftKey);
          break;
        case ">":
        case ".":
          if (e.shiftKey || key === ">") {
            e.preventDefault();
            cyclePlaybackSpeed(true);
          }
          break;
        case "<":
        case ",":
          if (e.shiftKey || key === "<") {
            e.preventDefault();
            cyclePlaybackSpeed(false);
          }
          break;
        case "n":
          e.preventDefault();
          handlePlayNextNow();
          break;
        case "?":
          e.preventDefault();
          setShowShortcuts((prev) => !prev);
          break;
        case "0":
        case "1":
        case "2":
        case "3":
        case "4":
        case "5":
        case "6":
        case "7":
        case "8":
        case "9":
          if (!e.shiftKey && duration > 0 && videoRef.current) {
            e.preventDefault();
            const pct = parseInt(key, 10) / 10;
            const targetPos = duration * pct;
            setHasEndedOverlay(false);
            setNextCountdown(null);
            videoRef.current.currentTime = targetPos;
            setCurrentTime(targetPos);
            showOsd(`Seek to ${pct * 100}%`);
          }
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    togglePlay,
    skipTime,
    adjustVolume,
    toggleMute,
    toggleFullscreen,
    toggleTheaterMode,
    toggleSubtitles,
    togglePiP,
    cyclePlaybackSpeed,
    handlePlayNextNow,
    duration,
    showOsd,
  ]);

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;
  const remainingTime = Math.max(0, duration - currentTime);

  const sleepStatusText =
    typeof sleepSecondsLeft === "number"
      ? formatSleepRemaining(sleepSecondsLeft)
      : sleepTimerOption === "end_of_video"
        ? "End of video"
        : "Off";

  const effectiveResLabel =
    videoQuality === "Auto" && renderedResolution
      ? `Auto (${renderedResolution.height}p${renderedResolution.height >= 720 ? " HD" : ""})`
      : `${videoQuality}${["1080p", "720p"].includes(videoQuality) ? " HD" : ""}`;

  return (
    <div className="relative w-full">
      {/* Ambient Mode Cinematic Backlight Aura */}
      {ambientMode && !isFullscreen && (
        <div
          className="absolute -inset-6 rounded-3xl blur-3xl opacity-80 pointer-events-none transition-all duration-700 z-0"
          style={{ background: ambientGlow }}
          aria-hidden="true"
        />
      )}

      <div
        ref={containerRef}
        className={`relative z-10 group bg-black rounded-xl overflow-hidden flex items-center justify-center font-sans select-none transition-all duration-300 shadow-2xl w-full max-w-full ${isTheater ? "aspect-[21/9] max-h-[78vh]" : "aspect-video"
          } ${isFullscreen ? "!w-screen !h-screen !rounded-none !aspect-auto" : ""} ${!showControls && !showSettings && !showShortcuts && isPlaying
            ? "cursor-none"
            : "cursor-default"
          }`}
      >
        {/* HTML5 Video Element (Native browser controls completely hidden) */}
        <video
          ref={videoRef}
          src={videoUrl}
          className="w-full h-full object-contain cursor-pointer"
          playsInline
          autoPlay
          preload="auto"
          crossOrigin="anonymous"
          onClick={togglePlay}
          onTimeUpdate={handleTimeUpdate}
          onProgress={handleProgress}
          onPlaying={() => setIsBuffering(false)}
          onWaiting={() => setIsBuffering(true)}
          onLoadedMetadata={handleLoadedMetadata}
          onCanPlay={handleCanPlay}
          onEnded={handleEnded}
        >
          <track
            src={subtitleUrl}
            kind="subtitles"
            srcLang="en"
            label="English"
            default={subtitlesEnabled}
          />
          Your browser does not support HTML5 video playback.
        </video>

        {/* Double-Click Tap Area Overlay for Forward/Rewind/Fullscreen Gestures */}
        <div
          className="absolute inset-0 z-10 pointer-events-auto"
          onDoubleClick={handleVideoAreaDoubleClick}
          onClick={(e) => {
            if (showSettings) {
              setShowSettings(false);
              setSettingsView("main");
              return;
            }
            if (e.detail === 1) togglePlay();
          }}
        />

        {/* Double Click Rewind Ripple Indicator */}
        {doubleClickRipple === "left" && (
          <div className="absolute left-8 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center justify-center p-4 rounded-full bg-white/20 backdrop-blur-md animate-ping pointer-events-none text-white">
            <RotateCcw size={32} />
            <span className="text-xs font-bold mt-1">-10s</span>
          </div>
        )}

        {/* Double Click Fast-Forward Ripple Indicator */}
        {doubleClickRipple === "right" && (
          <div className="absolute right-8 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center justify-center p-4 rounded-full bg-white/20 backdrop-blur-md animate-ping pointer-events-none text-white">
            <RotateCw size={32} />
            <span className="text-xs font-bold mt-1">+10s</span>
          </div>
        )}

        {/* On-Screen Display Feedback Pill (OSD) */}
        {osdMessage && (
          <div className="absolute top-6 left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 rounded-full bg-black/80 backdrop-blur-md text-white text-xs sm:text-sm font-semibold tracking-wide border border-white/10 shadow-xl pointer-events-none transition-all animate-in fade-in zoom-in-95">
            {osdMessage}
          </div>
        )}

        {/* Resumed Playback Toast Notification */}
        {resumedFromTime && (
          <div className="absolute top-5 left-5 z-30 px-3.5 py-2 rounded-full bg-black/80 backdrop-blur-md text-white text-xs font-medium border border-white/15 shadow-xl flex items-center gap-2.5 animate-in slide-in-from-top-4">
            <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
            <span>Resumed from {formatTime(resumedFromTime)}</span>
            <button
              onClick={() => {
                if (videoRef.current) {
                  videoRef.current.currentTime = 0;
                  setCurrentTime(0);
                  setResumedFromTime(null);
                  showOsd("Restarted from beginning");
                }
              }}
              className="text-red-400 hover:text-red-300 underline font-semibold ml-1 cursor-pointer pointer-events-auto"
            >
              Restart
            </button>
            <button
              onClick={() => setResumedFromTime(null)}
              className="text-gray-400 hover:text-white ml-0.5 pointer-events-auto"
              aria-label="Dismiss resume notification"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Center Loading Buffering Spinner */}
        {isBuffering && nextCountdown === null && !isWatchRestricted && (
          <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none bg-black/20 backdrop-blur-[2px]">
            <Loader2 size={50} className="text-red-600 animate-spin" />
          </div>
        )}

        {/* Free-Tier Non-Intrusive Sponsored Overlay (Ad-Free for Bronze/Silver/Gold) */}
        {!isPaidUser && !adDismissed && isPlaying && !isWatchRestricted && (
          <div className="absolute bottom-20 left-3 sm:left-4 z-30 flex items-center gap-3 px-3.5 py-2 rounded-xl bg-black/85 backdrop-blur-md border border-amber-500/40 text-white text-xs shadow-2xl pointer-events-auto animate-in fade-in">
            <span className="px-1.5 py-0.5 rounded bg-amber-400 text-black font-extrabold text-[10px] uppercase">
              Ad
            </span>
            <span className="text-gray-200 hidden sm:inline">
              Upgrade to Bronze, Silver, or Gold for ad-free 1080p streaming.
            </span>
            <button
              type="button"
              onClick={() => setShowSubModal(true)}
              className="text-amber-400 hover:underline font-semibold cursor-pointer"
            >
              Remove Ads
            </button>
            <button
              type="button"
              onClick={() => setAdDismissed(true)}
              className="px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-white font-semibold cursor-pointer"
            >
              Skip
            </button>
          </div>
        )}

        {/* Premium Video Free Tier Watch Time Restricted Overlay */}
        {isWatchRestricted && (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/90 backdrop-blur-md p-6 animate-in fade-in text-center">
            <div className="p-3 bg-amber-500/20 border border-amber-500/40 rounded-full mb-3 text-amber-400">
              <Crown size={36} />
            </div>
            <div className="text-xl font-bold text-white mb-2">
              Free Preview Limit Reached (30s)
            </div>
            <p className="text-sm text-gray-300 max-w-md mb-6 leading-relaxed">
              This is a premium video. Free users have a 30-second preview.
              Upgrade to Bronze, Silver, or Gold to unlock unlimited streaming,
              higher clarity (1080p), and high-quota downloads.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => setShowSubModal(true)}
                className="px-6 py-2.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-black font-bold text-sm rounded-lg shadow-lg cursor-pointer transition-all transform hover:scale-105"
              >
                Upgrade Membership
              </button>
              <button
                onClick={() => {
                  if (videoRef.current) {
                    videoRef.current.currentTime = 0;
                    setCurrentTime(0);
                    videoRef.current
                      .play()
                      .then(() => setIsPlaying(true))
                      .catch(() => { });
                  }
                }}
                className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white text-sm font-semibold rounded-lg cursor-pointer transition-colors"
              >
                Replay Preview
              </button>
            </div>
          </div>
        )}

        {/* YouTube-Style Post-Playback End-Screen Modal (Up Next Card + Countdown + Replay) */}
        {(hasEndedOverlay || nextCountdown !== null) && !isWatchRestricted && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/92 backdrop-blur-md px-4 pt-3 pb-14 sm:pb-16 animate-in fade-in pointer-events-auto overflow-hidden">
            <div
              className={`w-full flex flex-col gap-1.5 sm:gap-2 text-left ${isTheater || isFullscreen
                ? "max-w-[320px] sm:max-w-[370px]"
                : "max-w-[220px] sm:max-w-[255px]"
                }`}
            >
              {/* Top Countdown / Status Header */}
              <div className="flex items-center justify-between text-xs sm:text-sm text-zinc-300 font-medium">
                {nextCountdown !== null ? (
                  <span>
                    Up next in{" "}
                    <strong className="text-white font-bold tabular-nums">{nextCountdown}</strong>
                  </span>
                ) : (
                  <span className="text-zinc-300 font-semibold">
                    {nextVideo ? "Up next" : "Video ended"}
                  </span>
                )}
              </div>

              {/* Next Video Thumbnail Preview Card */}
              {nextVideo ? (
                <>
                  <div
                    onClick={handlePlayNextNow}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handlePlayNextNow();
                      }
                    }}
                    className="group/next relative w-full aspect-video rounded-xl overflow-hidden bg-zinc-900 border border-white/10 shadow-2xl cursor-pointer"
                  >
                    {!nextThumbError ? (
                      <img
                        src={`${backendUrl}/video/thumbnail/${nextVideo._id}?time=2&hd=1`}
                        alt={nextVideo.videotitle}
                        className="w-full h-full object-cover group-hover/next:scale-105 transition-transform duration-300"
                        onError={() => setNextThumbError(true)}
                      />
                    ) : (
                      <video
                        src={`${backendUrl}/video/stream/${nextVideo._id}`}
                        preload="metadata"
                        muted
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute inset-0 bg-black/20 group-hover/next:bg-black/40 transition-colors flex items-center justify-center">
                      <div className="w-10 h-10 rounded-full bg-black/70 text-white flex items-center justify-center opacity-0 group-hover/next:opacity-100 transition-opacity shadow-lg border border-white/20">
                        <Play size={18} fill="currentColor" className="ml-0.5" />
                      </div>
                    </div>
                    {nextVideoDuration > 0 && (
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/85 text-white text-[10px] font-semibold font-mono tracking-tight shadow">
                        {formatTime(nextVideoDuration)}
                      </span>
                    )}
                  </div>

                  {/* Next Video Title & Channel */}
                  <div className="space-y-0.5">
                    <h3
                      onClick={handlePlayNextNow}
                      className={`text-white font-bold leading-snug cursor-pointer hover:text-zinc-200 transition-colors ${isTheater || isFullscreen ? "text-sm sm:text-base line-clamp-2" : "text-xs sm:text-sm line-clamp-1"
                        }`}
                    >
                      {cleanVideoTitle(nextVideo.videotitle)}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-zinc-400 font-medium truncate">
                      {nextVideo.videochanel || "YourTube Channel"}
                    </p>
                  </div>
                </>
              ) : (
                <div className="w-full aspect-video rounded-xl bg-zinc-900/90 border border-white/10 flex flex-col items-center justify-center gap-2 p-4 text-center">
                  <RotateCcw size={24} className="text-zinc-300" />
                  <p className="text-xs sm:text-sm font-semibold text-white line-clamp-1">
                    {cleanVideoTitle(video.videotitle)}
                  </p>
                </div>
              )}

              {/* Action Buttons Row: CANCEL | REPLAY | PLAY NOW (Matching Real YouTube Pills) */}
              <div className="flex items-center gap-1.5 pt-0.5">
                {nextCountdown !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setNextCountdown(null);
                      showOsd("Autoplay cancelled");
                    }}
                    className="flex-1 px-2.5 py-1.5 sm:py-2 rounded-full bg-white/15 hover:bg-white/25 text-white font-bold text-[10px] sm:text-[11px] uppercase tracking-wider transition-colors cursor-pointer text-center whitespace-nowrap"
                  >
                    Cancel
                  </button>
                )}

                <button
                  type="button"
                  onClick={replayCurrentVideo}
                  className="flex-1 px-2.5 py-1.5 sm:py-2 rounded-full bg-white/15 hover:bg-white/25 text-white font-bold text-[10px] sm:text-[11px] uppercase tracking-wider transition-colors cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <RotateCcw size={12} />
                  <span>Replay</span>
                </button>

                {nextVideo && (
                  <button
                    type="button"
                    onClick={handlePlayNextNow}
                    className="flex-1 px-2.5 py-1.5 sm:py-2 rounded-full bg-zinc-500/80 hover:bg-zinc-400/90 text-white font-bold text-[10px] sm:text-[11px] uppercase tracking-wider transition-colors cursor-pointer text-center shadow-lg whitespace-nowrap"
                  >
                    Play Now
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Center Big Play Button (When Paused and not showing end-screen) */}
        {!isPlaying && !isBuffering && !hasEndedOverlay && nextCountdown === null && !isWatchRestricted && (
          <div
            onClick={togglePlay}
            className="absolute inset-0 z-10 flex items-center justify-center cursor-pointer pointer-events-auto"
          >
            <div className="w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center bg-black/60 hover:bg-red-600 text-white rounded-full backdrop-blur-md shadow-2xl transition-all duration-300 transform scale-100 hover:scale-110 border border-white/20 group-hover:border-red-500">
              <Play size={34} fill="currentColor" className="ml-1" />
            </div>
          </div>
        )}

        {/* Keyboard Shortcuts Cheatsheet Modal */}
        {showShortcuts && (
          <div className="absolute inset-0 z-40 bg-black/90 backdrop-blur-md p-4 sm:p-6 flex flex-col items-center justify-center animate-in zoom-in-95 pointer-events-auto">
            <div className="w-full max-w-lg bg-gray-900 border border-white/15 rounded-2xl p-5 sm:p-6 shadow-2xl relative max-h-full overflow-y-auto">
              <button
                onClick={() => setShowShortcuts(false)}
                className="absolute top-4 right-4 text-gray-400 hover:text-white cursor-pointer"
                aria-label="Close shortcuts"
              >
                <X size={20} />
              </button>
              <div className="flex items-center gap-2.5 text-base sm:text-lg font-bold text-white mb-4">
                <Keyboard size={22} className="text-red-500" />
                <span>Keyboard Shortcuts</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-2 gap-x-6 text-xs sm:text-sm text-gray-300">
                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span>Play / Pause</span>
                  <kbd className="px-2 py-0.5 bg-white/10 rounded font-mono text-xs">Space / K</kbd>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span>Seek ±10s</span>
                  <kbd className="px-2 py-0.5 bg-white/10 rounded font-mono text-xs">← / → / J / L</kbd>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span>Skip ±30s</span>
                  <kbd className="px-2 py-0.5 bg-white/10 rounded font-mono text-xs">Shift + ← / →</kbd>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span>Adjust Volume</span>
                  <kbd className="px-2 py-0.5 bg-white/10 rounded font-mono text-xs">↑ / ↓</kbd>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span>Mute / Unmute</span>
                  <kbd className="px-2 py-0.5 bg-white/10 rounded font-mono text-xs">M</kbd>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span>Cycle Speed</span>
                  <kbd className="px-2 py-0.5 bg-white/10 rounded font-mono text-xs">S / &gt; / &lt;</kbd>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span>Fullscreen</span>
                  <kbd className="px-2 py-0.5 bg-white/10 rounded font-mono text-xs">F</kbd>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span>Theater Mode</span>
                  <kbd className="px-2 py-0.5 bg-white/10 rounded font-mono text-xs">T</kbd>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span>Picture-in-Picture</span>
                  <kbd className="px-2 py-0.5 bg-white/10 rounded font-mono text-xs">P / I</kbd>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span>Subtitles / CC</span>
                  <kbd className="px-2 py-0.5 bg-white/10 rounded font-mono text-xs">C</kbd>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span>Next Video</span>
                  <kbd className="px-2 py-0.5 bg-white/10 rounded font-mono text-xs">N / Shift+N</kbd>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span>Seek 0%–90%</span>
                  <kbd className="px-2 py-0.5 bg-white/10 rounded font-mono text-xs">0 – 9</kbd>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Custom YouTube-Style Control Bar Overlay */}
        <div
          className={`absolute bottom-0 left-0 right-0 z-30 px-2.5 sm:px-4 pb-2.5 pt-8 bg-gradient-to-t from-black/90 via-black/45 to-transparent transition-opacity duration-300 pointer-events-auto box-border ${showControls || showSettings || showShortcuts || !isPlaying
            ? "opacity-100"
            : "opacity-0 !pointer-events-none"
            }`}
          onMouseEnter={() => setShowControls(true)}
        >
          {/* Timeline Scrubber Container */}
          <div
            ref={timelineRef}
            className="group/slider relative w-full h-4 flex items-center cursor-pointer mb-2"
            onMouseMove={handleTimelineMouseMove}
            onMouseLeave={handleTimelineMouseLeave}
          >
            {/* Hover Frame Thumbnail Preview */}
            {hoverTime !== null && (
              <div
                className="absolute bottom-full mb-3 -translate-x-1/2 flex flex-col items-center pointer-events-none z-50 transition-transform duration-75"
                style={{
                  left: `${Math.max(10, Math.min(90, hoverPosition))}%`,
                }}
              >
                <div className="w-36 h-20 sm:w-44 sm:h-24 bg-black border-2 border-white/40 rounded-lg overflow-hidden shadow-2xl flex items-center justify-center">
                  {thumbnailTime !== null ? (
                    <img
                      src={`${backendUrl}/video/thumbnail/${video._id}?time=${Math.floor(
                        thumbnailTime
                      )}`}
                      className="w-full h-full object-cover"
                      alt="frame preview"
                      onError={(e) => {
                        (e.currentTarget as HTMLElement).style.display = "none";
                      }}
                    />
                  ) : (
                    <div className="w-full h-full bg-gray-900 animate-pulse flex items-center justify-center text-xs text-gray-500">
                      Loading frame...
                    </div>
                  )}
                </div>
                <div className="mt-1 px-2.5 py-0.5 bg-black/90 rounded text-xs font-mono font-semibold text-white shadow-md border border-white/20">
                  {formatTime(hoverTime)}
                </div>
              </div>
            )}

            {/* Timeline Bar */}
            <div className="relative w-full h-1 group-hover/slider:h-1.5 bg-white/25 rounded-full overflow-hidden transition-all duration-150">
              <div
                className="absolute top-0 bottom-0 left-0 bg-white/40 transition-all duration-200"
                style={{ width: `${Math.min(100, bufferedProgress)}%` }}
              />
              <div
                className="absolute top-0 bottom-0 left-0 bg-[#ff0033] transition-all duration-75"
                style={{ width: `${Math.min(100, progressPercent)}%` }}
              />
            </div>

            <input
              type="range"
              min="0"
              max={duration || 100}
              step="0.1"
              value={currentTime}
              onChange={handleSeek}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
              aria-label="Seek video timeline"
            />

            {/* Red Scrubber Dot */}
            <div
              className="absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 bg-[#ff0033] rounded-full shadow-md pointer-events-none scale-95 group-hover/slider:scale-125 transition-transform duration-150"
              style={{
                left: `calc(${Math.min(99, Math.max(0, progressPercent))}% - 7px)`,
              }}
            />
          </div>

          {/* Controls Action Row — Real YouTube-Scale Frosted Pills */}
          <div className="flex items-center justify-between gap-1.5 sm:gap-2 w-full text-white">
            {/* LEFT CLUSTER: Frosted Playback Pill + Time Display Pill */}
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0">
              <div className="flex items-center gap-0.5 md:gap-1 h-8 sm:h-10 md:h-11 bg-black/55 backdrop-blur-md border border-white/10 rounded-full px-1 sm:px-1.5 shadow-lg">
                {/* Play / Pause / Replay */}
                <button
                  onClick={togglePlay}
                  className="w-7 h-7 sm:w-9 sm:h-9 md:w-10 md:h-10 rounded-full flex items-center justify-center hover:bg-white/15 transition-colors focus:outline-none cursor-pointer"
                  title={
                    hasEndedOverlay && !isPlaying
                      ? "Replay (k)"
                      : isPlaying
                        ? "Pause (k)"
                        : "Play (k)"
                  }
                >
                  {hasEndedOverlay && !isPlaying ? (
                    <RotateCcw size={18} />
                  ) : isPlaying ? (
                    <Pause size={18} fill="currentColor" />
                  ) : (
                    <Play size={18} fill="currentColor" className="ml-0.5" />
                  )}
                </button>

                {/* Next Video */}
                {onNextVideo && (
                  <button
                    onClick={handlePlayNextNow}
                    className="w-7 h-7 sm:w-9 sm:h-9 md:w-10 md:h-10 rounded-full flex items-center justify-center hover:bg-white/15 transition-colors focus:outline-none cursor-pointer"
                    title="Next video (Shift+N)"
                  >
                    <SkipForward size={18} fill="currentColor" />
                  </button>
                )}

                {/* Rewind 10s (desktop/tablet; mobile supports double-tap left) */}
                <button
                  onClick={() => skipTime(-10)}
                  className="hidden sm:flex w-9 h-9 md:w-10 md:h-10 rounded-full items-center justify-center hover:bg-white/15 transition-colors focus:outline-none cursor-pointer"
                  title="Rewind 10 seconds (j)"
                >
                  <Replay10Icon size={24} />
                </button>

                {/* Forward 10s (desktop/tablet; mobile supports double-tap right) */}
                <button
                  onClick={() => skipTime(10)}
                  className="hidden sm:flex w-9 h-9 md:w-10 md:h-10 rounded-full items-center justify-center hover:bg-white/15 transition-colors focus:outline-none cursor-pointer"
                  title="Forward 10 seconds (l)"
                >
                  <Forward10Icon size={24} />
                </button>

                {/* Volume Mute + Hover-Expandable Slider */}
                <div
                  className="flex items-center group/volume pr-0.5"
                  onWheel={(e) => {
                    e.preventDefault();
                    adjustVolume(e.deltaY < 0 ? 0.05 : -0.05);
                  }}
                >
                  <button
                    onClick={toggleMute}
                    className="w-7 h-7 sm:w-9 sm:h-9 md:w-10 md:h-10 rounded-full flex items-center justify-center hover:bg-white/15 transition-colors focus:outline-none cursor-pointer"
                    title={isMuted ? "Unmute (m)" : "Mute (m)"}
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX size={19} />
                    ) : volume < 0.5 ? (
                      <Volume1 size={19} />
                    ) : (
                      <Volume2 size={19} />
                    )}
                  </button>
                  <div className="w-0 overflow-hidden opacity-0 group-hover/volume:w-16 sm:group-hover/volume:w-20 group-hover/volume:opacity-100 focus-within:w-16 sm:focus-within:w-20 focus-within:opacity-100 transition-all duration-200 flex items-center">
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      value={isMuted ? 0 : volume}
                      onChange={handleVolumeChange}
                      onInput={handleVolumeChange}
                      className="w-16 sm:w-20 h-1 ml-1 mr-2 bg-white/30 rounded-lg appearance-none cursor-pointer focus:outline-none accent-white [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:rounded-full"
                      title={`Volume: ${Math.round((isMuted ? 0 : volume) * 100)}%`}
                    />
                  </div>
                </div>
              </div>

              {/* Frosted Time Display Pill */}
              <div className="h-8 sm:h-10 md:h-11 bg-black/55 backdrop-blur-md border border-white/10 rounded-full px-2 sm:px-4 text-[11px] sm:text-[13px] md:text-sm font-medium font-mono text-white/95 whitespace-nowrap shadow-lg flex items-center gap-1">
                <span>{formatTime(currentTime)}</span>
                <span className="opacity-55">/</span>
                <span>{formatTime(duration)}</span>
                <span className="text-xs text-white/65 ml-1 hidden md:inline">
                  (-{formatTime(remainingTime)})
                </span>
              </div>
            </div>

            {/* RIGHT CLUSTER: Readable Clarity Badge + Real YouTube Right Controls Pill */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative">
              {/* Readable Clarity / Resolution Pill */}
              <button
                onClick={() => {
                  setSettingsView("quality");
                  setShowSettings(true);
                }}
                className="hidden sm:inline-flex items-center gap-1.5 h-9 sm:h-10 md:h-11 bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/10 rounded-full px-3 sm:px-3.5 text-xs md:text-[13px] font-semibold text-white cursor-pointer transition-colors shadow-lg whitespace-nowrap"
                title={
                  renderedResolution
                    ? `Current Clarity: ${videoQuality} (${renderedResolution.width}×${renderedResolution.height})`
                    : "Clarity / Quality"
                }
              >
                <span>{videoQuality}</span>
                {(isTheater || isFullscreen) && renderedResolution && (
                  <span className="text-[11px] text-white/70 font-mono">
                    {renderedResolution.width}×{renderedResolution.height}
                  </span>
                )}
                {(videoQuality === "1080p" ||
                  videoQuality === "720p" ||
                  (renderedResolution && renderedResolution.height >= 720)) && (
                    <span className="text-[10px] md:text-[11px] text-red-500 font-extrabold uppercase">HD</span>
                  )}
              </button>

              {/* Main Right YouTube Frosted Pill */}
              <div className="flex items-center gap-0.5 md:gap-1 h-8 sm:h-10 md:h-11 bg-black/55 backdrop-blur-md border border-white/10 rounded-full px-1 sm:px-1.5 shadow-lg">
                {/* Autoplay Switch Pill (matches real YouTube) */}
                {onNextVideo && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoplayEnabled}
                    onClick={toggleAutoplay}
                    className="hidden sm:flex w-10 md:w-11 h-8 sm:h-9 md:h-10 rounded-full items-center justify-center hover:bg-white/15 transition-colors cursor-pointer"
                    title={autoplayEnabled ? "Autoplay is on" : "Autoplay is off"}
                  >
                    <div
                      className={`w-8 h-4 rounded-full p-0.5 flex items-center transition-colors ${autoplayEnabled ? "bg-white/35 justify-end" : "bg-white/15 justify-start"
                        }`}
                    >
                      <div className="w-3 h-3 rounded-full bg-white text-black flex items-center justify-center shadow">
                        {autoplayEnabled ? (
                          <Play size={7} fill="currentColor" className="ml-[0.5px]" />
                        ) : (
                          <Pause size={7} fill="currentColor" />
                        )}
                      </div>
                    </div>
                  </button>
                )}

                {/* Subtitles / CC */}
                <button
                  onClick={toggleSubtitles}
                  className={`w-7 h-7 sm:w-9 sm:h-9 md:w-10 md:h-10 rounded-full flex items-center justify-center hover:bg-white/15 transition-colors focus:outline-none cursor-pointer relative ${subtitlesEnabled ? "text-white" : "text-white/90"
                    }`}
                  title="Subtitles/closed captions (c)"
                >
                  <Subtitles size={18} />
                  {subtitlesEnabled && (
                    <span className="absolute bottom-1 sm:bottom-1.5 left-1.5 sm:left-2 right-1.5 sm:right-2 h-0.5 bg-[#ff0033] rounded-full" />
                  )}
                </button>

                {/* Settings Gear */}
                <button
                  onClick={() => {
                    if (showSettings) {
                      setShowSettings(false);
                      setSettingsView("main");
                    } else {
                      setSettingsView("main");
                      setShowSettings(true);
                    }
                  }}
                  className={`w-7 h-7 sm:w-9 sm:h-9 md:w-10 md:h-10 rounded-full flex items-center justify-center hover:bg-white/15 transition-all focus:outline-none cursor-pointer ${showSettings ? "bg-white/15 text-white" : "text-white/90"
                    }`}
                  title="Settings"
                >
                  <Settings
                    size={18}
                    className={`transition-transform duration-200 ${showSettings ? "rotate-45" : ""
                      }`}
                  />
                </button>

                {/* Picture-in-Picture (Miniplayer) */}
                <button
                  onClick={togglePiP}
                  className="hidden sm:flex w-8 h-8 sm:w-9 sm:h-9 md:w-10 md:h-10 rounded-full items-center justify-center hover:bg-white/15 transition-colors focus:outline-none cursor-pointer"
                  title="Miniplayer / Picture-in-Picture (i)"
                >
                  <PictureInPicture size={20} />
                </button>

                {/* Keyboard Shortcuts Cheatsheet */}
                <button
                  onClick={() => setShowShortcuts(!showShortcuts)}
                  className="hidden sm:flex w-8 h-8 sm:w-9 sm:h-9 md:w-10 md:h-10 rounded-full items-center justify-center hover:bg-white/15 transition-colors focus:outline-none cursor-pointer"
                  title="Keyboard shortcuts (?)"
                >
                  <Keyboard size={20} />
                </button>

                {/* Theater Mode */}
                <button
                  onClick={toggleTheaterMode}
                  className={`hidden sm:flex w-8 h-8 sm:w-9 sm:h-9 md:w-10 md:h-10 rounded-full items-center justify-center hover:bg-white/15 transition-colors focus:outline-none cursor-pointer ${isTheater ? "text-[#ff0033]" : "text-white/90"
                    }`}
                  title="Theater mode (t)"
                >
                  <RectangleHorizontal size={20} />
                </button>

                {/* Fullscreen */}
                <button
                  onClick={toggleFullscreen}
                  className="w-7 h-7 sm:w-9 sm:h-9 md:w-10 md:h-10 rounded-full flex items-center justify-center hover:bg-white/15 transition-colors focus:outline-none cursor-pointer"
                  title={isFullscreen ? "Exit full screen (f)" : "Full screen (f)"}
                >
                  {isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
                </button>
              </div>

              {/* Authentic YouTube Settings Popover */}
              {showSettings && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-full right-0 mb-3 w-[min(18rem,calc(100vw-2rem))] sm:w-80 max-h-[340px] overflow-y-auto bg-[#141416]/95 backdrop-blur-xl border border-white/12 rounded-2xl shadow-2xl z-50 text-white animate-in zoom-in-95 origin-bottom-right"
                >
                  {settingsView === "main" && (
                    <div className="py-2 text-[13px]">
                      {/* Stable volume */}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={stableVolume}
                        onClick={toggleStableVolume}
                        className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-3 font-medium">
                          <AudioWaveform size={18} className="text-white/90" />
                          <span>Stable volume</span>
                        </span>
                        <span
                          className={`w-10 h-5 rounded-full p-0.5 flex items-center transition-colors ${stableVolume ? "bg-white/50 justify-end" : "bg-white/15 justify-start"
                            }`}
                        >
                          <span className={`w-4 h-4 rounded-full shadow-sm transition-colors ${stableVolume ? "bg-white" : "bg-zinc-400"}`} />
                        </span>
                      </button>

                      {/* Voice boost */}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={voiceBoost}
                        onClick={toggleVoiceBoost}
                        className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-3 font-medium">
                          <Volume2 size={18} className="text-white/90" />
                          <span>Voice boost</span>
                        </span>
                        <span
                          className={`w-10 h-5 rounded-full p-0.5 flex items-center transition-colors ${voiceBoost ? "bg-white/50 justify-end" : "bg-white/15 justify-start"
                            }`}
                        >
                          <span className={`w-4 h-4 rounded-full shadow-sm transition-colors ${voiceBoost ? "bg-white" : "bg-zinc-400"}`} />
                        </span>
                      </button>

                      {/* Ambient mode */}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={ambientMode}
                        onClick={toggleAmbientMode}
                        className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-3 font-medium">
                          <Tv size={18} className="text-white/90" />
                          <span>Ambient mode</span>
                        </span>
                        <span
                          className={`w-10 h-5 rounded-full p-0.5 flex items-center transition-colors ${ambientMode ? "bg-white/50 justify-end" : "bg-white/15 justify-start"
                            }`}
                        >
                          <span className={`w-4 h-4 rounded-full shadow-sm transition-colors ${ambientMode ? "bg-white" : "bg-zinc-400"}`} />
                        </span>
                      </button>

                      {/* Sleep timer */}
                      <button
                        type="button"
                        onClick={() => setSettingsView("sleep")}
                        className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-3 font-medium">
                          <Moon size={18} className="text-white/90" />
                          <span>Sleep timer</span>
                        </span>
                        <span className="flex items-center gap-1 text-xs text-white/75">
                          <span>{sleepStatusText}</span>
                          <ChevronRight size={15} />
                        </span>
                      </button>

                      {/* Playback speed */}
                      <button
                        type="button"
                        onClick={() => setSettingsView("speed")}
                        className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-3 font-medium">
                          <Gauge size={18} className="text-white/90" />
                          <span>Playback speed</span>
                        </span>
                        <span className="flex items-center gap-1 text-xs text-white/75">
                          <span>{playbackSpeed === 1 ? "Normal" : `${playbackSpeed}×`}</span>
                          <ChevronRight size={15} />
                        </span>
                      </button>

                      {/* Quality / Clarity */}
                      <button
                        type="button"
                        onClick={() => setSettingsView("quality")}
                        className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-3 font-medium">
                          <SlidersHorizontal size={18} className="text-white/90" />
                          <span>Quality</span>
                        </span>
                        <span className="flex items-center gap-1 text-xs text-white/75">
                          <span>{effectiveResLabel}</span>
                          <ChevronRight size={15} />
                        </span>
                      </button>

                      {/* Extra YourTube quick utilities on compact screens */}
                      <div className="border-t border-white/10 mt-1 pt-1 sm:hidden">
                        {onNextVideo && (
                          <button
                            type="button"
                            onClick={toggleAutoplay}
                            className="w-full px-4 py-2 flex items-center justify-between hover:bg-white/10 text-xs"
                          >
                            <span>Autoplay next</span>
                            <span className="text-white/75">{autoplayEnabled ? "On" : "Off"}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setShowSettings(false);
                            toggleTheaterMode();
                          }}
                          className="w-full px-4 py-2 flex items-center justify-between hover:bg-white/10 text-xs"
                        >
                          <span>Theater mode</span>
                          <span className="text-white/75">{isTheater ? "On" : "Off"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowSettings(false);
                            setShowShortcuts(true);
                          }}
                          className="w-full px-4 py-2 flex items-center justify-between hover:bg-white/10 text-xs"
                        >
                          <span>Keyboard shortcuts</span>
                          <ChevronRight size={14} />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* SUBMENU: Playback Speed */}
                  {settingsView === "speed" && (
                    <div className="py-1.5 text-[13px] max-h-72 overflow-y-auto">
                      <button
                        type="button"
                        onClick={() => setSettingsView("main")}
                        className="w-full px-3.5 py-2.5 border-b border-white/10 flex items-center gap-2 font-semibold hover:bg-white/10 cursor-pointer"
                      >
                        <ChevronLeft size={16} />
                        <span>Playback speed</span>
                      </button>
                      {speedOptions.map((speed) => (
                        <button
                          key={speed}
                          type="button"
                          onClick={() => changePlaybackSpeed(speed)}
                          className="w-full px-4 py-2 flex items-center justify-between hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5">
                            <span className="w-4 flex items-center justify-center">
                              {playbackSpeed === speed && <Check size={15} className="text-white" />}
                            </span>
                            <span>{speed === 1 ? "Normal" : `${speed}×`}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* SUBMENU: Quality / Clarity */}
                  {settingsView === "quality" && (
                    <div className="py-1.5 text-[13px] max-h-80 overflow-y-auto">
                      <button
                        type="button"
                        onClick={() => setSettingsView("main")}
                        className="w-full px-3.5 py-2.5 border-b border-white/10 flex items-center gap-2 font-semibold hover:bg-white/10 cursor-pointer"
                      >
                        <ChevronLeft size={16} />
                        <span>Quality</span>
                      </button>
                      {[
                        {
                          key: "Auto",
                          title: "Auto",
                          desc: renderedResolution
                            ? `${renderedResolution.width}×${renderedResolution.height} (${renderedResolution.height}p)`
                            : "Optimized",
                          locked: false,
                          tierLabel: "",
                        },
                        {
                          key: "1080p",
                          title: "1080p HD",
                          desc: "Full HD • 1920×1080",
                          locked: !isSilverOrGold,
                          tierLabel: "SILVER+",
                        },
                        {
                          key: "720p",
                          title: "720p HD",
                          desc: "HD • 1280×720",
                          locked: !isPaidUser,
                          tierLabel: "BRONZE+",
                        },
                        { key: "480p", title: "480p", desc: "SD • 854×480", locked: false, tierLabel: "" },
                        { key: "360p", title: "360p", desc: "Low • 640×360", locked: false, tierLabel: "" },
                      ].map((item) => {
                        const isLocked = item.locked;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => changeVideoQuality(item.key)}
                            className="w-full px-4 py-2 flex items-center justify-between hover:bg-white/10 transition-colors cursor-pointer text-left"
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="w-4 flex items-center justify-center shrink-0">
                                {videoQuality === item.key && <Check size={15} className="text-white" />}
                              </span>
                              <div>
                                <div className="flex items-center gap-1.5 font-medium">
                                  <span>{item.title}</span>
                                  {item.tierLabel && (
                                    <span className="text-[9px] uppercase px-1 py-0.5 bg-amber-500/20 text-amber-400 border border-amber-500/40 rounded font-semibold flex items-center gap-0.5">
                                      <Crown className="w-2.5 h-2.5" /> {item.tierLabel}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-white/60">{item.desc}</div>
                              </div>
                            </div>
                            {isLocked && <Lock size={13} className="text-amber-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* SUBMENU: Sleep Timer */}
                  {settingsView === "sleep" && (
                    <div className="py-1.5 text-[13px] max-h-72 overflow-y-auto">
                      <button
                        type="button"
                        onClick={() => setSettingsView("main")}
                        className="w-full px-3.5 py-2.5 border-b border-white/10 flex items-center gap-2 font-semibold hover:bg-white/10 cursor-pointer"
                      >
                        <ChevronLeft size={16} />
                        <span>Sleep timer</span>
                      </button>
                      {(
                        [
                          { key: null, label: "Off" },
                          { key: 10, label: "10 minutes" },
                          { key: 15, label: "15 minutes" },
                          { key: 20, label: "20 minutes" },
                          { key: 30, label: "30 minutes" },
                          { key: 45, label: "45 minutes" },
                          { key: 60, label: "60 minutes" },
                          { key: "end_of_video", label: "End of video" },
                        ] as { key: number | "end_of_video" | null; label: string }[]
                      ).map((opt) => (
                        <button
                          key={String(opt.key)}
                          type="button"
                          onClick={() => selectSleepTimer(opt.key)}
                          className="w-full px-4 py-2 flex items-center justify-between hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5">
                            <span className="w-4 flex items-center justify-center">
                              {sleepTimerOption === opt.key && <Check size={15} className="text-white" />}
                            </span>
                            <span>{opt.label}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <SubscriptionModal
          isOpen={showSubModal}
          onClose={() => setShowSubModal(false)}
          userId={user?._id}
          currentPlan={user?.subscription?.plan || "Free"}
          isExpired={user?.subscription?.status === "expired"}
          expiresAt={user?.subscription?.expiresAt}
          onPlanUpdated={(updatedUser?: any) => {
            if (updatedUser) {
              login(updatedUser, updatedUser?.theme);
            } else if (user?._id) {
              axiosInstance
                .get(`/user/${user._id}`)
                .then((res) => {
                  const u = res.data?.result || res.data;
                  if (u?._id) login(u, u?.theme);
                })
                .catch(() => { });
            }
          }}
        />
      </div>
    </div>
  );
}
