"use client";

import React, { useState, useEffect } from "react";
import { formatTimeAgo, cleanVideoTitle } from "@/lib/formatDate";
import {
  ThumbsUp,
  ThumbsDown,
  Share2,
  Sparkles,
  Download as DownloadIcon,
  MoreHorizontal,
  Bookmark,
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  Loader2,
  Zap,
  Flag,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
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

interface VideoInfoProps {
  video: {
    _id: string;
    videotitle: string;
    videochanel: string;
    views: number;
    Like: number;
    uploader?: string;
    uploaderImage?: string;
    createdAt?: string;
    description?: string;
  };
}

export default function VideoInfo({ video }: VideoInfoProps) {
  const { user, openLoginModal } = useUser();
  const [likes, setLikes] = useState<number>(video?.Like || 0);
  const [isLiked, setIsLiked] = useState<boolean>(false);
  const [isDisliked, setIsDisliked] = useState<boolean>(false);
  const [isSaved, setIsSaved] = useState<boolean>(false);
  const [isSubscribed, setIsSubscribed] = useState<boolean>(false);
  const [subscribers, setSubscribers] = useState<number>(0);
  const [channelData, setChannelData] = useState<any>(null);
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState<boolean>(false);

  // Download state
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [quotaInfo, setQuotaInfo] = useState<any>(null);
  const [isSubscriptionModalOpen, setIsSubscriptionModalOpen] = useState(false);

  // Fetch quota on load or when user changes
  const fetchQuota = async () => {
    if (user?._id) {
      try {
        const res = await axiosInstance.get(`/download/quota/${user._id}`);
        setQuotaInfo(res.data);
      } catch (err) {
        console.error("Error fetching quota:", err);
      }
    }
  };

  const fetchChannelData = async () => {
    const channelIdentifier = video?.uploader || video?.videochanel || "My Channel";
    try {
      const res = await axiosInstance.get(
        `/user/channel-info/${encodeURIComponent(channelIdentifier)}`
      );
      if (res.data) {
        setChannelData(res.data);
        setSubscribers(res.data.subscribers ?? 0);
      }
    } catch (err) {
      console.error("Error fetching channel info:", err);
    }
  };

  useEffect(() => {
    setLikes(video?.Like || 0);
  }, [video?._id, video?.Like]);

  useEffect(() => {
    fetchQuota();
    fetchChannelData();

    if (user?._id && video?._id) {
      axiosInstance
        .get(`/like/${user._id}`)
        .then((res) => {
          const matched = (res.data || []).some(
            (item: any) => (item.videoid?._id || item.videoid) === video._id
          );
          setIsLiked(matched);
        })
        .catch(() => { });
      axiosInstance
        .get(`/watch/${user._id}`)
        .then((res) => {
          const matched = (res.data || []).some(
            (item: any) => (item.videoid?._id || item.videoid) === video._id
          );
          setIsSaved(matched);
        })
        .catch(() => { });

      // Check user subscription status
      axiosInstance
        .get(`/user/${user._id}`)
        .then((res) => {
          if (res.data?.subscribedChannels) {
            const targetId = channelData?._id || video?.uploader;
            const matched = res.data.subscribedChannels.some(
              (ch: any) =>
                (ch?._id || ch)?.toString() === targetId?.toString() ||
                ch?.channelname === (video?.videochanel || "My Channel")
            );
            setIsSubscribed(matched);
          }
        })
        .catch(() => { });
    } else {
      setIsLiked(false);
      setIsSaved(false);
      setIsSubscribed(false);
    }
  }, [video?._id, video?.uploader, user?._id, channelData?._id]);

  useEffect(() => {
    const onDownloadUpdated = () => fetchQuota();
    window.addEventListener("yourtube:download-updated", onDownloadUpdated);
    return () => window.removeEventListener("yourtube:download-updated", onDownloadUpdated);
  }, [user?._id]);

  const handleLike = async () => {
    if (!user?._id) {
      toast.info("Please sign in to like videos.");
      openLoginModal?.();
      return;
    }
    try {
      if (isDisliked) {
        setIsDisliked(false);
      }
      const res = await axiosInstance.post(`/like/${video._id}`, {
        userId: user._id,
      });
      if (res.data.liked) {
        setIsLiked(true);
        setLikes((prev) => prev + 1);
      } else {
        setIsLiked(false);
        setLikes((prev) => Math.max(0, prev - 1));
      }
    } catch (err) {
      console.error("Error liking video:", err);
    }
  };

  const handleDislike = () => {
    if (!user?._id) {
      toast.info("Please sign in to react to videos.");
      openLoginModal?.();
      return;
    }
    if (isLiked) {
      handleLike();
    }
    setIsDisliked(!isDisliked);
    if (!isDisliked) {
      toast.info("Feedback shared with creator");
    }
  };

  const handleShare = () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      toast.success("Link copied to clipboard!");
    } else {
      toast.info("Share URL: " + url);
    }
  };

  const handleRemix = () => {
    toast.info("YouTube Remix / AI features active for this video!");
  };

  const handleWatchLater = async () => {
    if (!user?._id) {
      toast.info("Please sign in to save videos to Watch later.");
      openLoginModal?.();
      return;
    }
    try {
      const res = await axiosInstance.post(`/watch/${video._id}`, {
        userId: user._id,
      });
      setIsSaved(res.data.watchlater);
      if (res.data.watchlater) {
        toast.success("Saved to Watch later");
      } else {
        toast.info("Removed from Watch later");
      }
    } catch (err) {
      console.error("Error toggling watch later:", err);
    }
  };

  const handleSubscribe = async () => {
    if (!user?._id) {
      openLoginModal?.();
      return;
    }
    const channelTarget =
      channelData?._id || video.uploader || video.videochanel || "My Channel";
    try {
      const res = await axiosInstance.post("/user/subscribe", {
        userId: user._id,
        channelId: channelTarget,
      });
      if (res.status === 200) {
        setIsSubscribed(res.data.subscribed);
        setSubscribers(res.data.subscribers);
        if (res.data.subscribed) {
          toast.success(`Subscribed to ${video.videochanel || "channel"}!`);
        } else {
          toast.info(`Unsubscribed from ${video.videochanel || "channel"}`);
        }
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("yourtube:subscription-changed", {
              detail: {
                channelId: res.data.channelId,
                subscribed: res.data.subscribed,
                subscribers: res.data.subscribers,
              },
            })
          );
        }
      }
    } catch (err) {
      console.error("Error toggling subscription:", err);
    }
  };

  const handleDownload = async () => {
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
          toast.info("Re-downloading within 24h grace period without consuming daily quota!");
        } else {
          toast.success(
            `Download started! (${authRes.data.remainingQuota} remaining today on ${authRes.data.plan} plan)`
          );
        }

        const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";
        const fileUrl = `${backendUrl}${authRes.data.downloadUrl}`;

        const link = document.createElement("a");
        link.href = fileUrl;
        link.setAttribute("download", `${cleanVideoTitle(video.videotitle) || "video"}.mp4`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        setDownloadSuccess(true);
        setTimeout(() => setDownloadSuccess(false), 3000);
        fetchQuota();
        window.dispatchEvent(new CustomEvent("yourtube:download-updated"));
      }
    } catch (err: any) {
      console.error("Download error:", err);
      const code = err.response?.data?.code;
      const msg = err.response?.data?.message || "Failed to initiate download";

      if (code === "QUOTA_EXCEEDED") {
        toast.error(msg, {
          action: {
            label: "Upgrade Plan",
            onClick: () => setIsSubscriptionModalOpen(true),
          },
        });
        setIsSubscriptionModalOpen(true);
      } else if (code === "SUBSCRIPTION_EXPIRED") {
        toast.error(msg, {
          action: {
            label: "Renew Plan",
            onClick: () => setIsSubscriptionModalOpen(true),
          },
        });
        setIsSubscriptionModalOpen(true);
      } else {
        toast.error(msg);
      }
    } finally {
      setIsDownloading(false);
    }
  };

  useEffect(() => {
    const fetchUser = async () => {
      if (user?._id) {
        try {
          const res = await axiosInstance.get(`/user/${user._id}`);
          if (res.data && video.uploader) {
            setIsSubscribed(res.data.subscribedChannels?.includes(video.uploader));
          }
        } catch (err) {
          console.error("Error fetching user data", err);
        }
      }
    };
    fetchUser();
  }, [user?._id, video.uploader]);

  const remainingQuota = quotaInfo?.remainingQuota ?? 1;
  const dailyLimit = quotaInfo?.dailyQuotaLimit ?? 1;
  const currentPlan = quotaInfo?.plan || "Free";

  const formattedLikeCount = likes > 0 ? likes.toLocaleString() : "Like";

  return (
    <div className="space-y-3 font-sans">
      {/* 1. Video Title (Bold, Authentic YouTube style) */}
      <h1 className="text-xl sm:text-[20px] font-bold tracking-tight text-gray-900 dark:text-white leading-snug">
        {cleanVideoTitle(video?.videotitle)}
      </h1>

      {/* 2. Channel info and Right Action Buttons (Matching real YouTube Screenshot) */}
      <div className="flex flex-wrap items-center justify-between gap-y-3 gap-x-4">
        {/* Left: Channel Avatar, Name, Verified Badge, Subscribers, Subscribe Button */}
        <div className="flex items-center gap-3">
          <Avatar className="w-10 h-10 ring-1 ring-black/10 dark:ring-white/10 shrink-0">
            {video?.uploaderImage ? (
              <AvatarImage src={video.uploaderImage} alt={video.videochanel} />
            ) : null}
            <AvatarFallback className="bg-gradient-to-tr from-rose-500 to-indigo-600 font-bold text-sm text-white">
              {(video?.videochanel?.[0] || "M").toUpperCase()}
            </AvatarFallback>
          </Avatar>

          <div className="min-w-0 pr-1">
            <div className="flex items-center gap-1.5 leading-tight">
              <h3 className="font-semibold text-[15px] text-gray-900 dark:text-white hover:text-black dark:hover:text-gray-200 cursor-pointer truncate">
                {video?.videochanel || "My Channel"}
              </h3>
              {/* Verified checkmark badge */}
              <span title="Verified channel" className="inline-flex items-center text-gray-500 dark:text-[#aaa] shrink-0">
                <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1.2 14.2l-3.5-3.5 1.4-1.4 2.1 2.1 5.6-5.6 1.4 1.4-7 7z" />
                </svg>
              </span>
            </div>
            <p className="text-xs text-gray-500 dark:text-[#aaaaaa] mt-0.5">
              {subscribers === 1
                ? "1 subscriber"
                : `${subscribers.toLocaleString()} subscribers`}
            </p>
          </div>

          {/* Real YouTube Subscribe Pill */}
          <button
            type="button"
            onClick={handleSubscribe}
            className={`ml-2 rounded-full font-semibold px-4 py-2 text-sm transition-all cursor-pointer select-none shrink-0 ${isSubscribed
                ? "bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 text-gray-900 dark:text-white flex items-center gap-1.5"
                : "bg-black text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 shadow-sm"
              }`}
          >
            {isSubscribed ? (
              <>
                <BellRing className="w-4 h-4 text-gray-700 dark:text-white" />
                <span>Subscribed</span>
              </>
            ) : (
              "Subscribe"
            )}
          </button>
        </div>

        {/* Right Action Buttons Pill Bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          {/* Combined Like / Dislike Pill */}
          <div className="inline-flex items-center h-9 rounded-full bg-black/5 dark:bg-white/10 hover:dark:bg-white/[0.14] text-gray-900 dark:text-white text-sm font-medium transition-colors overflow-hidden shrink-0">
            {/* Like */}
            <button
              type="button"
              onClick={handleLike}
              className={`flex items-center gap-2 pl-3.5 pr-3 h-full hover:bg-black/5 hover:dark:bg-white/10 transition-colors cursor-pointer ${isLiked ? "text-blue-600 dark:text-blue-400 font-semibold" : ""
                }`}
              title="I like this"
            >
              <ThumbsUp
                className={`w-4 h-4 ${isLiked ? "fill-current" : ""}`}
              />
              <span>{formattedLikeCount}</span>
            </button>

            {/* Vertical Divider */}
            <div className="w-[1px] h-5 bg-gray-300 dark:bg-white/20" />

            {/* Dislike */}
            <button
              type="button"
              onClick={handleDislike}
              className={`flex items-center px-3 h-full hover:bg-black/5 hover:dark:bg-white/10 transition-colors cursor-pointer ${isDisliked ? "text-red-500 font-semibold" : ""
                }`}
              title="I dislike this"
            >
              <ThumbsDown
                className={`w-4 h-4 ${isDisliked ? "fill-current" : ""}`}
              />
            </button>
          </div>

          {/* Share Pill */}
          <button
            type="button"
            onClick={handleShare}
            className="flex items-center gap-2 px-3.5 h-9 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 hover:dark:bg-white/[0.14] text-gray-900 dark:text-white text-sm font-medium transition-colors cursor-pointer shrink-0"
            title="Share video"
          >
            <Share2 className="w-4 h-4" />
            <span className="hidden xs:inline">Share</span>
          </button>

          {/* Remix / AI Sparkle Pill */}
          <button
            type="button"
            onClick={handleRemix}
            className="flex items-center justify-center w-9 h-9 sm:w-auto sm:px-3.5 sm:gap-1.5 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 hover:dark:bg-white/[0.14] text-gray-900 dark:text-white text-sm font-medium transition-colors cursor-pointer shrink-0"
            title="Remix video"
          >
            <Sparkles className="w-4 h-4 text-purple-500 dark:text-purple-400" />
            <span className="hidden sm:inline">Remix</span>
          </button>

          {/* Download Pill */}
          <button
            type="button"
            onClick={handleDownload}
            disabled={isDownloading}
            className={`flex items-center justify-center w-9 h-9 sm:w-auto sm:px-3.5 sm:gap-1.5 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 hover:dark:bg-white/[0.14] text-gray-900 dark:text-white text-sm font-medium transition-colors cursor-pointer shrink-0 ${downloadSuccess
                ? "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300"
                : ""
              }`}
            title={`Download (${remainingQuota}/${dailyLimit} daily quota remaining on ${currentPlan} plan)`}
          >
            {isDownloading ? (
              <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
            ) : downloadSuccess ? (
              <Check className="w-4 h-4 text-green-500" />
            ) : (
              <DownloadIcon className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">
              {isDownloading ? "Saving..." : "Download"}
            </span>
          </button>

          {/* More Options Pill (...) */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex items-center justify-center w-9 h-9 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 hover:dark:bg-white/[0.14] text-gray-900 dark:text-white transition-colors cursor-pointer shrink-0"
                title="More actions"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-52 rounded-xl bg-white dark:bg-[#282828] border-gray-200 dark:border-white/10 shadow-2xl p-1.5 text-sm"
            >
              <DropdownMenuItem
                onClick={handleWatchLater}
                className="cursor-pointer gap-2 py-2 rounded-lg"
              >
                <Bookmark
                  className={`w-4 h-4 ${isSaved ? "fill-current text-blue-500" : ""}`}
                />
                <span>{isSaved ? "Remove from Watch later" : "Save to Watch later"}</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={handleShare}
                className="cursor-pointer gap-2 py-2 rounded-lg"
              >
                <Share2 className="w-4 h-4" />
                <span>Copy video link</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => toast.info("Video reported for review.")}
                className="cursor-pointer gap-2 py-2 rounded-lg text-red-600 dark:text-red-400"
              >
                <Flag className="w-4 h-4" />
                <span>Report video</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* 3. Description Box (Only displays real metadata and real creator description if provided) */}
      <div
        onClick={() => {
          if (video?.description) setIsDescriptionExpanded(!isDescriptionExpanded);
        }}
        className={`bg-black/5 dark:bg-white/10 rounded-xl p-3 text-sm text-gray-900 dark:text-white transition-colors ${
          video?.description ? "cursor-pointer hover:bg-black/[0.08] hover:dark:bg-white/[0.14]" : ""
        } select-none`}
      >
        {/* Top metadata stats row */}
        <div className="font-semibold text-gray-900 dark:text-white flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] sm:text-sm">
          <span>{video?.views?.toLocaleString() || 0} views</span>
          <span>{formatTimeAgo(video?.createdAt)}</span>
          {quotaInfo && (
            <span className="text-xs font-normal text-blue-600 dark:text-blue-400 ml-auto flex items-center gap-1">
              <Zap className="w-3 h-3" />
              Plan: {currentPlan} ({remainingQuota} dl left)
            </span>
          )}
        </div>

        {/* Description body - blank if no creator description is written */}
        {video?.description ? (
          <div className="text-gray-800 dark:text-gray-200 text-xs sm:text-[13px] leading-relaxed mt-1.5">
            <p className={isDescriptionExpanded ? "whitespace-pre-line" : "line-clamp-2"}>
              {video.description}
            </p>
            {isDescriptionExpanded && (
              <div className="mt-2 pt-2 border-t border-black/10 dark:border-white/10">
                <span className="text-gray-900 dark:text-white font-semibold hover:underline block">
                  Show less
                </span>
              </div>
            )}
          </div>
        ) : null}
      </div>

      {/* Subscription Modal for Upgrade / Quota Exceeded */}
      <SubscriptionModal
        isOpen={isSubscriptionModalOpen}
        onClose={() => setIsSubscriptionModalOpen(false)}
        userId={user?._id}
        currentPlan={currentPlan}
        isExpired={quotaInfo?.isExpired}
        expiresAt={quotaInfo?.expiresAt}
        quotaInfo={quotaInfo}
        onPlanUpdated={fetchQuota}
      />
    </div>
  );
}
