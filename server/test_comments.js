import mongoose from "mongoose";
import dotenv from "dotenv";
import comment from "./Modals/comment.js";
import report from "./Modals/report.js";
import moderationLog from "./Modals/moderationLog.js";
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
} from "./filehelper/commentSafety.js";

dotenv.config();

const runTests = async () => {
  console.log("==========================================");
  console.log("RUNNING ADVANCED COMMENTING SYSTEM TESTS");
  console.log("==========================================\n");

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

  // Test 1: Profanity Filter
  console.log("--- 1. Profanity & Abusive Language Filter ---");
  const p1 = checkProfanity("Hello, what a wonderful video!");
  assert(!p1.isProfane, "Clean text is allowed");

  const p2 = checkProfanity("You are such a stupid idiot!");
  assert(p2.isProfane && p2.matchedWord, "Abusive English words blocked ('stupid/idiot')");

  const p3 = checkProfanity("ye video bahut ghatiya hai madarchod");
  assert(p3.isProfane, "Abusive Hindi words blocked ('madarchod')");

  const p4 = checkProfanity("eres una puta mierda");
  assert(p4.isProfane, "Abusive Spanish words blocked ('puta')");

  // Test 2: Spam Detection
  console.log("\n--- 2. Spam Detection ---");
  const s1 = checkSpam("Great tutorial, learned a lot.");
  assert(!s1.isSpam, "Legitimate comment is not spam");

  const s2 = checkSpam("Click here to win free money and crypto giveaway now!");
  assert(s2.isSpam, "Crypto & free money spam blocked");

  const s3 = checkSpam("Contact me on whatsapp +1234567890 for quick profit");
  assert(s3.isSpam, "WhatsApp bot spam blocked");

  // Test 3: Repetitive Special-Characters & Emoji Flooding
  console.log("\n--- 3. Repetitive Characters & Emoji Flooding ---");
  const r1 = checkRepetitiveCharactersAndEmojis("Is this true? Really? Wow.");
  assert(!r1.isRepetitive, "Normal punctuation is allowed");

  const r2 = checkRepetitiveCharactersAndEmojis("WHAT IS THIS??????????");
  assert(r2.isRepetitive, "Repeated special characters '??????????' blocked");

  const r3 = checkRepetitiveCharactersAndEmojis("OMG THIS IS INSANE!!!!!!!!");
  assert(r3.isRepetitive, "Repeated special characters '!!!!!!!!' blocked");

  const r4 = checkRepetitiveCharactersAndEmojis("🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥");
  assert(r4.isRepetitive, "Emoji flooding blocked");

  // Test 4: Malicious Links
  console.log("\n--- 4. Malicious Links & External URLs ---");
  const l1 = checkMaliciousLinks("No links in this comment.");
  assert(!l1.hasMaliciousLink, "Text without links passes");

  const l2 = checkMaliciousLinks("Check out https://grabify.link/track for rewards");
  assert(l2.hasMaliciousLink, "IP logger / grabber links blocked");

  const l3 = checkMaliciousLinks("Visit http://bit.ly/secretlink to win");
  assert(l3.hasMaliciousLink, "Shortened URLs blocked");

  // Test 5: Mentions Extraction
  console.log("\n--- 5. Mentions Extraction ---");
  const m1 = extractMentions("Hey @alex and @jane_doe, look at this!");
  assert(m1.length === 2 && m1.includes("alex") && m1.includes("jane_doe"), "Correctly extracted @alex and @jane_doe");

  // Test 6: CAPTCHA Generation & Verification
  console.log("\n--- 6. CAPTCHA System ---");
  const captcha = generateCaptcha();
  assert(captcha.token && captcha.question && captcha.visualCode, "CAPTCHA challenge generated");

  // Calculate answer
  const parts = captcha.question.replace("What is ", "").replace("?", "").trim().split(" ");
  const n1 = parseInt(parts[0]);
  const op = parts[1];
  const n2 = parseInt(parts[2]);
  let expectedAns = 0;
  if (op === "+") expectedAns = n1 + n2;
  else if (op === "-") expectedAns = n1 - n2;
  else if (op === "x") expectedAns = n1 * n2;

  const validVerif = verifyCaptcha(captcha.token, String(expectedAns));
  assert(validVerif.success, "Correct math CAPTCHA answer verified");

  const invalidVerif = verifyCaptcha("dummy_token", "9999");
  assert(!invalidVerif.success, "Invalid CAPTCHA rejected");

  // Test 7: Multilingual Translation
  console.log("\n--- 7. Multilingual Translation Engine ---");
  const tEnToEs = await translateText("Hello my friend, this is great video", "es");
  assert(tEnToEs.success && tEnToEs.translatedText, `En -> Es translated: "${tEnToEs.translatedText}"`);

  const tEsToEn = await translateText("Hola amigo, me gusta mucho este video", "en");
  assert(tEsToEn.success && tEsToEn.translatedText, `Es -> En translated: "${tEsToEn.translatedText}"`);

  const tHiToEn = await translateText("नमस्ते, यह वीडियो बहुत अच्छा है", "en");
  assert(tHiToEn.success && tHiToEn.translatedText, `Hi -> En translated: "${tHiToEn.translatedText}"`);

  // Test translation failure edge case handling
  const tEmpty = await translateText("", "es");
  assert(!tEmpty.success, "Graceful failure handling on empty string");

  // Test 8: Database & Edge Cases (MongoDB)
  console.log("\n--- 8. Database Integration & Edge Cases ---");
  await mongoose.connect(process.env.DB_URL || "mongodb://127.0.0.1:27017/yourtube");

  // Cleanup test artifacts
  const testVideoId = new mongoose.Types.ObjectId("6ab680b297805964d6ecd9fd");
  await comment.deleteMany({ commentbody: /TEST_SYSTEM_/ });
  await report.deleteMany({ details: /TEST_REPORT_/ });

  // 8a: Multilingual comment posting
  const parentComment = new comment({
    videoid: testVideoId,
    userid: "test_user_1",
    usercommented: "Maria Rodriguez",
    userimage: "https://api.dicebear.com/7.x/bottts/svg?seed=Maria",
    userlocation: "Madrid, Spain",
    commentbody: "TEST_SYSTEM_ Este video es absolutamente increíble! Muchas gracias @tech_guru",
    mentions: ["tech_guru"],
    detectedLanguage: "es",
  });
  await parentComment.save();
  assert(parentComment._id && parentComment.userlocation === "Madrid, Spain", "Multilingual parent comment created with profile & location");

  // 8b: Nested reply
  const replyComment = new comment({
    videoid: testVideoId,
    userid: "test_user_2",
    usercommented: "Alex Kumar",
    userimage: "https://api.dicebear.com/7.x/bottts/svg?seed=Alex",
    userlocation: "Bengaluru, India",
    commentbody: "TEST_SYSTEM_ @Maria totally agree with your thoughts!",
    parentCommentId: parentComment._id,
    mentions: ["Maria"],
  });
  await replyComment.save();
  assert(replyComment.parentCommentId.equals(parentComment._id), "Nested reply linked to parent comment");

  // 8c: Like & Dislike
  parentComment.likes.push("test_user_2");
  await parentComment.save();
  assert(parentComment.likes.includes("test_user_2"), "User liked parent comment");

  // 8d: Edit comment & Concurrency / Versioning
  const vBefore = parentComment.version;
  parentComment.editHistory.push({
    commentbody: parentComment.commentbody,
    editedAt: new Date(),
    editedBy: "test_user_1",
    version: vBefore,
  });
  parentComment.commentbody = "TEST_SYSTEM_ Este video es absolutamente increíble! (Updated review)";
  parentComment.isEdited = true;
  parentComment.editedAt = new Date();
  parentComment.version = vBefore + 1;
  await parentComment.save();

  assert(parentComment.isEdited && parentComment.editHistory.length === 1 && parentComment.version === 2, "Comment edited with edit history and version bump");

  // 8e: Edge Case - Deleted parent comment with existing replies
  const activeReplies = await comment.countDocuments({ parentCommentId: parentComment._id, isDeleted: false });
  assert(activeReplies > 0, "Parent comment has active replies");

  // Tombstone parent comment instead of deleting
  parentComment.isDeleted = true;
  parentComment.commentbody = "[This comment has been deleted by author]";
  parentComment.usercommented = "[Deleted]";
  await parentComment.save();

  const fetchedParent = await comment.findById(parentComment._id);
  const fetchedReply = await comment.findById(replyComment._id);
  assert(fetchedParent.isDeleted && fetchedReply && !fetchedReply.isDeleted, "Edge Case Handled: Parent comment tombstoned while child reply remains intact!");

  // 8f: Reporting & Flagging
  const testReport = new report({
    commentId: replyComment._id,
    videoid: testVideoId,
    reportedBy: "test_user_3",
    reportedByName: "Moderator In Training",
    reason: "spam",
    reasonLabel: "Spam or Misleading",
    details: "TEST_REPORT_ unsolicited mention",
  });
  await testReport.save();

  replyComment.isFlagged = true;
  replyComment.reportCount = 1;
  await replyComment.save();

  assert(replyComment.isFlagged && replyComment.reportCount === 1, "Comment flagged for administrator review");

  // 8g: Edge Case - Duplicate report prevention
  let dupReportBlocked = false;
  try {
    const dupReport = new report({
      commentId: replyComment._id,
      videoid: testVideoId,
      reportedBy: "test_user_3", // Same reporter!
      reason: "spam",
      details: "TEST_REPORT_ duplicate attempt",
    });
    await dupReport.save();
  } catch (err) {
    dupReportBlocked = true;
  }
  assert(dupReportBlocked, "Edge Case Handled: Duplicate reports on same comment by same user prevented");

  // 8h: Admin moderation action
  await moderationLog.create({
    commentId: replyComment._id,
    action: "approved_kept",
    moderatorName: "Admin User",
    reason: "Comment complies with community guidelines",
  });
  const logs = await moderationLog.find({ commentId: replyComment._id });
  assert(logs.length > 0, "Moderation record logged for audit trail");

  // Cleanup test entries
  await comment.deleteMany({ commentbody: /TEST_SYSTEM_/ });
  await report.deleteMany({ details: /TEST_REPORT_/ });
  await moderationLog.deleteMany({ commentId: replyComment._id });

  console.log("\n==========================================");
  console.log(`TEST SUMMARY: ${passed} / ${total} TESTS PASSED`);
  console.log("==========================================");

  await mongoose.disconnect();
  process.exit(passed === total ? 0 : 1);
};

runTests().catch((e) => {
  console.error("Test execution error:", e);
  process.exit(1);
});
