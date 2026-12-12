import mongoose from "mongoose";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import users from "../Modals/Auth.js";
import video from "../Modals/video.js";
import Download from "../Modals/Download.js";
import DownloadLock from "../Modals/DownloadLock.js";
import { getClientContext } from "./auth.js";

const resolveAssetPath = (rawPath) => {
  if (!rawPath) return "";
  const normalized = String(rawPath).replace(/\\/g, "/").replace(/^\/+/, "");
  const primary = path.resolve(process.cwd(), normalized);
  if (fs.existsSync(primary)) return primary;
  const tmpCandidate = path.resolve("/tmp", normalized);
  if (fs.existsSync(tmpCandidate)) return tmpCandidate;
  return primary;
};

// Subscription Plans and download limits
export const PLAN_LIMITS = {
  Free: {
    dailyLimit: 1,
    monthlyLimit: 10,
    maxConcurrent: 1,
    label: "Free",
    price: 0,
    features: ["1 video download per day", "10 video downloads per month", "1 simultaneous download", "Standard speed"],
  },
  Bronze: {
    dailyLimit: 5,
    monthlyLimit: 50,
    maxConcurrent: 2,
    label: "Bronze",
    price: 4.99,
    features: ["5 video downloads per day", "50 video downloads per month", "2 simultaneous downloads", "Fast download speed"],
  },
  Silver: {
    dailyLimit: 15,
    monthlyLimit: 150,
    maxConcurrent: 3,
    label: "Silver",
    price: 9.99,
    features: ["15 video downloads per day", "150 video downloads per month", "3 simultaneous downloads", "High priority bandwidth"],
  },
  Gold: {
    dailyLimit: 50,
    monthlyLimit: 500,
    maxConcurrent: 5,
    label: "Gold",
    price: 19.99,
    features: ["50 video downloads per day", "500 video downloads per month", "5 simultaneous downloads", "Max bandwidth + Offline Vault"],
  },
};

const DEVICE_TOKEN_SECRET = process.env.JWT_SECRET || "yourtube_secret_jwt_key_2026";

export const signDeviceToken = (userId, deviceId, serverDeviceHash) => {
  return crypto
    .createHmac("sha256", DEVICE_TOKEN_SECRET)
    .update(`${String(userId)}::${String(deviceId)}::${String(serverDeviceHash)}`)
    .digest("hex");
};

const buildServerDeviceHash = (userId, req) => {
  const userAgent = req.headers["user-agent"] || "Standard-Client";
  const clientIp = (
    req.headers["x-forwarded-for"] ||
    req.socket?.remoteAddress ||
    req.ip ||
    "127.0.0.1"
  ).toString();
  return crypto
    .createHash("sha256")
    .update(`${String(userId)}::${userAgent}::${clientIp}`)
    .digest("hex")
    .slice(0, 16);
};

// Multi-instance distributed download lock (MongoDB TTL + in-memory process fallback)
const userDownloadLocks = new Map();
export const acquireUserLock = async (userId) => {
  const key = String(userId);
  while (userDownloadLocks.has(key)) {
    await userDownloadLocks.get(key);
  }
  let releaseLocal;
  const p = new Promise((resolve) => {
    releaseLocal = resolve;
  });
  userDownloadLocks.set(key, p);

  const lockId = crypto.randomBytes(8).toString("hex");
  let dbLockAcquired = false;

  // Coordinate across serverless instances using MongoDB unique lock document
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      await DownloadLock.create({
        userId: key,
        lockId,
        expiresAt: new Date(Date.now() + 25000),
      });
      dbLockAcquired = true;
      break;
    } catch (err) {
      if (err?.code === 11000) {
        // Reclaim stale lock if expired before TTL sweep runs
        await DownloadLock.deleteOne({
          userId: key,
          expiresAt: { $lt: new Date() },
        }).catch(() => {});
        await new Promise((r) => setTimeout(r, 80));
        continue;
      }
      // DB error -> proceed with local lock only
      break;
    }
  }

  return async () => {
    if (dbLockAcquired) {
      await DownloadLock.deleteOne({ userId: key, lockId }).catch(() => {});
    }
    userDownloadLocks.delete(key);
    releaseLocal();
  };
};

// In-memory debounce cache to prevent repeated rapid clicks/refresh requests
const requestDebounceCache = new Map();
const DEBOUNCE_WINDOW_MS = 4000; // 4 seconds

// Helper: Format bytes to human readable string
export const formatBytes = (bytes, decimals = 1) => {
  if (!bytes || bytes === 0) return "0 B";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + " " + sizes[i];
};

