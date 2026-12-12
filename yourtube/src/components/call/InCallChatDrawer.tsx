"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  X,
  Send,
  Smile,
  Paperclip,
  Download,
  FileText,
  Lock,
  Loader2,
} from "lucide-react";
import { CallChatMessage } from "@/lib/callTypes";
import axiosInstance from "@/lib/axiosinstance";

interface InCallChatDrawerProps {
  roomId: string;
  userId: string;
  messages: CallChatMessage[];
  canSendChat: boolean;
  onSendMessage: (payload: {
    type: "text" | "emoji" | "file";
    content: string;
    fileUrl?: string;
    fileName?: string;
    fileSize?: number;
    fileMimeType?: string;
  }) => Promise<void>;
  onClose: () => void;
}

const EMOJIS = ["😀", "😂", "❤️", "👍", "👏", "🎉", "🔥", "💯", "🚀", "🙌", "😮", "🤝"];

function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function InCallChatDrawer({
  roomId,
  userId,
  messages,
  canSendChat,
  onSendMessage,
  onClose,
}: InCallChatDrawerProps) {
  const [text, setText] = useState("");
  const [showEmojis, setShowEmojis] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const backendUrl =
    process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!canSendChat || !text.trim()) return;
    setErrorMsg(null);
    const trimmed = text.trim();
    setText("");
    setShowEmojis(false);
    try {
      await onSendMessage({ type: "text", content: trimmed });
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to send message.");
    }
  };

  const handleEmojiClick = (emoji: string) => {
    setText((prev) => prev + emoji);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !canSendChat) return;
    setErrorMsg(null);
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("userId", userId);

      const res = await axiosInstance.post(
        `/call/chat/upload/${roomId}`,
        formData,
        {
          headers: { "Content-Type": "multipart/form-data" },
        }
      );

      await onSendMessage({
        type: "file",
        content: `Shared file: ${res.data.fileName}`,
        fileUrl: res.data.fileUrl,
        fileName: res.data.fileName,
        fileSize: res.data.fileSize,
        fileMimeType: res.data.fileMimeType,
      });
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message || "Failed to upload file attachment."
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <aside className="fixed inset-0 z-40 md:static md:w-80 lg:w-96 bg-zinc-900 border-l border-zinc-800 flex flex-col h-full shrink-0 text-white">
      {/* Drawer Header */}
      <div className="px-4 py-3.5 border-b border-zinc-800 flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-sm">In-Call Messages</h3>
          <p className="text-[11px] text-zinc-400">
            Messages, emojis & files visible to participants
          </p>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-full hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && (
          <div className="text-center text-xs text-zinc-500 mt-10 px-4">
            No messages yet. Share messages, emojis, or files with everyone in the meeting.
          </div>
        )}

        {messages.map((msg) => {
          const isMine = msg.senderId === userId;
          const isImage =
            msg.type === "file" &&
            msg.fileMimeType?.startsWith("image/");
          const fullFileUrl = msg.fileUrl?.startsWith("http")
            ? msg.fileUrl
            : `${backendUrl}${msg.fileUrl}`;

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
            >
              <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 mb-1 px-1">
                <span className="font-semibold text-zinc-300">
                  {isMine ? "You" : msg.senderName}
                </span>
                <span>
                  {new Date(msg.timestamp).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>

              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed break-words ${
                  isMine
                    ? "bg-blue-600 text-white rounded-br-sm"
                    : "bg-zinc-800 text-zinc-100 rounded-bl-sm"
                }`}
              >
                {msg.type === "file" && msg.fileUrl ? (
                  <div className="space-y-2">
                    {isImage && (
                      <a
                        href={fullFileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block rounded-lg overflow-hidden border border-white/10"
                      >
                        <img
                          src={fullFileUrl}
                          alt={msg.fileName || "Attachment"}
                          className="max-h-40 w-full object-cover"
                        />
                      </a>
                    )}
                    <a
                      href={fullFileUrl}
                      download={msg.fileName}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2.5 p-2 rounded-lg bg-black/25 hover:bg-black/40 transition-colors"
                    >
                      <FileText size={18} className="shrink-0 text-blue-300" />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium truncate">{msg.fileName}</p>
                        <p className="text-[10px] opacity-75">
                          {formatBytes(msg.fileSize)}
                        </p>
                      </div>
                      <Download size={14} className="shrink-0" />
                    </a>
                  </div>
                ) : (
                  <span>{msg.content}</span>
                )}
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {/* Error Alert */}
      {errorMsg && (
        <div className="mx-3 mb-2 px-3 py-1.5 rounded-lg bg-red-500/20 border border-red-500/40 text-red-300 text-[11px]">
          {errorMsg}
        </div>
      )}

      {/* Emoji Popover Strip */}
      {showEmojis && canSendChat && (
        <div className="mx-3 mb-2 p-2 rounded-xl bg-zinc-800 border border-zinc-700 flex flex-wrap gap-1.5">
          {EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => handleEmojiClick(em)}
              className="text-lg hover:scale-125 transition-transform p-1 cursor-pointer"
            >
              {em}
            </button>
          ))}
        </div>
      )}

      {/* Composer */}
      {canSendChat ? (
        <form
          onSubmit={handleSend}
          className="p-3 border-t border-zinc-800 flex items-center gap-2 bg-zinc-950/60"
        >
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            title="Share file in chat"
            className="p-2 rounded-full hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer disabled:opacity-50"
          >
            {uploading ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <Paperclip size={17} />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowEmojis((prev) => !prev)}
            title="Insert emoji"
            className={`p-2 rounded-full hover:bg-zinc-800 cursor-pointer ${
              showEmojis ? "text-amber-400" : "text-zinc-400 hover:text-white"
            }`}
          >
            <Smile size={17} />
          </button>

          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Send a message..."
            className="flex-1 bg-zinc-800 text-white placeholder-zinc-400 text-xs px-3.5 py-2 rounded-full border border-zinc-700 focus:outline-none focus:border-blue-500"
          />

          <button
            type="submit"
            disabled={!text.trim()}
            className="p-2 rounded-full bg-blue-600 hover:bg-blue-700 disabled:bg-zinc-800 disabled:text-zinc-500 text-white transition-colors cursor-pointer"
          >
            <Send size={16} />
          </button>
        </form>
      ) : (
        <div className="p-3 border-t border-zinc-800 bg-zinc-950/60 flex items-center justify-center gap-2 text-xs text-zinc-400">
          <Lock size={14} />
          <span>Chat disabled by host</span>
        </div>
      )}
    </aside>
  );
}

