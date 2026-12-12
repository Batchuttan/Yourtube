"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { X, Loader2, CheckCircle2, MessageSquareQuote, Monitor, AlertCircle } from "lucide-react";
import { Button } from "./ui/button";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";
import { toast } from "sonner";

interface SendFeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SendFeedbackModal({ isOpen, onClose }: SendFeedbackModalProps) {
  const { user } = useUser();
  const [mounted, setMounted] = useState(false);
  const [feedbackText, setFeedbackText] = useState("");
  const [includeSystemInfo, setIncludeSystemInfo] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setFeedbackText("");
      setIsSuccess(false);
      setErrorMessage("");
    }
  }, [isOpen]);

  if (!isOpen || !mounted) return null;

  const handleSend = async () => {
    const trimmed = feedbackText.trim();
    if (!trimmed) {
      setErrorMessage("Please enter your feedback before sending.");
      return;
    }
    if (trimmed.length < 3) {
      setErrorMessage("Feedback must be at least 3 characters.");
      return;
    }

    try {
      setIsSending(true);
      setErrorMessage("");

      const payload = {
        feedback: trimmed,
        url: typeof window !== "undefined" ? window.location.href : "",
        userEmail: user?.email || "",
        userName: user?.name || user?.channelname || "Anonymous User",
        userId: user?._id || user?.id || "Anonymous",
        browser: typeof navigator !== "undefined" ? navigator.userAgent : "",
        os: typeof navigator !== "undefined" ? navigator.platform : "",
        deviceInfo: typeof window !== "undefined" ? `${window.innerWidth}x${window.innerHeight} screen` : "",
        includeScreenshot: includeSystemInfo,
      };

      const res = await axiosInstance.post("/feedback/send", payload);

      if (res.status === 200 || res.status === 201) {
        setIsSuccess(true);
        toast.success("Thank you for your feedback! Email sent to yourtubeentertainments@gmail.com");
        setTimeout(() => {
          onClose();
        }, 2200);
      } else {
        throw new Error(res.data?.message || "Failed to submit feedback");
      }
    } catch (err: any) {
      console.error("Feedback submission error:", err);
      const msg = err.response?.data?.message || err.message || "Failed to send feedback. Please try again.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setIsSending(false);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in-0 duration-150"
      onClick={onClose}
    >
      <div
        className="relative my-auto bg-white dark:bg-[#212121] text-gray-900 dark:text-white rounded-2xl w-full max-w-lg shadow-2xl border border-gray-200 dark:border-white/10 overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-red-100 dark:bg-red-950/60 flex items-center justify-center text-red-600 dark:text-red-400">
              <MessageSquareQuote className="w-4 h-4" />
            </div>
            <h2 className="text-base font-bold tracking-tight text-gray-900 dark:text-white">
              Send feedback to YourTube
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full w-8 h-8 flex items-center justify-center text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          {isSuccess ? (
            <div className="py-8 text-center space-y-3">
              <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-950/50 flex items-center justify-center text-emerald-600 dark:text-emerald-400 animate-in zoom-in-75 duration-200">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                Feedback Sent!
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 max-w-xs mx-auto">
                Thank you for helping us improve YourTube. Your message has been delivered to <strong>yourtubeentertainments@gmail.com</strong>.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Account line */}
              <div className="text-xs text-gray-500 dark:text-gray-400 flex items-center justify-between pb-1">
                <span>
                  Sending as:{" "}
                  <strong className="text-gray-800 dark:text-gray-200">
                    {user?.email || "Anonymous Guest"}
                  </strong>
                </span>
                <span className="text-[11px] text-gray-400">
                  {feedbackText.length}/1000
                </span>
              </div>

              {/* Textarea */}
              <textarea
                rows={5}
                maxLength={1000}
                autoFocus
                value={feedbackText}
                onChange={(e) => {
                  setFeedbackText(e.target.value);
                  if (errorMessage) setErrorMessage("");
                }}
                placeholder="Tell us what prompted this feedback, or share ideas to improve YourTube..."
                className="w-full text-sm p-3.5 rounded-xl border border-gray-300 dark:border-white/10 bg-gray-50 dark:bg-[#181818] text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all resize-none placeholder:text-gray-400"
              />

              {errorMessage && (
                <div className="flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* System Info Checkbox */}
              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-gray-600 dark:text-gray-300 select-none">
                <input
                  type="checkbox"
                  checked={includeSystemInfo}
                  onChange={(e) => setIncludeSystemInfo(e.target.checked)}
                  className="mt-0.5 rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500 h-4 w-4"
                />
                <span className="leading-relaxed">
                  Include system logs and diagnostic information (URL, browser type, device resolution) to help resolve issues faster.
                </span>
              </label>

              {/* Legal disclaimer */}
              <p className="text-[11px] text-gray-400 dark:text-gray-500 leading-tight">
                Some account and system info will be sent to YourTube support. We will use it to address technical issues and improve our services, subject to our Privacy Policy and Terms of Service.
              </p>

              {/* Footer Buttons */}
              <div className="pt-2 flex items-center justify-end gap-3 border-t border-gray-100 dark:border-white/10">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={onClose}
                  disabled={isSending}
                  className="rounded-full text-xs font-semibold px-4"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleSend}
                  disabled={isSending || !feedbackText.trim()}
                  className="bg-blue-600 hover:bg-blue-700 text-white rounded-full text-xs font-semibold px-6 h-9 transition-colors flex items-center gap-2"
                >
                  {isSending ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <span>Send</span>
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}

