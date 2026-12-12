import express from "express";
import { requireAuth } from "../middleware/auth.js";
import {
  getUserQuotaStatus,
  authorizeDownload,
  streamDownloadFile,
  getUserDownloadHistory,
  deleteDownloadRecord,
  updateSubscriptionPlan,
  toggleDeviceRegistration,
  registerDownloadDevice,
  removeRegisteredDevice,
} from "../controllers/download.js";

const router = express.Router();

// Live Quota & Subscription Status
router.get("/quota/:userId", requireAuth, getUserQuotaStatus);

// Authorize download request & generate session token
router.post("/authorize", requireAuth, authorizeDownload);

// Stream video download with Range header support, signed download token validation & audit completion
router.get("/file/:downloadId", streamDownloadFile);

// User Download History & Audit Log
router.get("/history/:userId", requireAuth, getUserDownloadHistory);
router.delete("/history/:downloadId", requireAuth, deleteDownloadRecord);

// Subscription Plan Management (strictly authenticated)
router.post("/plan/update", requireAuth, updateSubscriptionPlan);

// Device Registration Controls
router.post("/device/toggle", requireAuth, toggleDeviceRegistration);
router.post("/device/register", requireAuth, registerDownloadDevice);
router.delete("/device/:userId/:deviceId", requireAuth, removeRegisteredDevice);

export default router;
