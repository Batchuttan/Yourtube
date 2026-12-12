import React, { useEffect, useState } from "react";
import Link from "next/link";
import { formatTimeAgo, cleanVideoTitle } from "@/lib/formatDate";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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

const SearchResult = ({ query }: any) => {
  const { user } = useUser();
  const { downloadVideo, downloadingId, isSubModalOpen, setIsSubModalOpen } = useDownload();
  if (!query.trim()) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">
          Enter a search term to find videos and channels.
        </p>
      </div>
    );
  }
  const [video, setvideos] = useState<any>(null);
  const fetchVideos = async () => {
    try {
      const res = await fetch("http://localhost:5000/video/getall");
      const allVideos = await res.json();
      let results = allVideos.filter(
        (vid: any) =>
          vid.videotitle.toLowerCase().includes(query.toLowerCase()) ||
          vid.videochanel.toLowerCase().includes(query.toLowerCase())
      );
      setvideos(results);
    } catch (error) {
      console.error("Failed to fetch videos:", error);
      setvideos([]);
    }
  };
  useEffect(() => {
    fetchVideos();
  }, [query]);
  if (!video) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-semibold mb-2">No results found</h2>
        <p className="text-gray-600">
          Try different keywords or remove search filters
        </p>
      </div>
    );
  }
  const hasResults = video ? video.length > 0 : true;
  if (!hasResults) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-semibold mb-2">No results found</h2>
        <p className="text-gray-600">
          Try different keywords or remove search filters
        </p>
      </div>
    );
  }
  const backendUrl =
    process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";
  return (
    <div className="space-y-6">
      {/* Video Results */}
      {video.length > 0 && (
        <div className="space-y-4">
          {video.map((video: any) => (
            <div key={video._id} className="flex flex-col sm:flex-row gap-3 sm:gap-4 group items-start">
              <Link href={`/watch/${video._id}`} className="w-full sm:w-64 md:w-80 flex-shrink-0">
                <div className="relative w-full aspect-video bg-gray-100 dark:bg-gray-800 rounded-xl overflow-hidden">
                  <img
                    src={`${backendUrl}/video/thumbnail/${video._id}?time=2&hd=1`}
                    alt={cleanVideoTitle(video.videotitle)}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = "none";
                    }}
                  />
                </div>
              </Link>

              <div className="flex-1 min-w-0 py-0.5 sm:py-1 w-full">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/watch/${video._id}`} className="min-w-0 flex-1">
                    <h3 className="font-medium text-base sm:text-lg line-clamp-2 group-hover:text-blue-600 mb-1.5">
                      {cleanVideoTitle(video.videotitle)}
                    </h3>
                  </Link>

                  {/* Action Menu */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="opacity-100 md:opacity-0 md:group-hover:opacity-100 h-8 w-8 text-gray-500 shrink-0"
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

                <div className="flex items-center gap-2 text-xs sm:text-sm text-gray-600 dark:text-gray-400 mb-2">
                  <span>{video.views?.toLocaleString() || 0} views</span>
                  <span>•</span>
                  <span>{formatTimeAgo(video.createdAt)}</span>
                </div>

                <Link
                  href={`/channel/${video.uploader}`}
                  className="flex items-center gap-2 mb-2 hover:text-blue-600"
                >
                  <Avatar className="w-6 h-6">
                    <AvatarImage src="/placeholder.svg?height=24&width=24" />
                    <AvatarFallback className="text-xs">
                      {(video.videochanel?.[0] || "C").toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 truncate">
                    {video.videochanel}
                  </span>
                </Link>

                {video.description ? (
                  <p className="text-xs sm:text-sm text-gray-700 dark:text-gray-300 line-clamp-2">
                    {video.description}
                  </p>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Load More Results */}
      {hasResults && (
        <div className="text-center py-8">
          <p className="text-gray-600 dark:text-gray-400 text-sm">
            Showing {video.length} results for "{query}"
          </p>
        </div>
      )}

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
};

export default SearchResult;
