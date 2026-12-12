"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  Compass,
  Clock,
  ThumbsUp,
  History,
  Download,
  Settings,
  Video as VideoIcon,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  SquareUser,
  ListVideo,
  MessageSquareQuote,
  Flame,
} from "lucide-react";
import Channeldialogue from "./channeldialogue";
import SendFeedbackModal from "./SendFeedbackModal";
import { useUser } from "@/lib/AuthContext";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import axiosInstance from "@/lib/axiosinstance";

// Authentic YouTube SVG Icons
const YouTubeHomeIcon = ({
  filled = false,
  className = "w-6 h-6 shrink-0",
}: {
  filled?: boolean;
  className?: string;
}) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor">
    {filled ? (
      <path d="M4 21V10.08l8-6.96 8 6.96V21h-6v-6h-4v6H4z" />
    ) : (
      <path d="M12 4.33l7 6.09V20h-4v-6H9v6H5v-9.58l7-6.09M12 3L3 10.83V21h7v-6h4v6h7V10.83L12 3z" />
    )}
  </svg>
);

const YouTubeShortsIcon = ({
  className = "w-6 h-6 shrink-0",
}: {
  className?: string;
}) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor">
    <path d="M17.77 10.32l-1.2-.5-1.1-.46 1.02-.57c1.39-.78 2.05-2.43 1.55-3.92-.48-1.43-1.84-2.37-3.37-2.37-.58 0-1.15.14-1.67.43l-6.53 3.65c-1.39.78-2.05 2.43-1.55 3.92.48 1.43 1.84 2.37 3.37 2.37.58 0 1.15-.14 1.67-.43l1.2.5 1.1.46-1.02.57c-1.39.78-2.05 2.43-1.55 3.92.48 1.43 1.84 2.37 3.37 2.37.58 0 1.15-.14 1.67-.43l6.53-3.65c1.39-.78 2.05-2.43 1.55-3.92-.48-1.43-1.84-2.37-3.37-2.37zm-7.77 4.18V9.5l5 2.5-5 2.5z" />
  </svg>
);

const YouTubeSubscriptionsIcon = ({
  className = "w-6 h-6 shrink-0",
}: {
  className?: string;
}) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor">
    <path d="M20 8H4V6h16v2zm-2-6H6v2h12V2zm4 10v8c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2v-8c0-1.1.9-2 2-2h16c1.1 0 2 .9 2 2zm-6 4l-6-3.27v6.53L16 16z" />
  </svg>
);

interface SidebarProps {
  isMobileOpen?: boolean;
  isDesktopCollapsed?: boolean;
  forceOverlay?: boolean;
  onCloseMobile?: () => void;
}

