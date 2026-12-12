import mongoose from "mongoose";
import comment from "../Modals/comment.js";
import report from "../Modals/report.js";
import moderationLog from "../Modals/moderationLog.js";
import users from "../Modals/Auth.js";
import requestIp from "request-ip";
import { getClientContext } from "./auth.js";
import {
  checkProfanity,
  checkSpam,
  checkRepetitiveCharactersAndEmojis,
  checkMaliciousLinks,
  checkRateLimit,
  recordPostAttempt,
  generateCaptcha,
  verifyCaptcha,
  translateText,
  extractMentions,
} from "../filehelper/commentSafety.js";

// Time limit for editing and deleting own comments: 15 minutes (in milliseconds)
const TIME_LIMIT_MS = 15 * 60 * 1000;

// Helper to determine client IP or identifier
const getClientIdentifier = (req, userid) => {
  const ip = requestIp.getClientIp(req) || "127.0.0.1";
  return userid && userid !== "guest" ? `user_${userid}` : `ip_${ip}`;
};

// ==========================================
// 0. GET CLIENT LOCATION FOR COMMENT COMPOSER
// ==========================================
export const getuserlocation = async (req, res) => {
  try {
    const clientCtx = await getClientContext(req);
    const city = clientCtx?.city && clientCtx.city !== "Unknown" ? clientCtx.city : "";
    const state = clientCtx?.state && clientCtx.state !== "Unknown" ? clientCtx.state : "";
    const country = clientCtx?.country && clientCtx.country !== "Unknown" ? clientCtx.country : "";
    const parts = [city, state, country].filter(Boolean);
    const location = parts.length > 0 ? parts.join(", ") : "India";
    return res.status(200).json({ location, city, state, country });
  } catch (err) {
    return res.status(200).json({ location: "Global" });
  }
};