// Helper: Calculate UTC start of day (00:00:00.000 UTC)
export const getUtcStartOfDay = (date = new Date()) => {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

// Helper: Calculate UTC start of month (1st of month 00:00:00.000 UTC)
export const getUtcStartOfMonth = (date = new Date()) => {
  const d = new Date(date);
  d.setUTCDate(1);
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

// Helper: Calculate UTC end of day (23:59:59.999 UTC)
export const getUtcEndOfDay = (date = new Date()) => {
  const d = new Date(date);
  d.setUTCHours(23, 59, 59, 999);
  return d;
};

// Helper: Calculate next reset time and remaining seconds (supporting both UTC and IST)
export const getQuotaResetInfo = () => {
  const now = new Date();
  const tomorrowMidnight = new Date(now);
  tomorrowMidnight.setUTCDate(tomorrowMidnight.getUTCDate() + 1);
  tomorrowMidnight.setUTCHours(0, 0, 0, 0);

  // IST Midnight (UTC + 5:30)
  const istOffset = 5.5 * 60 * 60 * 1000;
  const nowIst = new Date(now.getTime() + istOffset);
  const tomorrowIst = new Date(nowIst);
  tomorrowIst.setUTCDate(tomorrowIst.getUTCDate() + 1);
  tomorrowIst.setUTCHours(0, 0, 0, 0);
  const nextIstReset = new Date(tomorrowIst.getTime() - istOffset);

  const secondsUntilReset = Math.max(0, Math.floor((tomorrowMidnight.getTime() - now.getTime()) / 1000));
  return {
    nextResetAt: tomorrowMidnight,
    nextResetAtUtc: tomorrowMidnight,
    nextResetAtIst: nextIstReset,
    secondsUntilReset,
  };
};

/**
 * Calculate user's active subscription and remaining quota for today and this month
 */
export const calculateUserQuota = async (userDoc) => {
  if (!userDoc) {
    return {
      plan: "Free",
      isExpired: false,
      dailyQuotaLimit: 1,
      usedToday: 0,
      remainingDailyQuota: 1,
      monthlyQuotaLimit: 10,
      usedThisMonth: 0,
      remainingMonthlyQuota: 10,
      remainingQuota: 1,
      maxConcurrent: 1,
      status: "active",
      ...getQuotaResetInfo(),
    };
  }

  const rawPlan = userDoc.subscription?.plan || "Free";
  const subStatus = userDoc.subscription?.status || "active";
  const expiresAt = userDoc.subscription?.expiresAt;

  // Check subscription expiry
  let isExpired = false;
  if (expiresAt && new Date(expiresAt).getTime() < Date.now()) {
    isExpired = true;
  }
  if (subStatus === "expired") {
    isExpired = true;
  }

  const effectivePlan = rawPlan in PLAN_LIMITS ? rawPlan : "Free";
  const planConfig = PLAN_LIMITS[effectivePlan] || PLAN_LIMITS.Free;
  const dailyLimit = planConfig.dailyLimit;
  const monthlyLimit = planConfig.monthlyLimit || (dailyLimit * 10);

  // Start of today (00:00:00 UTC) and start of month
  const startOfDay = getUtcStartOfDay();
  const startOfMonth = getUtcStartOfMonth();

  // Reconcile expired un-started authorizations so stale "in-progress" rows never linger
  await Download.updateMany(
    {
      userId: userDoc._id,
      downloadStatus: "in-progress",
      bytesTransferred: 0,
      tokenExpiresAt: { $lt: new Date() },
    },
    {
      $set: {
        downloadStatus: "failed",
        errorMessage: "Download authorization expired before file transfer began.",
      },
    }
  );

  // Count distinct unique videos downloaded today universally across all platform videos
  const uniqueVideoIdsToday = await Download.distinct("videoId", {
    userId: userDoc._id,
    downloadTimestamp: { $gte: startOfDay },
    downloadStatus: { $in: ["completed", "in-progress", "interrupted"] },
    isDuplicate: { $ne: true },
  });
  const usedToday = uniqueVideoIdsToday.length;

  // Count distinct unique videos downloaded this month
  const uniqueVideoIdsThisMonth = await Download.distinct("videoId", {
    userId: userDoc._id,
    downloadTimestamp: { $gte: startOfMonth },
    downloadStatus: { $in: ["completed", "in-progress", "interrupted"] },
    isDuplicate: { $ne: true },
  });
  const usedThisMonth = uniqueVideoIdsThisMonth.length;

  const remainingDailyQuota = isExpired ? 0 : Math.max(0, dailyLimit - usedToday);
  const remainingMonthlyQuota = isExpired ? 0 : Math.max(0, monthlyLimit - usedThisMonth);
  const remainingQuota = isExpired ? 0 : Math.min(remainingDailyQuota, remainingMonthlyQuota);

  return {
    plan: effectivePlan,
    rawPlan,
    subStatus,
    expiresAt,
    isExpired,
    dailyQuotaLimit: dailyLimit,
    usedToday,
    remainingDailyQuota,
    monthlyQuotaLimit: monthlyLimit,
    usedThisMonth,
    remainingMonthlyQuota,
    remainingQuota,
    maxConcurrent: planConfig.maxConcurrent,
    planDetails: planConfig,
    ...getQuotaResetInfo(),
  };
};

/**
 * 1. GET /download/quota/:userId
 * Fetch live quota and subscription status for a user
 */
export const getUserQuotaStatus = async (req, res) => {
  try {
    const { userId } = req.params;
    const callerId = req.userId ? String(req.userId) : "";
    if (!callerId || (String(userId) !== callerId && callerId !== "admin")) {
      return res.status(403).json({ message: "Forbidden: Cannot inspect another user's quota." });
    }

    if (!userId || userId === "guest") {
      return res.status(200).json({
        plan: "Free",
        isExpired: false,
        dailyQuotaLimit: 1,
        usedToday: 0,
        remainingQuota: 1,
        maxConcurrent: 1,
        enforceDeviceRegistration: false,
        registeredDevices: [],
        ...getQuotaResetInfo(),
      });
    }

    const user = await users.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const quotaInfo = await calculateUserQuota(user);

    return res.status(200).json({
      userId: user._id,
      name: user.name,
      email: user.email,
      enforceDeviceRegistration: user.enforceDeviceRegistration || false,
      registeredDevices: user.registeredDevices || [],
      ...quotaInfo,
    });
  } catch (error) {
    console.error("Error fetching user quota:", error);
    return res.status(500).json({ message: "Failed to fetch quota", error: error.message });
  }
};

/**
 * 2. POST /download/authorize
 * Verify active subscription, daily quota, video accessibility, device, duplicate status
 * and issue a download session + token
 */
export const authorizeDownload = async (req, res) => {
  let releaseLock = null;
  try {
    const { videoId, userId, deviceId, deviceToken } = req.body;
    const effectiveUserId = req.userId ? String(req.userId) : "";

    if (!effectiveUserId || effectiveUserId === "guest") {
      return res.status(401).json({
        canDownload: false,
        code: "AUTH_REQUIRED",
        message: "You must be signed in to download videos.",
      });
    }

    if (userId && String(userId) !== effectiveUserId && effectiveUserId !== "admin") {
      return res.status(403).json({
        canDownload: false,
        code: "IDENTITY_MISMATCH",
        message: "Forbidden: Cannot download videos on behalf of another user account.",
      });
    }

    if (!videoId) {
      return res.status(400).json({ message: "Video ID is required" });
    }

    releaseLock = await acquireUserLock(effectiveUserId);

    // Cryptographic server-bound device fingerprint binding
    const serverDeviceHash = buildServerDeviceHash(effectiveUserId, req);
    const effectiveDeviceId = deviceId || `dev_${serverDeviceHash}`;

    // 1. Verify Video Accessibility
    const videoDoc = await video.findById(videoId);
    if (!videoDoc) {
      return res.status(404).json({
        canDownload: false,
        code: "VIDEO_NOT_FOUND",
        message: "Video record not found.",
      });
    }

    const rawFilePath = String(videoDoc.filepath || "");
    const remoteBlobUrl =
      videoDoc.blobUrl ||
      (rawFilePath.startsWith("http://") || rawFilePath.startsWith("https://") ? rawFilePath : "");
    const videoPath = rawFilePath.startsWith("http") ? "" : resolveAssetPath(rawFilePath);
    const hasLocalFile = Boolean(videoPath && fs.existsSync(videoPath));

    if (!hasLocalFile && !remoteBlobUrl) {
      return res.status(404).json({
        canDownload: false,
        code: "VIDEO_FILE_MISSING",
        message: "Video file is inaccessible on server storage.",
      });
    }

    const fileSize = hasLocalFile
      ? fs.statSync(videoPath).size || videoDoc.filesize || 0
      : videoDoc.filesize || 0;
    const fileSizeFormatted = formatBytes(fileSize);

    // 2. Fetch User & Verify Subscription
    const user = await users.findById(effectiveUserId);
    if (!user) {
      return res.status(404).json({
        canDownload: false,
        code: "USER_NOT_FOUND",
        message: "User profile not found.",
      });
    }

    // 3. Repeated Refresh / Debounce Guard (checks both process cache and shared MongoDB window)
    const debounceKey = `${effectiveUserId}:${videoId}`;
    const lastRequestTime = requestDebounceCache.get(debounceKey);
    const nowMs = Date.now();
    const recentDbDownload = await Download.findOne({
      userId: effectiveUserId,
      videoId,
      downloadTimestamp: { $gte: new Date(nowMs - DEBOUNCE_WINDOW_MS) },
    }).sort({ downloadTimestamp: -1 });

    if ((lastRequestTime && nowMs - lastRequestTime < DEBOUNCE_WINDOW_MS) || recentDbDownload) {
      const recentDownload =
        recentDbDownload ||
        (await Download.findOne({
          userId: effectiveUserId,
          videoId,
          downloadTimestamp: { $gte: new Date(nowMs - 60000) },
        }).sort({ downloadTimestamp: -1 }));

      if (recentDownload && recentDownload.downloadToken) {
        const currentQuota = await calculateUserQuota(user);
        return res.status(200).json({
          canDownload: true,
          isDebounced: true,
          isDuplicate: true,
          downloadId: recentDownload._id,
          downloadToken: recentDownload.downloadToken,
          videoTitle: videoDoc.videotitle,
          fileSize,
          fileSizeFormatted,
          remainingQuota: currentQuota.remainingQuota,
          dailyQuotaLimit: currentQuota.dailyQuotaLimit,
          plan: currentQuota.plan,
          downloadUrl: `/download/file/${recentDownload._id}?token=${recentDownload.downloadToken}`,
          message: "Active download session reused (0 quota consumed).",
        });
      }
    }
    requestDebounceCache.set(debounceKey, nowMs);

    // 4. Verify Subscription Expiry
    const quotaInfo = await calculateUserQuota(user);
    if (quotaInfo.isExpired) {
      return res.status(403).json({
        canDownload: false,
        code: "SUBSCRIPTION_EXPIRED",
        plan: quotaInfo.plan,
        message: `Your ${quotaInfo.plan} subscription has expired on ${new Date(
          quotaInfo.expiresAt
        ).toLocaleDateString()}. Please renew your subscription to resume downloads.`,
      });
    }

    // 5. Device Registration Restriction (Signed Device Token + Hardware/Browser Binding)
    if (user.enforceDeviceRegistration) {
      const isRegistered =
        (user.registeredDevices &&
          user.registeredDevices.some((d) => {
            if (deviceToken && d.deviceToken) {
              return d.deviceToken === deviceToken;
            }
            if (d.serverDeviceHash && d.serverDeviceHash === serverDeviceHash) {
              return true;
            }
            return d.deviceId === effectiveDeviceId;
          })) ||
        (user.trustedDevices &&
          user.trustedDevices.some((d) => d.deviceId === effectiveDeviceId));

      if (!isRegistered) {
        return res.status(403).json({
          canDownload: false,
          code: "DEVICE_NOT_REGISTERED",
          message:
            "Download is restricted to registered devices only. Please register this device in your profile.",
          currentDeviceId: effectiveDeviceId,
        });
      }
    }

    // 6. Check Duplicate Download within 24 Hours
    // (Prevent duplicate downloads from counting multiple times within 24h)
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const previousDownload = await Download.findOne({
      userId: user._id,
      videoId: videoDoc._id,
      downloadTimestamp: { $gte: twentyFourHoursAgo },
      downloadStatus: { $in: ["completed", "in-progress", "interrupted"] },
    }).sort({ downloadTimestamp: -1 });

    const isDuplicate = !!previousDownload;

    // 7. Verify Remaining Quota (if not a duplicate)
    if (!isDuplicate && quotaInfo.remainingQuota <= 0) {
      const isFree = quotaInfo.plan === "Free";
      return res.status(403).json({
        canDownload: false,
        code: "QUOTA_EXCEEDED",
        plan: quotaInfo.plan,
        dailyQuotaLimit: quotaInfo.dailyQuotaLimit,
        usedToday: quotaInfo.usedToday,
        remainingQuota: 0,
        message: isFree
          ? "Daily download limit reached for Free plan (1 video/day). Upgrade to Bronze, Silver, or Gold for higher limits!"
          : `Daily download limit of ${quotaInfo.dailyQuotaLimit} videos reached for your ${quotaInfo.plan} plan. Your quota will reset at midnight UTC.`,
        resetInfo: getQuotaResetInfo(),
      });
    }

    // 8. Simultaneous Downloads Check Across Multiple Devices
    const activeThreshold = new Date(Date.now() - 3 * 60 * 1000); // within last 3 mins
    const activeDownloads = await Download.countDocuments({
      userId: user._id,
      downloadStatus: "in-progress",
      updatedAt: { $gte: activeThreshold },
    });

    if (activeDownloads >= quotaInfo.maxConcurrent) {
      return res.status(429).json({
        canDownload: false,
        code: "SIMULTANEOUS_LIMIT_EXCEEDED",
        maxConcurrent: quotaInfo.maxConcurrent,
        activeCount: activeDownloads,
        message: `You currently have ${activeDownloads} download(s) in progress. Your ${quotaInfo.plan} plan allows up to ${quotaInfo.maxConcurrent} simultaneous download(s). Please wait for active downloads to finish.`,
      });
    }

    // 9. Extract Client Context for Auditing
    const ctx = await getClientContext(req);
    const downloadToken = crypto.randomBytes(24).toString("hex");
    const tokenExpiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 min token

    // Projected remaining quota after this download
    const projectedRemaining = isDuplicate
      ? quotaInfo.remainingQuota
      : Math.max(0, quotaInfo.remainingQuota - 1);

    // 10. Create Download Record
    const newDownload = new Download({
      userId: user._id,
      videoId: videoDoc._id,
      videoTitle: videoDoc.videotitle,
      videoThumbnail: videoDoc.filename || "",
      fileSize,
      fileSizeFormatted,
      downloadTimestamp: new Date(),
      downloadStatus: "in-progress",
      subscriptionPlan: quotaInfo.plan,
      remainingQuota: projectedRemaining,
      dailyQuotaLimit: quotaInfo.dailyQuotaLimit,
      ipAddress: ctx.clientIp,
      deviceInfo: {
        deviceId: deviceId || "",
        deviceType: ctx.deviceType,
        deviceModel: ctx.deviceModel,
        os: ctx.os,
      },
      browser: ctx.browser,
      isDuplicate,
      duplicateOfDownloadId: isDuplicate ? previousDownload._id : null,
      downloadToken,
      tokenExpiresAt,
    });

    await newDownload.save();

    return res.status(200).json({
      canDownload: true,
      downloadId: newDownload._id,
      downloadToken,
      videoTitle: videoDoc.videotitle,
      fileSize,
      fileSizeFormatted,
      isDuplicate,
      remainingQuota: projectedRemaining,
      dailyQuotaLimit: quotaInfo.dailyQuotaLimit,
      plan: quotaInfo.plan,
      message: isDuplicate
        ? "Video previously downloaded within 24h. Re-downloading without consuming quota!"
        : "Download authorized successfully.",
      downloadUrl: `/download/file/${newDownload._id}?token=${downloadToken}`,
    });
  } catch (error) {
    console.error("Authorize download error:", error);
    return res.status(500).json({
      canDownload: false,
      message: "Server error authorizing download",
      error: error.message,
    });
  } finally {
    if (releaseLock) releaseLock();
  }
};

/**
 * 3. GET /download/file/:downloadId
 * Stream the video file with full HTTP Range request support,
 * tracking bytes transferred, interrupted states, and completion status.
 */
export const streamDownloadFile = async (req, res) => {
  const { downloadId } = req.params;
  const { token } = req.query;

  try {
    if (!downloadId || !mongoose.isValidObjectId(downloadId)) {
      return res.status(400).send("Invalid download ID");
    }

    const downloadRecord = await Download.findById(downloadId);
    if (!downloadRecord) {
      return res.status(404).send("Download session not found");
    }

    // Strict Token & Expiry validation
    if (
      !token ||
      !downloadRecord.downloadToken ||
      downloadRecord.downloadToken !== token
    ) {
      return res.status(403).send("Invalid or missing download authorization token");
    }
    if (
      downloadRecord.tokenExpiresAt &&
      new Date(downloadRecord.tokenExpiresAt).getTime() < Date.now()
    ) {
      return res.status(403).send("Download authorization token has expired");
    }

    const videoDoc = await video.findById(downloadRecord.videoId);
    if (!videoDoc) {
      downloadRecord.downloadStatus = "failed";
      downloadRecord.errorMessage = "Video file not found in database";
      await downloadRecord.save();
      return res.status(404).send("Video not found");
    }

    const rawFilePath = String(videoDoc.filepath || "");
    const remoteBlobUrl =
      videoDoc.blobUrl ||
      (rawFilePath.startsWith("http://") || rawFilePath.startsWith("https://") ? rawFilePath : "");

    let videoPath = rawFilePath.startsWith("http") ? "" : resolveAssetPath(rawFilePath);
    const hasLocalFile = Boolean(videoPath && fs.existsSync(videoPath));

    if (!hasLocalFile && !remoteBlobUrl) {
      downloadRecord.downloadStatus = "failed";
      downloadRecord.errorMessage = "Video file not found on disk";
      await downloadRecord.save();
      return res.status(404).send("Video file missing on server");
    }

    let fileSize = hasLocalFile ? fs.statSync(videoPath).size : videoDoc.filesize || 0;
    const range = req.headers.range;
    const startTime = Date.now();

    // Serve full >4.2 MB files or remote Blob videos directly via Vercel Blob CDN (bypasses Serverless 4.5 MB limit cleanly)
    if (remoteBlobUrl && (!hasLocalFile || (process.env.VERCEL && !range && fileSize > 4.2 * 1024 * 1024))) {
      downloadRecord.downloadStatus = "completed";
      downloadRecord.bytesTransferred = fileSize || videoDoc.filesize || 0;
      downloadRecord.durationMs = Date.now() - startTime;
      await downloadRecord.save();
      const downloadHref = remoteBlobUrl.includes("?")
        ? `${remoteBlobUrl}&download=1`
        : `${remoteBlobUrl}?download=1`;
      return res.redirect(302, downloadHref);
    }

    if (process.env.VERCEL && !range && fileSize > 4.2 * 1024 * 1024) {
      const ext = path.extname(videoPath);
      const dir = path.dirname(videoPath);
      const base = path.basename(videoPath, ext);
      for (const q of ["720p", "480p", "360p"]) {
        const candidate = path.join(dir, `${base}-${q}${ext}`);
        if (fs.existsSync(candidate) && fs.statSync(candidate).size <= 4.2 * 1024 * 1024) {
          videoPath = candidate;
          fileSize = fs.statSync(videoPath).size;
          break;
        }
      }
    }

    // Sanitize filename for Content-Disposition header
    const safeTitle = (videoDoc.videotitle || "video")
      .replace(/[^a-zA-Z0-9_\-\. ]/g, "")
      .trim();
    const filename = `${safeTitle}.mp4`;

    let bytesTransferred = 0;

    if (range) {
      // HTTP 206 Partial Content for range requests (supports pause & resume)
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

      if (start >= fileSize) {
        res.status(416).send(`Requested range not satisfiable: ${start} >= ${fileSize}`);
        return;
      }

      const chunkSize = end - start + 1;
      const fileStream = fs.createReadStream(videoPath, { start, end });

      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        "Accept-Ranges": "bytes",
        "Content-Length": chunkSize,
        "Content-Type": videoDoc.filetype || "video/mp4",
        "Content-Disposition": `attachment; filename="${filename}"`,
      });

      fileStream.on("data", (chunk) => {
        bytesTransferred += chunk.length;
      });

      fileStream.on("error", async (err) => {
        console.error("Stream read error:", err);
        downloadRecord.downloadStatus = "failed";
        downloadRecord.errorMessage = err.message;
        downloadRecord.bytesTransferred = bytesTransferred;
        await downloadRecord.save();
      });

      res.on("finish", async () => {
        const duration = Date.now() - startTime;
        downloadRecord.bytesTransferred = (downloadRecord.bytesTransferred || 0) + bytesTransferred;
        downloadRecord.durationMs = duration;
        // Mark completed if end of file reached
        if (end >= fileSize - 1) {
          downloadRecord.downloadStatus = "completed";
        }
        await downloadRecord.save();
      });

      res.on("close", async () => {
        if (!res.writableFinished && bytesTransferred < chunkSize) {
          // Client closed stream prematurely -> mark interrupted
          downloadRecord.downloadStatus = "interrupted";
          downloadRecord.clientAborted = true;
          downloadRecord.bytesTransferred = (downloadRecord.bytesTransferred || 0) + bytesTransferred;
          await downloadRecord.save();
        }
      });

      fileStream.pipe(res);
    } else {
      // Standard full file download (HTTP 200)
      res.writeHead(200, {
        "Content-Length": fileSize,
        "Content-Type": videoDoc.filetype || "video/mp4",
        "Accept-Ranges": "bytes",
        "Content-Disposition": `attachment; filename="${filename}"`,
      });

      const fileStream = fs.createReadStream(videoPath);

      fileStream.on("data", (chunk) => {
        bytesTransferred += chunk.length;
      });

      fileStream.on("error", async (err) => {
        console.error("Stream read error:", err);
        downloadRecord.downloadStatus = "failed";
        downloadRecord.errorMessage = err.message;
        downloadRecord.bytesTransferred = bytesTransferred;
        await downloadRecord.save();
      });

      res.on("finish", async () => {
        const duration = Date.now() - startTime;
        downloadRecord.bytesTransferred = bytesTransferred;
        downloadRecord.durationMs = duration;
        downloadRecord.downloadStatus = "completed";
        await downloadRecord.save();
      });

      res.on("close", async () => {
        if (!res.writableFinished && bytesTransferred < fileSize) {
          // Interrupted download
          downloadRecord.downloadStatus = "interrupted";
          downloadRecord.clientAborted = true;
          downloadRecord.bytesTransferred = bytesTransferred;
          await downloadRecord.save();
        }
      });

      fileStream.pipe(res);
    }
  } catch (error) {
    console.error("Stream download error:", error);
    try {
      await Download.findByIdAndUpdate(downloadId, {
        downloadStatus: "failed",
        errorMessage: error.message,
      });
    } catch (e) { }
    if (!res.headersSent) {
      res.status(500).send("Error streaming video download");
    }
  }
};

