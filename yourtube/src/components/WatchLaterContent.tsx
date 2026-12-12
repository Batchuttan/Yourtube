"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { formatTimeAgo, cleanVideoTitle } from "@/lib/formatDate";
import { MoreVertical, X, Clock, Play, Download as DownloadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import axiosInstance from "@/lib/axiosinstance";
import { useUser } from "@/lib/AuthContext";
import { useDownload } from "@/lib/useDownload";
import SubscriptionModal from "./SubscriptionModal";

export default function WatchLaterContent() {
  const [watchLater, setWatchLater] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { user } = useUser();
  const { downloadVideo, downloadingId, isSubModalOpen, setIsSubModalOpen } = useDownload();

  useEffect(() => {
    if (user) {
      loadWatchLater();
    }
  }, [user]);

  const loadWatchLater = async () => {
    if (!user) return;

    try {
      const watchLaterData = await axiosInstance.get(`/watch/${user?._id}`);

      setWatchLater(watchLaterData.data);
    } catch (error) {
      console.error("Error loading history:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div>Loading watch later...</div>;
  }
  const handleRemoveFromWatchLater = async (watchLaterId: string, videoId?: string) => {
    try {
      if (user?._id && videoId) {
        await axiosInstance.post(`/watch/${videoId}`, { userId: user._id });
      }
      setWatchLater((prev) => prev.filter((item) => item._id !== watchLaterId));
    } catch (error) {
      console.error("Error removing from watch later:", error);
    }
  };

  if (!user) {
    return (
      <div className="text-center py-12">
        <Clock className="w-16 h-16 mx-auto text-gray-400 mb-4" />
        <h2 className="text-xl font-semibold mb-2">Save videos for later</h2>
        <p className="text-gray-600">
          Sign in to access your Watch later playlist.
        </p>
      </div>
    );
  }

  if (watchLater.length === 0) {
    return (
      <div className="text-center py-12">
        <Clock className="w-16 h-16 mx-auto text-gray-400 mb-4" />
        <h2 className="text-xl font-semibold mb-2">No videos saved</h2>
        <p className="text-gray-600">
          Videos you save for later will appear here.
        </p>
      </div>
    );
  }
  const backendUrl =
    process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";
  const validWatchLater = watchLater.filter((item) => item?.videoid);

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-gray-600">{validWatchLater.length} videos</p>
        {validWatchLater[0]?.videoid?._id && (
          <Button asChild className="flex items-center gap-2">
            <Link href={`/watch/${validWatchLater[0].videoid._id}`}>
              <Play className="w-4 h-4" />
              Play all
            </Link>
          </Button>
        )}
      </div>

      <div className="space-y-4">
        {validWatchLater.map((item) => (
          <div key={item._id} className="flex gap-3 sm:gap-4 group items-start">
            <Link href={`/watch/${item.videoid._id}`} className="flex-shrink-0">
              <div className="relative w-32 sm:w-40 aspect-video bg-gray-100 dark:bg-gray-800 rounded-lg overflow-hidden">
                <img
                  src={`${backendUrl}/video/thumbnail/${item.videoid._id}?time=2&hd=1`}
                  alt={cleanVideoTitle(item.videoid.videotitle)}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
              </div>
            </Link>

            <div className="flex-1 min-w-0">
              <Link href={`/watch/${item.videoid._id}`}>
                <h3 className="font-medium text-sm line-clamp-2 group-hover:text-blue-600 mb-1">
                  {cleanVideoTitle(item.videoid.videotitle)}
                </h3>
              </Link>
              <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 truncate">
                {item.videoid.videochanel}
              </p>
              <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400">
                {(item.videoid.views ?? 0).toLocaleString()} views •{" "}
                {formatTimeAgo(item.videoid.createdAt)}
              </p>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="opacity-100 md:opacity-0 md:group-hover:opacity-100 h-8 w-8 shrink-0"
                >
                  <MoreVertical className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={() => downloadVideo(item.videoid)}
                  disabled={downloadingId === item.videoid?._id}
                >
                  <DownloadIcon className="w-4 h-4 mr-2 text-blue-500" />
                  Download video
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => handleRemoveFromWatchLater(item._id, item.videoid._id)}
                >
                  <X className="w-4 h-4 mr-2" />
                  Remove from Watch later
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ))}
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
    </div>
  );
}