// ==========================================
// 1. POST COMMENT / REPLY
// ==========================================
export const postcomment = async (req, res) => {
  const {
    videoid,
    userid: bodyUserId,
    usercommented = "Anonymous User",
    userimage = "",
    userlocation,
    commentbody,
    parentCommentId = null,
    captchaToken,
    captchaAnswer,
  } = req.body;

  // Strict identity enforcement: Identity MUST come from verified JWT req.userId
  const callerId = req.userId ? String(req.userId) : "";
  if (!callerId || callerId === "guest") {
    return res.status(401).json({ message: "Authentication required to post comments." });
  }
  if (bodyUserId && String(bodyUserId) !== callerId && callerId !== "admin") {
    return res.status(403).json({ message: "Forbidden: Identity mismatch. Cannot post comment as another user." });
  }
  const userid = callerId;

  if (!videoid) {
    return res.status(400).json({ message: "Video ID is required" });
  }

  if (!commentbody || !commentbody.trim()) {
    return res.status(400).json({ message: "Comment text cannot be empty" });
  }

  const clientKey = getClientIdentifier(req, userid);

  // 1. Rate Limiting & Flooding Check
  const rateLimitStatus = await checkRateLimit(clientKey, userid);
  if (rateLimitStatus.exceeded) {
    return res.status(429).json({
      error: "rate_limit_exceeded",
      requireCaptcha: true,
      message: `You are commenting too fast! Please wait ${rateLimitStatus.remainingSeconds} seconds before posting again.`,
    });
  }

  // 2. CAPTCHA verification if required (frequent posting)
  if (rateLimitStatus.requireCaptcha || captchaToken) {
    if (!captchaToken || !captchaAnswer) {
      return res.status(400).json({
        error: "captcha_required",
        requireCaptcha: true,
        message: "Frequent posting detected. Please complete the CAPTCHA to verify you are human.",
      });
    }

    const captchaResult = await verifyCaptcha(captchaToken, captchaAnswer);
    if (!captchaResult.success) {
      return res.status(400).json({
        error: "captcha_failed",
        requireCaptcha: true,
        message: captchaResult.message,
      });
    }
  }

  const cleanText = commentbody.trim();

  // 3. Profanity & Abusive Language Filter (Multilingual)
  const profanityResult = checkProfanity(cleanText);
  if (profanityResult.isProfane) {
    return res.status(400).json({
      error: "abusive_language",
      message: `Comment blocked: Inappropriate or abusive language is prohibited ("${profanityResult.matchedWord}").`,
    });
  }

  // 4. Spam Detection
  const spamResult = checkSpam(cleanText);
  if (spamResult.isSpam) {
    return res.status(400).json({
      error: "spam_detected",
      message: `Comment blocked: Promotional or spam content detected. ${spamResult.reason}`,
    });
  }

  // 5. Repetitive Special-Character & Emoji Flooding
  const repetitiveResult = checkRepetitiveCharactersAndEmojis(cleanText);
  if (repetitiveResult.isRepetitive) {
    return res.status(400).json({
      error: "repetitive_content",
      message: `Comment blocked: ${repetitiveResult.reason}`,
    });
  }

  // 6. Malicious Links & External URLs
  const linkResult = checkMaliciousLinks(cleanText);
  if (linkResult.hasMaliciousLink) {
    return res.status(400).json({
      error: "malicious_link",
      message: `Comment blocked: ${linkResult.reason}`,
    });
  }

  // 7. Duplicate Comment Check
  try {
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const existingDuplicate = await comment.findOne({
      videoid,
      userid,
      commentbody: cleanText,
      commentedon: { $gte: twentyFourHoursAgo },
      isDeleted: false,
    });

    if (existingDuplicate) {
      return res.status(400).json({
        error: "duplicate_comment",
        message: "Duplicate comment detected: You have already posted this identical comment recently.",
      });
    }
  } catch (err) {
    console.error("Duplicate check error:", err);
  }

  // 8. Location & Profile resolution
  let resolvedLocation = userlocation || "Global";
  let resolvedImage = userimage;
  let resolvedName = usercommented;

  try {
    if (userid && userid !== "guest" && mongoose.Types.ObjectId.isValid(userid)) {
      const dbUser = await users.findById(userid);
      if (dbUser) {
        if (!resolvedImage && dbUser.image) resolvedImage = dbUser.image;
        if ((!resolvedName || resolvedName === "Anonymous User") && (dbUser.name || dbUser.channelname)) {
          resolvedName = dbUser.name || dbUser.channelname;
        }
        if (resolvedLocation === "Global" && dbUser.loginHistory?.length > 0) {
          const lastLogin = dbUser.loginHistory[dbUser.loginHistory.length - 1];
          if (lastLogin.city && lastLogin.city !== "Unknown") {
            resolvedLocation = `${lastLogin.city}, ${lastLogin.country || ""}`.trim();
          }
        }
      }
    }

    if (!resolvedLocation || resolvedLocation === "Global" || resolvedLocation === "Detecting location...") {
      const clientCtx = await getClientContext(req);
      if (clientCtx && clientCtx.city && clientCtx.city !== "Unknown") {
        resolvedLocation = `${clientCtx.city}, ${clientCtx.country !== "Unknown" ? clientCtx.country : ""}`.trim();
      }
    }
  } catch (e) {
    console.log("Profile resolution note:", e.message);
  }

  // 9. Extract Mentions (@username)
  const mentions = extractMentions(cleanText);

  // 10. Save Comment
  try {
    const newComment = new comment({
      videoid,
      userid,
      usercommented: resolvedName,
      userimage: resolvedImage || "https://api.dicebear.com/7.x/bottts/svg?seed=" + encodeURIComponent(resolvedName),
      userlocation: resolvedLocation,
      commentbody: cleanText,
      parentCommentId: parentCommentId && mongoose.Types.ObjectId.isValid(parentCommentId) ? parentCommentId : null,
      mentions,
      commentedon: new Date(),
      version: 1,
      editHistory: [],
    });

    const saved = await newComment.save();
    recordPostAttempt(clientKey);

    return res.status(200).json({
      comment: true,
      data: saved,
      message: "Comment posted successfully",
    });
  } catch (error) {
    console.error("Post comment error:", error);
    return res.status(500).json({ message: "Failed to post comment" });
  }
};

