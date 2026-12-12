import ChannelHeader from "@/components/ChannelHeader";
import Channeltabs from "@/components/Channeltabs";
import ChannelVideos from "@/components/ChannelVideos";
import VideoUploader from "@/components/VideoUploader";
import DownloadsContent from "@/components/DownloadsContent";
import { useUser } from "@/lib/AuthContext";
import { useRouter } from "next/router";
import React, { useState, useEffect } from "react";
import axiosInstance from "@/lib/axiosinstance";

const ChannelPage = () => {
  const router = useRouter();
  const { id } = router.query;
  const { user } = useUser();
  const [channel, setChannel] = useState<any>(null);
  const [videos, setVideos] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState("videos");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id || typeof id !== "string") return;
    const fetchChannelData = async () => {
      try {
        setLoading(true);
        // Fetch channel info
        const userRes = await axiosInstance.get(`/user/${id}`);
        setChannel(userRes.data);

        // Fetch videos
        const videoRes = await axiosInstance.get("/video/getall");
        if (Array.isArray(videoRes.data)) {
          const chName = (
            userRes.data?.channelname ||
            userRes.data?.name ||
            "My Channel"
          ).toLowerCase();
          const channelVideos = videoRes.data.filter(
            (vid: any) =>
              vid.uploader === id ||
              vid.uploader?._id === id ||
              (vid.videochanel &&
                vid.videochanel.toLowerCase() === chName) ||
              (id === "6ab683de97805964d6ecda16" &&
                vid.videochanel === "My Channel")
          );
          setVideos(channelVideos);
        }
      } catch (error) {
        console.error("Error fetching channel data:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchChannelData();
  }, [id]);

  if (loading || !channel) {
    return (
      <div className="flex-1 min-h-screen bg-white dark:bg-gray-900 p-8 flex items-center justify-center">
        <p className="text-gray-500 animate-pulse">Loading channel profile...</p>
      </div>
    );
  }

  const isOwner = user?._id === id;

  return (
    <div className="flex-1 min-h-screen bg-white dark:bg-gray-900">
      <div className="max-w-7xl mx-auto">
        <ChannelHeader channel={channel} user={user} />
        <Channeltabs
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          isOwner={isOwner}
        />

        {/* Tab Content */}
        <div className="p-4 md:p-6">
          {activeTab === "downloads" ? (
            <div>
              <div className="mb-4">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                  Profile Downloads
                </h2>
                <p className="text-xs text-gray-500">
                  Manage downloaded videos and quota status associated with this profile.
                </p>
              </div>
              <DownloadsContent channelUserId={id as string} />
            </div>
          ) : (
            <>
              {isOwner && (
                <div className="pb-6">
                  <VideoUploader channelId={id as string} channelName={channel?.channelname} />
                </div>
              )}
              <ChannelVideos videos={videos} />
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChannelPage;