/**
 * 4. GET /download/history/:userId
 * Fetch complete download records for a user with auditing details,
 * support status filtering, plan filtering, and search.
 */
export const getUserDownloadHistory = async (req, res) => {
  try {
    const { userId } = req.params;
    const { status, plan, search } = req.query;
    const callerId = req.userId ? String(req.userId) : "";

    if (!callerId || (String(userId) !== callerId && callerId !== "admin")) {
      return res.status(403).json({ message: "Forbidden: Cannot view another user's download history." });
    }

    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const filter = { userId };

    if (status && status !== "all") {
      filter.downloadStatus = status;
    }

    if (plan && plan !== "all") {
      filter.subscriptionPlan = plan;
    }

    if (search && search.trim()) {
      filter.videoTitle = { $regex: search.trim(), $options: "i" };
    }

    // Fetch user quota & reconcile any stale authorizations before querying history
    const userDoc = await users.findById(userId);
    const quotaInfo = await calculateUserQuota(userDoc);

    const rawHistory = await Download.find(filter)
      .populate("videoId", "videotitle filepath filesize views videochanel createdAt")
      .sort({ downloadTimestamp: -1 });

    // Exclude orphaned records if video was removed from platform
    const history = rawHistory.filter((item) => item.videoId !== null);

    return res.status(200).json({
      history,
      count: history.length,
      quotaInfo,
    });
  } catch (error) {
    console.error("Fetch download history error:", error);
    return res.status(500).json({ message: "Failed to fetch download history", error: error.message });
  }
};