// ==========================================
// 2. GET ALL COMMENTS (WITH SORTING & NESTING)
// ==========================================
export const getallcomment = async (req, res) => {
  const { videoid } = req.params;
  const { sort = "newest" } = req.query;

  if (!mongoose.Types.ObjectId.isValid(videoid)) {
    return res.status(400).json({ message: "Invalid Video ID" });
  }

  try {
    // Determine sort order
    let sortQuery = { commentedon: -1 }; // newest default
    if (sort === "oldest") {
      sortQuery = { commentedon: 1 };
    } else if (sort === "most_liked") {
      sortQuery = { "likes.length": -1, commentedon: -1 };
    }

    // Fetch all comments for the video
    let allComments = await comment.find({ videoid }).sort(sortQuery).lean();

    // Tombstone filtering: hide deleted comments that have NO active replies
    const parentIdsWithReplies = new Set(
      allComments
        .filter((c) => c.parentCommentId && !c.isDeleted)
        .map((c) => String(c.parentCommentId))
    );

    allComments = allComments.filter((c) => {
      if (c.isDeleted && !parentIdsWithReplies.has(String(c._id))) {
        return false;
      }
      return true;
    });

    // Custom sorting for "most_liked" & "most_relevant"
    if (sort === "most_liked") {
      allComments.sort((a, b) => {
        const likesA = (a.likes || []).length;
        const likesB = (b.likes || []).length;
        if (likesB !== likesA) return likesB - likesA;
        return new Date(b.commentedon).getTime() - new Date(a.commentedon).getTime();
      });
    } else if (sort === "most_relevant") {
      // Relevance formula: composite of likes, dislikes, replies count, and recency
      const now = Date.now();
      const repliesCountMap = {};
      allComments.forEach((c) => {
        if (c.parentCommentId) {
          const pId = String(c.parentCommentId);
          repliesCountMap[pId] = (repliesCountMap[pId] || 0) + 1;
        }
      });

      allComments.sort((a, b) => {
        const idA = String(a._id);
        const idB = String(b._id);
        const likesA = (a.likes || []).length;
        const dislikesA = (a.dislikes || []).length;
        const repliesA = repliesCountMap[idA] || 0;
        const hoursAgoA = Math.max(1, (now - new Date(a.commentedon).getTime()) / (1000 * 60 * 60));
        const scoreA = (likesA * 3 - dislikesA * 1 + repliesA * 4 + 10) / Math.pow(hoursAgoA + 2, 0.8);

        const likesB = (b.likes || []).length;
        const dislikesB = (b.dislikes || []).length;
        const repliesB = repliesCountMap[idB] || 0;
        const hoursAgoB = Math.max(1, (now - new Date(b.commentedon).getTime()) / (1000 * 60 * 60));
        const scoreB = (likesB * 3 - dislikesB * 1 + repliesB * 4 + 10) / Math.pow(hoursAgoB + 2, 0.8);

        return scoreB - scoreA;
      });
    }

    return res.status(200).json(allComments);
  } catch (error) {
    console.error("Get comments error:", error);
    return res.status(500).json({ message: "Failed to retrieve comments" });
  }
};

