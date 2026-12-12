import axios from "axios";
import { generateToken } from "./middleware/auth.js";

const BASE_URL = "http://localhost:5000/comment";
let VIDEO_ID = "6ab680b297805964d6ecd9fd";

const runE2ETests = async () => {
  console.log("==========================================");
  console.log("RUNNING LIVE END-TO-END HTTP API TESTS (PORT 5000)");
  console.log("==========================================\n");

  try {
    const vidRes = await axios.get("http://localhost:5000/video/getall");
    if (Array.isArray(vidRes.data) && vidRes.data.length > 0) {
      const hasDefault = vidRes.data.some((v) => String(v._id) === VIDEO_ID);
      if (!hasDefault) VIDEO_ID = String(vidRes.data[0]._id);
    }
  } catch {
    // keep default VIDEO_ID
  }

  let passed = 0;
  let total = 0;

  const assert = (condition, title) => {
    total++;
    if (condition) {
      console.log(`✅ PASS: ${title}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${title}`);
    }
  };

  const testRunId = Date.now();
  const authHeader = (id, name = "Test User") => ({
    headers: { Authorization: `Bearer ${generateToken({ _id: id, email: `${id}@test.local`, name })}` },
  });

  const mariaId = `user_maria_${testRunId}`;
  const alexId = `user_alex_${testRunId}`;
  const concernedId = `user_concerned_${testRunId}`;
  const reviewerToken = authHeader("user_reviewer_456", "Reviewer");
  const dislikerToken = authHeader("user_disliker_789", "Disliker");
  const badActorToken = authHeader("user_bad_actor", "Bad Actor");
  const mariaToken = authHeader(mariaId, "Maria Garcia");
  const alexToken = authHeader(alexId, "Alex Kumar");
  const concernedToken = authHeader(concernedId, "Concerned Citizen");
  const adminToken = authHeader("admin", "Senior Admin");

  // 0. Unauthenticated mutation rejected with 401
  console.log("--- 0. Strict JWT Enforcement ---");
  try {
    await axios.post(`${BASE_URL}/postcomment`, {
      videoid: VIDEO_ID,
      userid: mariaId,
      commentbody: "Should fail without JWT",
    });
    assert(false, "Unauthenticated POST /postcomment should return 401");
  } catch (err) {
    assert(err.response?.status === 401, "Strict Auth: Unauthenticated POST /postcomment rejected with 401");
  }

  // 1. Initial Get Comments
  console.log("--- 1. Fetching Comments ---");
  const res1 = await axios.get(`${BASE_URL}/${VIDEO_ID}?sort=newest`);
  assert(res1.status === 200 && Array.isArray(res1.data), "GET /comment/:videoid returned comments array");

  // 2. Post Multilingual Comment (Spanish)
  console.log("\n--- 2. Post Multilingual Comment ---");
  const spanishText = `¡Hola a todos! Este video tutorial es realmente maravilloso @aizal (Run ${testRunId})`;
  const postRes = await axios.post(`${BASE_URL}/postcomment`, {
    videoid: VIDEO_ID,
    userid: mariaId,
    usercommented: "Maria Garcia",
    userimage: "https://api.dicebear.com/7.x/bottts/svg?seed=Maria",
    userlocation: "Barcelona, Spain",
    commentbody: spanishText,
  }, mariaToken);
  assert(postRes.status === 200 && postRes.data.comment === true, "POST /postcomment in Spanish created successfully");
  const commentId = postRes.data.data._id;
  assert(postRes.data.data.userlocation === "Barcelona, Spain", "Comment preserves user location metadata");
  assert(postRes.data.data.mentions.includes("aizal"), "Extracted @aizal mention");

  // 3. Built-in Translation Endpoint
  console.log("\n--- 3. Instant Multilingual Translation ---");
  const transRes = await axios.post(`${BASE_URL}/translate`, {
    text: "¡Hola a todos! Este video tutorial es realmente maravilloso",
    targetLang: "en",
  });
  assert(transRes.status === 200 && transRes.data.success && transRes.data.translatedText, `Translated to English: "${transRes.data.translatedText}"`);

  // 4. Like Comment
  console.log("\n--- 4. Like & Dislike Interactions ---");
  const likeRes = await axios.post(`${BASE_URL}/like/${commentId}`, {
    userid: "user_reviewer_456",
  }, reviewerToken);
  assert(likeRes.data.success && likeRes.data.likes.includes("user_reviewer_456"), "Comment liked by user");

  // Dislike Comment (dislikes DO NOT delete comment)
  const dislikeRes = await axios.post(`${BASE_URL}/dislike/${commentId}`, {
    userid: "user_disliker_789",
  }, dislikerToken);
  assert(dislikeRes.data.success && dislikeRes.data.dislikes.includes("user_disliker_789"), "Comment disliked (dislike recorded, comment NOT deleted)");

  // 5. Threaded Nested Reply
  console.log("\n--- 5. Nested Threaded Reply ---");
  const replyRes = await axios.post(`${BASE_URL}/postcomment`, {
    videoid: VIDEO_ID,
    userid: alexId,
    usercommented: "Alex Kumar",
    userimage: "https://api.dicebear.com/7.x/bottts/svg?seed=Alex",
    userlocation: "Mumbai, India",
    commentbody: `Totally agree with @Maria, amazing quality! (Run ${testRunId})`,
    parentCommentId: commentId,
  }, alexToken);
  assert(replyRes.data.comment === true && replyRes.data.data.parentCommentId === commentId, "Nested reply created with parentCommentId");
  const replyId = replyRes.data.data._id;

  // 6. Automated Community Safety: Abusive Language Blocked
  console.log("\n--- 6. Community Safety & Blocking Filters ---");
  try {
    await axios.post(`${BASE_URL}/postcomment`, {
      videoid: VIDEO_ID,
      userid: "user_bad_actor",
      commentbody: "You are a stupid idiot!",
    }, badActorToken);
    assert(false, "Abusive words should be blocked");
  } catch (err) {
    assert(err.response?.status === 400 && err.response?.data?.error === "abusive_language", "Profanity / abusive words blocked with 400");
  }

  // 7. Spam Detection Blocked
  try {
    await axios.post(`${BASE_URL}/postcomment`, {
      videoid: VIDEO_ID,
      userid: "user_bad_actor",
      commentbody: "Click here to win free money and crypto giveaway!",
    }, badActorToken);
    assert(false, "Spam should be blocked");
  } catch (err) {
    assert(err.response?.status === 400 && err.response?.data?.error === "spam_detected", "Promotional spam blocked with 400");
  }

  // 8. Repeated Special Characters / Emoji Flooding Blocked
  try {
    await axios.post(`${BASE_URL}/postcomment`, {
      videoid: VIDEO_ID,
      userid: "user_bad_actor",
      commentbody: "WHAT IS THIS??????????",
    }, badActorToken);
    assert(false, "Repeated ??? should be blocked");
  } catch (err) {
    assert(err.response?.status === 400 && err.response?.data?.error === "repetitive_content", "Repeated special characters blocked with 400");
  }

  try {
    await axios.post(`${BASE_URL}/postcomment`, {
      videoid: VIDEO_ID,
      userid: "user_bad_actor",
      commentbody: "🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥",
    }, badActorToken);
    assert(false, "Emoji flooding should be blocked");
  } catch (err) {
    assert(err.response?.status === 400 && err.response?.data?.error === "repetitive_content", "Emoji flooding blocked with 400");
  }

  // 9. Malicious Links Blocked
  try {
    await axios.post(`${BASE_URL}/postcomment`, {
      videoid: VIDEO_ID,
      userid: "user_bad_actor",
      commentbody: "Check out this link https://grabify.link/test",
    }, badActorToken);
    assert(false, "Malicious links should be blocked");
  } catch (err) {
    assert(err.response?.status === 400 && err.response?.data?.error === "malicious_link", "Malicious link / IP grabber blocked with 400");
  }

  // 10. Duplicate Comment Blocked
  try {
    await axios.post(`${BASE_URL}/postcomment`, {
      videoid: VIDEO_ID,
      userid: mariaId,
      commentbody: spanishText,
    }, mariaToken);
    assert(false, "Duplicate comment should be blocked");
  } catch (err) {
    assert(err.response?.status === 400 && err.response?.data?.error === "duplicate_comment", "Duplicate comment detected and blocked with 400");
  }

  // 11. CAPTCHA Generation
  console.log("\n--- 7. CAPTCHA Verification System ---");
  const captchaRes = await axios.get(`${BASE_URL}/captcha/get`);
  assert(captchaRes.status === 200 && captchaRes.data.token && captchaRes.data.question, "CAPTCHA challenge generated");

  // 12. Report Inappropriate Comment (Predefined reason)
  console.log("\n--- 8. Reporting & Admin Review Flagging ---");
  const repRes = await axios.post(`${BASE_URL}/report/${commentId}`, {
    reportedBy: concernedId,
    reportedByName: "Concerned Citizen",
    reason: "spam",
    details: "Commercial promotion concern",
  }, concernedToken);
  assert(repRes.status === 200 && repRes.data.success, "Comment reported with predefined reason 'spam'");

  // Edge Case: Duplicate report prevention
  try {
    await axios.post(`${BASE_URL}/report/${commentId}`, {
      reportedBy: concernedId,
      reason: "spam",
    }, concernedToken);
    assert(false, "Duplicate report should be rejected");
  } catch (err) {
    assert(err.response?.status === 400 && err.response?.data?.error === "duplicate_report", "Edge Case Handled: Duplicate report by same user blocked");
  }

  // 13. Admin Moderation Endpoints
  console.log("\n--- 9. Administrator Review & Moderation Records ---");
  const flaggedRes = await axios.get(`${BASE_URL}/admin/flagged`, adminToken);
  assert(flaggedRes.status === 200 && flaggedRes.data.some((c) => c._id === commentId), "Flagged comment appears in Administrator queue");

  // Admin approves comment
  const actionRes = await axios.post(`${BASE_URL}/admin/action/${commentId}`, {
    action: "approve_keep",
    moderatorName: "Senior Admin",
    moderatorNotes: "Comment verified compliant",
  }, adminToken);
  assert(actionRes.data.success, "Admin approved comment and dismissed reports");

  // Audit logs & report logs
  const logsRes = await axios.get(`${BASE_URL}/admin/logs`, adminToken);
  assert(logsRes.status === 200 && logsRes.data.length > 0, "Moderation audit log records maintained");

  const repListRes = await axios.get(`${BASE_URL}/admin/reports`, adminToken);
  assert(repListRes.status === 200 && repListRes.data.length > 0, "Report logs maintained for review");

  // 14. Edit Comment & Concurrency Versioning
  console.log("\n--- 10. Edit Comment & Concurrency Control ---");
  const editRes = await axios.post(`${BASE_URL}/editcomment/${commentId}`, {
    commentbody: "¡Hola a todos! Este video tutorial es realmente maravilloso (Editado: excelente explicación)",
    userid: mariaId,
    version: 1,
  }, mariaToken);
  assert(editRes.data.success && editRes.data.data.isEdited === true, "Comment edited successfully within 15m limit");

  // Concurrency conflict test (outdated version 1 when comment is now version 2)
  try {
    await axios.post(`${BASE_URL}/editcomment/${commentId}`, {
      commentbody: "Conflicting edit",
      userid: mariaId,
      version: 1,
    }, mariaToken);
    assert(false, "Outdated version edit should fail");
  } catch (err) {
    assert(err.response?.status === 409 && err.response?.data?.error === "edit_conflict", "Edge Case Handled: Simultaneous edit conflict detected with 409");
  }

  // Edit history
  const histRes = await axios.get(`${BASE_URL}/history/${commentId}`);
  assert(histRes.data.editHistory.length > 0, "Complete edit history preserved with previous version text");

  // 15. Delete Parent Comment with Existing Replies (Tombstone edge case)
  console.log("\n--- 11. Edge Case: Delete Parent Comment with Existing Replies ---");
  const delRes = await axios.delete(`${BASE_URL}/deletecomment/${commentId}`, {
    ...mariaToken,
    data: { userid: mariaId },
  });
  assert(delRes.data.tombstone === true && delRes.data.data.isDeleted === true, "Edge Case Handled: Parent comment tombstoned instead of deleted because replies exist!");

  // Verify child reply still exists
  const checkRes = await axios.get(`${BASE_URL}/${VIDEO_ID}`);
  const parentInList = checkRes.data.find((c) => c._id === commentId);
  const replyInList = checkRes.data.find((c) => c._id === replyId);
  assert(parentInList && parentInList.isDeleted === true, "Tombstone comment displayed in list");
  assert(replyInList && replyInList.commentbody.includes("Totally agree"), "Child reply remains fully preserved and accessible in the thread");

  // Clean up all synthetic test comments immediately so video comment section is 100% clean
  try {
    const mongoose = await import("mongoose");
    if (mongoose.default.connection.readyState === 0) {
      await mongoose.default.connect(process.env.DB_URL || "mongodb://127.0.0.1:27017/yourtube");
    }
    await mongoose.default.connection.collection("comments").deleteMany({
      $or: [
        { _id: new mongoose.default.Types.ObjectId(commentId) },
        { _id: new mongoose.default.Types.ObjectId(replyId) },
        { commentbody: new RegExp(testRunId) },
      ],
    });
    await mongoose.default.connection.collection("commentreports").deleteMany({ reportedBy: concernedId });
    await mongoose.default.connection.collection("moderationlogs").deleteMany({ commentId: new mongoose.default.Types.ObjectId(commentId) });
    await mongoose.default.disconnect();
  } catch (cleanErr) {
    console.warn("Cleanup warning:", cleanErr.message);
  }

  console.log("\n==========================================");
  console.log(`E2E TEST SUMMARY: ${passed} / ${total} TESTS PASSED`);
  console.log("==========================================");
  process.exit(passed === total ? 0 : 1);
};

runE2ETests().catch((e) => {
  console.error("E2E Test execution failed:", e.message);
  process.exit(1);
});
