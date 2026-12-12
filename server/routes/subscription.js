import express from "express";
import { requireAuth } from "../middleware/auth.js";
import {
  createOrder,
  generateTestSimulatorSignature,
  verifyPayment,
  getBillingHistory,
  cancelSubscription,
  getSubscriptionStatus,
  getInvoice,
  recordPaymentFailure,
  downgradeSubscription,
  toggleAutoRenew,
  cronExpireSubscriptions,
} from "../controllers/subscription.js";

const router = express.Router();

router.get("/cron-expire", cronExpireSubscriptions);
router.post("/cron-expire", cronExpireSubscriptions);

router.post("/create-order", requireAuth, createOrder);
router.post("/test-sign", requireAuth, generateTestSimulatorSignature);
router.post("/verify-payment", requireAuth, verifyPayment);
router.post("/record-failure", requireAuth, recordPaymentFailure);
router.post("/downgrade", requireAuth, downgradeSubscription);
router.post("/renew-toggle", requireAuth, toggleAutoRenew);
router.get("/billing-history/:userId", requireAuth, getBillingHistory);
router.post("/cancel", requireAuth, cancelSubscription);
router.get("/status/:userId", requireAuth, getSubscriptionStatus);
router.get("/invoice/:paymentId", requireAuth, getInvoice);

export default router;