// ==========================================
// 3. EDIT COMMENT (WITH TIME LIMIT & CONCURRENCY)
// ==========================================
export const editcomment = async (req, res) => {
  const { id: _id } = req.params;
  const { commentbody, userid, version } = req.body;

  if (!mongoose.Types.ObjectId.isValid(_id)) {
    return res.status(404).json({ message: "Comment not found" });
  }

  if (!commentbody || !commentbody.trim()) {
    return res.status(400).json({ message: "Comment text cannot be empty" });
  }

  try {
    const existingComment = await comment.findById(_id);
    if (!existingComment) {
      return res.status(404).json({ message: "Comment not found" });
    }

    if (existingComment.isDeleted) {
      return res.status(400).json({ message: "Cannot edit a deleted comment" });
    }

    // Strict identity enforcement (JWT only):
    const callerId = req.userId ? String(req.userId) : "";
    const isAdmin = callerId === "admin" || req.user?.role === "admin";
    if (!callerId || callerId === "guest") {
      return res.status(401).json({ message: "Authentication required to edit comments" });
    }
    if (userid && String(userid) !== callerId && !isAdmin) {
      return res.status(403).json({ message: "Forbidden: Identity mismatch. Cannot edit as another user." });
    }
    if (String(existingComment.userid) !== callerId && !isAdmin) {
      return res.status(403).json({ message: "Unauthorized: You can only edit your own comment" });
    }

    // Enforce 15-Minute Edit Time Limit
    const timeElapsed = Date.now() - new Date(existingComment.commentedon).getTime();
    if (timeElapsed > TIME_LIMIT_MS && !isAdmin) {
      const minutesElapsed = Math.round(timeElapsed / 60000);
      return res.status(403).json({
        error: "time_limit_expired",
        message: `Editing time limit expired. Comments can only be edited within 15 minutes of posting (posted ${minutesElapsed}m ago).`,
      });
    }

    // Edge Case: Simultaneous comment edits (Optimistic Concurrency Control)
    if (version !== undefined && existingComment.version !== Number(version)) {
      return res.status(409).json({
        error: "edit_conflict",
        currentVersion: existingComment.version,
        message: "Conflict: This comment was modified by another session. Please refresh the latest version before editing.",
      });
    }

    const cleanText = commentbody.trim();

    // Safety checks on edited text
    const profanityResult = checkProfanity(cleanText);
    if (profanityResult.isProfane) {
      return res.status(400).json({
        error: "abusive_language",
        message: `Edit rejected: Inappropriate or abusive language detected ("${profanityResult.matchedWord}").`,
      });
    }

    const spamResult = checkSpam(cleanText);
    if (spamResult.isSpam) {
      return res.status(400).json({
        error: "spam_detected",
        message: `Edit rejected: Spam patterns detected.`,
      });
    }

    const repetitiveResult = checkRepetitiveCharactersAndEmojis(cleanText);
    if (repetitiveResult.isRepetitive) {
      return res.status(400).json({
        error: "repetitive_content",
        message: `Edit rejected: ${repetitiveResult.reason}`,
      });
    }

    const linkResult = checkMaliciousLinks(cleanText);
    if (linkResult.hasMaliciousLink) {
      return res.status(400).json({
        error: "malicious_link",
        message: `Edit rejected: ${linkResult.reason}`,
      });
    }

    // Record previous version in edit history
    existingComment.editHistory.push({
      commentbody: existingComment.commentbody,
      editedAt: new Date(),
      editedBy: callerId,
      version: existingComment.version,
    });

    // Update fields
    existingComment.commentbody = cleanText;
    existingComment.isEdited = true;
    existingComment.editedAt = new Date();
    existingComment.version = (existingComment.version || 1) + 1;
    existingComment.mentions = extractMentions(cleanText);

    const updated = await existingComment.save();

    return res.status(200).json({
      success: true,
      data: updated,
      message: "Comment edited successfully",
    });
  } catch (error) {
    console.error("Edit comment error:", error);
    return res.status(500).json({ message: "Failed to edit comment" });
  }
};

// ==========================================
// 4. DELETE COMMENT (WITH TIME LIMIT & PRESERVED REPLIES)
// ==========================================
export const deletecomment = async (req, res) => {
  const { id: _id } = req.params;
  const { userid } = req.body || {};

  if (!mongoose.Types.ObjectId.isValid(_id)) {
    return res.status(404).json({ message: "Comment not found" });
  }

  try {
    const existingComment = await comment.findById(_id);
    if (!existingComment) {
      return res.status(404).json({ message: "Comment not found" });
    }

    // Strict identity enforcement (JWT only):
    const callerId = req.userId ? String(req.userId) : "";
    const isAdmin = callerId === "admin" || req.user?.role === "admin";
    if (!callerId || callerId === "guest") {
      return res.status(401).json({ message: "Authentication required to delete comments" });
    }
    if (userid && String(userid) !== callerId && !isAdmin) {
      return res.status(403).json({ message: "Forbidden: Identity mismatch. Cannot delete as another user." });
    }
    if (String(existingComment.userid) !== callerId && !isAdmin) {
      return res.status(403).json({ message: "Unauthorized: You can only delete your own comment" });
    }

    // Enforce 15-Minute Delete Time Limit (except for admins)
    const timeElapsed = Date.now() - new Date(existingComment.commentedon).getTime();
    if (timeElapsed > TIME_LIMIT_MS && !isAdmin) {
      const minutesElapsed = Math.round(timeElapsed / 60000);
      return res.status(403).json({
        error: "time_limit_expired",
        message: `Deletion time limit expired. Comments can only be deleted within 15 minutes of posting (posted ${minutesElapsed}m ago).`,
      });
    }

    // Edge Case: Deleted parent comments with existing replies!
    // Check if this comment has active child replies
    const existingRepliesCount = await comment.countDocuments({
      parentCommentId: _id,
      isDeleted: false,
    });

    if (existingRepliesCount > 0) {
      // Retain the comment node as a tombstone so child replies remain accessible
      existingComment.isDeleted = true;
      existingComment.commentbody = "[This comment has been deleted by author]";
      existingComment.usercommented = "[Deleted]";
      existingComment.userimage = "";
      existingComment.likes = [];
      existingComment.dislikes = [];
      await existingComment.save();

      return res.status(200).json({
        comment: true,
        tombstone: true,
        message: "Comment marked as deleted. Replies remain preserved.",
        data: existingComment,
      });
    } else {
      // If it's a leaf node without replies, cleanly delete the document
      await comment.findByIdAndDelete(_id);
      return res.status(200).json({
        comment: true,
        tombstone: false,
        message: "Comment deleted successfully",
      });
    }
  } catch (error) {
    console.error("Delete comment error:", error);
    return res.status(500).json({ message: "Failed to delete comment" });
  }
};

