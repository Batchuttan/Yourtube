import React, { useEffect, useState } from "react";
import Link from "next/link";
import { formatTimeAgo, cleanVideoTitle } from "@/lib/formatDate";
import { MoreVertical, Download as DownloadIcon } from "lucide-react";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { useUser } from "@/lib/AuthContext";
import { useDownload } from "@/lib/useDownload";
import SubscriptionModal from "./SubscriptionModal";

interface VideoSummary {
  _id: string;
  videotitle: string;
  videochanel: string;
  views: number;
  createdAt: string;
  filepath?: string;
  isPremium?: boolean;
  isCourse?: boolean;
  requiredPlan?: string;
}

interface RelatedVideosProps {
  videos: VideoSummary[];
  currentVideoId?: string;
  currentChannel?: string;
}

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";

const formatDurationBadge = (secs: number) => {
  if (!secs || isNaN(secs)) return "";
  const total = Math.floor(secs);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
};

export default function RelatedVideos({
  videos,
  currentVideoId,
  currentChannel,
}: RelatedVideosProps) {
  const { user, login } = useUser();
  const { downloadVideo, downloadingId, isSubModalOpen, setIsSubModalOpen } =
    useDownload();
  const [filterMode, setFilterMode] = useState<"all" | "channel">("all");
  const [durations, setDurations] = useState<Record<string, number>>({});
  const [thumbFallbacks, setThumbFallbacks] = useState<Record<string, boolean>>({});
  const [progressMap, setProgressMap] = useState<Record<string, any>>({});

  const otherVideos = Array.isArray(videos)
    ? videos.filter((v) => v._id !== currentVideoId)
    : [];

  useEffect(() => {
    const loadProg = () => {
      const map: Record<string, any> = {};
      otherVideos.forEach((vid) => {
        try {
          const stored = localStorage.getItem(`video-progress-${vid._id}`);
          if (stored) {
            const p = JSON.parse(stored);
            if (p && (p.percent || p.progress)) map[vid._id] = p;
          }
        } catch { }
      });
      setProgressMap((prev) => ({ ...prev, ...map }));

      const uid =
        user?._id ||
        (typeof window !== "undefined"
          ? JSON.parse(localStorage.getItem("user") || "{}")?._id
          : null);
      if (uid) {
        fetch(`${BACKEND_URL}/history/all-progress/${uid}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data && typeof data === "object") {
              setProgressMap((prev) => ({ ...prev, ...data }));
            }
          })
          .catch(() => { });
      }
    };

    loadProg();

    const handleProgressUpdate = (e: any) => {
      if (e.detail?.videoId) {
        setProgressMap((prev) => ({
          ...prev,
          [e.detail.videoId]: e.detail,
        }));
      }
    };

    window.addEventListener("yourtube:progress-updated", handleProgressUpdate);
    return () => {
      window.removeEventListener("yourtube:progress-updated", handleProgressUpdate);
    };
  }, [otherVideos.map((v) => v._id).join(","), user?._id]);

  useEffect(() => {
    if (otherVideos.length === 0) return;
    otherVideos.forEach((vid) => {
      if (durations[vid._id] !== undefined) return;
      fetch(`${BACKEND_URL}/video/metadata/${vid._id}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((meta) => {
          if (meta && typeof meta.duration === "number") {
            setDurations((prev) => ({ ...prev, [vid._id]: meta.duration }));
          }
        })
        .catch(() => { });
    });
  }, [otherVideos.map((v) => v._id).join(",")]);

  // Reserve clean right-hand recommendation rail space when only 1 video exists on platform
  if (otherVideos.length === 0) {
    return <div className="space-y-3" aria-label="Recommended videos" />;
  }

  const filteredVideos =
    filterMode === "channel" && currentChannel
      ? otherVideos.filter((v) => v.videochanel === currentChannel)
      : otherVideos;

  return (
    <div className="space-y-3">
      {/* Real YouTube Sidebar Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setFilterMode("all")}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${filterMode === "all"
            ? "bg-black text-white dark:bg-white dark:text-black"
            : "bg-gray-100 text-gray-800 hover:bg-gray-200 dark:bg-[#272727] dark:text-[#f1f1f1] dark:hover:bg-[#3f3f3f]"
            }`}
        >
          All
        </button>
        {currentChannel && (
          <button
            type="button"
            onClick={() => setFilterMode("channel")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${filterMode === "channel"
              ? "bg-black text-white dark:bg-white dark:text-black"
              : "bg-gray-100 text-gray-800 hover:bg-gray-200 dark:bg-[#272727] dark:text-[#f1f1f1] dark:hover:bg-[#3f3f3f]"
              }`}
          >
            From {currentChannel}
          </button>
        )}
      </div>

      {filteredVideos.map((video) => {
        const videoSrc = video.filepath
          ? `${BACKEND_URL}/${video.filepath.replace(/\\/g, "/")}`
          : "/video/vdo.mp4";
        const durBadge = formatDurationBadge(durations[video._id] || 0);
        const pData = progressMap[video._id];
        const pPercent =
          pData?.percent !== undefined
            ? Number(pData.percent)
            : pData?.progress && durations[video._id]
              ? (Number(pData.progress) / durations[video._id]) * 100
              : 0;
        const pCompleted = Boolean(pData?.completed);

        return (
          <div key={video._id} className="flex gap-2 group items-start justify-between">
            <Link
              href={`/watch/${video._id}`}
              className="flex gap-2.5 flex-1 min-w-0"
            >
              <div className="relative w-36 sm:w-[168px] aspect-video bg-gray-200 dark:bg-[#1f1f1f] rounded-lg overflow-hidden shrink-0">
                {!thumbFallbacks[video._id] ? (
                  <img
                    src={`${BACKEND_URL}/video/thumbnail/${video._id}?time=2&hd=1`}
                    alt={video.videotitle}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    onError={() =>
                      setThumbFallbacks((prev) => ({ ...prev, [video._id]: true }))
                    }
                  />
                ) : (
                  <video
                    src={videoSrc}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    muted
                    preload="metadata"
                  />
                )}
                {durBadge && (
                  <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/85 text-white text-[11px] font-semibold font-mono leading-none z-10">
                    {durBadge}
                  </span>
                )}
                {(video?.isPremium || video?.isCourse) && (
                  <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-amber-500/95 text-black text-[10px] font-bold uppercase tracking-tight leading-none z-10">
                    {video?.isCourse ? "Course" : video?.requiredPlan || "Premium"}
                  </span>
                )}
                {/* YouTube-style Watch Progress Red Bar */}
                {pPercent > 0 && (
                  <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/50 z-20 overflow-hidden pointer-events-none">
                    <div
                      className="h-full bg-[#ff0000] transition-all duration-300"
                      style={{
                        width: pCompleted ? "100%" : `${Math.min(99, Math.max(3, pPercent))}%`,
                      }}
                    />
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-sm leading-snug line-clamp-2 text-gray-900 dark:text-[#f1f1f1] group-hover:text-blue-600 dark:group-hover:text-white transition-colors">
                  {cleanVideoTitle(video.videotitle)}
                </h3>
                <p className="text-xs text-gray-500 dark:text-[#aaaaaa] mt-1 truncate">
                  {video.videochanel}
                </p>
                <p className="text-xs text-gray-500 dark:text-[#aaaaaa]">
                  {video.views?.toLocaleString() || 0} views •{" "}
                  {formatTimeAgo(video.createdAt)}
                </p>
              </div>
            </Link>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-gray-400 hover:text-gray-700 dark:hover:text-white rounded-full opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity shrink-0"
                >
                  <MoreVertical className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={() => downloadVideo(video)}
                  disabled={downloadingId === video._id}
                >
                  <DownloadIcon className="w-4 h-4 mr-2 text-blue-500" />
                  Download video
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        );
      })}

      <SubscriptionModal
        isOpen={isSubModalOpen}
        onClose={() => setIsSubModalOpen(false)}
        userId={user?._id}
        currentPlan={user?.subscription?.plan || "Free"}
        isExpired={user?.subscription?.status === "expired"}
        expiresAt={user?.subscription?.expiresAt}
        onPlanUpdated={(updatedUser?: any) => {
          if (updatedUser) login(updatedUser, updatedUser?.theme);
        }}
      />
    </div>
  );
}
