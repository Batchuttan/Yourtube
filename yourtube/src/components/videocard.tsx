"use client";

import Link from "next/link";
import { formatTimeAgo, cleanVideoTitle } from "@/lib/formatDate";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { useState, useEffect } from "react";
import {
  MoreVertical,
  Download,
  Bookmark,
  Share2,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";
import SubscriptionModal from "./SubscriptionModal";
import { toast } from "sonner";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";

export default function VideoCard({ video, progressData }: any) {
  const { user, openLoginModal } = useUser();
  const [duration, setDuration] = useState<number | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isSubModalOpen, setIsSubModalOpen] = useState(false);
  const [watchProgress, setWatchProgress] = useState<{
    progress: number;
    duration: number;
    percent: number;
    completed: boolean;
  } | null>(null);

  const loadProgress = () => {
    if (!video?._id) return;
    try {
      const stored = localStorage.getItem(`video-progress-${video._id}`);
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (typeof parsed === "object" && parsed !== null) {
            setWatchProgress(parsed);
            return;
          }
        } catch {
          const num = parseFloat(stored);
          if (!isNaN(num) && num > 0) {
            const pct = duration && duration > 0 ? (num / duration) * 100 : 0;
            setWatchProgress({
              progress: num,
              duration: duration || 0,
              percent: pct,
              completed: pct >= 90,
            });
            return;
          }
        }
      }
    } catch { }

    if (user?._id && video?._id) {
      axiosInstance
        .get(`/history/progress/${user._id}/${video._id}`)
        .then((res) => {
          if (res.data) {
            const p = Number(res.data.progress) || 0;
            const d = Number(res.data.duration) || duration || 0;
            const comp = Boolean(res.data.completed);
            const pct =
              Number(res.data.percent) ||
              (d > 0 ? (p / d) * 100 : 0);
            if (p > 0 || comp) {
              setWatchProgress({
                progress: p,
                duration: d,
                percent: comp ? 100 : pct,
                completed: comp,
              });
            }
          }
        })
        .catch(() => { });
    }
  };

  useEffect(() => {
    loadProgress();

    const handleProgressUpdate = (e: any) => {
      if (e.detail?.videoId === video?._id) {
        setWatchProgress({
          progress: e.detail.progress,
          duration: e.detail.duration,
          percent: e.detail.percent,
          completed: e.detail.completed,
        });
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("yourtube:progress-updated", handleProgressUpdate);
      window.addEventListener("yourtube:history-updated", loadProgress);
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("yourtube:progress-updated", handleProgressUpdate);
        window.removeEventListener("yourtube:history-updated", loadProgress);
      }
    };
  }, [video?._id, user?._id, duration]);

  const videoUrl = `${BACKEND_URL}/${video?.filepath?.replace(/\\/g, "/")}`;
  const thumbnailUrl = `${BACKEND_URL}/video/thumbnail/${video?._id}?time=2&hd=1`;

  const formatTime = (time: number) => {
    if (isNaN(time)) return "0:00";
    const minutes = Math.floor(Math.abs(time) / 60);
    const seconds = Math.floor(Math.abs(time) % 60);
    return `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
  };

  const handleLoadedMetadata = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    setDuration(e.currentTarget.duration);
  };

  const handleDownload = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user?._id) {
      toast.error("Sign in is required to download videos and enforce plan quotas.");
      openLoginModal?.();
      return;
    }

    try {
      setIsDownloading(true);
      const deviceId = localStorage.getItem("deviceId") || "device-client";
      const deviceToken = localStorage.getItem("downloadDeviceToken") || undefined;

      const authRes = await axiosInstance.post("/download/authorize", {
        videoId: video._id,
        userId: user._id,
        deviceId,
        deviceToken,
      });

      if (authRes.data?.canDownload) {
        if (authRes.data?.isDuplicate) {
          toast.info("Re-downloading within 24h grace period (0 quota consumed)!");
        } else {
          toast.success(
            `Download started! (${authRes.data.remainingQuota} remaining today on ${authRes.data.plan} plan)`
          );
        }

        const fileUrl = `${BACKEND_URL}${authRes.data.downloadUrl}`;
        const link = document.createElement("a");
        link.href = fileUrl;
        link.setAttribute("download", `${video.videotitle || "video"}.mp4`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.dispatchEvent(new CustomEvent("yourtube:download-updated"));
      }
    } catch (err: any) {
      console.error("Download error:", err);
      const code = err.response?.data?.code;
      const msg = err.response?.data?.message || "Failed to download";

      if (code === "QUOTA_EXCEEDED" || code === "SUBSCRIPTION_EXPIRED") {
        toast.error(msg);
        setIsSubModalOpen(true);
      } else {
        toast.error(msg);
      }
    } finally {
      setIsDownloading(false);
    }
  };

  const handleWatchLater = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user?._id) {
      openLoginModal?.();
      return;
    }

    try {
      const res = await axiosInstance.post(`/watch/${video._id}`, {
        userId: user._id,
      });
      if (res.data.watchlater) {
        toast.success("Saved to Watch later");
      } else {
        toast.info("Removed from Watch later");
      }
    } catch (err) {
      toast.error("Failed to update Watch later");
    }
  };

  const handleCopyLink = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const url = `${window.location.origin}/watch/${video?._id}`;
    navigator.clipboard.writeText(url);
    toast.success("Link copied to clipboard!");
  };

  const effectiveProgress = progressData || watchProgress;
  const isCompleted = Boolean(effectiveProgress?.completed);
  const currentPercent =
    effectiveProgress?.percent !== undefined
      ? Number(effectiveProgress.percent)
      : effectiveProgress?.progress && (effectiveProgress?.duration || duration)
        ? (Number(effectiveProgress.progress) / Number(effectiveProgress.duration || duration)) * 100
        : 0;

  return (
    <>
      <div className="group flex flex-col cursor-pointer">
        {/* Thumbnail Container */}
        <Link href={`/watch/${video?._id}`} className="block relative w-full aspect-video rounded-xl overflow-hidden bg-neutral-900 group-hover:rounded-none transition-all duration-200">
          <video
            src={videoUrl}
            poster={thumbnailUrl}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
            muted
            preload="metadata"
            onLoadedMetadata={handleLoadedMetadata}
          />

          <div className="absolute bottom-2 right-2 bg-black/80 text-white text-xs font-semibold px-1.5 py-0.5 rounded-md font-mono tracking-tight shadow z-10">
            {duration ? formatTime(duration) : "0:00"}
          </div>

          {(video?.isPremium || video?.isCourse) && (
            <div className="absolute top-2 left-2 bg-amber-500/95 text-black text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded shadow z-10 flex items-center gap-1">
              <span>{video?.isCourse ? "Course" : "Premium"}</span>
              {video?.requiredPlan && video.requiredPlan !== "Free" && (
                <span>• {video.requiredPlan}</span>
              )}
            </div>
          )}

          {/* YouTube-style Watch Progress Red Bar along bottom of thumbnail */}
          {currentPercent > 0 && (
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/50 z-20 overflow-hidden pointer-events-none">
              <div
                className="h-full bg-[#ff0000] transition-all duration-300"
                style={{
                  width: isCompleted ? "100%" : `${Math.min(99, Math.max(3, currentPercent))}%`,
                }}
              />
            </div>
          )}
        </Link>

        {/* Info & Avatar Row */}
        <div className="flex gap-3 pt-3 items-start justify-between">
          <Link href={`/channel/${video?.uploader || ""}`} className="shrink-0 mt-0.5">
            <Avatar className="w-9 h-9 rounded-full ring-1 ring-black/10 dark:ring-white/10 overflow-hidden">
              {video?.uploaderImage && (
                <AvatarImage src={video.uploaderImage} alt={video?.videochanel} />
              )}
              <AvatarFallback className="font-semibold text-xs bg-neutral-800 text-white">
                {video?.videochanel?.[0]?.toUpperCase() || "U"}
              </AvatarFallback>
            </Avatar>
          </Link>

          <div className="flex-1 min-w-0 pr-1">
            <Link href={`/watch/${video?._id}`} className="block">
              <h3 className="font-semibold text-[15px] leading-snug line-clamp-2 text-gray-900 dark:text-[#f1f1f1] group-hover:text-black dark:group-hover:text-white transition-colors">
                {cleanVideoTitle(video?.videotitle)}
              </h3>
            </Link>

            <Link
              href={`/channel/${video?.uploader || ""}`}
              className="text-[13px] text-gray-600 dark:text-[#aaaaaa] mt-1 hover:text-gray-900 dark:hover:text-white flex items-center gap-1 transition-colors block truncate"
            >
              <span>{video?.videochanel}</span>
            </Link>

            <p className="text-[13px] text-gray-600 dark:text-[#aaaaaa] mt-0.5 flex items-center gap-1">
              <span>{video?.views?.toLocaleString() || 0} views</span>
              <span>•</span>
              <span>{formatTimeAgo(video?.createdAt)}</span>
            </p>
          </div>

          {/* 3-dots Action Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <MoreVertical className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 bg-white dark:bg-[#282828] border-gray-200 dark:border-white/10 shadow-xl rounded-xl">
              <DropdownMenuItem onClick={handleDownload} disabled={isDownloading} className="cursor-pointer">
                {isDownloading ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin text-blue-500" />
                ) : (
                  <Download className="w-4 h-4 mr-2 text-blue-500" />
                )}
                <span>{isDownloading ? "Verifying..." : "Download video"}</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleWatchLater} className="cursor-pointer">
                <Bookmark className="w-4 h-4 mr-2 text-gray-500 dark:text-gray-300" />
                <span>Save to Watch later</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleCopyLink} className="cursor-pointer">
                <Share2 className="w-4 h-4 mr-2 text-gray-500 dark:text-gray-300" />
                <span>Copy link</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <SubscriptionModal
        isOpen={isSubModalOpen}
        onClose={() => setIsSubModalOpen(false)}
        userId={user?._id}
        currentPlan={user?.subscription?.plan || "Free"}
        isExpired={user?.subscription?.status === "expired"}
        expiresAt={user?.subscription?.expiresAt}
        onPlanUpdated={() => { }}
      />
    </>
  );
}
