import mongoose from "mongoose";
import users from "./Modals/Auth.js";
import video from "./Modals/video.js";
import Download from "./Modals/Download.js";
import {
  calculateUserQuota,
  PLAN_LIMITS,
  getUtcStartOfDay,
  getQuotaResetInfo,
} from "./controllers/download.js";

async function runTests() {
  console.log("==========================================");
  console.log("RUNNING DOWNLOAD MANAGEMENT SYSTEM TESTS");
  console.log("==========================================");

  await mongoose.connect("mongodb://127.0.0.1:27017/yourtube");
  console.log("✓ Connected to MongoDB");

  // 1. Find or create a test video
  let testVideo = await video.findOne();
  if (!testVideo) {
    testVideo = await video.create({
      videotitle: "Test Streaming Video",
      filename: "test.mp4",
      filetype: "video/mp4",
      filepath: "uploads/2026-09-25T14-09-54.616Z-vdo.mp4",
      filesize: 930013,
      videochanel: "Test Channel",
      uploader: "test-uploader",
    });
  }
  console.log("✓ Test video available:", testVideo.videotitle, `(${testVideo._id})`);

  // Clean up any old test users
  await users.deleteMany({ email: /test_download_.*@example\.com/ });
  await Download.deleteMany({ videoTitle: /Test Video .*/ });

  // 2. Test Plan Limits & Defaults
  console.log("\n[Test 1] Verifying Plan Limits & Quotas:");
  console.log("Free daily limit:", PLAN_LIMITS.Free.dailyLimit, "simultaneous:", PLAN_LIMITS.Free.maxConcurrent);
  console.log("Bronze daily limit:", PLAN_LIMITS.Bronze.dailyLimit, "simultaneous:", PLAN_LIMITS.Bronze.maxConcurrent);
  console.log("Silver daily limit:", PLAN_LIMITS.Silver.dailyLimit, "simultaneous:", PLAN_LIMITS.Silver.maxConcurrent);
  console.log("Gold daily limit:", PLAN_LIMITS.Gold.dailyLimit, "simultaneous:", PLAN_LIMITS.Gold.maxConcurrent);
  if (
    PLAN_LIMITS.Free.dailyLimit === 1 &&
    PLAN_LIMITS.Bronze.dailyLimit === 5 &&
    PLAN_LIMITS.Silver.dailyLimit === 15 &&
    PLAN_LIMITS.Gold.dailyLimit === 50
  ) {
    console.log("✓ Plan limits properly configured for Free (1), Bronze (5), Silver (15), Gold (50)");
  } else {
    throw new Error("Plan limits mismatch");
  }

  // 3. Test Free User Quota & Enforcement
  console.log("\n[Test 2] Testing Free User Quota & 1-per-day restriction:");
  const freeUser = await users.create({
    email: "test_download_free@example.com",
    name: "Free User Test",
    subscription: { plan: "Free", status: "active" },
  });

  let quota = await calculateUserQuota(freeUser);
  console.log(`Free user initially: limit=${quota.dailyQuotaLimit}, used=${quota.usedToday}, remaining=${quota.remainingQuota}`);
  if (quota.dailyQuotaLimit !== 1 || quota.remainingQuota !== 1) {
    throw new Error("Free user should start with 1 download remaining");
  }

  // Record 1st download for free user
  const dl1 = await Download.create({
    userId: freeUser._id,
    videoId: testVideo._id,
    videoTitle: testVideo.videotitle,
    fileSize: testVideo.filesize,
    downloadStatus: "completed",
    subscriptionPlan: "Free",
    remainingQuota: 0,
    dailyQuotaLimit: 1,
    ipAddress: "127.0.0.1",
    deviceInfo: { os: "Windows 11", browser: "Chrome 130" },
    browser: "Chrome",
    isDuplicate: false,
    downloadTimestamp: new Date(),
  });
  console.log("✓ First download recorded for Free user:", dl1._id);

  quota = await calculateUserQuota(freeUser);
  console.log(`Free user after 1 download: used=${quota.usedToday}, remaining=${quota.remainingQuota}`);
  if (quota.remainingQuota !== 0) {
    throw new Error("Free user should have 0 downloads remaining after 1 download");
  }
  console.log("✓ Free user quota correctly exhausted after 1 download");

  // 4. Test Duplicate Download Protection within 24h
  console.log("\n[Test 3] Testing Duplicate Download Grace (Re-download of same video):");
  // Check if same video within 24h is detected as duplicate
  const prevDl = await Download.findOne({
    userId: freeUser._id,
    videoId: testVideo._id,
    downloadTimestamp: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
  });
  const isDuplicate = !!prevDl;
  console.log("Is duplicate detected within 24h?", isDuplicate);
  if (!isDuplicate) throw new Error("Duplicate was not detected");

  // Re-download marked as duplicate does NOT consume quota
  const dlDup = await Download.create({
    userId: freeUser._id,
    videoId: testVideo._id,
    videoTitle: testVideo.videotitle,
    fileSize: testVideo.filesize,
    downloadStatus: "completed",
    subscriptionPlan: "Free",
    remainingQuota: quota.remainingQuota,
    dailyQuotaLimit: 1,
    ipAddress: "127.0.0.1",
    deviceInfo: { os: "Windows 11", browser: "Chrome 130" },
    browser: "Chrome",
    isDuplicate: true,
    duplicateOfDownloadId: dl1._id,
    downloadTimestamp: new Date(),
  });
  console.log("✓ Duplicate download recorded without deducting quota:", dlDup._id);

  quota = await calculateUserQuota(freeUser);
  if (quota.usedToday !== 1) {
    throw new Error("Duplicate download should NOT increase usedToday count!");
  }
  console.log("✓ Quota usedToday remains 1 after duplicate download (No extra deduction)");

  // 5. Test Bronze, Silver, Gold Subscriptions
  console.log("\n[Test 4] Testing Bronze, Silver, Gold Subscriber Quotas:");
  const bronzeUser = await users.create({
    email: "test_download_bronze@example.com",
    name: "Bronze User",
    subscription: { plan: "Bronze", status: "active", expiresAt: new Date(Date.now() + 30 * 86400000) },
  });
  const bronzeQuota = await calculateUserQuota(bronzeUser);
  console.log("Bronze Quota:", bronzeQuota.plan, "Limit:", bronzeQuota.dailyQuotaLimit, "Remaining:", bronzeQuota.remainingQuota);
  if (bronzeQuota.dailyQuotaLimit !== 5) throw new Error("Bronze limit should be 5");

  const silverUser = await users.create({
    email: "test_download_silver@example.com",
    name: "Silver User",
    subscription: { plan: "Silver", status: "active", expiresAt: new Date(Date.now() + 30 * 86400000) },
  });
  const silverQuota = await calculateUserQuota(silverUser);
  console.log("Silver Quota:", silverQuota.plan, "Limit:", silverQuota.dailyQuotaLimit, "Remaining:", silverQuota.remainingQuota);
  if (silverQuota.dailyQuotaLimit !== 15) throw new Error("Silver limit should be 15");

  const goldUser = await users.create({
    email: "test_download_gold@example.com",
    name: "Gold User",
    subscription: { plan: "Gold", status: "active", expiresAt: new Date(Date.now() + 30 * 86400000) },
  });
  const goldQuota = await calculateUserQuota(goldUser);
  console.log("Gold Quota:", goldQuota.plan, "Limit:", goldQuota.dailyQuotaLimit, "Remaining:", goldQuota.remainingQuota);
  if (goldQuota.dailyQuotaLimit !== 50) throw new Error("Gold limit should be 50");
  console.log("✓ Higher download limits properly assigned to Bronze, Silver, Gold");

  // 6. Test Subscription Expiry Restriction
  console.log("\n[Test 5] Testing Subscription Expiry Restriction:");
  const expiredUser = await users.create({
    email: "test_download_expired@example.com",
    name: "Expired Gold User",
    subscription: {
      plan: "Gold",
      status: "expired",
      expiresAt: new Date(Date.now() - 3600000), // Expired 1 hour ago
    },
  });
  const expiredQuota = await calculateUserQuota(expiredUser);
  console.log("Expired User isExpired?", expiredQuota.isExpired, "Remaining Quota:", expiredQuota.remainingQuota);
  if (!expiredQuota.isExpired || expiredQuota.remainingQuota !== 0) {
    throw new Error("Expired subscription should have isExpired=true and 0 remaining quota");
  }
  console.log("✓ Expired subscription correctly blocks downloads");

  // 7. Test Daily Reset Computation
  console.log("\n[Test 6] Testing Daily Midnight Quota Reset Info:");
  const resetInfo = getQuotaResetInfo();
  console.log("Next daily reset at:", resetInfo.nextResetAt.toISOString());
  console.log("Seconds until midnight reset:", resetInfo.secondsUntilReset, `(~${(resetInfo.secondsUntilReset / 3600).toFixed(1)} hours)`);
  if (!resetInfo.nextResetAt || resetInfo.secondsUntilReset <= 0) {
    throw new Error("Invalid quota reset info");
  }
  console.log("✓ Daily quota reset automatically aligned with start of each new day (00:00 UTC)");

  // 8. Clean up test entries
  await users.deleteMany({ email: /test_download_.*@example\.com/ });
  await Download.deleteMany({ _id: { $in: [dl1._id, dlDup._id] } });

  console.log("\n==========================================");
  console.log("ALL DOWNLOAD SYSTEM ENGINE TESTS PASSED! ✓");
  console.log("==========================================");

  await mongoose.disconnect();
  process.exit(0);
}

runTests().catch((err) => {
  console.error("Test error:", err);
  process.exit(1);
});