// ==========================================
// 5. LIKE COMMENT
// ==========================================
export const likecomment = async (req, res) => {
  const { id: _id } = req.params;
  const { userid } = req.body;
  const effectiveUserId = req.userId ? String(req.userId) : "";

  if (!mongoose.Types.ObjectId.isValid(_id) || !effectiveUserId || effectiveUserId === "guest") {
    return res.status(401).json({ message: "Valid comment ID and user authentication are required" });
  }

  if (userid && String(userid) !== effectiveUserId && effectiveUserId !== "admin") {
    return res.status(403).json({ message: "Forbidden: Identity mismatch. Cannot like as another user." });
  }

  try {
    const targetComment = await comment.findById(_id);
    if (!targetComment) return res.status(404).json({ message: "Comment not found" });

    const hasLiked = targetComment.likes.includes(effectiveUserId);
    const hasDisliked = targetComment.dislikes.includes(effectiveUserId);

    if (hasLiked) {
      // Toggle off like
      targetComment.likes = targetComment.likes.filter((uid) => uid !== effectiveUserId);
    } else {
      // Add like and remove dislike if present
      targetComment.likes.push(effectiveUserId);
      if (hasDisliked) {
        targetComment.dislikes = targetComment.dislikes.filter((uid) => uid !== effectiveUserId);
      }
    }

    await targetComment.save();
    return res.status(200).json({
      success: true,
      likes: targetComment.likes,
      dislikes: targetComment.dislikes,
    });
  } catch (error) {
    console.error("Like comment error:", error);
    return res.status(500).json({ message: "Failed to update like status" });
  }
};

// ==========================================
// 6. DISLIKE COMMENT
// (Dislikes DO NOT automatically delete comments - flagged for admin review only if reported)
// ==========================================
export const dislikecomment = async (req, res) => {
  const { id: _id } = req.params;
  const { userid } = req.body;
  const effectiveUserId = req.userId ? String(req.userId) : "";

  if (!mongoose.Types.ObjectId.isValid(_id) || !effectiveUserId || effectiveUserId === "guest") {
    return res.status(401).json({ message: "Valid comment ID and user authentication are required" });
  }

  if (userid && String(userid) !== effectiveUserId && effectiveUserId !== "admin") {
    return res.status(403).json({ message: "Forbidden: Identity mismatch. Cannot dislike as another user." });
  }

  try {
    const targetComment = await comment.findById(_id);
    if (!targetComment) return res.status(404).json({ message: "Comment not found" });

    const hasLiked = targetComment.likes.includes(effectiveUserId);
    const hasDisliked = targetComment.dislikes.includes(effectiveUserId);

    if (hasDisliked) {
      // Toggle off dislike
      targetComment.dislikes = targetComment.dislikes.filter((uid) => uid !== effectiveUserId);
    } else {
      // Add dislike and remove like if present
      targetComment.dislikes.push(effectiveUserId);
      if (hasLiked) {
        targetComment.likes = targetComment.likes.filter((uid) => uid !== effectiveUserId);
      }
    }

    // Dislikes record user disapproval but NEVER trigger automatic deletion!
    await targetComment.save();
    return res.status(200).json({
      success: true,
      likes: targetComment.likes,
      dislikes: targetComment.dislikes,
    });
  } catch (error) {
    console.error("Dislike comment error:", error);
    return res.status(500).json({ message: "Failed to update dislike status" });
  }
};