/**
 * 5. DELETE /download/history/:downloadId
 * Remove a specific record from the download history
 */
export const deleteDownloadRecord = async (req, res) => {
  try {
    const { downloadId } = req.params;
    const callerId = req.userId ? String(req.userId) : "";
    const userId = callerId === "admin" ? (req.body?.userId || callerId) : callerId;

    if (!userId) {
      return res.status(401).json({ message: "Authentication required" });
    }

    if (!downloadId || !mongoose.isValidObjectId(downloadId)) {
      return res.status(400).json({ message: "Invalid download record ID" });
    }

    const record = await Download.findOneAndDelete({ _id: downloadId, userId });
    if (!record) {
      return res.status(404).json({ message: "Record not found or unauthorized" });
    }

    return res.status(200).json({ message: "Download record removed from history", downloadId });
  } catch (error) {
    console.error("Delete download record error:", error);
    return res.status(500).json({ message: "Failed to delete record", error: error.message });
  }
};

/**
 * 6. POST /download/plan/update
 * Upgrade, downgrade, or switch subscription plan.
 * Also allows simulating expired subscription or resetting plan.
 */
export const updateSubscriptionPlan = async (req, res) => {
  try {
    const { userId: bodyUserId, plan, simulateExpired, durationDays = 30 } = req.body;
    const callerId = req.userId ? String(req.userId) : "";
    const userId = bodyUserId || callerId;

    if (!callerId || (String(userId) !== callerId && callerId !== "admin")) {
      return res.status(403).json({ message: "Forbidden: Cannot modify another user's subscription." });
    }

    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(400).json({ message: "Valid User ID is required" });
    }

    if (!["Free", "Bronze", "Silver", "Gold"].includes(plan)) {
      return res.status(400).json({ message: "Invalid plan name" });
    }

    const user = await users.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    let expiresAt = null;
    let status = "active";

    if (plan !== "Free") {
      if (simulateExpired) {
        // Expired 1 hour ago
        expiresAt = new Date(Date.now() - 3600 * 1000);
        status = "expired";
      } else {
        expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000);
        status = "active";
      }
    }

    user.subscription = {
      plan,
      status,
      startDate: new Date(),
      expiresAt,
      billingCycle: "monthly",
      autoRenew: !simulateExpired,
    };

    await user.save();

    const updatedQuota = await calculateUserQuota(user);

    return res.status(200).json({
      message: `Subscription successfully updated to ${plan}`,
      user: {
        _id: user._id,
        email: user.email,
        subscription: user.subscription,
      },
      quota: updatedQuota,
    });
  } catch (error) {
    console.error("Update plan error:", error);
    return res.status(500).json({ message: "Failed to update plan", error: error.message });
  }
};

