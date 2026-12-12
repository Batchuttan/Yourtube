"use client";

import {
  ArrowLeft,
  Bell,
  Menu,
  Mic,
  Search,
  User,
  Video as VideoIcon,
  Plus,
} from "lucide-react";
import React, { useState } from "react";
import { Button } from "./ui/button";
import Link from "next/link";
import { Input } from "./ui/input";
import UserProfileMenu from "./UserProfileMenu";
import Channeldialogue from "./channeldialogue";
import UploadVideoModal from "./UploadVideoModal";
import { useRouter } from "next/router";
import { useUser } from "@/lib/AuthContext";
import { toast } from "sonner";

interface HeaderProps {
  onToggleSidebar?: () => void;
}

const Header = ({ onToggleSidebar }: HeaderProps) => {
  const {
    user,
    handlegooglesignin,
    handleManualLogin,
    sendPhoneOtp,
    resetPhoneAuth,
    isLoginModalOpen,
    setIsLoginModalOpen,
    openLoginModal,
  } = useUser();
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginMethod, setLoginMethod] = useState<"email" | "phone">("phone");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [phoneDeliveryEmail, setPhoneDeliveryEmail] = useState("");
  const [needsLinkedEmail, setNeedsLinkedEmail] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const router = useRouter();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setMobileSearchOpen(false);
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const handleKeypress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleSearch(e as any);
    }
  };

  const handleCreateClick = () => {
    if (!user) {
      openLoginModal();
    } else if (!user.channelname || !user.channelname.trim()) {
      toast.info("Please create a channel before uploading videos.");
      setIsDialogOpen(true);
    } else {
      setIsUploadModalOpen(true);
    }
  };

  return (
    <header className="sticky top-0 z-40 flex items-center justify-between px-2.5 sm:px-4 h-14 bg-white dark:bg-[#0f0f0f] border-b border-gray-200/70 dark:border-white/5 gap-1.5 sm:gap-2">
      {/* Mobile Expanded Search Overlay */}
      {mobileSearchOpen ? (
        <form
          onSubmit={handleSearch}
          className="flex sm:hidden items-center gap-2 w-full"
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setMobileSearchOpen(false)}
            aria-label="Back from search"
            className="rounded-full w-9 h-9 shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="flex flex-1 min-w-0">
            <Input
              type="search"
              autoFocus
              placeholder="Search YourTube"
              value={searchQuery}
              onKeyPress={handleKeypress}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="rounded-l-full border-gray-300 dark:border-[#303030] bg-white dark:bg-[#121212] text-sm h-9 px-3.5 border-r-0 text-gray-900 dark:text-white"
            />
            <button
              type="submit"
              aria-label="Search"
              className="rounded-r-full h-9 px-4 bg-gray-100 hover:bg-gray-200 dark:bg-[#222222] dark:hover:bg-[#272727] text-gray-700 dark:text-white border border-gray-300 dark:border-[#303030] border-l-0 flex items-center justify-center cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>
          </div>
        </form>
      ) : (
        <>
          {/* Left: Menu & YouTube Logo */}
          <div className="flex items-center gap-1.5 sm:gap-4 shrink-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onToggleSidebar?.()}
              aria-label="Toggle navigation menu"
              className="rounded-full w-9 h-9 sm:w-10 sm:h-10 text-gray-700 dark:text-white hover:bg-gray-100 dark:hover:bg-[#272727] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </Button>

            <Link href="/" className="flex items-center gap-1 group">
              <div className="bg-[#ff0000] px-2 py-1 rounded-xl flex items-center justify-center shadow-sm">
                <svg width="20" height="15" viewBox="0 0 24 18" fill="white">
                  <path d="M23.498 2.186a3.016 3.016 0 0 0-2.122-2.136C19.505 0 12 0 12 0s-7.505 0-9.377.05A3.017 3.017 0 0 0 .502 2.186C0 4.07 0 8 0 8s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.05 9.376.05 9.376.05s7.505 0 9.377-.05a3.015 3.015 0 0 0 2.122-2.136C24 11.93 24 8 24 8s0-3.93-.502-5.814zM9.545 11.568V4.432L15.818 8l-6.273 3.568z" />
                </svg>
              </div>
              <span className="text-base sm:text-xl font-bold tracking-tight text-gray-900 dark:text-white ml-0.5">
                YourTube
              </span>
              <span className="text-[10px] text-gray-500 dark:text-[#aaaaaa] font-medium -mt-2 ml-0.5 hidden sm:inline">
                IN
              </span>
            </Link>
          </div>

          {/* Center: Desktop/Tablet Search & Voice Input */}
          <form
            onSubmit={handleSearch}
            className="hidden sm:flex items-center gap-2 flex-1 max-w-2xl mx-2 md:mx-4 min-w-0"
          >
            <div className="flex flex-1 min-w-0">
              <Input
                type="search"
                placeholder="Search"
                value={searchQuery}
                onKeyPress={handleKeypress}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="rounded-l-full border-gray-300 dark:border-[#303030] bg-white dark:bg-[#121212] text-sm h-10 px-4 border-r-0 text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-[#888888] focus-visible:ring-0 focus-visible:border-blue-500 shadow-inner"
              />
              <button
                type="submit"
                aria-label="Search"
                className="rounded-r-full h-10 px-5 bg-gray-100 hover:bg-gray-200 dark:bg-[#222222] dark:hover:bg-[#272727] text-gray-700 dark:text-white border border-gray-300 dark:border-[#303030] border-l-0 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Search className="w-5 h-5 text-gray-600 dark:text-[#f1f1f1]" />
              </button>
            </div>

            <button
              type="button"
              title="Search with your voice"
              className="rounded-full h-10 w-10 bg-gray-100 hover:bg-gray-200 dark:bg-[#222222] dark:hover:bg-[#272727] text-gray-700 dark:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer hidden md:flex"
            >
              <Mic className="w-5 h-5" />
            </button>
          </form>

          {/* Right: Mobile Search Icon, + Create, Video Call, Notifications & Profile */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileSearchOpen(true)}
              aria-label="Open search"
              className="sm:hidden w-9 h-9 rounded-full flex items-center justify-center text-gray-700 dark:text-white hover:bg-gray-100 dark:hover:bg-[#272727] cursor-pointer"
            >
              <Search className="w-5 h-5" />
            </button>

            {/* + Create button */}
            <button
              type="button"
              onClick={handleCreateClick}
              className="flex items-center gap-1.5 rounded-full h-9 px-2.5 sm:px-3.5 text-sm font-medium bg-gray-100 hover:bg-gray-200 dark:bg-[#272727] dark:hover:bg-[#3f3f3f] text-gray-900 dark:text-white transition-colors cursor-pointer border border-transparent dark:border-white/5"
              title="Create or upload video"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Create</span>
            </button>

            {/* Video Call button */}
            <Link
              href="/call"
              className="flex items-center gap-1.5 rounded-full h-9 px-2.5 sm:px-3 text-xs font-semibold bg-red-600/10 hover:bg-red-600/20 text-red-600 dark:text-red-400 border border-red-500/20 transition-colors cursor-pointer"
              title="Video Calls & Meetings"
            >
              <VideoIcon className="w-4 h-4 text-red-500" />
              <span className="hidden md:inline">Video Call</span>
            </Link>

            {user ? (
              <>
                <button
                  type="button"
                  className="hidden sm:flex w-9 h-9 rounded-full items-center justify-center text-gray-700 dark:text-white hover:bg-gray-100 dark:hover:bg-[#272727] transition-colors cursor-pointer"
                  title="Notifications"
                >
                  <Bell className="w-5 h-5" />
                </button>

                <UserProfileMenu onCreateChannel={() => setIsDialogOpen(true)} />
              </>
            ) : (
              <Button
                className="flex items-center gap-1.5 rounded-full border border-blue-500/30 text-blue-500 hover:bg-blue-500/10 font-medium px-2.5 sm:px-4 py-1.5 h-9 text-xs sm:text-sm cursor-pointer"
                variant="ghost"
                onClick={openLoginModal}
              >
                <User className="w-4 h-4" />
                <span>Sign in</span>
              </Button>
            )}
          </div>
        </>
      )}

      {/* Channel Creation Dialog */}
      <Channeldialogue
        isopen={isDialogOpen}
        onclose={() => setIsDialogOpen(false)}
        mode="create"
      />

      {/* Studio-grade Video Upload Modal */}
      <UploadVideoModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
      />

      {/* Sign-in Modal */}
      {isLoginModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-[#212121] p-6 rounded-2xl w-full max-w-sm shadow-2xl border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white">
            <h2 className="text-xl font-bold mb-1">Sign in</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
              to continue to YourTube
            </p>

            {/* Auth Method Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-gray-100 dark:bg-[#141414] mb-4 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setLoginMethod("phone");
                }}
                className={`py-2 rounded-lg transition-colors cursor-pointer ${
                  loginMethod === "phone"
                    ? "bg-white dark:bg-[#2a2a2a] text-gray-900 dark:text-white shadow-sm"
                    : "text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
                }`}
              >
                Mobile + OTP
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginMethod("email");
                }}
                className={`py-2 rounded-lg transition-colors cursor-pointer ${
                  loginMethod === "email"
                    ? "bg-white dark:bg-[#2a2a2a] text-gray-900 dark:text-white shadow-sm"
                    : "text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
                }`}
              >
                Email
              </button>
            </div>

            {loginMethod === "phone" ? (
              <div className="space-y-3">
                <div>
                  <Input
                    type="tel"
                    placeholder="+91 9876543210"
                    value={phoneNumber}
                    onChange={(e) => {
                      setPhoneNumber(e.target.value);
                      if (needsLinkedEmail) setNeedsLinkedEmail(false);
                    }}
                    className="bg-gray-50 dark:bg-[#121212] border-gray-300 dark:border-[#383838]"
                  />
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                    Enter your mobile number (+91 for India).
                  </p>
                </div>

                <div>
                  <Input
                    type="email"
                    placeholder={
                      needsLinkedEmail
                        ? "Required: Enter email to receive OTP"
                        : "Email for OTP delivery (auto-detected if linked)"
                    }
                    value={phoneDeliveryEmail}
                    onChange={(e) => setPhoneDeliveryEmail(e.target.value)}
                    onKeyDown={async (e) => {
                      if (e.key === "Enter" && phoneNumber.trim() && !authBusy) {
                        setAuthBusy(true);
                        try {
                          const res = await sendPhoneOtp(phoneNumber, phoneDeliveryEmail);
                          if (res?.provider === "email_needed") {
                            setNeedsLinkedEmail(true);
                            toast.info(res.message);
                          } else {
                            setIsLoginModalOpen(false);
                            setNeedsLinkedEmail(false);
                            if (res?.requiresOtp) {
                              toast.success(`OTP sent via email to ${res.email}`);
                            } else {
                              toast.success(`Signed in with ${res?.phone}`);
                            }
                          }
                        } catch (err: any) {
                          toast.error(err?.response?.data?.message || err?.message || "Failed to send OTP.");
                        } finally {
                          setAuthBusy(false);
                        }
                      }
                    }}
                    className={`bg-gray-50 dark:bg-[#121212] ${
                      needsLinkedEmail
                        ? "border-amber-500 ring-1 ring-amber-500"
                        : "border-gray-300 dark:border-[#383838]"
                    }`}
                  />
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                    OTP is sent to your email inbox so mobile login works reliably without SMS charges.
                  </p>
                </div>

                <Button
                  disabled={authBusy || !phoneNumber.trim()}
                  onClick={async () => {
                    setAuthBusy(true);
                    try {
                      const res = await sendPhoneOtp(phoneNumber, phoneDeliveryEmail);
                      if (res?.provider === "email_needed") {
                        setNeedsLinkedEmail(true);
                        toast.info(res.message);
                      } else {
                        setIsLoginModalOpen(false);
                        setNeedsLinkedEmail(false);
                        if (res?.requiresOtp) {
                          toast.success(`OTP sent via email to ${res.email}`);
                        } else {
                          toast.success(`Signed in with ${res?.phone}`);
                        }
                      }
                    } catch (err: any) {
                      toast.error(err?.response?.data?.message || err?.message || "Failed to send OTP.");
                    } finally {
                      setAuthBusy(false);
                    }
                  }}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-full font-medium cursor-pointer"
                >
                  {authBusy ? "Sending OTP..." : "Send Email OTP"}
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <Input
                  type="email"
                  placeholder="Enter your email address"
                  value={loginIdentifier}
                  disabled={authBusy}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  onKeyDown={async (e) => {
                    if (e.key === "Enter" && loginIdentifier.trim() && !authBusy) {
                      setAuthBusy(true);
                      try {
                        const res = await handleManualLogin(loginIdentifier);
                        setIsLoginModalOpen(false);
                        if (res?.requiresOtp) {
                          toast.success(`OTP sent to ${res.email || loginIdentifier.trim()}`);
                        }
                      } catch (err: any) {
                        toast.error(err?.response?.data?.message || err?.message || "Failed to sign in.");
                      } finally {
                        setAuthBusy(false);
                      }
                    }
                  }}
                  className="bg-gray-50 dark:bg-[#121212] border-gray-300 dark:border-[#383838]"
                />
                <Button
                  disabled={authBusy || !loginIdentifier.trim()}
                  onClick={async () => {
                    setAuthBusy(true);
                    try {
                      const res = await handleManualLogin(loginIdentifier);
                      setIsLoginModalOpen(false);
                      if (res?.requiresOtp) {
                        toast.success(`OTP sent to ${res.email || loginIdentifier.trim()}`);
                      }
                    } catch (err: any) {
                      toast.error(err?.response?.data?.message || err?.message || "Failed to sign in.");
                    } finally {
                      setAuthBusy(false);
                    }
                  }}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-full font-medium cursor-pointer"
                >
                  {authBusy ? "Sending OTP..." : "Continue with Email"}
                </Button>
              </div>
            )}

            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-gray-200 dark:border-white/10"></span>
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white dark:bg-[#212121] px-2 text-gray-500 dark:text-gray-400">
                  Or continue with
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={authBusy}
                onClick={async () => {
                  setAuthBusy(true);
                  try {
                    await handlegooglesignin();
                    setIsLoginModalOpen(false);
                  } catch (err: any) {
                    toast.error(err?.message || "Google Sign-In failed.");
                  } finally {
                    setAuthBusy(false);
                  }
                }}
                className="w-full rounded-full font-medium flex items-center justify-center gap-2.5 border-gray-300 dark:border-white/20 bg-white dark:bg-[#181818] hover:bg-gray-50 dark:hover:bg-[#2a2a2a] cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                  <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                </svg>
                <span>Sign in with Google</span>
              </Button>

              <Button
                variant="ghost"
                onClick={() => {
                  resetPhoneAuth();
                  setNeedsLinkedEmail(false);
                  setIsLoginModalOpen(false);
                }}
                className="rounded-full cursor-pointer"
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};

export default Header;
