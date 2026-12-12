import React, { useEffect, useState } from "react";
import Videocard from "./videocard";
import axiosInstance from "@/lib/axiosinstance";
import { useUser } from "@/lib/AuthContext";

interface VideogridProps {
  activeCategory?: string;
}

const Videogrid = ({ activeCategory = "All" }: VideogridProps) => {
  const { user } = useUser();
  const [videos, setvideo] = useState<any[]>([]);
  const [loading, setloading] = useState(true);
  const [progressMap, setProgressMap] = useState<Record<string, any>>({});

  const fetchProgress = async () => {
    const uid =
      user?._id ||
      user?.id ||
      (typeof window !== "undefined"
        ? JSON.parse(localStorage.getItem("user") || "{}")?._id
        : null);

    if (!uid) return;

    try {
      const res = await axiosInstance.get(`/history/all-progress/${uid}`);
      if (res.data && typeof res.data === "object") {
        setProgressMap(res.data);
      }
    } catch (e) {
      // Non-blocking
    }
  };

  const fetchvideo = async () => {
    try {
      const res = await axiosInstance.get("/video/getall");
      if (Array.isArray(res.data)) {
        setvideo(res.data);
      } else if (Array.isArray(res.data?.videos)) {
        setvideo(res.data.videos);
      } else if (Array.isArray(res.data?.data)) {
        setvideo(res.data.data);
      } else {
        setvideo([]);
      }
    } catch (error) {
      console.log("VIDEO FETCH ERROR:", error);
      setvideo([]);
    } finally {
      setloading(false);
    }
  };

  useEffect(() => {
    fetchvideo();
    fetchProgress();

    const handleUploadSuccess = () => {
      fetchvideo();
      fetchProgress();
    };

    const handleViewUpdated = (e: any) => {
      const { videoId, views } = e.detail || {};
      if (videoId && views !== undefined) {
        setvideo((prev) =>
          prev.map((v) => (v._id === videoId ? { ...v, views } : v))
        );
      } else {
        fetchvideo();
      }
    };

    const handleProgressUpdated = (e: any) => {
      const { videoId, progress, duration, percent, completed } = e.detail || {};
      if (videoId) {
        setProgressMap((prev) => ({
          ...prev,
          [videoId]: { progress, duration, percent, completed },
        }));
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("yourtube:video-uploaded", handleUploadSuccess);
      window.addEventListener("yourtube:view-updated", handleViewUpdated);
      window.addEventListener("yourtube:progress-updated", handleProgressUpdated);
      window.addEventListener("yourtube:history-updated", fetchProgress);
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("yourtube:video-uploaded", handleUploadSuccess);
        window.removeEventListener("yourtube:view-updated", handleViewUpdated);
        window.removeEventListener("yourtube:progress-updated", handleProgressUpdated);
        window.removeEventListener("yourtube:history-updated", fetchProgress);
      }
    };
  }, [user?._id]);

  const filteredVideos = videos.filter((video) => {
    if (!activeCategory || activeCategory === "All") return true;
    const cat = activeCategory.toLowerCase();
    const title = (video.videotitle || "").toLowerCase();
    const channel = (video.videochanel || "").toLowerCase();
    return title.includes(cat) || channel.includes(cat);
  });

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4 gap-x-4 gap-y-8 py-4">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="animate-pulse space-y-3">
            <div className="aspect-video bg-gray-200 dark:bg-[#272727] rounded-xl" />
            <div className="flex gap-3">
              <div className="w-9 h-9 rounded-full bg-gray-200 dark:bg-[#272727] shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-gray-200 dark:bg-[#272727] rounded w-3/4" />
                <div className="h-3 bg-gray-200 dark:bg-[#272727] rounded w-1/2" />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (filteredVideos.length === 0) {
    return (
      <div className="py-20 text-center">
        <p className="text-gray-500 dark:text-gray-400 text-base">
          No videos found for "{activeCategory}".
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4 gap-x-4 gap-y-8 py-2">
      {filteredVideos.map((video: any) => (
        <Videocard
          key={video._id}
          video={video}
          progressData={progressMap[video._id]}
        />
      ))}
    </div>
  );
};

export default Videogrid;