/**
 * 7. POST /download/device/toggle
 * Toggle device registration requirement
 */
export const toggleDeviceRegistration = async (req, res) => {
  try {
    const { userId: bodyUserId, enforce } = req.body;
    const callerId = req.userId ? String(req.userId) : "";
    const userId = bodyUserId || callerId;

    if (!callerId || (String(userId) !== callerId && callerId !== "admin")) {
      return res.status(403).json({ message: "Forbidden: Cannot modify another user's device policy." });
    }

    const user = await users.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    user.enforceDeviceRegistration = typeof enforce === "boolean" ? enforce : !user.enforceDeviceRegistration;
    await user.save();

    return res.status(200).json({
      enforceDeviceRegistration: user.enforceDeviceRegistration,
      message: user.enforceDeviceRegistration
        ? "Device registration restriction is now ACTIVE for downloads."
        : "Device registration restriction is now DISABLED.",
    });
  } catch (error) {
    return res.status(500).json({ message: "Error toggling device setting", error: error.message });
  }
};

/**
 * 8. POST /download/device/register
 * Register the current client device for video downloads
 */
export const registerDownloadDevice = async (req, res) => {
  try {
    const { userId: bodyUserId, deviceId, deviceName } = req.body;
    const callerId = req.userId ? String(req.userId) : "";
    const userId = bodyUserId || callerId;

    if (!callerId || (String(userId) !== callerId && callerId !== "admin")) {
      return res.status(403).json({ message: "Forbidden: Cannot register devices for another account." });
    }

    if (!userId || !deviceId) {
      return res.status(400).json({ message: "User ID and Device ID are required" });
    }

    const user = await users.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    const ctx = await getClientContext(req);
    const serverDeviceHash = buildServerDeviceHash(userId, req);
    const signedDeviceToken = signDeviceToken(userId, deviceId, serverDeviceHash);

    user.registeredDevices = user.registeredDevices || [];
    const existing = user.registeredDevices.find((d) => d.deviceId === deviceId);

    if (existing) {
      existing.deviceToken = existing.deviceToken || signedDeviceToken;
      existing.serverDeviceHash = serverDeviceHash;
      await user.save();
      return res.status(200).json({
        message: "Device already registered",
        deviceToken: existing.deviceToken,
        registeredDevices: user.registeredDevices,
      });
    }

    user.registeredDevices.push({
      deviceId,
      deviceToken: signedDeviceToken,
      serverDeviceHash,
      deviceName: deviceName || `${ctx.os} (${ctx.browser})`,
      browser: ctx.browser,
      os: ctx.os,
      deviceType: ctx.deviceType,
      registeredAt: new Date(),
    });

    await user.save();

    return res.status(200).json({
      message: "Device registered successfully for downloads",
      deviceToken: signedDeviceToken,
      registeredDevices: user.registeredDevices,
    });
  } catch (error) {
    return res.status(500).json({ message: "Error registering device", error: error.message });
  }
};

/**
 * 9. DELETE /download/device/:userId/:deviceId
 * Remove a registered device
 */
export const removeRegisteredDevice = async (req, res) => {
  try {
    const { userId, deviceId } = req.params;
    const callerId = req.userId ? String(req.userId) : "";
    if (!callerId || (String(userId) !== callerId && callerId !== "admin")) {
      return res.status(403).json({ message: "Forbidden: Cannot remove another user's registered devices." });
    }

    const user = await users.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    user.registeredDevices = (user.registeredDevices || []).filter(
      (d) => d.deviceId !== deviceId
    );
    await user.save();

    return res.status(200).json({
      message: "Device unregistered successfully",
      registeredDevices: user.registeredDevices,
    });
  } catch (error) {
    return res.status(500).json({ message: "Error removing device", error: error.message });
  }
};
