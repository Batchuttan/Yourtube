"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { formatTimeAgo, cleanVideoTitle } from "@/lib/formatDate";
import { MoreVertical, X, Clock, Download as DownloadIcon } from "lucide-react";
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

export default function HistoryContent() {
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { user } = useUser();
  const { downloadVideo, downloadingId, isSubModalOpen, setIsSubModalOpen } = useDownload();

  useEffect(() => {
    if (user) {
      loadHistory();
    } else {
      setLoading(true);
    }

    const handleViewUpdated = (e: any) => {
      const { videoId, views } = e.detail || {};
      if (videoId && views !== undefined) {
        setHistory((prev) =>
          prev.map((item) =>
            item.videoid?._id === videoId
              ? { ...item, videoid: { ...item.videoid, views } }
              : item
          )
        );
      } else {
        loadHistory();
      }
    };

    const handleHistoryUpdated = () => {
      loadHistory();
    };

    if (typeof window !== "undefined") {
      window.addEventListener("yourtube:view-updated", handleViewUpdated);
      window.addEventListener("yourtube:history-updated", handleHistoryUpdated);
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("yourtube:view-updated", handleViewUpdated);
        window.removeEventListener("yourtube:history-updated", handleHistoryUpdated);
      }
    };
  }, [user]);

  const loadHistory = async () => {
    if (!user) return;

    try {
      const historyData = await axiosInstance.get(`/history/${user?._id}`);
      setHistory(historyData.data);
    } catch (error) {
      console.error("Error loading history:", error);
    } finally {
      setLoading(false);
    }
  };
  if (loading) {
    return <div>Loading history...</div>;
  }

  const handleRemoveFromHistory = async (historyId: string) => {
    try {
      await axiosInstance.delete(`/history/${historyId}`);
      setHistory(history.filter((item) => item._id !== historyId));
    } catch (error) {
      console.error("Error removing from history:", error);
    }
  };

  if (!user) {
    return (
      <div className="text-center py-12">
        <Clock className="w-16 h-16 mx-auto text-gray-400 mb-4" />
        <h2 className="text-xl font-semibold mb-2">
          Keep track of what you watch
        </h2>
        <p className="text-gray-600">
          Watch history isn't viewable when signed out.
        </p>
      </div>
    );
  }

  if (history.length === 0) {
    return (
      <div className="text-center py-12">
        <Clock className="w-16 h-16 mx-auto text-gray-400 mb-4" />
        <h2 className="text-xl font-semibold mb-2">No watch history yet</h2>
        <p className="text-gray-600">Videos you watch will appear here.</p>
      </div>
    );
  }
  const videos = "/video/vdo.mp4";
  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-gray-600">{history.length} videos</p>
      </div>

      <div className="space-y-4">
        {history.map((item) => {
          if (!item.videoid) return null;
          const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";
          return (
            <div key={item._id} className="flex gap-3 sm:gap-4 group items-start">
              <Link href={`/watch/${item.videoid._id}`} className="flex-shrink-0">
                <div className="relative w-32 sm:w-40 aspect-video bg-gray-100 dark:bg-gray-800 rounded-lg overflow-hidden">
                  <img
                    src={`${backendUrl}/video/thumbnail/${item.videoid._id}?time=2&hd=1`}
                    alt={cleanVideoTitle(item.videoid.videotitle)}
                    className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-200"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = "none";
                    }}
                  />
                  {/* Watched Progress Line */}
                  {(item.progress > 0 || item.completed || item.percent > 0) && (
                    <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/50 z-20 overflow-hidden pointer-events-none">
                      <div
                        className="h-full bg-[#ff0000] transition-all duration-300"
                        style={{
                          width: item.completed
                            ? "100%"
                            : `${Math.min(
                              99,
                              Math.max(
                                3,
                                item.percent !== undefined
                                  ? Number(item.percent)
                                  : item.duration > 0
                                    ? (Number(item.progress) / Number(item.duration)) * 100
                                    : Number(item.progress)
                              )
                            )}%`,
                        }}
                      />
                    </div>
                  )}
                </div>
              </Link>

              <div className="flex-1 min-w-0">
                <Link href={`/watch/${item.videoid._id}`}>
                  <h3 className="font-medium text-sm line-clamp-2 group-hover:text-blue-600 mb-1">
                    {cleanVideoTitle(item.videoid.videotitle)}
                  </h3>
                </Link>
                <p className="text-sm text-gray-600">
                  {item.videoid.videochanel}
                </p>
                <p className="text-sm text-gray-600">
                  {item.videoid.views?.toLocaleString() || 0} views •{" "}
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
                    onClick={() => handleRemoveFromHistory(item._id)}
                  >
                    <X className="w-4 h-4 mr-2" />
                    Remove from watch history
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        })}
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
