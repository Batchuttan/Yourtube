import React, { useState, useEffect } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Button } from "./ui/button";
import { BellRing } from "lucide-react";
import axiosInstance from "@/lib/axiosinstance";
import { toast } from "sonner";

const ChannelHeader = ({ channel, user }: any) => {
  const channelName = channel?.channelname || channel?.name || "My Channel";
  const channelInitial = (channelName[0] || "M").toUpperCase();
  const handle = channelName.toLowerCase().replace(/[^a-z0-9]/g, "");

  const [isSubscribed, setIsSubscribed] = useState(false);
  const [subscribers, setSubscribers] = useState<number>(channel?.subscribers ?? 0);

  useEffect(() => {
    setSubscribers(channel?.subscribers ?? 0);
    if (user?._id && channel?._id) {
      axiosInstance
        .get(`/user/${user._id}`)
        .then((res) => {
          if (res.data?.subscribedChannels) {
            const matched = res.data.subscribedChannels.some(
              (ch: any) =>
                (ch?._id || ch)?.toString() === channel._id?.toString() ||
                ch?.channelname === channelName
            );
            setIsSubscribed(matched);
          }
        })
        .catch(() => {});
    }
  }, [channel?._id, user?._id, channel?.subscribers, channelName]);

  const handleSubscribeToggle = async () => {
    if (!user?._id) {
      toast.info("Please sign in to subscribe to channels.");
      return;
    }
    try {
      const res = await axiosInstance.post("/user/subscribe", {
        userId: user._id,
        channelId: channel?._id || "My Channel",
      });
      if (res.status === 200) {
        setIsSubscribed(res.data.subscribed);
        setSubscribers(res.data.subscribers);
        if (res.data.subscribed) {
          toast.success(`Subscribed to ${channelName}!`);
        } else {
          toast.info(`Unsubscribed from ${channelName}`);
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

  return (
    <div className="w-full">
      {/* Banner */}
      <div className="relative h-32 md:h-48 lg:h-64 bg-gradient-to-r from-neutral-800 via-neutral-900 to-black overflow-hidden border-b border-gray-200 dark:border-white/10" />

      {/* Channel Info */}
      <div className="px-4 py-6">
        <div className="flex flex-col md:flex-row gap-6 items-start">
          <Avatar className="w-20 h-20 md:w-32 md:h-32 ring-2 ring-black/10 dark:ring-white/10 shrink-0">
            {channel?.image ? (
              <AvatarImage src={channel.image} alt={channelName} />
            ) : null}
            <AvatarFallback className="text-2xl md:text-4xl font-bold bg-gradient-to-tr from-rose-500 to-indigo-600 text-white">
              {channelInitial}
            </AvatarFallback>
          </Avatar>

          <div className="flex-1 space-y-2 min-w-0">
            <h1 className="text-2xl md:text-4xl font-bold text-gray-900 dark:text-white truncate">
              {channelName}
            </h1>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-gray-600 dark:text-[#aaaaaa]">
              <span>@{handle}</span>
              <span>•</span>
              <span>
                {subscribers === 1 ? "1 subscriber" : `${subscribers.toLocaleString()} subscribers`}
              </span>
            </div>
            {channel?.description && (
              <p className="text-sm text-gray-700 dark:text-gray-300 max-w-2xl">
                {channel.description}
              </p>
            )}
          </div>

          {user && user?._id !== channel?._id && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSubscribeToggle}
                className={`rounded-full font-semibold px-5 py-2 text-sm transition-all cursor-pointer select-none shrink-0 ${
                  isSubscribed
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
          )}
        </div>
      </div>
    </div>
  );
};

export default ChannelHeader;
