import React, { useState, useEffect } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import {
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
  Languages,
  Clock,
  MapPin,
  Pencil,
  Trash2,
  Flag,
  History,
  MoreVertical,
  Check,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { formatDistanceToNow, format } from "date-fns";
import axiosInstance from "@/lib/axiosinstance";
import { CommentItem, SUPPORTED_LANGUAGES, TranslationData } from "./types";
import { EditHistoryModal } from "./EditHistoryModal";
import { ReportModal } from "./ReportModal";

interface CommentCardProps {
  comment: CommentItem;
  currentUserId?: string;
  currentUserName?: string;
  currentUserImage?: string;
  preferredTargetLang: string;
  onCommentUpdated: () => void;
  onReplyAdded: (parentCommentId: string, replyText: string) => Promise<boolean>;
  replies?: CommentItem[];
  repliesByParent?: { [key: string]: CommentItem[] };
  depth?: number;
  onOpenCaptcha?: (reason: string, callback: (token: string, ans: string) => void) => void;
  userSuggestions?: Array<{ name: string; handle: string; image: string }>;
}

const TIME_LIMIT_MS = 15 * 60 * 1000; // 15 minutes

export const CommentCard: React.FC<CommentCardProps> = ({
  comment,
  currentUserId,
  currentUserName,
  currentUserImage,
  preferredTargetLang,
  onCommentUpdated,
  onReplyAdded,
  replies = [],
  repliesByParent = {},
  depth = 0,
  userSuggestions = [],
}) => {
  // Reactions
  const [likes, setLikes] = useState<string[]>(comment.likes || []);
  const [dislikes, setDislikes] = useState<string[]>(comment.dislikes || []);
  const [isLiking, setIsLiking] = useState(false);

  // Translation State
  const [isTranslating, setIsTranslating] = useState(false);
  const [translation, setTranslation] = useState<TranslationData | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [selectedTargetLang, setSelectedTargetLang] = useState<string>(preferredTargetLang || "en");

  // Editing State
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(comment.commentbody);
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Reply State
  const [isReplying, setIsReplying] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [replyLoading, setReplyLoading] = useState(false);
  const [showReplies, setShowReplies] = useState(true);

  // Mention Autocomplete in Reply
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [cursorPos, setCursorPos] = useState<number>(0);

  // Modals
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);

  // Safe date resolution (handles commentedon, createdAt, updatedAt with fallback)
  const rawDate = comment.commentedon || comment.createdAt || comment.updatedAt;
  const safeDateObj = rawDate ? new Date(rawDate) : new Date();
  const validCommentDate = isNaN(safeDateObj.getTime()) ? new Date() : safeDateObj;

  const formattedFull = (() => {
    try {
      return format(validCommentDate, "MMM d, yyyy, h:mm a");
    } catch {
      return "Recent";
    }
  })();

  const formattedDistance = (() => {
    try {
      return formatDistanceToNow(validCommentDate) + " ago";
    } catch {
      return "Just now";
    }
  })();

  const formattedTitle = (() => {
    try {
      return format(validCommentDate, "PPpp");
    } catch {
      return "Recent";
    }
  })();

  // Time limit check
  const postedTime = validCommentDate.getTime();
  const timeElapsed = Date.now() - postedTime;
  const isWithinTimeLimit = timeElapsed <= TIME_LIMIT_MS;
  const remainingMinutes = Math.max(0, Math.ceil((TIME_LIMIT_MS - timeElapsed) / 60000));
  const isAuthor = currentUserId && comment.userid === currentUserId;

  // Sync likes/dislikes with prop changes
  useEffect(() => {
    setLikes(comment.likes || []);
    setDislikes(comment.dislikes || []);
  }, [comment.likes, comment.dislikes]);

  const hasLiked = currentUserId ? likes.includes(currentUserId) : false;
  const hasDisliked = currentUserId ? dislikes.includes(currentUserId) : false;

  // 1. Like Handler
  const handleLike = async () => {
    if (!currentUserId || currentUserId === "guest") {
      alert("Please sign in or continue to react to comments.");
      return;
    }
    if (isLiking) return;
    setIsLiking(true);

    try {
      const res = await axiosInstance.post(`/comment/like/${comment._id}`, {
        userid: currentUserId,
      });
      if (res.data?.success) {
        setLikes(res.data.likes);
        setDislikes(res.data.dislikes);
      }
    } catch (err) {
      console.error("Like error:", err);
    } finally {
      setIsLiking(false);
    }
  };

  // 2. Dislike Handler (Explicitly DOES NOT delete comments)
  const handleDislike = async () => {
    if (!currentUserId || currentUserId === "guest") {
      alert("Please sign in or continue to react to comments.");
      return;
    }
    if (isLiking) return;
    setIsLiking(true);

    try {
      const res = await axiosInstance.post(`/comment/dislike/${comment._id}`, {
        userid: currentUserId,
      });
      if (res.data?.success) {
        setLikes(res.data.likes);
        setDislikes(res.data.dislikes);
      }
    } catch (err) {
      console.error("Dislike error:", err);
    } finally {
      setIsLiking(false);
    }
  };

  // 3. Translation Handler (With graceful error fallback)
  const handleTranslate = async (targetLang?: string) => {
    const lang = targetLang || selectedTargetLang || preferredTargetLang || "en";
    setIsTranslating(true);
    setTranslationError(null);

    try {
      const res = await axiosInstance.post("/comment/translate", {
        text: comment.commentbody,
        targetLang: lang,
      });

      if (res.data?.success && res.data.translatedText) {
        setTranslation({
          translatedText: res.data.translatedText,
          detectedLang: res.data.detectedLang,
          targetLang: res.data.targetLang || lang,
          service: res.data.service,
        });
        setShowOriginal(false);
      } else {
        // Translation Failure handling edge case
        setTranslationError(
          res.data?.message || "Translation unavailable for this language. Showing original text."
        );
      }
    } catch (err: any) {
      console.warn("Translation request error:", err);
      setTranslationError("Translation service unavailable. Showing original comment.");
    } finally {
      setIsTranslating(false);
    }
  };

  // 4. Save Comment Edit (With 15 min limit & Concurrency control)
  const handleSaveEdit = async () => {
    if (!editText.trim()) return;
    setEditLoading(true);
    setEditError(null);

    try {
      const res = await axiosInstance.post(`/comment/editcomment/${comment._id}`, {
        commentbody: editText.trim(),
        userid: currentUserId,
        version: comment.version || 1, // Concurrency control
      });

      if (res.data?.success) {
        setIsEditing(false);
        onCommentUpdated();
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || "Failed to update comment.";
      setEditError(msg);
    } finally {
      setEditLoading(false);
    }
  };

  // 5. Delete Comment (With 15 min limit & Tombstone for existing replies)
  const handleDeleteComment = async () => {
    const confirmDelete = window.confirm(
      "Are you sure you want to delete this comment? If it has replies, the thread will be preserved."
    );
    if (!confirmDelete) return;

    try {
      const res = await axiosInstance.delete(`/comment/deletecomment/${comment._id}`, {
        data: { userid: currentUserId },
      });
      if (res.data?.comment) {
        onCommentUpdated();
      }
    } catch (err: any) {
      const msg = err.response?.data?.message || "Failed to delete comment.";
      alert(msg);
    }
  };

  // 6. Submit Reply
  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    setReplyLoading(true);

    const success = await onReplyAdded(comment._id, replyText.trim());
    if (success) {
      setReplyText("");
      setIsReplying(false);
      setShowReplies(true);
    }
    setReplyLoading(false);
  };

  // Mention detection in reply
  const handleReplyTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    const pos = e.target.selectionStart;
    setReplyText(val);
    setCursorPos(pos);

    const textBeforeCursor = val.slice(0, pos);
    const lastAtIdx = textBeforeCursor.lastIndexOf("@");
    if (lastAtIdx !== -1 && (lastAtIdx === 0 || /\s/.test(textBeforeCursor[lastAtIdx - 1]))) {
      const query = textBeforeCursor.slice(lastAtIdx + 1);
      if (!/\s/.test(query)) {
        setMentionQuery(query);
        return;
      }
    }
    setMentionQuery(null);
  };

  const insertMention = (handle: string) => {
    const textBeforeCursor = replyText.slice(0, cursorPos);
    const textAfterCursor = replyText.slice(cursorPos);
    const lastAtIdx = textBeforeCursor.lastIndexOf("@");
    if (lastAtIdx !== -1) {
      const newBefore = textBeforeCursor.slice(0, lastAtIdx) + `@${handle} `;
      setReplyText(newBefore + textAfterCursor);
      setMentionQuery(null);
    }
  };

  // 7. Render Text with Styled Mentions (@username)
  const renderCommentBody = (text: string) => {
    const mentionRegex = /(@[a-zA-Z0-9_\-\.]+)/g;
    const parts = text.split(mentionRegex);

    return parts.map((part, index) => {
      if (/^@[a-zA-Z0-9_\-\.]+$/.test(part)) {
        return (
          <span
            key={index}
            className="inline-flex items-center text-blue-600 dark:text-blue-400 font-medium hover:underline bg-blue-50/60 dark:bg-blue-950/40 px-1 py-0.5 rounded cursor-pointer"
          >
            {part}
          </span>
        );
      }
      return <span key={index}>{part}</span>;
    });
  };

  const isTombstone = comment.isDeleted;
  const effectiveTargetLang = selectedTargetLang || preferredTargetLang || "ml";
  const targetLangObj = SUPPORTED_LANGUAGES.find((l) => l.code === effectiveTargetLang);
  const targetLangName = targetLangObj?.name?.split(" ")[0] || "Malayalam";

  return (
    <div className={`group flex gap-3 sm:gap-4 transition duration-150 font-sans ${depth > 0 ? "mt-3" : "mt-4"}`}>
      {/* Avatar */}
      <Avatar className="w-10 h-10 shrink-0 ring-1 ring-black/10 dark:ring-white/10 mt-0.5">
        <AvatarImage
          src={
            isTombstone
              ? ""
              : comment.userimage ||
              `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(
                comment.usercommented || "user"
              )}`
          }
        />
        <AvatarFallback className="bg-gradient-to-tr from-rose-500 to-indigo-600 text-white font-semibold text-xs">
          {isTombstone ? "?" : (comment.usercommented?.[0] || "U").toUpperCase()}
        </AvatarFallback>
      </Avatar>

      {/* Main Comment Area */}
      <div className="flex-1 space-y-1 min-w-0">
        {/* Comment Header: Username, Time, Edited status, More Actions */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <span
              className={`font-semibold text-[13px] ${isTombstone
                ? "text-gray-400 italic"
                : "text-gray-900 dark:text-white hover:underline cursor-pointer"
                }`}
            >
              @{comment.usercommented}
            </span>

            <span
              className="text-xs text-gray-500 dark:text-[#aaaaaa]"
              title={formattedTitle}
            >
              {formattedDistance} • {formattedFull}
            </span>

            {/* User Location */}
            {!isTombstone && comment.userlocation && (
              <span className="inline-flex items-center gap-1 text-[11px] text-gray-400 dark:text-gray-500">
                • {comment.userlocation}
              </span>
            )}

            {/* Edited Status badge */}
            {!isTombstone && comment.isEdited && (
              <button
                type="button"
                onClick={() => setShowHistoryModal(true)}
                title="Click to view edit history"
                className="text-[11px] text-gray-500 hover:text-blue-600 dark:text-gray-400 dark:hover:text-blue-400 hover:underline transition cursor-pointer"
              >
                (edited)
              </button>
            )}

            {/* Flagged Review Status badge */}
            {comment.isFlagged && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                <ShieldAlert className="w-3 h-3" />
                Under Admin Review
              </span>
            )}
          </div>

          {/* Actions Dropdown */}
          {!isTombstone && (
            <div className="opacity-0 group-hover:opacity-100 transition">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full text-gray-500 dark:text-gray-400 hover:text-black dark:hover:text-white">
                    <MoreVertical className="w-4 h-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48 text-xs rounded-xl shadow-xl p-1 bg-white dark:bg-[#282828] border-gray-200 dark:border-white/10">
                  {isAuthor && isWithinTimeLimit && (
                    <DropdownMenuItem
                      onClick={() => {
                        setIsEditing(true);
                        setEditText(comment.commentbody);
                      }}
                      className="cursor-pointer gap-2 py-2"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit comment ({remainingMinutes}m left)
                    </DropdownMenuItem>
                  )}
                  {isAuthor && isWithinTimeLimit && (
                    <DropdownMenuItem
                      onClick={handleDeleteComment}
                      className="cursor-pointer text-red-600 dark:text-red-400 gap-2 py-2"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete comment
                    </DropdownMenuItem>
                  )}
                  {isAuthor && !isWithinTimeLimit && (
                    <DropdownMenuItem disabled className="text-gray-400 text-[11px]">
                      <Clock className="w-3 h-3 mr-1" />
                      15m Edit/Delete limit expired
                    </DropdownMenuItem>
                  )}
                  {comment.isEdited && (
                    <DropdownMenuItem
                      onClick={() => setShowHistoryModal(true)}
                      className="cursor-pointer gap-2 py-2"
                    >
                      <History className="w-3.5 h-3.5" />
                      View edit history
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    onClick={() => setShowReportModal(true)}
                    className="cursor-pointer text-amber-600 dark:text-amber-400 gap-2 py-2"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Report comment
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </div>

        {/* Comment Content / Editor */}
        {isEditing ? (
          <div className="space-y-2 mt-2 p-3 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/20 dark:bg-blue-950/10">
            <div className="flex items-center justify-between text-xs text-blue-700 dark:text-blue-300 font-medium">
              <span>Edit your comment</span>
              <span className="flex items-center gap-1 text-[11px] text-gray-500">
                <Clock className="w-3 h-3" /> {remainingMinutes}m remaining in edit window
              </span>
            </div>

            {editError && (
              <div className="p-2.5 rounded-lg bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 text-xs flex items-center justify-between gap-2">
                <span>{editError}</span>
                {editError.toLowerCase().includes("conflict") && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditing(false);
                      setEditError(null);
                      onCommentUpdated();
                    }}
                    className="underline font-semibold shrink-0 cursor-pointer"
                  >
                    Refresh latest
                  </button>
                )}
              </div>
            )}

            <Textarea
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              rows={3}
              className="w-full text-sm resize-none rounded-lg bg-white dark:bg-gray-800"
            />

            <div className="flex justify-end gap-2 pt-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIsEditing(false);
                  setEditText(comment.commentbody);
                  setEditError(null);
                }}
                disabled={editLoading}
                className="text-xs rounded-lg"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleSaveEdit}
                disabled={editLoading || !editText.trim()}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs rounded-lg px-4"
              >
                {editLoading ? "Saving..." : "Save changes"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="text-[14px] text-gray-900 dark:text-[#f1f1f1] break-words leading-relaxed">
            {isTombstone ? (
              <p className="text-gray-400 dark:text-gray-500 italic text-xs">
                [This comment has been deleted by user]
              </p>
            ) : (
              <div>
                {/* Comment Text */}
                {translation && !showOriginal ? (
                  <p>{renderCommentBody(translation.translatedText)}</p>
                ) : (
                  <p>{renderCommentBody(comment.commentbody)}</p>
                )}

                {/* Direct Translate Link matching real YouTube screenshot */}
                {translation ? (
                  <button
                    type="button"
                    onClick={() => setShowOriginal(!showOriginal)}
                    className="text-xs text-gray-500 dark:text-[#aaaaaa] hover:underline cursor-pointer block mt-1 font-medium select-none"
                  >
                    {showOriginal
                      ? `Translate to ${targetLangName}`
                      : "Show original (Translated by Google)"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleTranslate(effectiveTargetLang)}
                    disabled={isTranslating}
                    className="text-[13px] text-blue-500 dark:text-blue-400 hover:underline cursor-pointer block mt-1 font-medium select-none"
                  >
                    {isTranslating ? "Translating..." : `Translate to ${targetLangName}`}
                  </button>
                )}

                {/* Translation failure notice (Edge Case) */}
                {translationError && (
                  <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between mt-1">
                    <span>{translationError}</span>
                    <button
                      type="button"
                      onClick={() => setTranslationError(null)}
                      className="text-amber-600 hover:underline text-[11px]"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Real YouTube Action Toolbar: Like, Dislike, Reply */}
        {!isTombstone && (
          <div className="flex items-center gap-4 mt-1.5 text-xs text-gray-700 dark:text-[#aaaaaa] font-medium">
            {/* Like */}
            <button
              type="button"
              onClick={handleLike}
              disabled={isLiking}
              className={`flex items-center gap-1.5 p-1 rounded-full hover:text-black dark:hover:text-white transition cursor-pointer ${hasLiked ? "text-blue-600 dark:text-blue-400 font-semibold" : ""
                }`}
              title="Like comment"
            >
              <ThumbsUp className={`w-3.5 h-3.5 ${hasLiked ? "fill-current" : ""}`} />
              {likes.length > 0 && <span className="text-xs">{likes.length}</span>}
            </button>

            {/* Dislike */}
            <button
              type="button"
              onClick={handleDislike}
              disabled={isLiking}
              className={`flex items-center p-1 rounded-full hover:text-black dark:hover:text-white transition cursor-pointer ${hasDisliked ? "text-red-500 font-semibold" : ""
                }`}
              title="Dislike"
            >
              <ThumbsDown className={`w-3.5 h-3.5 ${hasDisliked ? "fill-current" : ""}`} />
              {dislikes.length > 0 && <span className="text-xs">{dislikes.length}</span>}
            </button>

            {/* Reply */}
            <button
              type="button"
              onClick={() => {
                setIsReplying(!isReplying);
                if (!isReplying && !replyText) {
                  setReplyText(`@${comment.usercommented} `);
                }
              }}
              className="hover:bg-black/5 dark:hover:bg-white/10 px-3 py-1.5 rounded-full text-gray-900 dark:text-white font-semibold transition cursor-pointer"
            >
              Reply
            </button>
          </div>
        )}

        {/* Reply Composer */}
        {isReplying && (
          <form onSubmit={handleReplySubmit} className="space-y-2 mt-3 pt-2 relative animate-in fade-in-50 duration-150">
            <div className="flex gap-2">
              <Avatar className="w-7 h-7 shrink-0">
                <AvatarImage src={currentUserImage || ""} />
                <AvatarFallback className="text-[10px]">
                  {(currentUserName?.[0] || "U").toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 relative">
                <Textarea
                  value={replyText}
                  onChange={handleReplyTextChange}
                  placeholder={`Reply to @${comment.usercommented}... (Type @ to mention)`}
                  rows={2}
                  className="w-full text-xs p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#1f1f1f] text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500/50"
                />

                {/* Autocomplete mention popover */}
                {mentionQuery !== null && userSuggestions.length > 0 && (
                  <div className="absolute left-0 bottom-full mb-1 z-30 w-56 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-xl overflow-hidden max-h-40 overflow-y-auto text-xs">
                    <div className="px-2.5 py-1 text-[10px] font-bold text-gray-400 uppercase bg-gray-50 dark:bg-gray-900 border-b border-gray-100 dark:border-gray-700">
                      Mention User
                    </div>
                    {userSuggestions
                      .filter((u) =>
                        u.handle.toLowerCase().includes(mentionQuery.toLowerCase()) ||
                        u.name.toLowerCase().includes(mentionQuery.toLowerCase())
                      )
                      .slice(0, 5)
                      .map((u) => (
                        <button
                          key={u.handle}
                          type="button"
                          onClick={() => insertMention(u.handle)}
                          className="w-full px-2.5 py-1.5 flex items-center gap-2 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-left transition cursor-pointer"
                        >
                          <Avatar className="w-5 h-5">
                            <AvatarImage src={u.image} />
                            <AvatarFallback className="text-[9px]">
                              {u.name[0]}
                            </AvatarFallback>
                          </Avatar>
                          <div className="truncate">
                            <div className="font-medium text-gray-800 dark:text-gray-200">
                              {u.name}
                            </div>
                            <div className="text-[10px] text-gray-400">@{u.handle}</div>
                          </div>
                        </button>
                      ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pr-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIsReplying(false);
                  setReplyText("");
                }}
                className="h-8 text-xs rounded-full"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={replyLoading || !replyText.trim()}
                className="h-8 bg-blue-600 hover:bg-blue-700 text-white text-xs rounded-full px-4"
              >
                {replyLoading ? "Posting..." : "Reply"}
              </Button>
            </div>
          </form>
        )}

        {/* Threaded replies toggle: '1 reply ∨' matching real YouTube */}
        {replies.length > 0 && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowReplies(!showReplies)}
              className="flex items-center gap-2 text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 px-3 py-1.5 rounded-full transition cursor-pointer"
            >
              {showReplies ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              <span>
                {replies.length} {replies.length === 1 ? "reply" : "replies"}
              </span>
            </button>

            {/* Child replies list */}
            {showReplies && (
              <div className="pl-4 sm:pl-6 border-l-2 border-gray-200 dark:border-white/10 space-y-3 mt-2">
                {replies.map((childReply) => (
                  <CommentCard
                    key={childReply._id}
                    comment={childReply}
                    currentUserId={currentUserId}
                    currentUserName={currentUserName}
                    currentUserImage={currentUserImage}
                    preferredTargetLang={preferredTargetLang}
                    onCommentUpdated={onCommentUpdated}
                    onReplyAdded={onReplyAdded}
                    replies={repliesByParent[String(childReply._id)] || []}
                    repliesByParent={repliesByParent}
                    depth={depth + 1}
                    userSuggestions={userSuggestions}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Revision History Modal */}
      <EditHistoryModal
        isOpen={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        commentId={comment._id}
      />

      {/* Report Modal */}
      <ReportModal
        isOpen={showReportModal}
        onClose={() => setShowReportModal(false)}
        commentId={comment._id}
        commentSnippet={comment.commentbody}
        currentUserId={currentUserId}
        currentUserName={currentUserName}
        onReportSubmitted={onCommentUpdated}
      />
    </div>
  );
};
