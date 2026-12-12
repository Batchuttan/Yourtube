import React, { useEffect, useState } from "react";
import Videocard from "@/components/videocard";
import axiosInstance from "@/lib/axiosinstance";
import { useUser } from "@/lib/AuthContext";

export default function Subscriptions() {
  const { user } = useUser();
  const [videos, setVideos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchSubscribedVideos = async () => {
      try {
        if (!user) {
          setLoading(false);
          return;
        }

        // Get user details to get subscribed channels
        const userRes = await axiosInstance.get(`/user/${user._id}`);
        const subscribedChannels = userRes.data?.subscribedChannels || [];

        if (subscribedChannels.length === 0) {
          setLoading(false);
          return;
        }

        // Get all videos and filter by subscribed channels
        const videoRes = await axiosInstance.get("/video/getall");
        let allVideos = [];
        if (Array.isArray(videoRes.data)) allVideos = videoRes.data;
        else if (Array.isArray(videoRes.data?.videos)) allVideos = videoRes.data.videos;
        else if (Array.isArray(videoRes.data?.data)) allVideos = videoRes.data.data;

        const subIds = subscribedChannels.map((c: any) =>
          (c?._id || c)?.toString()
        );
        const subNames = subscribedChannels.map((c: any) =>
          (c?.channelname || c?.name || "").toLowerCase()
        );

        const subVideos = allVideos.filter(
          (vid: any) =>
            subIds.includes(vid.uploader?.toString()) ||
            (vid.videochanel && subNames.includes(vid.videochanel.toLowerCase()))
        );

        setVideos(subVideos);
      } catch (error) {
        console.error("Error fetching subscription videos:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchSubscribedVideos();
  }, [user]);

  if (loading) {
    return <div className="p-4">Loading subscriptions...</div>;
  }

  if (!user) {
    return (
      <div className="flex-1 p-4 flex flex-col items-center justify-center min-h-[50vh]">
        <h2 className="text-xl font-bold mb-2">Don't miss new videos</h2>
        <p className="text-gray-600 mb-4">Sign in to see updates from your favorite YouTube channels</p>
      </div>
    );
  }

  return (
    <main className="flex-1 p-4">
      <h1 className="text-2xl font-bold mb-6">Subscriptions</h1>

      {videos.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {videos.map((video: any) => (
            <Videocard key={video._id} video={video} />
          ))}
        </div>
      ) : (
        <div className="text-center py-12">
          <p className="text-gray-600">You haven't subscribed to any channels yet, or they haven't uploaded any videos.</p>
        </div>
      )}
    </main>
  );
}