// ==========================================
// 7. REPORT INAPPROPRIATE COMMENT
// (Flagged for administrator review instead of auto-deleted on dislikes)
// ==========================================
export const reportcomment = async (req, res) => {
  const { id: commentId } = req.params;
  const {
    reportedBy,
    reportedByName = "Anonymous User",
    reason,
    reasonLabel,
    details = "",
  } = req.body;

  const effectiveReportedBy = req.userId ? String(req.userId) : "";
  if (!effectiveReportedBy || effectiveReportedBy === "guest") {
    return res.status(401).json({ message: "Authentication required to report comments." });
  }
  if (reportedBy && String(reportedBy) !== effectiveReportedBy && effectiveReportedBy !== "admin") {
    return res.status(403).json({ message: "Forbidden: Identity mismatch. Cannot report as another user." });
  }

  if (!mongoose.Types.ObjectId.isValid(commentId)) {
    return res.status(400).json({ message: "Invalid Comment ID" });
  }

  const validReasons = ["spam", "harassment", "offensive", "malicious_links", "misinformation", "other"];
  if (!reason || !validReasons.includes(reason)) {
    return res.status(400).json({
      message: `Invalid reason. Must be one of: ${validReasons.join(", ")}`,
    });
  }

  try {
    const targetComment = await comment.findById(commentId);
    if (!targetComment) {
      return res.status(404).json({ message: "Comment not found" });
    }

    // Edge Case: Handle duplicate reports by the same user
    const existingReport = await report.findOne({ commentId, reportedBy: effectiveReportedBy });
    if (existingReport) {
      return res.status(400).json({
        error: "duplicate_report",
        message: "You have already reported this comment. It is currently queued for administrator review.",
      });
    }

    // Create report entry
    const newReport = new report({
      commentId,
      videoid: targetComment.videoid,
      reportedBy: effectiveReportedBy,
      reportedByName,
      reason,
      reasonLabel: reasonLabel || reason.replace("_", " ").toUpperCase(),
      details,
      status: "pending",
    });
    await newReport.save();

    // Flag comment for administrator review
    targetComment.isFlagged = true;
    targetComment.reportCount = (targetComment.reportCount || 0) + 1;
    await targetComment.save();

    // Record in moderation audit trail
    await moderationLog.create({
      commentId,
      commentSnippet: targetComment.commentbody.substring(0, 100),
      action: "flagged",
      moderatorId: "system",
      moderatorName: "Automated Reporting System",
      reason: `Reported by ${reportedByName} for ${reason}: ${details}`,
    });

    return res.status(200).json({
      success: true,
      message: "Comment has been reported and flagged for administrator review.",
    });
  } catch (error) {
    console.error("Report comment error:", error);
    return res.status(500).json({ message: "Failed to submit report" });
  }
};

// ==========================================
// 8. MULTILINGUAL TRANSLATION ENDPOINT
// ==========================================
export const translatetext = async (req, res) => {
  const { text, targetLang = "en" } = req.body;

  if (!text || !text.trim()) {
    return res.status(400).json({ message: "Text to translate is required" });
  }

  try {
    const result = await translateText(text, targetLang);
    return res.status(200).json(result);
  } catch (error) {
    console.error("Translation controller error:", error);
    // Graceful edge-case fallback: do not crash
    return res.status(200).json({
      success: false,
      originalText: text,
      targetLang,
      message: "Translation service temporarily unavailable. Showing original text.",
    });
  }
};

// ==========================================
// 9. CAPTCHA ENDPOINTS
// ==========================================
export const getcaptcha = async (req, res) => {
  try {
    const captcha = generateCaptcha();
    return res.status(200).json(captcha);
  } catch (error) {
    return res.status(500).json({ message: "Failed to generate CAPTCHA" });
  }
};

