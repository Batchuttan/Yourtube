"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  ChevronRight,
  ChevronLeft,
  Check,
  User,
  Users,
  LogOut,
  Moon,
  Sun,
  Languages,
  Globe,
  Keyboard,
  Settings,
  HelpCircle,
  MessageSquare,
  ShieldCheck,
  X,
  CreditCard,
  Crown,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Button } from "./ui/button";
import { useUser, getIstCalculatedTheme } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";
import SendFeedbackModal from "./SendFeedbackModal";

interface UserProfileMenuProps {
  onCreateChannel: () => void;
}

type MenuView = "main" | "appearance" | "language" | "location" | "restricted";

export default function UserProfileMenu({ onCreateChannel }: UserProfileMenuProps) {
  const { user, logout, login, openLoginModal } = useUser();
  const [isOpen, setIsOpen] = useState(false);
  const [currentView, setCurrentView] = useState<MenuView>("main");
  const [showKeyboardShortcuts, setShowKeyboardShortcuts] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [feedbackText, setFeedbackText] = useState("");
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState("British English");
  const [selectedLocation, setSelectedLocation] = useState("India");
  const [restrictedMode, setRestrictedMode] = useState(false);
  const [mounted, setMounted] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    setMounted(true);
  }, []);

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setCurrentView("main");
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  if (!mounted) {
    return (
      <div className="h-8 w-8 rounded-full bg-gray-200 dark:bg-gray-800" />
    );
  }

  if (!user) {
    return (
      <Button
        className="flex items-center gap-2 rounded-full border border-blue-500/30 text-blue-500 hover:bg-blue-500/10 font-medium px-4 py-1.5 text-sm"
        variant="ghost"
        onClick={openLoginModal}
      >
        <User className="w-4 h-4" />
        Sign in
      </Button>
    );
  }

  const effectiveTheme = user.theme || "system";
  const appearanceLabel =
    effectiveTheme === "system"
      ? "Device theme"
      : effectiveTheme === "dark"
        ? "Dark"
        : "Light";

  const handleThemeChange = async (newTheme: "system" | "dark" | "light") => {
    try {
      const res = await axiosInstance.patch(`/user/theme/${user._id}`, {
        theme: newTheme,
      });
      const calculated =
        newTheme === "system" ? getIstCalculatedTheme() : newTheme;
      login(res.data, calculated);
      setCurrentView("main");
    } catch (err) {
      console.error("Failed to update theme:", err);
    }
  };

  const handleSendFeedback = () => {
    if (!feedbackText.trim()) return;
    setFeedbackSent(true);
    setTimeout(() => {
      setFeedbackSent(false);
      setFeedbackText("");
      setShowFeedbackModal(false);
    }, 1500);
  };

  // User details
  const userName = user.name || user.channelname || "YourTube User";
  const userHandle =
    user.channelname
      ? `@${user.channelname.replace(/\s+/g, "")}`
      : user.email
        ? `@${user.email.split("@")[0]}`
        : `@${userName.replace(/\s+/g, "").toLowerCase()}`;

  return (
    <div className="relative" ref={menuRef}>
      {/* Profile Avatar Button Trigger */}
      <button
        onClick={() => {
          setIsOpen(!isOpen);
          setCurrentView("main");
        }}
        className="relative h-8 w-8 rounded-full overflow-hidden focus:outline-none ring-2 ring-transparent hover:ring-gray-400 dark:hover:ring-gray-600 transition-all cursor-pointer"
        aria-label="Account menu"
      >
        <Avatar className="h-8 w-8">
          <AvatarImage src={user.image} alt={userName} />
          <AvatarFallback className="bg-red-600 text-white font-medium text-sm">
            {userName[0]?.toUpperCase() || "U"}
          </AvatarFallback>
        </Avatar>
      </button>

      {/* Real YouTube Authentic Dropdown Menu */}
      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-72 sm:w-80 bg-[#ffffff] dark:bg-[#282828] text-gray-900 dark:text-[#f1f1f1] rounded-2xl shadow-2xl border border-gray-200 dark:border-[#3e3e3e] z-50 overflow-hidden text-sm select-none animate-in fade-in zoom-in-95 duration-100">
          {/* ========================================================= */}
          {/* VIEW: MAIN MENU                                           */}
          {/* ========================================================= */}
          {currentView === "main" && (
            <div className="py-2 max-h-[85vh] overflow-y-auto">
              {/* Account Header Section */}
              <div className="flex items-start gap-3 px-4 py-3 border-b border-gray-100 dark:border-[#3e3e3e]">
                <Avatar className="h-10 w-10 shrink-0">
                  <AvatarImage src={user.image} alt={userName} />
                  <AvatarFallback className="bg-red-600 text-white font-semibold text-base">
                    {userName[0]?.toUpperCase() || "U"}
                  </AvatarFallback>
                </Avatar>
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="font-semibold text-sm truncate text-gray-900 dark:text-gray-100 leading-tight">
                    {userName}
                  </span>
                  <span className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                    {userHandle}
                  </span>
                  {user.channelname ? (
                    <Link
                      href={`/channel/${user._id || user.id}`}
                      onClick={() => setIsOpen(false)}
                      className="text-xs text-[#065fd4] dark:text-[#3ea6ff] hover:underline mt-1.5 font-medium inline-block"
                    >
                      View your channel
                    </Link>
                  ) : (
                    <button
                      onClick={() => {
                        setIsOpen(false);
                        onCreateChannel();
                      }}
                      className="text-xs text-[#065fd4] dark:text-[#3ea6ff] hover:underline mt-1.5 font-medium text-left cursor-pointer"
                    >
                      Create a channel
                    </button>
                  )}
                </div>
              </div>

              {/* SECTION 1: Google Account, Switch account, Sign out */}
              <div className="py-1 border-b border-gray-100 dark:border-[#3e3e3e]">
                <Link
                  href="/settings?tab=account"
                  onClick={() => setIsOpen(false)}
                  className="flex items-center gap-3.5 px-4 py-2.5 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] transition-colors cursor-pointer"
                >
                  <div className="w-5 flex justify-center text-gray-600 dark:text-gray-300">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z" />
                    </svg>
                  </div>
                  <span className="text-[13.5px]">Google Account</span>
                </Link>

                <button
                  onClick={() => {
                    setIsOpen(false);
                    openLoginModal();
                  }}
                  className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-5 flex justify-center text-gray-600 dark:text-gray-300">
                      <Users size={18} />
                    </div>
                    <span className="text-[13.5px]">Switch account</span>
                  </div>
                  <ChevronRight size={16} className="text-gray-400 dark:text-gray-400" />
                </button>

                <button
                  onClick={() => {
                    setIsOpen(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-3.5 px-4 py-2.5 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] transition-colors cursor-pointer text-left"
                >
                  <div className="w-5 flex justify-center text-gray-600 dark:text-gray-300">
                    <LogOut size={18} />
                  </div>
                  <span className="text-[13.5px]">Sign out</span>
                </button>
              </div>

              {/* SECTION 2: YouTube Studio & Purchases and memberships */}
              <div className="py-1 border-b border-gray-100 dark:border-[#3e3e3e]">
                <Link
                  href={user.channelname ? `/channel/${user._id || user.id}` : "#"}
                  onClick={() => {
                    setIsOpen(false);
                    if (!user.channelname) onCreateChannel();
                  }}
                  className="flex items-center gap-3.5 px-4 py-2.5 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] transition-colors cursor-pointer"
                >
                  <div className="w-5 flex justify-center text-gray-600 dark:text-gray-300">
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polygon points="12 2 2 8 2 16 12 22 22 16 22 8 12 2" />
                      <polygon points="10 8 16 12 10 16 10 8" fill="currentColor" />
                    </svg>
                  </div>
                  <span className="text-[13.5px]">YouTube Studio</span>
                </Link>

                <Link
                  href="/subscription"
                  onClick={() => setIsOpen(false)}
                  className="flex items-center justify-between px-4 py-2.5 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-5 flex justify-center text-gray-600 dark:text-gray-300">
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <circle cx="12" cy="12" r="10" />
                        <path d="M12 6v12M15 9.5a2.5 2.5 0 0 0-5 0c0 2.5 5 1.5 5 4a2.5 2.5 0 0 1-5 0" />
                      </svg>
                    </div>
                    <span className="text-[13.5px]">Purchases and memberships</span>
                  </div>
                  {user?.subscription?.plan && user.subscription.plan !== "Free" && (
                    <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 border border-amber-500/30">
                      {user.subscription.plan}
                    </span>
                  )}
                </Link>
              </div>

              {/* SECTION 3: Your data, Appearance, Language, Restricted Mode, Location, Shortcuts */}
              <div className="py-1 border-b border-gray-100 dark:border-[#3e3e3e]">
                <Link
                  href="/security"
                  onClick={() => setIsOpen(false)}
                  className="flex items-center gap-3.5 px-4 py-2.5 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] transition-colors cursor-pointer"
                >
                  <div className="w-5 flex justify-center text-gray-600 dark:text-gray-300">
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                      <circle cx="12" cy="10" r="3" />
                      <path d="M7 17a5 5 0 0 1 10 0" />
                    </svg>
                  </div>
                  <span className="text-[13.5px]">Your data in YouTube</span>
                </Link>

                <button
                  onClick={() => setCurrentView("appearance")}
                  className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-5 flex justify-center text-gray-600 dark:text-gray-300">
                      <Moon size={18} />
                    </div>
                    <span className="text-[13.5px]">
                      Appearance: {appearanceLabel}
                    </span>
                  </div>
                  <ChevronRight size={16} className="text-gray-400" />
                </button>

                <button
                  onClick={() => setCurrentView("language")}
                  className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-5 flex justify-center text-gray-600 dark:text-gray-300">
                      <Languages size={18} />
                    </div>
                    <span className="text-[13.5px] truncate max-w-[170px]">
                      Display language: {selectedLanguage}
                    </span>
                  </div>
                  <ChevronRight size={16} className="text-gray-400 shrink-0" />
                </button>

                <button
                  onClick={() => setCurrentView("restricted")}
                  className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-5 flex justify-center text-gray-600 dark:text-gray-300">
                      <ShieldCheck size={18} />
                    </div>
                    <span className="text-[13.5px]">
                      Restricted Mode: {restrictedMode ? "On" : "Off"}
                    </span>
                  </div>
                  <ChevronRight size={16} className="text-gray-400" />
                </button>

                <button
                  onClick={() => setCurrentView("location")}
                  className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-5 flex justify-center text-gray-600 dark:text-gray-300">
                      <Globe size={18} />
                    </div>
                    <span className="text-[13.5px]">
                      Location: {selectedLocation}
                    </span>
                  </div>
                  <ChevronRight size={16} className="text-gray-400" />
                </button>

                <button
                  onClick={() => {
                    setIsOpen(false);
                    setShowKeyboardShortcuts(true);
                  }}
                  className="w-full flex items-center gap-3.5 px-4 py-2.5 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] transition-colors cursor-pointer text-left"
                >
                  <div className="w-5 flex justify-center text-gray-600 dark:text-gray-300">
                    <Keyboard size={18} />
                  </div>
                  <span className="text-[13.5px]">Keyboard shortcuts</span>
                </button>
              </div>

              {/* SECTION 4: Settings */}
              <div className="py-1 border-b border-gray-100 dark:border-[#3e3e3e]">
                <Link
                  href="/settings"
                  onClick={() => setIsOpen(false)}
                  className="flex items-center gap-3.5 px-4 py-2.5 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] transition-colors cursor-pointer"
                >
                  <div className="w-5 flex justify-center text-gray-600 dark:text-gray-300">
                    <Settings size={18} />
                  </div>
                  <span className="text-[13.5px]">Settings</span>
                </Link>
              </div>

              {/* SECTION 5: Help & Send feedback */}
              <div className="py-1">
                <Link
                  href="/settings?tab=help"
                  onClick={() => setIsOpen(false)}
                  className="flex items-center gap-3.5 px-4 py-2.5 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] transition-colors cursor-pointer"
                >
                  <div className="w-5 flex justify-center text-gray-600 dark:text-gray-300">
                    <HelpCircle size={18} />
                  </div>
                  <span className="text-[13.5px]">Help</span>
                </Link>

                <button
                  onClick={() => {
                    setIsOpen(false);
                    setShowFeedbackModal(true);
                  }}
                  className="w-full flex items-center gap-3.5 px-4 py-2.5 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] transition-colors cursor-pointer text-left"
                >
                  <div className="w-5 flex justify-center text-gray-600 dark:text-gray-300">
                    <MessageSquare size={18} />
                  </div>
                  <span className="text-[13.5px]">Send feedback</span>
                </button>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW: APPEARANCE SUBMENU                                  */}
          {/* ========================================================= */}
          {currentView === "appearance" && (
            <div className="py-2">
              <div className="flex items-center gap-3 px-3 py-2 border-b border-gray-100 dark:border-[#3e3e3e]">
                <button
                  onClick={() => setCurrentView("main")}
                  className="p-1 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] rounded-full cursor-pointer transition-colors"
                >
                  <ChevronLeft size={20} />
                </button>
                <span className="font-semibold text-sm">Appearance</span>
              </div>
              <p className="px-4 py-2 text-xs text-gray-500 dark:text-gray-400">
                Setting applies to this browser only. Time-Based adapts between 5:00 AM and 12:00 PM IST.
              </p>
              <div className="py-1">
                {[
                  { key: "system", label: "Use device theme" },
                  { key: "dark", label: "Dark theme" },
                  { key: "light", label: "Light theme" },
                ].map((item) => (
                  <button
                    key={item.key}
                    onClick={() => handleThemeChange(item.key as any)}
                    className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] transition-colors cursor-pointer text-left"
                  >
                    <span className="text-[13.5px]">{item.label}</span>
                    {effectiveTheme === item.key && (
                      <Check size={18} className="text-blue-500" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW: LANGUAGE SUBMENU                                    */}
          {/* ========================================================= */}
          {currentView === "language" && (
            <div className="py-2 max-h-[70vh] overflow-y-auto">
              <div className="flex items-center gap-3 px-3 py-2 border-b border-gray-100 dark:border-[#3e3e3e]">
                <button
                  onClick={() => setCurrentView("main")}
                  className="p-1 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] rounded-full cursor-pointer transition-colors"
                >
                  <ChevronLeft size={20} />
                </button>
                <span className="font-semibold text-sm">Choose your language</span>
              </div>
              <div className="py-1">
                {[
                  "British English",
                  "English (US)",
                  "Hindi (हिन्दी)",
                  "Spanish (Español)",
                  "French (Français)",
                  "German (Deutsch)",
                  "Japanese (日本語)",
                  "Arabic (العربية)",
                ].map((lang) => (
                  <button
                    key={lang}
                    onClick={() => {
                      setSelectedLanguage(lang);
                      setCurrentView("main");
                    }}
                    className="w-full flex items-center justify-between px-4 py-2 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] transition-colors cursor-pointer text-left text-xs"
                  >
                    <span>{lang}</span>
                    {selectedLanguage === lang && (
                      <Check size={16} className="text-blue-500" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW: LOCATION SUBMENU                                    */}
          {/* ========================================================= */}
          {currentView === "location" && (
            <div className="py-2 max-h-[70vh] overflow-y-auto">
              <div className="flex items-center gap-3 px-3 py-2 border-b border-gray-100 dark:border-[#3e3e3e]">
                <button
                  onClick={() => setCurrentView("main")}
                  className="p-1 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] rounded-full cursor-pointer transition-colors"
                >
                  <ChevronLeft size={20} />
                </button>
                <span className="font-semibold text-sm">Choose your location</span>
              </div>
              <div className="py-1">
                {[
                  "India",
                  "United States",
                  "United Kingdom",
                  "Canada",
                  "Australia",
                  "Germany",
                  "Japan",
                  "United Arab Emirates",
                ].map((loc) => (
                  <button
                    key={loc}
                    onClick={() => {
                      setSelectedLocation(loc);
                      setCurrentView("main");
                    }}
                    className="w-full flex items-center justify-between px-4 py-2 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] transition-colors cursor-pointer text-left text-xs"
                  >
                    <span>{loc}</span>
                    {selectedLocation === loc && (
                      <Check size={16} className="text-blue-500" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* VIEW: RESTRICTED MODE SUBMENU                             */}
          {/* ========================================================= */}
          {currentView === "restricted" && (
            <div className="py-2 p-4">
              <div className="flex items-center gap-3 pb-3 border-b border-gray-100 dark:border-[#3e3e3e] mb-3">
                <button
                  onClick={() => setCurrentView("main")}
                  className="p-1 hover:bg-gray-100 dark:hover:bg-[#3e3e3e] rounded-full cursor-pointer transition-colors"
                >
                  <ChevronLeft size={20} />
                </button>
                <span className="font-semibold text-sm">Restricted Mode</span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-4 leading-relaxed">
                This helps hide potentially mature videos. No filter is 100% accurate. This setting only applies to this browser.
              </p>
              <div className="flex items-center justify-between p-3 rounded-lg bg-gray-50 dark:bg-[#1f1f1f]">
                <span className="text-sm font-medium">Activate Restricted Mode</span>
                <input
                  type="checkbox"
                  checked={restrictedMode}
                  onChange={(e) => setRestrictedMode(e.target.checked)}
                  className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: KEYBOARD SHORTCUTS CHEATSHEET                      */}
      {/* ========================================================= */}
      {showKeyboardShortcuts && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#212121] text-gray-900 dark:text-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-gray-200 dark:border-gray-800 animate-in zoom-in-95">
            <div className="flex items-center justify-between pb-4 border-b dark:border-gray-800 mb-5">
              <div className="flex items-center gap-2">
                <Keyboard className="w-5 h-5 text-red-500" />
                <h3 className="text-lg font-bold">Keyboard shortcuts</h3>
              </div>
              <button
                onClick={() => setShowKeyboardShortcuts(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-white p-1 rounded-full cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs max-h-[60vh] overflow-y-auto pr-2">
              <div>
                <h4 className="font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-3">
                  Playback
                </h4>
                <div className="space-y-2.5">
                  <div className="flex justify-between items-center">
                    <span>Toggle play/pause</span>
                    <kbd className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded border dark:border-gray-700 font-mono">
                      Space or k
                    </kbd>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Rewind 10 seconds</span>
                    <kbd className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded border dark:border-gray-700 font-mono">
                      Left arrow or j
                    </kbd>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Fast forward 10 seconds</span>
                    <kbd className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded border dark:border-gray-700 font-mono">
                      Right arrow or l
                    </kbd>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Skip large intervals</span>
                    <kbd className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded border dark:border-gray-700 font-mono">
                      Shift + Left/Right
                    </kbd>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Seek to % (0-90%)</span>
                    <kbd className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded border dark:border-gray-700 font-mono">
                      0..9
                    </kbd>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Next video</span>
                    <kbd className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded border dark:border-gray-700 font-mono">
                      Shift + N
                    </kbd>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-3">
                  General & Controls
                </h4>
                <div className="space-y-2.5">
                  <div className="flex justify-between items-center">
                    <span>Toggle Fullscreen</span>
                    <kbd className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded border dark:border-gray-700 font-mono">
                      f
                    </kbd>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Toggle Theater mode</span>
                    <kbd className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded border dark:border-gray-700 font-mono">
                      t
                    </kbd>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Toggle Picture-in-Picture</span>
                    <kbd className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded border dark:border-gray-700 font-mono">
                      i or p
                    </kbd>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Toggle Subtitles/Captions</span>
                    <kbd className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded border dark:border-gray-700 font-mono">
                      c
                    </kbd>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Toggle Mute</span>
                    <kbd className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded border dark:border-gray-700 font-mono">
                      m
                    </kbd>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Volume Up / Down</span>
                    <kbd className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded border dark:border-gray-700 font-mono">
                      Up / Down arrows
                    </kbd>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Cycle playback speed</span>
                    <kbd className="px-2 py-1 bg-gray-100 dark:bg-gray-800 rounded border dark:border-gray-700 font-mono">
                      &gt; or &lt;
                    </kbd>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t dark:border-gray-800 flex justify-end">
              <Button
                onClick={() => setShowKeyboardShortcuts(false)}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-5 py-2 rounded-full"
              >
                Got it
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: REAL SEND FEEDBACK (Delivers to yourtubeentertainments@gmail.com) */}
      {/* ========================================================= */}
      <SendFeedbackModal
        isOpen={showFeedbackModal}
        onClose={() => setShowFeedbackModal(false)}
      />
    </div>
  );
}

