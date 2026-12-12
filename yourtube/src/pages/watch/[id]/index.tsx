import Comments from "@/components/Comments";
import RelatedVideos from "@/components/RelatedVideos";
import VideoInfo from "@/components/VideoInfo";
import Videopplayer from "@/components/Videopplayer";
import axiosInstance from "@/lib/axiosinstance";
import { useUser } from "@/lib/AuthContext";
import { useRouter } from "next/router";
import React, { useEffect, useRef, useState } from "react";

const WatchPage = () => {
  const router = useRouter();
  const { id } = router.query;
  const { user } = useUser();

  const [videos, setvideo] = useState<any>(null);
  const [video, setvide] = useState<any>(null);
  const [loading, setloading] = useState(true);
  const [isTheaterMode, setIsTheaterMode] = useState(false);

  // Guard to ensure the view increments once per video loaded
  const viewCounted = useRef(false);

  useEffect(() => {
    viewCounted.current = false;

    const fetchvideo = async () => {
      if (!id || typeof id !== "string") return;
      try {
        const res = await axiosInstance.get("/video/getall");
        const foundVideo = res.data?.filter((vid: any) => vid._id === id);
        const currentVid = foundVideo?.[0] || null;
        setvideo(currentVid);
        setvide(res.data);

        // Real-time: automatically increment view count on opening the video
        if (currentVid && !viewCounted.current) {
          viewCounted.current = true;
          try {
            const viewRes = await axiosInstance.put(`/video/view/${id}`);
            if (viewRes.data?.views !== undefined) {
              const updatedViews = viewRes.data.views;
              setvideo((prev: any) =>
                prev ? { ...prev, views: updatedViews } : prev
              );
              if (typeof window !== "undefined") {
                window.dispatchEvent(
                  new CustomEvent("yourtube:view-updated", {
                    detail: { videoId: id, views: updatedViews },
                  })
                );
              }
            }

            // Always record in watch history for logged-in user
            const currentUid =
              user?._id ||
              user?.id ||
              (typeof window !== "undefined"
                ? JSON.parse(localStorage.getItem("user") || "{}")?._id
                : null);

            if (currentUid) {
              await axiosInstance.post(`/history/${id}`, { userId: currentUid });
              if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("yourtube:history-updated"));
              }
            }
          } catch (vErr) {
            console.error("View update error:", vErr);
          }
        }
      } catch (error) {
        console.log(error);
      } finally {
        setloading(false);
      }
    };
    fetchvideo();
  }, [id, user?._id]);

  const handleVideoWatched = async () => {
    if (!id || typeof id !== "string") return;
    try {
      if (!viewCounted.current) {
        viewCounted.current = true;
        const res = await axiosInstance.put(`/video/view/${id}`);
        if (res.data?.views !== undefined) {
          const updatedViews = res.data.views;
          setvideo((prev: any) => ({
            ...prev,
            views: updatedViews,
          }));
          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("yourtube:view-updated", {
                detail: { videoId: id, views: updatedViews },
              })
            );
          }
        }
      }

      const currentUid =
        user?._id ||
        user?.id ||
        (typeof window !== "undefined"
          ? JSON.parse(localStorage.getItem("user") || "{}")?._id
          : null);

      if (currentUid) {
        await axiosInstance.post(`/history/${id}`, { userId: currentUid });
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("yourtube:history-updated"));
        }
      }
    } catch (error) {
      console.error("Error updating views/history:", error);
    }
  };

  const currentIndex = Array.isArray(video)
    ? video.findIndex((v: any) => v._id === id)
    : -1;

  const nextVideoItem =
    Array.isArray(video) && video.length > 0
      ? currentIndex !== -1 && currentIndex + 1 < video.length
        ? video[currentIndex + 1]
        : video[0]
      : null;

  const handleNextVideo = () => {
    if (nextVideoItem) {
      viewCounted.current = false;
      router.push(`/watch/${nextVideoItem._id}`);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 p-8 text-xl text-center w-full min-h-screen bg-white dark:bg-[#0f0f0f] flex items-center justify-center">
        <p className="text-gray-500">Loading...</p>
      </div>
    );
  }

  if (!videos) {
    return (
      <div className="flex-1 p-8 text-xl text-center w-full min-h-screen bg-white dark:bg-[#0f0f0f] flex items-center justify-center">
        <p className="text-gray-500">Video not found</p>
      </div>
    );
  }

  // Calculate decimal threshold from user preference (default 90% = 0.9)
  const userThreshold = user?.completionThreshold
    ? user.completionThreshold / 100
    : 0.9;

  return (
    <div className="min-h-screen bg-white dark:bg-[#0f0f0f] transition-colors duration-300">
      {/* Theater Mode: Full-width stage across the top of page */}
      {isTheaterMode && (
        <div className="w-full bg-black py-2 mb-4 flex justify-center">
          <div className="w-full max-w-[1640px] px-2 sm:px-6">
            <Videopplayer
              video={videos}
              nextVideo={nextVideoItem}
              onVideoStart={handleVideoWatched}
              onNextVideo={handleNextVideo}
              completionThreshold={userThreshold}
              isTheaterMode={isTheaterMode}
              onToggleTheaterMode={() => setIsTheaterMode(!isTheaterMode)}
            />
          </div>
        </div>
      )}

      {/* Authentic YouTube Watch Page Container (~72% large player + fixed right recommendation rail) */}
      <div className="max-w-[1720px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6">
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          <div className="flex-1 min-w-0 w-full space-y-4">
            {/* Standard Mode: Large 16:9 YouTube Player */}
            {!isTheaterMode && (
              <Videopplayer
                video={videos}
                nextVideo={nextVideoItem}
                onVideoStart={handleVideoWatched}
                onNextVideo={handleNextVideo}
                completionThreshold={userThreshold}
                isTheaterMode={isTheaterMode}
                onToggleTheaterMode={() => setIsTheaterMode(!isTheaterMode)}
              />
            )}
            <VideoInfo video={videos} />
            <Comments videoId={id} />
          </div>
          <div className="w-full lg:w-[360px] xl:w-[402px] shrink-0 space-y-3">
            <RelatedVideos
              videos={video}
              currentVideoId={videos._id}
              currentChannel={videos.videochanel}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default WatchPage;
