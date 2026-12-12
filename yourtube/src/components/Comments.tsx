import React, { useEffect, useState, useRef } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Textarea } from "./ui/textarea";
import { Button } from "./ui/button";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";
import {
  CommentItem,
  SUPPORTED_LANGUAGES,
} from "./comments/types";
import { CommentCard } from "./comments/CommentCard";
import { CaptchaModal } from "./comments/CaptchaModal";
import { AdminModerationModal } from "./comments/AdminModerationModal";
import {
  Shield,
  Languages,
  AlertCircle,
  MapPin,
  Sparkles,
  Loader2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

interface CommentsProps {
  videoId?: string | string[];
}

const Comments: React.FC<CommentsProps> = ({ videoId }) => {
  const vid = Array.isArray(videoId) ? videoId[0] : (videoId || "");
  const { user, openLoginModal } = useUser();
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "most_liked" | "most_relevant">("most_relevant");
  const [preferredLang, setPreferredLang] = useState<string>("ml"); // default Malayalam as in screenshot or en

  // Comment Composer
  const [newComment, setNewComment] = useState("");
  const [isComposerExpanded, setIsComposerExpanded] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [composerError, setComposerError] = useState<{
    title?: string;
    message: string;
    type?: "error" | "warning" | "rate_limit";
  } | null>(null);
  const [userLocation, setUserLocation] = useState<string>("Detecting location...");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Mentions Autocomplete
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionCursorPos, setMentionCursorPos] = useState<number>(0);
  const [userSuggestions, setUserSuggestions] = useState<
    Array<{ name: string; handle: string; image: string }>
  >([]);

  // CAPTCHA State
  const [isCaptchaOpen, setIsCaptchaOpen] = useState(false);
  const [captchaReason, setCaptchaReason] = useState<string>("");
  const pendingCommentPayload = useRef<{
    text: string;
    parentCommentId?: string | null;
  } | null>(null);

  // Admin Moderation Modal
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);

  // Fetch comments on vid or sort changes
  useEffect(() => {
    if (vid) {
      loadComments();
      loadUserSuggestions();
      resolveUserLocation();
    }
  }, [vid, sortBy]);

  const loadComments = async () => {
    if (!vid) return;
    setLoading(true);
    try {
      const res = await axiosInstance.get(`/comment/${vid}?sort=${sortBy}`);
      setComments(res.data);
    } catch (error) {
      console.error("Failed to load comments:", error);
    } finally {
      setLoading(false);
    }
  };

  const loadUserSuggestions = async () => {
    try {
      const res = await axiosInstance.get("/comment/users/suggestions");
      setUserSuggestions(res.data);
    } catch (err) {
      console.error("Failed to load user suggestions:", err);
    }
  };

  const resolveUserLocation = async () => {
    try {
      const res = await axiosInstance.get("/comment/user/location");
      if (res.data?.location) {
        setUserLocation(res.data.location);
      } else {
        setUserLocation("Palakkad, Kerala, IN");
      }
    } catch {
      setUserLocation("Palakkad, Kerala, IN");
    }
  };

  const handleCommentTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const text = e.target.value;
    const pos = e.target.selectionStart;
    setNewComment(text);
    setMentionCursorPos(pos);
    setComposerError(null);

    const textBeforeCursor = text.slice(0, pos);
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

  const insertMentionInMain = (handle: string) => {
    const textBeforeCursor = newComment.slice(0, mentionCursorPos);
    const textAfterCursor = newComment.slice(mentionCursorPos);
    const lastAtIdx = textBeforeCursor.lastIndexOf("@");
    if (lastAtIdx !== -1) {
      const newBefore = textBeforeCursor.slice(0, lastAtIdx) + `@${handle} `;
      setNewComment(newBefore + textAfterCursor);
      setMentionQuery(null);
    }
  };

  const handleSubmitComment = async (captchaToken?: string, captchaAnswer?: string) => {
    const textToSubmit = pendingCommentPayload.current?.text || newComment;
    if (!textToSubmit || !textToSubmit.trim()) return;
    if (!user?._id) {
      openLoginModal?.();
      return;
    }

    setIsSubmitting(true);
    setComposerError(null);

    try {
      const payload: any = {
        videoid: vid,
        userid: user?._id || "guest",
        commentbody: textToSubmit.trim(),
        usercommented: user?.name || user?.channelname || "Guest User",
        userimage: user?.image || "",
        userlocation: userLocation,
        parentCommentId: pendingCommentPayload.current?.parentCommentId || null,
      };

      if (captchaToken && captchaAnswer) {
        payload.captchaToken = captchaToken;
        payload.captchaAnswer = captchaAnswer;
      }

      const res = await axiosInstance.post("/comment/postcomment", payload);

      if (res.data?.comment) {
        setNewComment("");
        setIsComposerExpanded(false);
        pendingCommentPayload.current = null;
        loadComments();
      }
    } catch (error: any) {
      console.error("Error posting comment:", error);
      const data = error.response?.data;

      if (data?.requireCaptcha) {
        pendingCommentPayload.current = {
          text: textToSubmit,
          parentCommentId: pendingCommentPayload.current?.parentCommentId || null,
        };
        setCaptchaReason(data.message || "Frequent posting detected. Please complete verification.");
        setIsCaptchaOpen(true);
      } else {
        setComposerError({
          title: data?.error?.replace(/_/g, " ").toUpperCase() || "COMMENT BLOCKED",
          message: data?.message || "Failed to post comment. Please try again.",
          type: error.response?.status === 429 ? "rate_limit" : "error",
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReplyAdded = async (parentCommentId: string, replyText: string): Promise<boolean> => {
    if (!user?._id) {
      openLoginModal?.();
      return false;
    }
    try {
      const payload = {
        videoid: vid,
        userid: user?._id || "guest",
        commentbody: replyText,
        usercommented: user?.name || user?.channelname || "Guest User",
        userimage: user?.image || "",
        userlocation: userLocation,
        parentCommentId,
      };

      const res = await axiosInstance.post("/comment/postcomment", payload);
      if (res.data?.comment) {
        loadComments();
        return true;
      }
      return false;
    } catch (error: any) {
      const data = error.response?.data;
      if (data?.requireCaptcha) {
        pendingCommentPayload.current = { text: replyText, parentCommentId };
        setCaptchaReason(data.message || "Frequent posting detected. Please solve puzzle.");
        setIsCaptchaOpen(true);
      } else {
        alert(data?.message || "Failed to post reply.");
      }
      return false;
    }
  };

  const parentComments = comments.filter((c) => !c.parentCommentId);
  const repliesByParent: { [key: string]: CommentItem[] } = {};
  comments.forEach((c) => {
    if (c.parentCommentId) {
      const pId = String(c.parentCommentId);
      if (!repliesByParent[pId]) repliesByParent[pId] = [];
      repliesByParent[pId].push(c);
    }
  });

  return (
    <div className="space-y-6 pt-6 font-sans">
      {/* 1. Header: {Count} Comments & Sort by (Matching Real YouTube Screenshot) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <h2 className="text-xl font-bold tracking-tight text-gray-900 dark:text-white">
            {comments.length} Comments
          </h2>

          {/* Real YouTube Sort by Button */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white hover:opacity-80 transition cursor-pointer select-none"
              >
                {/* 3 stacked horizontal bars icon matching YouTube */}
                <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                  <path d="M3 18h6v-2H3v2zM3 6v2h18V6H3zm0 7h12v-2H3v2z" />
                </svg>
                <span>Sort by</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-48 text-sm rounded-xl p-1 bg-white dark:bg-[#282828] border-gray-200 dark:border-white/10 shadow-xl">
              <DropdownMenuItem
                onClick={() => setSortBy("most_relevant")}
                className={`cursor-pointer rounded-lg px-3 py-2 ${sortBy === "most_relevant" ? "font-bold bg-black/5 dark:bg-white/10" : ""
                  }`}
              >
                Top comments
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setSortBy("newest")}
                className={`cursor-pointer rounded-lg px-3 py-2 ${sortBy === "newest" ? "font-bold bg-black/5 dark:bg-white/10" : ""
                  }`}
              >
                Newest first
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setSortBy("oldest")}
                className={`cursor-pointer rounded-lg px-3 py-2 ${sortBy === "oldest" ? "font-bold bg-black/5 dark:bg-white/10" : ""
                  }`}
              >
                Oldest first
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setSortBy("most_liked")}
                className={`cursor-pointer rounded-lg px-3 py-2 ${sortBy === "most_liked" ? "font-bold bg-black/5 dark:bg-white/10" : ""
                  }`}
              >
                Most liked
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Translation Preferences & Admin Moderation Button */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 bg-black/5 dark:bg-white/10 px-2.5 py-1 rounded-full">
            <Languages className="w-3.5 h-3.5 text-blue-500" />
            <span className="hidden sm:inline">Translate target:</span>
            <select
              value={preferredLang}
              onChange={(e) => setPreferredLang(e.target.value)}
              className="bg-transparent font-medium text-gray-800 dark:text-gray-200 outline-hidden cursor-pointer"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code} className="dark:bg-[#282828]">
                  {lang.name}
                </option>
              ))}
            </select>
          </div>

          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              if (!user?._id) {
                openLoginModal?.();
                return;
              }
              setIsAdminModalOpen(true);
            }}
            className="rounded-full text-xs font-medium gap-1 text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 h-7 px-2.5"
            title="Administrator Review Queue"
          >
            <Shield className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Admin</span>
          </Button>
        </div>
      </div>

      {/* 2. Real YouTube Add a comment input area (Matching Screenshot) */}
      <div className="flex gap-4 items-start">
        <Avatar className="w-10 h-10 shrink-0 ring-1 ring-black/10 dark:ring-white/10 mt-0.5">
          <AvatarImage
            src={
              user?.image ||
              `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(
                user?.name || "Guest"
              )}`
            }
          />
          <AvatarFallback className="font-semibold text-xs bg-gray-200 dark:bg-gray-800">
            {(user?.name?.[0] || "G").toUpperCase()}
          </AvatarFallback>
        </Avatar>

        <div className="flex-1 space-y-2 relative min-w-0">
          {composerError && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
              <div>
                {composerError.title && <div className="font-bold">{composerError.title}</div>}
                <div>{composerError.message}</div>
              </div>
            </div>
          )}

          {!isComposerExpanded && !newComment ? (
            /* Unfocused state: Clean underline with "Add a comment..." */
            <div
              onClick={() => {
                setIsComposerExpanded(true);
                setTimeout(() => textareaRef.current?.focus(), 50);
              }}
              className="border-b border-gray-300 dark:border-white/20 pb-2 text-sm text-gray-500 dark:text-[#aaaaaa] cursor-text hover:border-gray-500 dark:hover:border-white/40 transition-colors"
            >
              Add a comment...
            </div>
          ) : (
            /* Focused/Expanded state: Full real YouTube editor */
            <div className="space-y-2 animate-in fade-in-50 duration-150">
              <div className="relative">
                <Textarea
                  ref={textareaRef}
                  placeholder="Add a comment... (Type @ to mention)"
                  value={newComment}
                  onChange={handleCommentTextChange}
                  className="w-full min-h-[75px] text-sm resize-none rounded-none border-0 border-b-2 border-black dark:border-white p-0 pb-1 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 text-gray-900 dark:text-white placeholder:text-gray-500"
                />

                {/* Mention popover */}
                {mentionQuery !== null && userSuggestions.length > 0 && (
                  <div className="absolute left-0 bottom-full mb-1 z-30 w-64 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#282828] shadow-2xl overflow-hidden max-h-48 overflow-y-auto text-xs">
                    <div className="px-3 py-1.5 text-[10px] font-bold text-gray-400 uppercase bg-gray-50 dark:bg-gray-900 border-b border-gray-100 dark:border-gray-700">
                      Select User
                    </div>
                    {userSuggestions
                      .filter(
                        (u) =>
                          u.handle.toLowerCase().includes(mentionQuery.toLowerCase()) ||
                          u.name.toLowerCase().includes(mentionQuery.toLowerCase())
                      )
                      .slice(0, 6)
                      .map((u) => (
                        <button
                          key={u.handle}
                          type="button"
                          onClick={() => insertMentionInMain(u.handle)}
                          className="w-full px-3 py-2 flex items-center gap-2 hover:bg-blue-50 dark:hover:bg-white/10 text-left transition cursor-pointer"
                        >
                          <Avatar className="w-6 h-6">
                            <AvatarImage src={u.image} />
                            <AvatarFallback className="text-[10px]">{u.name[0]}</AvatarFallback>
                          </Avatar>
                          <div className="truncate">
                            <div className="font-semibold text-gray-800 dark:text-gray-200">
                              {u.name}
                            </div>
                            <div className="text-[10px] text-gray-400">@{u.handle}</div>
                          </div>
                        </button>
                      ))}
                  </div>
                )}
              </div>

              {/* Action Toolbar */}
              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
                  <MapPin className="w-3 h-3 text-red-500 shrink-0" />
                  <span>{userLocation}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNewComment("");
                      setIsComposerExpanded(false);
                      setComposerError(null);
                    }}
                    disabled={isSubmitting}
                    className="rounded-full text-sm font-semibold px-4 py-2 hover:bg-black/5 dark:hover:bg-white/10 text-gray-900 dark:text-white transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSubmitComment()}
                    disabled={!newComment.trim() || isSubmitting}
                    className={`rounded-full text-sm font-semibold px-4 py-2 transition cursor-pointer ${newComment.trim() && !isSubmitting
                        ? "bg-blue-600 hover:bg-blue-700 text-white"
                        : "bg-gray-200 dark:bg-white/10 text-gray-400 dark:text-gray-500 cursor-not-allowed"
                      }`}
                  >
                    {isSubmitting ? (
                      <span className="flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Posting...
                      </span>
                    ) : (
                      "Comment"
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Comments List */}
      <div className="space-y-5 pt-2">
        {loading ? (
          <div className="py-12 text-center text-sm text-gray-500 flex flex-col items-center gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
            <span>Loading comments...</span>
          </div>
        ) : parentComments.length === 0 ? (
          <div className="py-12 text-center text-gray-500 space-y-1">
            <h3 className="font-semibold text-gray-800 dark:text-gray-200 text-base">
              No comments yet
            </h3>
            <p className="text-xs text-gray-400">
              Be the first to comment in any language!
            </p>
          </div>
        ) : (
          parentComments.map((comment) => (
            <CommentCard
              key={comment._id}
              comment={comment}
              currentUserId={user?._id}
              currentUserName={user?.name || user?.channelname}
              currentUserImage={user?.image}
              preferredTargetLang={preferredLang}
              onCommentUpdated={loadComments}
              onReplyAdded={handleReplyAdded}
              replies={repliesByParent[String(comment._id)] || []}
              repliesByParent={repliesByParent}
              userSuggestions={userSuggestions}
            />
          ))
        )}
      </div>

      {/* CAPTCHA Modal for repeated posting / flooding prevention */}
      <CaptchaModal
        isOpen={isCaptchaOpen}
        onClose={() => {
          setIsCaptchaOpen(false);
          pendingCommentPayload.current = null;
        }}
        reason={captchaReason}
        onSolved={(token, answer) => {
          setIsCaptchaOpen(false);
          handleSubmitComment(token, answer);
        }}
      />

      {/* Administrator Moderation Panel */}
      <AdminModerationModal
        isOpen={isAdminModalOpen}
        onClose={() => setIsAdminModalOpen(false)}
        onCommentStatusChanged={loadComments}
      />
    </div>
  );
};

export default Comments;