export default function Sidebar({
  isMobileOpen = false,
  isDesktopCollapsed = false,
  forceOverlay = false,
  onCloseMobile,
}: SidebarProps = {}) {
  const router = useRouter();
  const { user, openLoginModal } = useUser();
  const [mounted, setMounted] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [showMoreSubs, setShowMoreSubs] = useState(false);
  const [subscribedChannels, setSubscribedChannels] = useState<any[]>([]);

  const loadSubscriptions = async () => {
    const currentUid =
      user?._id ||
      user?.id ||
      (typeof window !== "undefined"
        ? JSON.parse(localStorage.getItem("user") || "{}")?._id
        : null);

    if (!currentUid) {
      setSubscribedChannels([]);
      return;
    }
    try {
      const res = await axiosInstance.get(`/user/subscriptions/${currentUid}`);
      if (Array.isArray(res.data)) {
        setSubscribedChannels(res.data);
      }
    } catch (err) {
      console.error("Failed to load user subscriptions:", err);
    }
  };

  useEffect(() => {
    setMounted(true);
    loadSubscriptions();

    const handleSubChange = () => {
      loadSubscriptions();
    };

    if (typeof window !== "undefined") {
      window.addEventListener("yourtube:subscription-changed", handleSubChange);
      window.addEventListener("yourtube:open-feedback", () => setIsFeedbackOpen(true));
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("yourtube:subscription-changed", handleSubChange);
        window.removeEventListener("yourtube:open-feedback", () => setIsFeedbackOpen(true));
      }
    };
  }, [user?._id]);

  const isActive = (path: string) => router.pathname === path;

  const linkClass = (path: string) => {
    const active = isActive(path);
    return `flex items-center w-full px-3 py-2 text-sm rounded-xl transition-colors cursor-pointer gap-6 ${active
        ? "bg-gray-100 dark:bg-[#272727] font-semibold text-gray-900 dark:text-white"
        : "text-gray-800 dark:text-[#f1f1f1] hover:bg-gray-100 dark:hover:bg-[#272727] font-normal"
      }`;
  };

  const miniLinkClass = (path: string) => {
    const active = isActive(path);
    return `flex flex-col items-center justify-center w-full py-3.5 px-1 rounded-xl transition-colors cursor-pointer gap-1.5 ${active
        ? "bg-gray-100 dark:bg-[#272727] font-semibold text-gray-900 dark:text-white"
        : "text-gray-700 dark:text-[#f1f1f1] hover:bg-gray-100 dark:hover:bg-[#272727]"
      }`;
  };

  const handleChannelClick = () => {
    if (!user) {
      openLoginModal();
    } else if (user.channelname) {
      router.push(`/channel/${user._id || user.id}`);
    } else {
      setIsDialogOpen(true);
    }
  };

  const safeChannels = Array.isArray(subscribedChannels) ? subscribedChannels : [];
  const displayedChannels = showMoreSubs
    ? safeChannels
    : safeChannels.slice(0, 7);

  // If collapsed on desktop and NOT in mobile / overlay mode, render mini-sidebar
  if (isDesktopCollapsed && !forceOverlay) {
    return (
      <aside className="hidden md:flex flex-col items-center w-[72px] shrink-0 min-h-[calc(100vh-56px)] bg-white dark:bg-[#0f0f0f] border-r border-gray-200/70 dark:border-white/5 py-2 px-1 sticky top-14">
        <Link href="/" className={miniLinkClass("/")} title="Home">
          <YouTubeHomeIcon filled={isActive("/")} className="w-6 h-6" />
          <span className="text-[10px] truncate max-w-[64px]">Home</span>
        </Link>

        <Link href="/explore" className={miniLinkClass("/explore")} title="Shorts">
          <YouTubeShortsIcon className="w-6 h-6" />
          <span className="text-[10px] truncate max-w-[64px]">Shorts</span>
        </Link>

        <Link
          href="/subscriptions"
          className={miniLinkClass("/subscriptions")}
          title="Subscriptions"
        >
          <YouTubeSubscriptionsIcon className="w-6 h-6" />
          <span className="text-[10px] truncate max-w-[64px]">Subscriptions</span>
        </Link>

        <Link href="/call" className={miniLinkClass("/call")} title="Video Calls">
          <VideoIcon className="w-6 h-6 text-red-500" />
          <span className="text-[10px] truncate max-w-[64px]">Video Calls</span>
        </Link>

        <Link
          href={user?._id ? `/channel/${user._id}` : "/history"}
          className={miniLinkClass("/history")}
          title="You"
        >
          <SquareUser className="w-6 h-6" />
          <span className="text-[10px] truncate max-w-[64px]">You</span>
        </Link>
      </aside>
    );
  }

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className={`fixed inset-0 bg-black/60 backdrop-blur-xs z-40 ${forceOverlay ? "" : "md:hidden"
            }`}
          onClick={() => onCloseMobile?.()}
          aria-hidden="true"
        />
      )}

      {/* Main Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 bg-white dark:bg-[#0f0f0f] border-r border-gray-200/70 dark:border-white/5 min-h-screen px-3 py-2 flex flex-col justify-between shrink-0 transform transition-transform duration-200 overflow-y-auto no-scrollbar ${isMobileOpen ? "translate-x-0" : "-translate-x-full"
          } ${forceOverlay
            ? "shadow-2xl"
            : isDesktopCollapsed
              ? "md:hidden"
              : "md:static md:translate-x-0"
          }`}
        style={{ scrollbarWidth: "thin" }}
      >
        <div className="space-y-1">
          {/* Section 1: Home, Shorts, Subscriptions, Video Calls */}
          <div className="space-y-0.5">
            <Link href="/" className={linkClass("/")}>
              <YouTubeHomeIcon filled={isActive("/")} />
              <span>Home</span>
            </Link>

            <Link href="/explore" className={linkClass("/explore")}>
              <YouTubeShortsIcon />
              <span>Shorts</span>
            </Link>

            <Link href="/subscriptions" className={linkClass("/subscriptions")}>
              <YouTubeSubscriptionsIcon />
              <span>Subscriptions</span>
            </Link>

            {/* Video Calls (retained and prominent) */}
            <Link href="/call" className={linkClass("/call")}>
              <VideoIcon className="w-6 h-6 shrink-0 text-red-500" />
              <span className="flex items-center gap-2">
                <span>Video Calls</span>
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              </span>
            </Link>
          </div>

          <div className="my-3 border-t border-gray-200 dark:border-white/10" />

          {/* Section 2: Subscriptions > */}
          <div className="space-y-0.5">
            <Link
              href="/subscriptions"
              className="flex items-center justify-between px-3 py-1.5 text-sm font-semibold text-gray-900 dark:text-white rounded-xl hover:bg-gray-100 dark:hover:bg-[#272727] group transition-colors"
            >
              <span className="flex items-center gap-1.5">
                Subscriptions
                <ChevronRight className="w-4 h-4 text-gray-400 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </Link>

            {/* Real-time Subscribed Channel List */}
            {!user ? (
              <div className="px-3 py-2 text-xs text-gray-500 dark:text-[#888888]">
                Sign in to see your subscribed channels.
              </div>
            ) : subscribedChannels.length === 0 ? (
              <div className="px-3 py-2 text-xs text-gray-500 dark:text-[#888888]">
                No subscriptions yet.
              </div>
            ) : (
              displayedChannels.map((ch: any) => {
                const channelId = ch._id || ch.id;
                const channelName = ch.channelname || ch.name || "My Channel";
                const initial = (channelName[0] || "M").toUpperCase();
                return (
                  <Link
                    key={channelId}
                    href={`/channel/${channelId}`}
                    className="flex items-center w-full px-3 py-1.5 text-sm text-gray-800 dark:text-[#f1f1f1] hover:bg-gray-100 dark:hover:bg-[#272727] rounded-xl transition-colors cursor-pointer gap-4"
                  >
                    {ch.image ? (
                      <img
                        src={ch.image}
                        alt={channelName}
                        className="w-6 h-6 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-6 h-6 rounded-full flex items-center justify-center text-white text-[11px] font-semibold shrink-0 shadow-sm bg-gradient-to-tr from-rose-500 to-indigo-600">
                        {initial}
                      </div>
                    )}
                    <span className="truncate flex-1 font-normal text-[13.5px]">
                      {channelName}
                    </span>
                  </Link>
                );
              })
            )}

            {/* Show more / Show fewer toggle */}
            {subscribedChannels.length > 7 && (
              <button
                type="button"
                onClick={() => setShowMoreSubs(!showMoreSubs)}
                className="flex items-center w-full px-3 py-2 text-sm text-gray-800 dark:text-[#f1f1f1] hover:bg-gray-100 dark:hover:bg-[#272727] rounded-xl transition-colors cursor-pointer gap-6"
              >
                {showMoreSubs ? (
                  <>
                    <ChevronUp className="w-5 h-5 shrink-0" />
                    <span>Show fewer</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-5 h-5 shrink-0" />
                    <span>Show more</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="my-3 border-t border-gray-200 dark:border-white/10" />

          {/* Section 3: You > */}
          <div className="space-y-0.5">
            <Link
              href={user?._id ? `/channel/${user._id}` : "/history"}
              className="flex items-center justify-between px-3 py-1.5 text-sm font-semibold text-gray-900 dark:text-white rounded-xl hover:bg-gray-100 dark:hover:bg-[#272727] group transition-colors"
            >
              <span className="flex items-center gap-1.5">
                You
                <ChevronRight className="w-4 h-4 text-gray-400 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </Link>

            <button
              type="button"
              onClick={handleChannelClick}
              className={linkClass(`/channel/${user?._id || user?.id || ""}`)}
            >
              <SquareUser className="w-5 h-5 shrink-0" />
              <span>Your channel</span>
            </button>

            <Link href="/history" className={linkClass("/history")}>
              <History className="w-5 h-5 shrink-0" />
              <span>History</span>
            </Link>

            <Link href="/watch-later" className={linkClass("/watch-later")}>
              <ListVideo className="w-5 h-5 shrink-0" />
              <span>Playlists</span>
            </Link>

            <Link href="/watch-later" className={linkClass("/watch-later")}>
              <Clock className="w-5 h-5 shrink-0" />
              <span>Watch Later</span>
            </Link>

            <Link href="/liked" className={linkClass("/liked")}>
              <ThumbsUp className="w-5 h-5 shrink-0" />
              <span>Liked videos</span>
            </Link>

            <Link href="/downloads" className={linkClass("/downloads")}>
              <Download className="w-5 h-5 shrink-0" />
              <span>Downloads</span>
            </Link>
          </div>

          <div className="my-3 border-t border-gray-200 dark:border-white/10" />

          {/* Section 4: Explore & Settings */}
          <div className="space-y-0.5">
            <Link href="/explore" className={linkClass("/explore")}>
              <Compass className="w-5 h-5 shrink-0" />
              <span>Explore</span>
            </Link>

            <Link href="/settings" className={linkClass("/settings")}>
              <Settings className="w-5 h-5 shrink-0" />
              <span>Settings</span>
            </Link>

            <button
              type="button"
              onClick={() => setIsFeedbackOpen(true)}
              className="flex items-center w-full px-3 py-2 text-sm rounded-xl transition-colors cursor-pointer gap-6 text-gray-800 dark:text-[#f1f1f1] hover:bg-gray-100 dark:hover:bg-[#272727] font-normal text-left"
            >
              <MessageSquareQuote className="w-5 h-5 shrink-0" />
              <span>Send feedback</span>
            </button>
          </div>
        </div>

        {/* Section 5: Real YouTube Footer Links */}
        <div className="pt-4 pb-2 px-3 text-[11px] text-gray-500 dark:text-[#717171] leading-relaxed space-y-3 font-medium border-t border-gray-200 dark:border-white/10 mt-4">
          <div className="flex flex-wrap gap-x-2 gap-y-0.5">
            <span className="hover:text-gray-300 cursor-pointer">About</span>
            <span className="hover:text-gray-300 cursor-pointer">Press</span>
            <span className="hover:text-gray-300 cursor-pointer">Copyright</span>
            <span className="hover:text-gray-300 cursor-pointer">Contact us</span>
            <span className="hover:text-gray-300 cursor-pointer">Creators</span>
            <span className="hover:text-gray-300 cursor-pointer">Advertise</span>
            <span className="hover:text-gray-300 cursor-pointer">Developers</span>
          </div>

          <div className="flex flex-wrap gap-x-2 gap-y-0.5">
            <span className="hover:text-gray-300 cursor-pointer">Terms</span>
            <span className="hover:text-gray-300 cursor-pointer">Privacy</span>
            <span className="hover:text-gray-300 cursor-pointer">
              Policy & Safety
            </span>
            <span className="hover:text-gray-300 cursor-pointer">
              How YouTube works
            </span>
            <span className="hover:text-gray-300 cursor-pointer">
              Test new features
            </span>
          </div>

          <p className="text-[11px] text-gray-500 dark:text-[#717171] pt-1 font-normal">
            © 2026 YourTube LLC
          </p>
        </div>

        <Channeldialogue
          isopen={isDialogOpen}
          onclose={() => setIsDialogOpen(false)}
          mode="create"
        />

        <SendFeedbackModal
          isOpen={isFeedbackOpen}
          onClose={() => setIsFeedbackOpen(false)}
        />
      </aside>
    </>
  );
}
