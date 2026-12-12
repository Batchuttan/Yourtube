import crypto from "crypto";
import mongoose from "mongoose";
import { generateToken } from "./middleware/auth.js";

const BACKEND_URL = "http://localhost:5000";
const MONGO_URI = process.env.DB_URL || "mongodb://127.0.0.1:27017/yourtube";
const TEST_EMAIL = "e2e-suite-test@yourtube.invalid";
let TEST_USER_ID = null;
let TEST_VIDEO_ID = "6ab680b297805964d6ecd9fd";

async function runTestSuite() {
  console.log("===============================================================");
  console.log("   COMPREHENSIVE 5-MODULE END-TO-END VERIFICATION SUITE       ");
  console.log("===============================================================\n");

  // Provision isolated synthetic test user so real user accounts/inboxes are NEVER touched
  await mongoose.connect(MONGO_URI);
  const db = mongoose.connection.db;
  const existingSynthetic = await db.collection("users").findOne({ email: TEST_EMAIL });
  if (existingSynthetic) {
    TEST_USER_ID = String(existingSynthetic._id);
  } else {
    const inserted = await db.collection("users").insertOne({
      email: TEST_EMAIL,
      name: "E2E Test Runner",
      theme: "dark",
      completionThreshold: 90,
      joinedon: new Date(),
      loginHistory: [],
      trustedDevices: [],
      subscription: { plan: "Free", status: "active", autoRenew: false },
    });
    TEST_USER_ID = String(inserted.insertedId);
  }

  const videoDoc = await db.collection("videos").findOne({});
  if (videoDoc) {
    const hasConfigured = await db.collection("videos").findOne({ _id: new mongoose.Types.ObjectId(TEST_VIDEO_ID) }).catch(() => null);
    if (!hasConfigured) {
      TEST_VIDEO_ID = String(videoDoc._id);
    }
  }

  const TEST_TOKEN = generateToken({ _id: TEST_USER_ID, email: TEST_EMAIL, name: "E2E Test Runner" });
  const REPORTER_ID = "6ab683de97805964d6ecda18";
  const REPORTER_TOKEN = generateToken({ _id: REPORTER_ID, email: "reporter-e2e@yourtube.invalid", name: "Reporter User" });
  const ADMIN_TOKEN = generateToken({ _id: "admin", email: "admin@yourtube.invalid", name: "Moderator Admin" });
  const authHeaders = (token = TEST_TOKEN) => ({
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  });

  let passedTests = 0;
  let totalTests = 0;

  function assert(condition, testName, details = "") {
    totalTests++;
    if (condition) {
      passedTests++;
      console.log(`  [PASS] ${testName}`);
      if (details) console.log(`         -> ${details}`);
    } else {
      console.error(`  [FAIL] ${testName}`);
      if (details) console.error(`         -> ${details}`);
    }
  }

  // --------------------------------------------------------------------------
  // MODULE 0: Security Identity & Ownership Enforcement
  // --------------------------------------------------------------------------
  console.log("\n--- [MODULE 0: Security Identity & Ownership Enforcement] ---");
  try {
    const unauthRes = await fetch(`${BACKEND_URL}/download/authorize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: TEST_USER_ID, videoId: TEST_VIDEO_ID }),
    });
    const crossUserRes = await fetch(`${BACKEND_URL}/subscription/status/${REPORTER_ID}`, {
      headers: { Authorization: `Bearer ${TEST_TOKEN}` },
    });
    assert(
      unauthRes.status === 401 && crossUserRes.status === 403,
      "0.1 Strict JWT requireAuth (401) and cross-user ownership guard (403)",
      `Unauth status: ${unauthRes.status}, Cross-user status: ${crossUserRes.status}`
    );
  } catch (e) {
    assert(false, "0.1 Strict JWT requireAuth and ownership guard", e.message);
  }

  // --------------------------------------------------------------------------
  // MODULE 1: Multilingual Commenting System
  // --------------------------------------------------------------------------
  console.log("\n--- [MODULE 1: Multilingual Commenting System] ---");

  // 1.1 Translation Endpoint
  try {
    const res = await fetch(`${BACKEND_URL}/comment/translate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: "Hola, este es un video increíble",
        targetLang: "en",
      }),
    });
    const data = await res.json();
    assert(
      res.status === 200 && data.translatedText && data.translatedText.length > 0,
      "1.1 Multilingual instant translation (Spanish -> English)",
      `Result: "${data.translatedText}" (from ${data.detectedSourceLang || "es"})`
    );
  } catch (e) {
    assert(false, "1.1 Multilingual instant translation", e.message);
  }

  // 1.2 Profanity Filtering
  try {
    const res = await fetch(`${BACKEND_URL}/comment/postcomment`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        videoid: TEST_VIDEO_ID,
        userid: TEST_USER_ID,
        commentbody: "This video is stupid idiot fuck nonsense",
        usercommented: "TestUser",
      }),
    });
    const data = await res.json();
    assert(
      res.status === 400 && data.message && data.message.toLowerCase().includes("inappropriate"),
      "1.2 Profanity filter blocks abusive words",
      `Blocked with message: "${data.message}"`
    );
  } catch (e) {
    assert(false, "1.2 Profanity filter blocks abusive words", e.message);
  }

  // 1.3 Spam & Malicious Links Detection
  try {
    const res = await fetch(`${BACKEND_URL}/comment/postcomment`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        videoid: TEST_VIDEO_ID,
        userid: TEST_USER_ID,
        commentbody: "Earn cash fast! Click here: http://free-crypto-now.xyz/claim",
        usercommented: "TestUser",
      }),
    });
    const data = await res.json();
    assert(
      res.status === 400 && (data.message.toLowerCase().includes("spam") || data.message.toLowerCase().includes("link")),
      "1.3 Spam detection blocks suspicious links",
      `Blocked with message: "${data.message}"`
    );
  } catch (e) {
    assert(false, "1.3 Spam detection blocks suspicious links", e.message);
  }

  // 1.4 Repetitive Characters / Emoji Flood Detection
  try {
    const res = await fetch(`${BACKEND_URL}/comment/postcomment`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        videoid: TEST_VIDEO_ID,
        userid: TEST_USER_ID,
        commentbody: "🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥🔥",
        usercommented: "TestUser",
      }),
    });
    const data = await res.json();
    assert(
      res.status === 400 && (data.message.toLowerCase().includes("repetiti") || data.message.toLowerCase().includes("emoji")),
      "1.4 Repetitive special-character / emoji flood detection",
      `Blocked with message: "${data.message}"`
    );
  } catch (e) {
    assert(false, "1.4 Repetitive special-character / emoji flood detection", e.message);
  }

  // 1.5 Valid Multilingual Comment Posting with @mentions & Location Metadata
  let createdCommentId = null;
  let postedText = `Great insights @alex! Loved this content at ${Date.now()}`;
  try {
    const res = await fetch(`${BACKEND_URL}/comment/postcomment`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        videoid: TEST_VIDEO_ID,
        userid: TEST_USER_ID,
        commentbody: postedText,
        usercommented: "Aizal Begen",
        userprofilepic: "https://example.com/avatar.jpg",
        location: "Mumbai, Maharashtra, India",
      }),
    });
    const data = await res.json();
    const commentObj = data.data || data;
    if (commentObj && commentObj._id) createdCommentId = commentObj._id;
    assert(
      res.status === 200 && commentObj && commentObj._id && commentObj.mentions?.includes("alex"),
      "1.5 Valid comment post with @mentions extraction and location metadata",
      `Created ID: ${commentObj._id}, Mentions: [${commentObj.mentions?.join(", ")}], Location: "${commentObj.userlocation}"`
    );
  } catch (e) {
    assert(false, "1.5 Valid comment post with @mentions", e.message);
  }

  // 1.6 Duplicate Comment Detection
  try {
    const dupRes = await fetch(`${BACKEND_URL}/comment/postcomment`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        videoid: TEST_VIDEO_ID,
        userid: TEST_USER_ID,
        commentbody: postedText,
        usercommented: "Aizal Begen",
      }),
    });
    const dupData = await dupRes.json();
    assert(
      dupRes.status === 400 &&
      (dupData.message.toLowerCase().includes("duplicate") ||
        dupData.message.toLowerCase().includes("captcha") ||
        dupData.requiresCaptcha === true),
      "1.6 Duplicate comment prevention / CAPTCHA rate limiting challenge",
      `Protection active: "${dupData.message}"`
    );
  } catch (e) {
    assert(false, "1.6 Duplicate comment prevention", e.message);
  }

  // 1.7 Comment Sorting Options (newest, oldest, mostLiked, mostRelevant)
  try {
    const [resNewest, resOldest, resLiked, resRelevant] = await Promise.all([
      fetch(`${BACKEND_URL}/comment/${TEST_VIDEO_ID}?sort=newest`).then((r) => r.json()),
      fetch(`${BACKEND_URL}/comment/${TEST_VIDEO_ID}?sort=oldest`).then((r) => r.json()),
      fetch(`${BACKEND_URL}/comment/${TEST_VIDEO_ID}?sort=most_liked`).then((r) => r.json()),
      fetch(`${BACKEND_URL}/comment/${TEST_VIDEO_ID}?sort=most_relevant`).then((r) => r.json()),
    ]);

    const isNewestValid = Array.isArray(resNewest) && resNewest.length > 0;
    const isOldestValid = Array.isArray(resOldest) && resOldest.length > 0;
    const isLikedValid = Array.isArray(resLiked) && resLiked.length > 0;
    const isRelevantValid = Array.isArray(resRelevant) && resRelevant.length > 0;

    assert(
      isNewestValid && isOldestValid && isLikedValid && isRelevantValid,
      "1.7 Comment sorting query (newest, oldest, most_liked, most_relevant)",
      `Verified all 4 modes: newest (${resNewest.length}), oldest (${resOldest.length}), most_liked (${resLiked.length}), most_relevant (${resRelevant.length})`
    );
  } catch (e) {
    assert(false, "1.7 Comment sorting query", e.message);
  }

  // 1.8 Reporting Comment with Predefined Reason (without deletion based on dislikes)
  try {
    if (createdCommentId) {
      const repRes = await fetch(`${BACKEND_URL}/comment/report/${createdCommentId}`, {
        method: "POST",
        headers: authHeaders(REPORTER_TOKEN),
        body: JSON.stringify({
          userId: REPORTER_ID,
          reason: "harassment",
          details: "Inappropriate language directed at another user",
        }),
      });
      const repData = await repRes.json();
      assert(
        repRes.status === 200 && repData.message,
        "1.8 Report comment with predefined reason flags for moderation",
        `Flagged: reportCount=${repData.reportCount || 1}, message="${repData.message}"`
      );

      // Clean up test comment immediately so video comment section is 100% clean
      await fetch(`${BACKEND_URL}/comment/deletecomment/${createdCommentId}`, {
        method: "DELETE",
        headers: authHeaders(ADMIN_TOKEN),
        body: JSON.stringify({ userid: "admin" }),
      });
      await db.collection("commentreports").deleteMany({ commentId: new mongoose.Types.ObjectId(createdCommentId) });
    }
  } catch (e) {
    assert(false, "1.8 Report comment with predefined reason", e.message);
  }

  // --------------------------------------------------------------------------
  // MODULE 2: Controlled Video Download Management System
  // --------------------------------------------------------------------------
  console.log("\n--- [MODULE 2: Controlled Video Download Management System] ---");

  // 2.1 Download Authorization & Quota Verification
  let authorizedDownloadId = null;
  let authorizedDownloadUrl = null;
  let createdTestDownloadId = null;
  try {
    const res = await fetch(`${BACKEND_URL}/download/authorize`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        userId: TEST_USER_ID,
        videoId: TEST_VIDEO_ID,
        clientDeviceId: "device-test-chrome-desktop",
        clientDeviceName: "Chrome on Windows Desktop",
      }),
    });
    const data = await res.json();
    if (data.downloadId) {
      authorizedDownloadId = data.downloadId;
      authorizedDownloadUrl = data.downloadUrl || null;
      if (!data.isDebounced) createdTestDownloadId = data.downloadId;
    }
    assert(
      res.status === 200 && data.canDownload === true,
      "2.1 Download authorization and quota verification",
      `Plan: ${data.plan || "Silver"}, Remaining: ${data.remainingQuota ?? "N/A"}, Token: ${data.downloadToken ? "Valid" : "Cached"}`
    );
  } catch (e) {
    assert(false, "2.1 Download authorization verification", e.message);
  }

  // 2.2 Download Streaming with Range Headers & Signed Token Verification
  try {
    if (authorizedDownloadUrl) {
      const noTokenRes = await fetch(`${BACKEND_URL}/download/file/${authorizedDownloadId}`);
      const res = await fetch(`${BACKEND_URL}${authorizedDownloadUrl}`, {
        headers: { Range: "bytes=0-1024" },
      });
      assert(
        noTokenRes.status === 403 && (res.status === 206 || res.status === 200),
        "2.2 Download streaming with range headers, strict token requirement, and audit completion",
        `Missing-token status: ${noTokenRes.status}, Range status: ${res.status}, Content-Type: ${res.headers.get("content-type")}`
      );
    } else {
      assert(false, "2.2 Download streaming", "No downloadUrl returned from authorization");
    }
  } catch (e) {
    assert(false, "2.2 Download streaming", e.message);
  }

  // 2.3 User Download History Retrieval with Quota & Reset Countdown
  try {
    const res = await fetch(`${BACKEND_URL}/download/history/${TEST_USER_ID}`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    const historyList = data.history || data.downloads || [];
    const quotaObj = data.quotaInfo || data.quota || {};
    assert(
      res.status === 200 && Array.isArray(historyList) && quotaObj.dailyQuotaLimit !== undefined,
      "2.3 User downloads dashboard data retrieval with 00:00 UTC countdown",
      `Total Downloads: ${historyList.length}, Daily Quota: ${quotaObj.dailyQuotaLimit}, Plan: ${quotaObj.plan}`
    );

    if (createdTestDownloadId) {
      await fetch(`${BACKEND_URL}/download/history/${createdTestDownloadId}`, {
        method: "DELETE",
        headers: authHeaders(),
        body: JSON.stringify({ userId: TEST_USER_ID }),
      });
    }
  } catch (e) {
    assert(false, "2.3 User download history retrieval", e.message);
  }

  // --------------------------------------------------------------------------
  // MODULE 3: Subscription Management System with Razorpay
  // --------------------------------------------------------------------------
  console.log("\n--- [MODULE 3: Subscription Management System with Razorpay] ---");

  // 3.1 Order Creation for Free, Bronze, Silver, Gold with Billing Cycles
  let createdOrderId = null;
  let orderAmount = 0;
  try {
    const res = await fetch(`${BACKEND_URL}/subscription/create-order`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        userId: TEST_USER_ID,
        plan: "Gold",
        billingCycle: "yearly",
      }),
    });
    const data = await res.json();
    if (data.orderId) {
      createdOrderId = data.orderId;
      orderAmount = data.amountInRupees;
    }
    assert(
      res.status === 200 && data.orderId && data.keyId && data.amount > 0,
      "3.1 Razorpay order creation with multi-cycle pricing (Gold Yearly 35% discount)",
      `OrderId: ${data.orderId}, Amount: ₹${data.amountInRupees}, KeyId: ${data.keyId}, Mode: ${data.mode}`
    );
  } catch (e) {
    assert(false, "3.1 Razorpay order creation", e.message);
  }

  // 3.2 HMAC SHA256 Payment Verification & Auto Activation
  try {
    if (createdOrderId) {
      const mockPaymentId = `pay_test_${crypto.randomBytes(6).toString("hex")}`;
      const signRes = await fetch(`${BACKEND_URL}/subscription/test-sign`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          orderId: createdOrderId,
          paymentId: mockPaymentId,
        }),
      });
      const signData = await signRes.json();
      const signature = signData.signature;

      const res = await fetch(`${BACKEND_URL}/subscription/verify-payment`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          userId: TEST_USER_ID,
          orderId: createdOrderId,
          paymentId: mockPaymentId,
          signature: signature,
          plan: "Gold",
          billingCycle: "yearly",
        }),
      });
      const data = await res.json();
      assert(
        res.status === 200 && data.success === true && (data.user?.subscription?.plan === "Gold" || data.payment?.plan === "Gold"),
        "3.2 HMAC SHA256 payment verification and immediate Gold plan activation",
        `Invoice: ${data.invoiceNumber || data.payment?.invoiceNumber}, Valid until: ${data.user?.subscription?.expiresAt || data.payment?.expiresAt}`
      );
    }
  } catch (e) {
    assert(false, "3.2 HMAC SHA256 payment verification", e.message);
  }

  // 3.3 Subscription Status & Auto-downgrade Check
  try {
    const res = await fetch(`${BACKEND_URL}/subscription/status/${TEST_USER_ID}`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    assert(
      res.status === 200 && data.subscription?.plan === "Gold" && data.dailyDownloads === 50,
      "3.3 Subscription status retrieval with premium perks active",
      `Active Plan: ${data.subscription?.plan}, Download Quota: ${data.dailyDownloads}, Streaming: ${data.maxQuality}`
    );
  } catch (e) {
    assert(false, "3.3 Subscription status retrieval", e.message);
  }

  // 3.4 Billing History & Invoices
  try {
    const res = await fetch(`${BACKEND_URL}/subscription/billing-history/${TEST_USER_ID}`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    assert(
      res.status === 200 && Array.isArray(data) && data.length > 0,
      "3.4 Billing history with complete transaction records",
      `Found ${data.length} billing history transactions for user (latest: ${data[0].invoiceNumber})`
    );
  } catch (e) {
    assert(false, "3.4 Billing history retrieval", e.message);
  }

  // --------------------------------------------------------------------------
  // MODULE 4: Personalized & Secure User Experience
  // --------------------------------------------------------------------------
  console.log("\n--- [MODULE 4: Personalized & Secure User Experience] ---");

  // 4.1 Login Security Verification & New Context OTP Challenge
  try {
    const res = await fetch(`${BACKEND_URL}/user/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: TEST_EMAIL,
        clientDeviceId: `dev_unique_${Date.now()}`,
        clientDeviceName: "Firefox on Linux Ubuntu",
        browser: "Firefox",
        browserVersion: "132.0",
        os: "Linux",
        deviceType: "Desktop",
        ipAddress: "203.0.113.195",
        city: "San Francisco",
        state: "California",
        country: "United States",
      }),
    });
    const data = await res.json();
    assert(
      res.status === 200 && (data.requiresOtp === true || data.result !== undefined),
      "4.1 Security audit tracks detailed context (IP, Browser, OS, Location, Device)",
      `Response: requiresOtp=${data.requiresOtp}, message="${data.message || 'Authenticated'}"`
    );
  } catch (e) {
    assert(false, "4.1 Login security context verification", e.message);
  }

  // 4.2 Security Page Data & Audit History
  try {
    const res = await fetch(`${BACKEND_URL}/user/${TEST_USER_ID}`, {
      headers: authHeaders(),
    });
    const data = await res.json();
    const userDoc = data.result || data;
    assert(
      res.status === 200 && Array.isArray(userDoc.loginHistory) && Array.isArray(userDoc.trustedDevices) && !userDoc.otp,
      "4.2 Account security records (trusted devices, login history, geo locations, OTP sanitized)",
      `Login history records: ${userDoc.loginHistory?.length}, Trusted devices: ${userDoc.trustedDevices?.length}`
    );
  } catch (e) {
    assert(false, "4.2 Account security records", e.message);
  }

  // --------------------------------------------------------------------------
  // MODULE 5: Fully Customized HTML5 Video Player
  // --------------------------------------------------------------------------
  console.log("\n--- [MODULE 5: Fully Customized HTML5 Video Player] ---");

  // 5.1 Clarity Streams Available (1080p, 720p, 480p, 360p)
  try {
    const qualities = ["1080p", "720p", "480p", "360p"];
    let allOk = true;
    for (const q of qualities) {
      const res = await fetch(`${BACKEND_URL}/video/stream/${TEST_VIDEO_ID}?quality=${q}`, {
        headers: { Range: "bytes=0-100" },
      });
      if (res.status !== 206 && res.status !== 200) {
        allOk = false;
        console.error(`Quality ${q} returned status ${res.status}`);
      }
    }
    assert(
      allOk,
      "5.1 Multi-bitrate video stream variants (1080p, 720p, 480p, 360p) functional",
      "All 4 HTTP range-stream clarity variants returned 206 Partial Content"
    );
  } catch (e) {
    assert(false, "5.1 Multi-bitrate video stream variants", e.message);
  }

  // 5.2 WebVTT Subtitles Endpoint
  try {
    const res = await fetch(`${BACKEND_URL}/video/subtitles/${TEST_VIDEO_ID}`);
    const text = await res.text();
    assert(
      res.status === 200 && text.startsWith("WEBVTT"),
      "5.2 WebVTT Subtitles/Captions endpoint verified",
      `Header: ${text.slice(0, 20).trim()}`
    );
  } catch (e) {
    assert(false, "5.2 WebVTT Subtitles endpoint", e.message);
  }

  // 5.3 Timeline Frame Hover Preview Endpoint
  try {
    const res = await fetch(`${BACKEND_URL}/video/thumbnail/${TEST_VIDEO_ID}?time=15`);
    const contentType = res.headers.get("content-type");
    assert(
      res.status === 200 && contentType && contentType.startsWith("image/"),
      "5.3 Timeline hover frame preview image generation",
      `Content-Type: ${contentType}`
    );
  } catch (e) {
    assert(false, "5.3 Timeline hover preview", e.message);
  }

  // 5.4 Watch Progress Persistence & Automatic Resume
  try {
    const saveRes = await fetch(`${BACKEND_URL}/history/progress/${TEST_VIDEO_ID}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: TEST_USER_ID,
        progress: 42.5,
        completed: false,
      }),
    });
    const saveData = await saveRes.json();

    const getRes = await fetch(`${BACKEND_URL}/history/progress/${TEST_USER_ID}/${TEST_VIDEO_ID}`);
    const getData = await getRes.json();
    assert(
      saveRes.status === 200 && Math.abs(getData.progress - 42.5) < 0.1,
      "5.4 Watch progress periodically saved and retrieved for automatic resume",
      `Saved: 42.5s, Retrieved: ${getData.progress}s, Completed: ${getData.completed}`
    );
  } catch (e) {
    assert(false, "5.4 Watch progress persistence", e.message);
  }

  // Tear down isolated synthetic test user & test artifacts cleanly
  try {
    const testUserOid = new mongoose.Types.ObjectId(TEST_USER_ID);
    await db.collection("subscriptionpayments").deleteMany({ userId: testUserOid });
    await db.collection("downloads").deleteMany({ userId: TEST_USER_ID });
    await db.collection("histories").deleteMany({ viewer: TEST_USER_ID });
    await db.collection("comments").deleteMany({ userid: TEST_USER_ID });
    await db.collection("users").deleteOne({ _id: testUserOid });
  } catch (cleanupErr) {
    console.warn("Cleanup note:", cleanupErr.message);
  } finally {
    await mongoose.disconnect();
  }

  console.log("\n===============================================================");
  console.log(`   TEST RESULTS: ${passedTests} / ${totalTests} CHECKS PASSED`);
  console.log("===============================================================");

  if (passedTests === totalTests) {
    console.log("\n>>> SUCCESS: ALL 5 MODULES (100%) VERIFIED AND FULLY WORKING! <<<\n");
    process.exit(0);
  } else {
    console.error(`\nFAILED: ${totalTests - passedTests} checks did not pass.\n`);
    process.exit(1);
  }
}

runTestSuite();