// ==========================================
// 10. EDIT HISTORY
// ==========================================
export const getcommenthistory = async (req, res) => {
  const { id: _id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(_id)) {
    return res.status(404).json({ message: "Comment not found" });
  }

  try {
    const found = await comment.findById(_id).select("editHistory commentbody usercommented commentedon isEdited version");
    if (!found) return res.status(404).json({ message: "Comment not found" });

    return res.status(200).json({
      currentText: found.commentbody,
      isEdited: found.isEdited,
      version: found.version,
      editHistory: found.editHistory || [],
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch edit history" });
  }
};

// ==========================================
// 11. USER SUGGESTIONS FOR @MENTIONS
// ==========================================
export const getusersuggestions = async (req, res) => {
  const { q = "" } = req.query;
  try {
    const query = q.trim();
    let filter = {};
    if (query) {
      filter = {
        $or: [
          { name: { $regex: query, $options: "i" } },
          { channelname: { $regex: query, $options: "i" } },
        ],
      };
    }
    const userList = await users.find(filter).select("name channelname image _id").limit(10).lean();

    // Format suggestion list with handle
    const suggestions = userList.map((u) => {
      const handle = (u.channelname || u.name || "user")
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, "");
      return {
        id: u._id,
        name: u.name || u.channelname || "User",
        handle: handle || `user_${String(u._id).slice(-4)}`,
        image: u.image || "https://api.dicebear.com/7.x/bottts/svg?seed=" + (u.name || "user"),
      };
    });

    return res.status(200).json(suggestions);
  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch user suggestions" });
  }
};

// ==========================================
// 12. ADMINISTRATOR MODERATION ENDPOINTS
// ==========================================
// Get all flagged comments and their reports
export const getflaggedcomments = async (req, res) => {
  try {
    const flagged = await comment.find({ isFlagged: true }).sort({ reportCount: -1, updatedAt: -1 }).lean();

    // Attach corresponding reports to each comment
    const commentIds = flagged.map((c) => c._id);
    const reportsList = await report.find({ commentId: { $in: commentIds } }).lean();

    const result = flagged.map((c) => ({
      ...c,
      reports: reportsList.filter((r) => String(r.commentId) === String(c._id)),
    }));

    return res.status(200).json(result);
  } catch (error) {
    console.error("Get flagged comments error:", error);
    return res.status(500).json({ message: "Failed to load flagged comments" });
  }
};

// Administrator action on a comment: "approve_keep" (unflag & dismiss) or "remove" (delete/tombstone)
export const adminactioncomment = async (req, res) => {
  const { id: commentId } = req.params;
  const { action, moderatorName = "Administrator", moderatorNotes = "" } = req.body;

  if (!mongoose.Types.ObjectId.isValid(commentId)) {
    return res.status(400).json({ message: "Invalid Comment ID" });
  }

  if (!["approve_keep", "remove"].includes(action)) {
    return res.status(400).json({ message: "Action must be 'approve_keep' or 'remove'" });
  }

  try {
    const targetComment = await comment.findById(commentId);
    if (!targetComment) return res.status(404).json({ message: "Comment not found" });

    if (action === "approve_keep") {
      // Admin approves the comment: dismiss reports and remove flag
      targetComment.isFlagged = false;
      await targetComment.save();

      await report.updateMany(
        { commentId },
        { $set: { status: "dismissed", moderatorNotes, reviewedAt: new Date() } }
      );

      await moderationLog.create({
        commentId,
        commentSnippet: targetComment.commentbody.substring(0, 100),
        action: "approved_kept",
        moderatorName,
        reason: moderatorNotes || "Administrator reviewed and determined comment complies with guidelines.",
      });

      return res.status(200).json({
        success: true,
        message: "Comment approved and kept. Reports marked as dismissed.",
      });
    } else if (action === "remove") {
      // Admin removes the inappropriate comment
      const snippet = targetComment.commentbody.substring(0, 100);
      const repliesCount = await comment.countDocuments({ parentCommentId: commentId, isDeleted: false });

      if (repliesCount > 0) {
        targetComment.isDeleted = true;
        targetComment.isFlagged = false;
        targetComment.commentbody = "[This comment was removed by administrator for violating community guidelines]";
        targetComment.usercommented = "[Removed]";
        targetComment.userimage = "";
        await targetComment.save();
      } else {
        await comment.findByIdAndDelete(commentId);
      }

      await report.updateMany(
        { commentId },
        { $set: { status: "removed", moderatorNotes, reviewedAt: new Date() } }
      );

      await moderationLog.create({
        commentId,
        commentSnippet: snippet,
        action: "removed",
        moderatorName,
        reason: moderatorNotes || "Removed by administrator for community safety violations.",
      });

      return res.status(200).json({
        success: true,
        message: "Inappropriate comment removed successfully.",
      });
    }
  } catch (error) {
    console.error("Admin action error:", error);
    return res.status(500).json({ message: "Failed to execute administrator action" });
  }
};

// Get complete moderation audit logs
export const getmoderationlogs = async (req, res) => {
  try {
    const logs = await moderationLog.find().sort({ timestamp: -1 }).limit(100).lean();
    return res.status(200).json(logs);
  } catch (error) {
    return res.status(500).json({ message: "Failed to retrieve moderation logs" });
  }
};

// Get complete report records
export const getallreports = async (req, res) => {
  try {
    const reports = await report.find().sort({ createdAt: -1 }).limit(100).lean();
    return res.status(200).json(reports);
  } catch (error) {
    return res.status(500).json({ message: "Failed to retrieve report logs" });
  }
};
