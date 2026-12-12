"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Video as VideoIcon } from "lucide-react";
import VideoUploader from "./VideoUploader";
import Channeldialogue from "./channeldialogue";
import { Button } from "./ui/button";
import { useUser } from "@/lib/AuthContext";

interface UploadVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploadSuccess?: () => void;
}

export default function UploadVideoModal({
  isOpen,
  onClose,
  onUploadSuccess,
}: UploadVideoModalProps) {
  const { user } = useUser();
  const [mounted, setMounted] = useState(false);
  const [isChannelDialogOpen, setIsChannelDialogOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!isOpen || !mounted) return null;

  const content = (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative my-auto bg-white dark:bg-[#212121] text-gray-900 dark:text-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden shadow-2xl border border-gray-200 dark:border-white/10 animate-in fade-in-0 zoom-in-95 duration-150 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Titlebar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-white/10 shrink-0">
          <h2 className="text-lg font-bold tracking-tight text-gray-900 dark:text-white">
            Upload video
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-full w-9 h-9 flex items-center justify-center text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#383838] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto">
          {!user?.channelname ? (
            <div className="text-center py-8 px-4 space-y-4">
              <div className="w-16 h-16 mx-auto rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400">
                <VideoIcon className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 dark:text-white">
                Create a channel to upload videos
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 max-w-md mx-auto">
                Before uploading your first video, you need to create your channel name and profile.
              </p>
              <div className="pt-2 flex justify-center gap-3">
                <Button variant="outline" onClick={onClose} className="rounded-full">
                  Cancel
                </Button>
                <Button
                  onClick={() => setIsChannelDialogOpen(true)}
                  className="bg-blue-600 hover:bg-blue-700 text-white rounded-full px-6"
                >
                  Create Channel
                </Button>
              </div>
              <Channeldialogue
                isopen={isChannelDialogOpen}
                onclose={() => setIsChannelDialogOpen(false)}
                mode="create"
              />
            </div>
          ) : (
            <VideoUploader
              channelId={user?._id || user?.id}
              channelName={user.channelname}
              onUploadSuccess={() => {
                if (onUploadSuccess) onUploadSuccess();
                onClose();
              }}
              onCancel={onClose}
            />
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined"
    ? createPortal(content, document.body)
    : null;
}
