import { useState } from "react";
import { useUser } from "./AuthContext";
import axiosInstance from "./axiosinstance";
import { toast } from "sonner";
import { cleanVideoTitle } from "./formatDate";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";

export function useDownload() {
  const { user, openLoginModal } = useUser();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [isSubModalOpen, setIsSubModalOpen] = useState(false);

  const downloadVideo = async (video: {
    _id: string;
    videotitle?: string;
  }) => {
    if (!user?._id) {
      toast.error("Sign in is required to download videos and enforce plan quotas.");
      openLoginModal?.();
      return { success: false, reason: "AUTH_REQUIRED" };
    }

    try {
      setDownloadingId(video._id);
      const deviceId = localStorage.getItem("deviceId") || "device-client";
      const deviceToken = localStorage.getItem("downloadDeviceToken") || undefined;

      // 1. Preflight authorization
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

        const fileUrl = `${BACKEND_URL}${authRes.data.downloadUrl}`;
        const link = document.createElement("a");
        link.href = fileUrl;
        link.setAttribute("download", `${cleanVideoTitle(video.videotitle) || "video"}.mp4`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        window.dispatchEvent(new CustomEvent("yourtube:download-updated"));

        return { success: true, isDuplicate: authRes.data.isDuplicate };
      }
      return { success: false };
    } catch (err: any) {
      console.error("Download error:", err);
      const code = err.response?.data?.code;
      const msg = err.response?.data?.message || "Failed to download video";

      if (code === "QUOTA_EXCEEDED" || code === "SUBSCRIPTION_EXPIRED") {
        toast.error(msg);
        setIsSubModalOpen(true);
      } else {
        toast.error(msg);
      }
      return { success: false, code, message: msg };
    } finally {
      setDownloadingId(null);
    }
  };

  return {
    downloadVideo,
    downloadingId,
    isSubModalOpen,
    setIsSubModalOpen,
  };
}
