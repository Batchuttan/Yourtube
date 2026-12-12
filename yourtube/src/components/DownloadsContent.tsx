"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { formatTimeAgo, safeFormatDate, cleanVideoTitle } from "@/lib/formatDate";
import {
  Download as DownloadIcon,
  Crown,
  Clock,
  CheckCircle,
  AlertCircle,
  XCircle,
  Loader2,
  Trash2,
  Smartphone,
  Globe,
  HardDrive,
  RefreshCw,
  Search,
  Filter,
  ShieldCheck,
  ShieldAlert,
  Play,
  RotateCcw,
  Sparkles,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";
import SubscriptionModal from "./SubscriptionModal";
import { toast } from "sonner";

interface DownloadsContentProps {
  channelUserId?: string; // Optional: If provided from profile view
}

export default function DownloadsContent({ channelUserId }: DownloadsContentProps) {
  const { user, openLoginModal } = useUser();
  const effectiveUserId = channelUserId || user?._id;

  const [downloads, setDownloads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [quotaInfo, setQuotaInfo] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [planFilter, setPlanFilter] = useState("all");
  const [isSubscriptionModalOpen, setIsSubscriptionModalOpen] = useState(false);
  const [expandedAuditId, setExpandedAuditId] = useState<string | null>(null);
  const [redownloadingId, setRedownloadingId] = useState<string | null>(null);
  const [enforceDevice, setEnforceDevice] = useState(false);
  const [registeredDevices, setRegisteredDevices] = useState<any[]>([]);

  // Countdown timer to daily quota reset (00:00 UTC)
  const [countdownString, setCountdownString] = useState<string>("--:--:--");

  // Ticking countdown effect
  useEffect(() => {
    const updateCountdown = () => {
      const now = new Date();
      const tomorrowMidnight = new Date(now);
      tomorrowMidnight.setUTCDate(tomorrowMidnight.getUTCDate() + 1);
      tomorrowMidnight.setUTCHours(0, 0, 0, 0);

      const diffMs = tomorrowMidnight.getTime() - now.getTime();
      if (diffMs <= 0) {
        setCountdownString("Resetting...");
        return;
      }

      const hours = Math.floor(diffMs / (1000 * 60 * 60));
      const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diffMs % (1000 * 60)) / 1000);

      const pad = (n: number) => String(n).padStart(2, "0");
      setCountdownString(`${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`);
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, []);

  const loadData = async () => {
    if (!effectiveUserId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      // 1. Fetch quota status
      const quotaRes = await axiosInstance.get(`/download/quota/${effectiveUserId}`);
      setQuotaInfo(quotaRes.data);
      setEnforceDevice(quotaRes.data?.enforceDeviceRegistration || false);
      setRegisteredDevices(quotaRes.data?.registeredDevices || []);

      // 2. Fetch download history
      const historyRes = await axiosInstance.get(
        `/download/history/${effectiveUserId}?status=${statusFilter}&plan=${planFilter}&search=${encodeURIComponent(
          searchQuery
        )}`
      );
      setDownloads(historyRes.data?.history || []);
    } catch (error) {
      console.error("Error loading downloads:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (effectiveUserId) {
      loadData();
    }
  }, [effectiveUserId, statusFilter, planFilter]);

  useEffect(() => {
    const onUpdated = () => {
      if (effectiveUserId) loadData();
    };
    window.addEventListener("yourtube:download-updated", onUpdated);
    return () => window.removeEventListener("yourtube:download-updated", onUpdated);
  }, [effectiveUserId]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadData();
  };

  const handleDeleteRecord = async (downloadId: string) => {
    if (!confirm("Remove this download record from your history?")) return;

    try {
      await axiosInstance.delete(`/download/history/${downloadId}`, {
        data: { userId: effectiveUserId },
      });
      setDownloads((prev) => prev.filter((d) => d._id !== downloadId));
      loadData();
      toast.success("Download record removed.");
    } catch (err: any) {
      toast.error("Failed to remove record.");
    }
  };

  const handleRedownload = async (item: any) => {
    try {
      setRedownloadingId(item._id);
      const deviceId = localStorage.getItem("deviceId") || "browser-client";
      const deviceToken = localStorage.getItem("downloadDeviceToken") || undefined;

      const authRes = await axiosInstance.post("/download/authorize", {
        videoId: item.videoId?._id || item.videoId,
        userId: effectiveUserId,
        deviceId,
        deviceToken,
      });

      if (authRes.data?.canDownload) {
        if (authRes.data?.isDuplicate) {
          toast.info("Re-downloading within 24h grace period without consuming daily quota!");
        } else {
          toast.success("Re-download authorized!");
        }

        const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";
        const fileUrl = `${backendUrl}${authRes.data.downloadUrl}`;

        // Trigger browser file download
        const link = document.createElement("a");
        link.href = fileUrl;
        link.setAttribute("download", `${cleanVideoTitle(item.videoTitle) || "video"}.mp4`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        // Refresh download list to show updated status
        setTimeout(() => loadData(), 2000);
      }
    } catch (err: any) {
      console.error("Redownload error:", err);
      const code = err.response?.data?.code;
      const msg = err.response?.data?.message || "Failed to download";

      if (code === "QUOTA_EXCEEDED") {
        toast.error(msg);
        setIsSubscriptionModalOpen(true);
      } else if (code === "SUBSCRIPTION_EXPIRED") {
        toast.error(msg);
        setIsSubscriptionModalOpen(true);
      } else {
        toast.error(msg);
      }
    } finally {
      setRedownloadingId(null);
    }
  };

  const handleToggleDeviceEnforcement = async () => {
    try {
      const res = await axiosInstance.post("/download/device/toggle", {
        userId: effectiveUserId,
        enforce: !enforceDevice,
      });
      setEnforceDevice(res.data.enforceDeviceRegistration);
      toast.success(res.data.message);
    } catch (err) {
      toast.error("Failed to toggle device registration.");
    }
  };

  const handleRemoveRegisteredDevice = async (targetDeviceId: string) => {
    try {
      const res = await axiosInstance.delete(`/download/device/${effectiveUserId}/${encodeURIComponent(targetDeviceId)}`);
      setRegisteredDevices(res.data.registeredDevices || []);
      toast.success(res.data.message || "Registered device removed.");
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to remove device");
    }
  };

  const handleRegisterCurrentDevice = async () => {
    try {
      const deviceId = localStorage.getItem("deviceId") || "dev-" + Math.random().toString(36).substring(2, 10);
      localStorage.setItem("deviceId", deviceId);

      const res = await axiosInstance.post("/download/device/register", {
        userId: effectiveUserId,
        deviceId,
        deviceName: navigator.userAgent.includes("Windows")
          ? "My Windows PC"
          : navigator.userAgent.includes("Mac")
            ? "My Mac"
            : "My Device",
      });

      if (res.data?.deviceToken) {
        localStorage.setItem("downloadDeviceToken", res.data.deviceToken);
      }
      setRegisteredDevices(res.data.registeredDevices || []);
      toast.success("This device has been registered for downloads!");
    } catch (err) {
      toast.error("Failed to register device.");
    }
  };

  if (!effectiveUserId) {
    return (
      <div className="text-center py-16 bg-gray-50 dark:bg-gray-850 rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 p-8 shadow-sm">
        <DownloadIcon className="w-16 h-16 mx-auto text-blue-500 mb-4 animate-pulse" />
        <h2 className="text-2xl font-bold mb-2 text-gray-900 dark:text-white">
          Sign in to access your Downloads
        </h2>
        <p className="text-gray-500 dark:text-gray-400 max-w-md mx-auto text-sm mb-6">
          Sign in is required for added security, verified daily download quotas, active subscription checking, and device registration.
        </p>
        <Button
          onClick={openLoginModal}
          className="bg-red-600 hover:bg-red-700 text-white font-semibold px-6 py-2.5 rounded-xl shadow-md"
        >
          Sign In to YourTube
        </Button>
      </div>
    );
  }

  const currentPlan = quotaInfo?.plan || "Free";
  const dailyQuotaLimit = quotaInfo?.dailyQuotaLimit || 1;
  const remainingDailyQuota = quotaInfo?.remainingDailyQuota ?? quotaInfo?.remainingQuota ?? 1;
  const usedToday = quotaInfo?.usedToday || 0;
  const monthlyQuotaLimit = quotaInfo?.monthlyQuotaLimit || dailyQuotaLimit * 10;
  const usedThisMonth = quotaInfo?.usedThisMonth || 0;
  const remainingMonthlyQuota = quotaInfo?.remainingMonthlyQuota ?? Math.max(0, monthlyQuotaLimit - usedThisMonth);
  const remainingQuota = quotaInfo?.remainingQuota ?? Math.min(remainingDailyQuota, remainingMonthlyQuota);
  const isExpired = quotaInfo?.isExpired || false;
  const usagePercentage = Math.min(100, Math.round((usedToday / dailyQuotaLimit) * 100));

  const planBadgeClasses: Record<string, string> = {
    Free: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200 border-gray-300",
    Bronze: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300 border-amber-300",
    Silver: "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200 border-slate-400",
    Gold: "bg-yellow-100 text-yellow-900 dark:bg-yellow-950 dark:text-yellow-300 border-yellow-400",
  };

  return (
    <div className="space-y-6">
      {/* 1. Subscription & Quota Hero Card */}
      <div className="relative overflow-hidden rounded-2xl p-6 bg-gradient-to-br from-gray-900 via-gray-850 to-gray-950 text-white shadow-xl border border-gray-800">
        <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          {/* Plan Info */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-red-600/20 text-red-400 rounded-lg">
                <Crown className="w-5 h-5" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-gray-400">
                Subscription & Quota Engine
              </span>
            </div>

            <div className="flex items-center gap-3">
              <h2 className="text-3xl font-extrabold tracking-tight">
                {currentPlan} Plan
              </h2>
              <span
                className={`text-xs px-3 py-1 rounded-full font-bold border ${isExpired
                  ? "bg-red-500/20 text-red-300 border-red-500/40"
                  : "bg-green-500/20 text-green-300 border-green-500/40"
                  }`}
              >
                {isExpired ? "Expired" : "Active Subscription"}
              </span>
            </div>

            <p className="text-sm text-gray-300 max-w-xl">
              {currentPlan === "Free"
                ? "Free plan allows 1 download per day. Upgrade to Bronze, Silver, or Gold for higher daily download limits!"
                : `Your ${currentPlan} plan grants ${dailyQuotaLimit} video downloads every day with high-speed delivery.`}
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={() => setIsSubscriptionModalOpen(true)}
              className="bg-red-600 hover:bg-red-700 text-white font-semibold px-5 py-2.5 rounded-xl shadow-lg shadow-red-600/30 flex items-center gap-2 transition-all hover:scale-105"
            >
              <Crown className="w-4 h-4" />
              {isExpired ? "Renew Subscription" : "Upgrade / Change Plan"}
            </Button>
            <Button
              variant="outline"
              onClick={loadData}
              className="border-gray-700 text-gray-300 hover:text-white hover:bg-gray-800 rounded-xl"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>

        {/* Meter & Reset Stats Bar */}
        <div className="mt-6 pt-6 border-t border-gray-800/80 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {/* Progress gauge (Daily + Monthly) */}
          <div className="p-3 bg-white/5 rounded-xl border border-white/10 space-y-2">
            <div>
              <div className="flex justify-between font-semibold mb-1">
                <span className="text-gray-300">Daily Download Quota</span>
                <span className="text-white">
                  {usedToday} / {dailyQuotaLimit} used ({remainingDailyQuota} left)
                </span>
              </div>
              <div className="w-full bg-gray-700 h-2 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${usagePercentage >= 100
                    ? "bg-red-500"
                    : usagePercentage >= 70
                      ? "bg-amber-400"
                      : "bg-blue-500"
                    }`}
                  style={{ width: `${usagePercentage}%` }}
                />
              </div>
            </div>
            <div className="flex justify-between text-[11px] text-gray-400">
              <span>Monthly Quota:</span>
              <span className="text-gray-200 font-medium">
                {usedThisMonth} / {monthlyQuotaLimit} used ({remainingMonthlyQuota} left)
              </span>
            </div>
          </div>

          {/* Daily Reset Countdown */}
          <div className="p-3 bg-white/5 rounded-xl border border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Clock className="w-5 h-5 text-blue-400" />
              <div>
                <p className="text-gray-400 text-[11px]">Daily Quota Resets In</p>
                <p className="font-mono font-bold text-white text-sm">
                  {countdownString}
                </p>
              </div>
            </div>
            <span className="text-[10px] text-gray-400">00:00 UTC</span>
          </div>

          {/* Registered Device Status */}
          <div className="p-3 bg-white/5 rounded-xl border border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Smartphone className="w-5 h-5 text-purple-400" />
              <div>
                <p className="text-gray-400 text-[11px]">Device Restrictions</p>
                <p className="font-semibold text-white">
                  {enforceDevice ? "Enforced (Registered Only)" : "Open (Any Device)"}
                </p>
              </div>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={handleToggleDeviceEnforcement}
              className="text-[11px] h-7 px-2 text-gray-300 hover:text-white hover:bg-white/10"
            >
              Toggle
            </Button>
          </div>
        </div>
      </div>

      {/* Device Registration Helper Bar */}
      <div className="p-3.5 bg-gray-50 dark:bg-gray-850 rounded-xl border border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-gray-600 dark:text-gray-300">
          <ShieldCheck className="w-4 h-4 text-green-500 shrink-0" />
          <span>Registered Devices ({registeredDevices.length}):</span>
          {registeredDevices.length === 0 ? (
            <span className="text-gray-400">None</span>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {registeredDevices.map((d: any) => (
                <span
                  key={d.deviceId}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-[11px] font-medium"
                >
                  <span>{d.deviceName || d.browser || d.deviceId}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveRegisteredDevice(d.deviceId)}
                    title="Unregister this device"
                    aria-label={`Remove ${d.deviceName || d.browser || "device"}`}
                    className="text-gray-400 hover:text-red-500 font-bold leading-none cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={handleRegisterCurrentDevice}
          className="text-xs h-7 px-3 border-gray-300 dark:border-gray-700 shrink-0"
        >
          <Smartphone className="w-3 h-3 mr-1.5" />
          Register This Device for Downloads
        </Button>
      </div>

      {/* 2. Filter & Search Controls */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-4 bg-white dark:bg-gray-900 p-4 rounded-xl border border-gray-200 dark:border-gray-800">
        <form onSubmit={handleSearchSubmit} className="relative flex-1 w-full max-w-md">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
          <Input
            type="text"
            placeholder="Search downloaded videos..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 text-xs h-9 bg-gray-50 dark:bg-gray-800"
          />
        </form>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {/* Status Filter */}
          <div className="flex flex-wrap items-center gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-lg text-xs">
            {["all", "completed", "in-progress", "interrupted", "failed"].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-md capitalize font-medium transition-colors ${statusFilter === st
                  ? "bg-white dark:bg-gray-700 text-black dark:text-white shadow-sm"
                  : "text-gray-500 hover:text-black dark:hover:text-white"
                  }`}
              >
                {st}
              </button>
            ))}
          </div>

          {/* Plan Filter */}
          <select
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
            className="text-xs bg-gray-100 dark:bg-gray-800 border-none rounded-lg px-2.5 py-1.5 font-medium text-gray-700 dark:text-gray-300 focus:outline-none"
          >
            <option value="all">All Plans</option>
            <option value="Free">Free</option>
            <option value="Bronze">Bronze</option>
            <option value="Silver">Silver</option>
            <option value="Gold">Gold</option>
          </select>
        </div>
      </div>

      {/* 3. Downloads History List */}
      {loading ? (
        <div className="p-12 text-center text-gray-400 flex items-center justify-center gap-2">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Loading download records...</span>
        </div>
      ) : downloads.length === 0 ? (
        <div className="text-center py-16 bg-gray-50 dark:bg-gray-850 rounded-2xl border border-dashed border-gray-200 dark:border-gray-800">
          <DownloadIcon className="w-12 h-12 mx-auto text-gray-400 mb-3" />
          <h3 className="font-bold text-gray-900 dark:text-white text-base">No downloads recorded</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
            Videos you download will be saved here with detailed audit logs, file sizes, and remaining quotas.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex justify-between items-center px-1 text-xs text-gray-500">
            <span>Showing {downloads.length} download record(s)</span>
            <span>24h Re-download Grace Active</span>
          </div>

          {downloads.map((item) => {
            const isExpanded = expandedAuditId === item._id;
            const isRedownloading = redownloadingId === item._id;

            return (
              <div
                key={item._id}
                className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-4 hover:border-gray-300 dark:hover:border-gray-700 transition-all shadow-sm"
              >
                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  {/* Left: Video preview & details */}
                  <div className="flex flex-col sm:flex-row items-start gap-3 sm:gap-3.5 min-w-0 flex-1 w-full">
                    <Link
                      href={item.videoId?._id ? `/watch/${item.videoId._id}` : "#"}
                      className="relative w-full sm:w-28 aspect-video rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-800 flex-shrink-0 group"
                    >
                      <img
                        src={`${process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000"}/video/thumbnail/${item.videoId?._id || item.videoId}?time=2`}
                        alt={item.videoTitle || "Thumbnail"}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = "none";
                        }}
                      />
                      <div className="absolute inset-0 bg-black/20 group-hover:bg-black/40 flex items-center justify-center transition-colors">
                        <Play className="w-5 h-5 text-white drop-shadow" />
                      </div>
                    </Link>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={item.videoId?._id ? `/watch/${item.videoId._id}` : "#"}
                          className="font-semibold text-sm text-gray-900 dark:text-white hover:text-blue-600 line-clamp-1"
                        >
                          {cleanVideoTitle(item.videoTitle) || "Untitled Video"}
                        </Link>
                        {item.isDuplicate && (
                          <span className="text-[10px] bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-300 px-2 py-0.5 rounded-full font-semibold border border-blue-200 dark:border-blue-900">
                            24h Grace (0 Quota)
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
                        <span>
                          {safeFormatDate(item.downloadTimestamp, "MMM d, yyyy • h:mm a", "N/A")}
                        </span>
                        <span>•</span>
                        <span>{formatTimeAgo(item.downloadTimestamp)}</span>
                        <span>•</span>
                        <span className="font-medium text-gray-700 dark:text-gray-300">
                          {item.fileSizeFormatted || "0 B"}
                        </span>
                      </div>

                      {/* Badges bar */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {/* Status Badge */}
                        <span
                          className={`text-[11px] px-2.5 py-0.5 rounded-md font-semibold flex items-center gap-1 ${item.downloadStatus === "completed"
                            ? "bg-green-100 text-green-800 dark:bg-green-950/60 dark:text-green-300"
                            : item.downloadStatus === "in-progress"
                              ? "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 animate-pulse"
                              : item.downloadStatus === "interrupted"
                                ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                : "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300"
                            }`}
                        >
                          {item.downloadStatus === "completed" && <CheckCircle className="w-3 h-3" />}
                          {item.downloadStatus === "in-progress" && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          {item.downloadStatus === "interrupted" && (
                            <AlertCircle className="w-3 h-3" />
                          )}
                          {item.downloadStatus === "failed" && <XCircle className="w-3 h-3" />}
                          <span className="capitalize">{item.downloadStatus}</span>
                        </span>

                        {/* Plan Badge */}
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-md font-semibold border ${planBadgeClasses[item.subscriptionPlan] || planBadgeClasses.Free
                            }`}
                        >
                          {item.subscriptionPlan} Plan
                        </span>

                        {/* Remaining Quota indicator */}
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 font-medium">
                          Remaining Quota: {item.remainingQuota}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right Actions */}
                  <div className="flex items-center gap-2 self-end md:self-center">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isRedownloading}
                      onClick={() => handleRedownload(item)}
                      className="text-xs h-8 px-3 rounded-lg flex items-center gap-1.5"
                    >
                      {isRedownloading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5" />
                      )}
                      <span>Re-download</span>
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setExpandedAuditId(isExpanded ? null : item._id)}
                      className="text-xs h-8 px-2.5 rounded-lg text-gray-500 hover:text-black dark:hover:text-white"
                      title="View Audit Record"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDeleteRecord(item._id)}
                      className="text-xs h-8 px-2 text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg"
                      title="Delete Record"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>

                {/* Audit Details Collapsible */}
                {isExpanded && (
                  <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-850/60 p-3.5 rounded-lg text-xs space-y-2">
                    <div className="font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1.5 mb-2">
                      <ShieldCheck className="w-4 h-4 text-blue-500" />
                      <span>Security & Audit Trail Record</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                      <div>
                        <span className="text-gray-400 block text-[11px]">IP Address:</span>
                        <span className="font-mono font-medium text-gray-800 dark:text-gray-200">
                          {item.ipAddress || "127.0.0.1"}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-400 block text-[11px]">Browser:</span>
                        <span className="font-medium text-gray-800 dark:text-gray-200">
                          {item.browser || "Unknown"}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-400 block text-[11px]">Operating System:</span>
                        <span className="font-medium text-gray-800 dark:text-gray-200">
                          {item.deviceInfo?.os || "Unknown OS"}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-400 block text-[11px]">Device Type:</span>
                        <span className="font-medium text-gray-800 dark:text-gray-200">
                          {item.deviceInfo?.deviceType || "Desktop"} (
                          {item.deviceInfo?.deviceModel || "PC"})
                        </span>
                      </div>
                    </div>

                    {item.deviceInfo?.deviceId && (
                      <div className="pt-1 text-[11px] text-gray-500 font-mono">
                        Device Identifier: {item.deviceInfo.deviceId}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Subscription Modal */}
      <SubscriptionModal
        isOpen={isSubscriptionModalOpen}
        onClose={() => setIsSubscriptionModalOpen(false)}
        userId={effectiveUserId}
        currentPlan={currentPlan}
        isExpired={isExpired}
        expiresAt={quotaInfo?.expiresAt}
        quotaInfo={quotaInfo}
        onPlanUpdated={loadData}
      />
    </div>
  );
}
