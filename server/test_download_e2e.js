import http from "http";
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import axios from "axios";
import fs from "fs";

import downloadroutes from "./routes/download.js";
import users from "./Modals/Auth.js";
import video from "./Modals/video.js";
import Download from "./Modals/Download.js";
import { generateToken } from "./middleware/auth.js";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use("/download", downloadroutes);

const TEST_PORT = 5055;
let server;

async function startServer() {
  await mongoose.connect(process.env.DB_URL || "mongodb://127.0.0.1:27017/yourtube");
  return new Promise((resolve) => {
    server = app.listen(TEST_PORT, () => {
      console.log(`Test server running on port ${TEST_PORT}`);
      resolve();
    });
  });
}

async function runE2eTests() {
  console.log("==========================================");
  console.log("RUNNING END-TO-END HTTP DOWNLOAD API TESTS");
  console.log("==========================================");

  await startServer();
  const baseURL = `http://localhost:${TEST_PORT}`;

  // Find existing video
  const testVideo = await video.findOne();
  if (!testVideo) {
    throw new Error("No video found in database to test");
  }
  console.log("✓ Using video:", testVideo.videotitle, "Size:", testVideo.filesize);

  // Clean old test users
  await users.deleteMany({ email: /e2e_download_.*@test\.com/ });

  // 1. Create a Free user
  const freeUser = await users.create({
    email: "e2e_download_free@test.com",
    name: "E2E Free User",
    subscription: { plan: "Free", status: "active" },
  });
  console.log("✓ Created Free User:", freeUser._id);
  const authCfg = {
    headers: { Authorization: `Bearer ${generateToken(freeUser)}` },
  };

  // 2. Check live quota endpoint GET /download/quota/:userId
  const quotaRes1 = await axios.get(`${baseURL}/download/quota/${freeUser._id}`, authCfg);
  console.log("\n[API Test 1] GET /download/quota/:userId");
  console.log("Response:", {
    plan: quotaRes1.data.plan,
    dailyQuotaLimit: quotaRes1.data.dailyQuotaLimit,
    remainingQuota: quotaRes1.data.remainingQuota,
    usedToday: quotaRes1.data.usedToday,
  });
  if (quotaRes1.data.plan !== "Free" || quotaRes1.data.remainingQuota !== 1) {
    throw new Error("Free user should have 1 download quota initially");
  }

  // 3. Authorize First Download POST /download/authorize
  console.log("\n[API Test 2] POST /download/authorize (First Download)");
  const authRes1 = await axios.post(`${baseURL}/download/authorize`, {
    videoId: testVideo._id,
    userId: freeUser._id,
    deviceId: "device-e2e-1",
  }, authCfg);
  console.log("Authorization Result:", {
    canDownload: authRes1.data.canDownload,
    isDuplicate: authRes1.data.isDuplicate,
    downloadId: authRes1.data.downloadId,
    remainingQuota: authRes1.data.remainingQuota,
    downloadUrl: authRes1.data.downloadUrl,
  });
  if (!authRes1.data.canDownload || authRes1.data.remainingQuota !== 0) {
    throw new Error("First download should be authorized with 0 remaining quota");
  }

  // 4. Test HTTP File Streaming GET /download/file/:downloadId with Range headers
  console.log("\n[API Test 3] GET /download/file/:downloadId with HTTP Range request (Partial Content 206)");
  const streamRes = await axios.get(`${baseURL}${authRes1.data.downloadUrl}`, {
    headers: { Range: "bytes=0-1023" },
    responseType: "arraybuffer",
  });
  console.log("Stream Status:", streamRes.status);
  console.log("Content-Range:", streamRes.headers["content-range"]);
  console.log("Accept-Ranges:", streamRes.headers["accept-ranges"]);
  console.log("Bytes received:", streamRes.data.byteLength);
  if (streamRes.status !== 206 || streamRes.data.byteLength !== 1024) {
    throw new Error("HTTP Range 206 stream failed");
  }
  console.log("✓ HTTP 206 Partial Content range stream verified successfully");

  // 5. Test Full File Download (HTTP 200)
  console.log("\n[API Test 4] GET /download/file/:downloadId (Full Download 200)");
  const fullStreamRes = await axios.get(`${baseURL}${authRes1.data.downloadUrl}`, {
    responseType: "arraybuffer",
  });
  console.log("Full Stream Status:", fullStreamRes.status);
  console.log("Full Bytes received:", fullStreamRes.data.byteLength);
  if (fullStreamRes.status !== 200 || fullStreamRes.data.byteLength !== testVideo.filesize) {
    throw new Error("Full HTTP 200 stream failed");
  }
  console.log("✓ Full HTTP 200 file stream completed successfully");

  // 6. Test 24-Hour Duplicate Grace Re-download of same video
  console.log("\n[API Test 5] POST /download/authorize (Duplicate Re-download within 24h)");
  // Wait 4.1s to pass debounce window
  await new Promise((r) => setTimeout(r, 4100));
  const authResDup = await axios.post(`${baseURL}/download/authorize`, {
    videoId: testVideo._id,
    userId: freeUser._id,
    deviceId: "device-e2e-1",
  }, authCfg);
  console.log("Duplicate Download Result:", {
    canDownload: authResDup.data.canDownload,
    isDuplicate: authResDup.data.isDuplicate,
    message: authResDup.data.message,
    remainingQuota: authResDup.data.remainingQuota,
  });
  if (!authResDup.data.canDownload || !authResDup.data.isDuplicate) {
    throw new Error("Duplicate download should be authorized under 24h grace!");
  }
  console.log("✓ Duplicate download allowed without consuming additional quota");

  // 7. Test Blocking Unlimited Downloads by Free Users on Different Video
  console.log("\n[API Test 6] Blocking Unlimited Downloads by Free Users:");
  // Create another dummy video
  const secondVideo = await video.create({
    videotitle: "Second Test Video",
    filename: "test2.mp4",
    filetype: "video/mp4",
    filepath: testVideo.filepath,
    filesize: testVideo.filesize,
    videochanel: "Second Channel",
  });

  try {
    await axios.post(`${baseURL}/download/authorize`, {
      videoId: secondVideo._id,
      userId: freeUser._id,
      deviceId: "device-e2e-1",
    }, authCfg);
    throw new Error("Second video download should have been blocked!");
  } catch (err) {
    if (err.response?.status === 403 && err.response?.data?.code === "QUOTA_EXCEEDED") {
      console.log("✓ Successfully BLOCKED second download by Free user with 403 QUOTA_EXCEEDED:", err.response.data.message);
    } else {
      throw err;
    }
  }

  // 8. Test Plan Upgrade to Bronze / Silver / Gold POST /download/plan/update
  console.log("\n[API Test 7] Upgrade Subscription to Bronze (5 downloads/day):");
  const upgradeRes = await axios.post(`${baseURL}/download/plan/update`, {
    userId: freeUser._id,
    plan: "Bronze",
  }, authCfg);
  console.log("Upgrade Response:", upgradeRes.data.message, "New limit:", upgradeRes.data.quota.dailyQuotaLimit, "Remaining:", upgradeRes.data.quota.remainingQuota);
  if (upgradeRes.data.quota.dailyQuotaLimit !== 5) {
    throw new Error("Bronze daily quota should be 5");
  }

  // Now the second video should be authorized!
  const authResBronze = await axios.post(`${baseURL}/download/authorize`, {
    videoId: secondVideo._id,
    userId: freeUser._id,
    deviceId: "device-e2e-1",
  }, authCfg);
  console.log("✓ Bronze user successfully authorized for second video:", authResBronze.data.message, `(Remaining: ${authResBronze.data.remainingQuota})`);
  if (!authResBronze.data.canDownload) {
    throw new Error("Bronze user should be authorized");
  }

  // 9. Test Subscription Expiry Restriction
  console.log("\n[API Test 8] Restricting Downloads After Subscription Expiry:");
  await axios.post(`${baseURL}/download/plan/update`, {
    userId: freeUser._id,
    plan: "Bronze",
    simulateExpired: true,
  }, authCfg);

  try {
    await new Promise((r) => setTimeout(r, 4100));
    await axios.post(`${baseURL}/download/authorize`, {
      videoId: secondVideo._id,
      userId: freeUser._id,
      deviceId: "device-e2e-1",
    }, authCfg);
    throw new Error("Expired subscription should have blocked the download!");
  } catch (err) {
    if (err.response?.status === 403 && err.response?.data?.code === "SUBSCRIPTION_EXPIRED") {
      console.log("✓ Successfully BLOCKED download after subscription expiry with 403 SUBSCRIPTION_EXPIRED:", err.response.data.message);
    } else {
      throw err;
    }
  }

  // 10. Test Audit History GET /download/history/:userId
  console.log("\n[API Test 9] Complete Download Records & Audit History GET /download/history/:userId:");
  const historyRes = await axios.get(`${baseURL}/download/history/${freeUser._id}`, authCfg);
  console.log("Total audit records found:", historyRes.data.count);
  const sample = historyRes.data.history[0];
  console.log("Sample Audit Record:", {
    userId: sample.userId,
    videoId: sample.videoId?._id || sample.videoId,
    videoTitle: sample.videoTitle,
    downloadTimestamp: sample.downloadTimestamp,
    ipAddress: sample.ipAddress,
    browser: sample.browser,
    deviceInfo: sample.deviceInfo,
    subscriptionPlan: sample.subscriptionPlan,
    downloadStatus: sample.downloadStatus,
    fileSizeFormatted: sample.fileSizeFormatted,
    remainingQuota: sample.remainingQuota,
  });
  if (
    !sample.userId ||
    !sample.videoId ||
    !sample.downloadTimestamp ||
    !sample.ipAddress ||
    !sample.deviceInfo ||
    !sample.browser ||
    !sample.subscriptionPlan
  ) {
    throw new Error("Audit record missing required audit fields");
  }
  console.log("✓ Complete download records verified in database with all auditing fields");

  // Clean up
  await users.deleteMany({ email: /e2e_download_.*@test\.com/ });
  await video.deleteOne({ _id: secondVideo._id });
  await Download.deleteMany({ userId: freeUser._id });

  console.log("\n==========================================");
  console.log("ALL END-TO-END HTTP TESTS PASSED 100%! ✓");
  console.log("==========================================");

  server.close();
  await mongoose.disconnect();
  process.exit(0);
}

runE2eTests().catch((err) => {
  console.error("E2E Test Failed:", err);
  if (server) server.close();
  process.exit(1);
});
