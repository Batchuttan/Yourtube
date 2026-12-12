import crypto from "crypto";
import mongoose from "mongoose";
import nodemailer from "nodemailer";
import Razorpay from "razorpay";
import users from "../Modals/Auth.js";
import SubscriptionPayment from "../Modals/SubscriptionPayment.js";

let razorpayClient = null;
try {
  if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
    razorpayClient = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
  }
} catch (e) {
  console.warn("Razorpay initialization:", e.message);
}

// Comprehensive Plan Configuration Matrix
export const PLAN_PRICING = {
  Bronze: {
    monthly: 199,
    quarterly: 499,
    yearly: 1499,
    dailyDownloads: 5,
    maxQuality: "720p",
  },
  Silver: {
    monthly: 399,
    quarterly: 999,
    yearly: 2999,
    dailyDownloads: 15,
    maxQuality: "1080p",
  },
  Gold: {
    monthly: 799,
    quarterly: 1999,
    yearly: 5999,
    dailyDownloads: 50,
    maxQuality: "1080p",
  },
};

// Helper: Calculate validity expiry date
const calculateExpiryDate = (startDate, billingCycle) => {
  const expiry = new Date(startDate);
  if (billingCycle === "yearly") {
    expiry.setFullYear(expiry.getFullYear() + 1);
  } else if (billingCycle === "quarterly") {
    expiry.setDate(expiry.getDate() + 90);
  } else {
    // monthly default
    expiry.setDate(expiry.getDate() + 30);
  }
  return expiry;
};

// Helper: Automated Confirmation Email (skip non-routable synthetic test emails)
const sendSubscriptionEmail = async (email, invoiceDetails) => {
  const lower = String(email || "").trim().toLowerCase();
  if (
    !lower ||
    lower.endsWith(".invalid") ||
    lower.endsWith("@example.com") ||
    lower.endsWith("@test.local") ||
    lower.startsWith("e2e-") ||
    lower.startsWith("test_")
  ) {
    console.log(`[Test Email Skipped] Invoice ${invoiceDetails.invoiceNumber} for ${email}`);
    return;
  }

  console.log("\n=== SENDING SUBSCRIPTION CONFIRMATION EMAIL TO " + email + " ===");
  console.log("Invoice No:", invoiceDetails.invoiceNumber);
  console.log("Plan:", invoiceDetails.plan, `(${invoiceDetails.billingCycle})`);
  console.log("Amount:", "INR " + invoiceDetails.amount);
  console.log("Validity:", invoiceDetails.startDate.toLocaleDateString(), "to", invoiceDetails.expiresAt.toLocaleDateString());
  console.log("Support:", "support@yourtube.com\n");

  try {
    if (
      !process.env.EMAIL_USER ||
      process.env.EMAIL_USER === "your_email@gmail.com" ||
      !process.env.EMAIL_PASS ||
      process.env.EMAIL_PASS === "your_app_password"
    ) {
      console.warn("Using placeholder email credentials. Receipt printed above.");
      return;
    }

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });

    const mailOptions = {
      from: `"YourTube Subscriptions" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: `Subscription Confirmation & Invoice - ${invoiceDetails.invoiceNumber}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e5e7eb; rounded: 10px;">
          <h2 style="color: #dc2626; margin-bottom: 5px;">YourTube Premium Subscription Confirmed!</h2>
          <p>Thank you for subscribing to <strong>${invoiceDetails.plan} (${invoiceDetails.billingCycle})</strong>.</p>
          <hr style="border: 0; border-top: 1px solid #e5e7eb; margin: 15px 0;" />
          
          <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
            <tr><td style="padding: 6px 0; color: #6b7280;">Invoice Number:</td><td style="font-weight: bold; text-align: right;">${invoiceDetails.invoiceNumber}</td></tr>
            <tr><td style="padding: 6px 0; color: #6b7280;">Payment ID:</td><td style="font-weight: bold; text-align: right;">${invoiceDetails.paymentId}</td></tr>
            <tr><td style="padding: 6px 0; color: #6b7280;">Plan:</td><td style="font-weight: bold; text-align: right;">${invoiceDetails.plan}</td></tr>
            <tr><td style="padding: 6px 0; color: #6b7280;">Billing Cycle:</td><td style="font-weight: bold; text-align: right;">${invoiceDetails.billingCycle}</td></tr>
            <tr><td style="padding: 6px 0; color: #6b7280;">Amount Paid:</td><td style="font-weight: bold; text-align: right; color: #16a34a;">INR ${invoiceDetails.amount}</td></tr>
            <tr><td style="padding: 6px 0; color: #6b7280;">Active From:</td><td style="font-weight: bold; text-align: right;">${invoiceDetails.startDate.toLocaleDateString()}</td></tr>
            <tr><td style="padding: 6px 0; color: #6b7280;">Valid Until:</td><td style="font-weight: bold; text-align: right;">${invoiceDetails.expiresAt.toLocaleDateString()}</td></tr>
          </table>

          <div style="margin-top: 20px; padding: 12px; background-color: #f3f4f6; border-radius: 6px; font-size: 13px; color: #4b5563;">
            <strong>Need help?</strong> Contact our 24/7 priority support team at <a href="mailto:support@yourtube.com">support@yourtube.com</a>.
          </div>
        </div>
      `,
    };

    await transporter.sendMail(mailOptions);
    console.log("Subscription invoice email dispatched successfully to", email);
  } catch (error) {
    console.error("Failed to send subscription confirmation email:", error.message);
  }
};

const isLiveRazorpayConfigured = () => {
  const keyId = process.env.RAZORPAY_KEY_ID || "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
  return Boolean(
    keyId &&
    keySecret &&
    !keyId.includes("placeholder") &&
    keyId !== "rzp_test_YourTube100pctKey"
  );
};

// ==========================================
// 1. CREATE RAZORPAY TEST ORDER
// ==========================================
export const createOrder = async (req, res) => {
  const { userId: bodyUserId, plan, billingCycle = "monthly" } = req.body;
  const callerId = req.userId ? String(req.userId) : "";
  const userId = bodyUserId || callerId;

  if (!callerId || (String(userId) !== callerId && callerId !== "admin")) {
    return res.status(403).json({ message: "Forbidden: Cannot create orders for another user." });
  }

  if (!plan || !PLAN_PRICING[plan]) {
    return res.status(400).json({ message: "Invalid subscription plan requested" });
  }

  const cycle = ["monthly", "quarterly", "yearly"].includes(billingCycle)
    ? billingCycle
    : "monthly";

  const amountInRupees = PLAN_PRICING[plan][cycle];
  const amountInPaise = amountInRupees * 100;

  try {
    let orderId;
    const isLiveConfigured = isLiveRazorpayConfigured();

    if (razorpayClient && isLiveConfigured) {
      try {
        const rzpOrder = await razorpayClient.orders.create({
          amount: amountInPaise,
          currency: "INR",
          receipt: `rcpt_${Date.now()}`,
          notes: {
            userId: String(userId),
            plan,
            billingCycle: cycle,
          },
        });
        orderId = rzpOrder.id;
      } catch (rzpErr) {
        console.error("Razorpay order creation failed:", rzpErr.message);
        // Do not fabricate fake order when real gateway fails: return HTTP 502 error
        return res.status(502).json({
          error: "RAZORPAY_GATEWAY_ERROR",
          message: `Failed to create real Razorpay order: ${rzpErr.message}`,
        });
      }
    } else {
      // Explicit Razorpay Test Payment Simulator Mode
      const timestamp = Date.now();
      const randomHex = crypto.randomBytes(3).toString("hex");
      orderId = `order_rzp_${timestamp}_${randomHex}`;
    }

    const keyId = process.env.RAZORPAY_KEY_ID || "rzp_test_YourTube100pctKey";

    return res.status(200).json({
      success: true,
      orderId,
      amount: amountInPaise,
      amountInRupees,
      currency: "INR",
      keyId,
      plan,
      billingCycle: cycle,
      mode: isLiveConfigured ? "live" : "test_simulator",
      notes: {
        userId,
        plan,
        billingCycle: cycle,
      },
    });
  } catch (error) {
    console.error("createOrder error:", error);
    return res.status(500).json({ message: "Failed to create subscription order" });
  }
};

// ==========================================
// 1B. RAZORPAY TEST PAYMENT SIMULATOR SIGNATURE GENERATOR
// (Only permitted for sandboxed test_simulator orders; /verify-payment always strictly enforces HMAC-SHA256)
// ==========================================
export const generateTestSimulatorSignature = async (req, res) => {
  const { orderId, paymentId } = req.body;
  if (!orderId || !paymentId) {
    return res.status(400).json({ message: "orderId and paymentId are required" });
  }
  if (isLiveRazorpayConfigured() || !String(orderId).startsWith("order_rzp_")) {
    return res.status(403).json({
      message: "Simulator signature signing is only available in Razorpay Test Simulator mode.",
    });
  }

  const keySecret = process.env.RAZORPAY_KEY_SECRET || "rzp_test_secret_YourTubeSecret789";
  const signature = crypto
    .createHmac("sha256", keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  return res.status(200).json({
    orderId,
    paymentId,
    signature,
    mode: "test_simulator",
  });
};

// ==========================================
// 2. VERIFY PAYMENT & ACTIVATE SUBSCRIPTION
// ==========================================
export const verifyPayment = async (req, res) => {
  const {
    userId: bodyUserId,
    plan,
    billingCycle = "monthly",
  } = req.body;

  const callerId = req.userId ? String(req.userId) : "";
  const userId = bodyUserId || callerId;

  if (!callerId || (String(userId) !== callerId && callerId !== "admin")) {
    return res.status(403).json({ message: "Forbidden: Cannot verify payments for another user." });
  }

  const orderId = req.body.orderId || req.body.razorpay_order_id;
  const paymentId = req.body.paymentId || req.body.razorpay_payment_id;
  const signature = req.body.signature || req.body.razorpay_signature;

  if (!userId || !orderId || !paymentId || !plan) {
    return res.status(400).json({ message: "Missing required payment parameters" });
  }

  try {
    // 1. Duplicate / Idempotency Check (Both Payment ID and Order ID)
    const existingPayment = await SubscriptionPayment.findOne({
      $or: [
        { paymentId },
        { orderId, paymentStatus: "completed" },
      ],
    });
    if (existingPayment) {
      return res.status(409).json({
        message: "Payment already processed. Duplicate payment requests rejected.",
        payment: existingPayment,
      });
    }

    // 2. Cryptographic HMAC SHA256 Signature Verification
    const keySecret = process.env.RAZORPAY_KEY_SECRET || "rzp_test_secret_YourTubeSecret789";
    const expectedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    if (signature !== expectedSignature) {
      return res.status(400).json({ message: "Invalid payment signature verification failed." });
    }

    // 3. User Resolution
    const user = await users.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const amountInRupees = PLAN_PRICING[plan]?.[billingCycle] || 199;
    const startDate = new Date();
    const expiresAt = calculateExpiryDate(startDate, billingCycle);
    const invoiceNumber = `INV-2026-${Date.now().toString(36).toUpperCase()}`;

    // 4. Save Transaction Record in Database with Email Status
    let emailStatus = "pending";
    let emailErr = "";
    if (user.email) {
      try {
        await sendSubscriptionEmail(user.email, {
          invoiceNumber,
          paymentId,
          plan,
          billingCycle,
          amount: amountInRupees,
          startDate,
          expiresAt,
        });
        emailStatus = "sent";
      } catch (err) {
        emailStatus = "failed";
        emailErr = err.message;
      }
    } else {
      emailStatus = "skipped";
    }

    const paymentRecord = new SubscriptionPayment({
      userId: user._id,
      paymentId,
      orderId,
      signature,
      invoiceNumber,
      plan,
      billingCycle,
      amount: amountInRupees,
      currency: "INR",
      paymentStatus: "completed",
      startDate,
      expiresAt,
      autoRenew: true,
      customerEmail: user.email || "customer@yourtube.com",
      customerName: user.name || "Subscriber",
      emailDeliveryStatus: emailStatus,
      emailDeliveryError: emailErr,
      invoiceDetails: {
        items: [
          {
            name: `${plan} Membership Plan (${billingCycle})`,
            description: `Full premium access, 1080p streaming, and daily download quota of ${PLAN_PRICING[plan]?.dailyDownloads || 5} videos/day.`,
            amount: amountInRupees,
          },
        ],
        subtotal: amountInRupees,
        taxAmount: 0,
        total: amountInRupees,
        paymentMethod: "Razorpay Test Gateway",
        supportContact: "support@yourtube.com",
      },
    });

    await paymentRecord.save();

    // 5. Update User Profile Subscription
    user.subscription = {
      plan,
      status: "active",
      startDate,
      expiresAt,
      billingCycle,
      autoRenew: true,
    };
    await user.save();

    return res.status(200).json({
      success: true,
      message: `Payment verified! ${plan} plan activated successfully.`,
      user,
      payment: paymentRecord,
      invoiceNumber,
    });
  } catch (error) {
    console.error("verifyPayment error:", error);
    return res.status(500).json({ message: "Error processing payment verification" });
  }
};

// ==========================================
// 3. GET BILLING HISTORY & INVOICES
// ==========================================
export const getBillingHistory = async (req, res) => {
  const { userId } = req.params;
  const callerId = req.userId ? String(req.userId) : "";

  if (!callerId || (String(userId) !== callerId && callerId !== "admin")) {
    return res.status(403).json({ message: "Forbidden: Cannot view another user's billing history." });
  }

  try {
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(200).json([]);
    }

    const history = await SubscriptionPayment.find({ userId })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json(history);
  } catch (error) {
    console.error("getBillingHistory error:", error);
    return res.status(500).json({ message: "Failed to retrieve billing history" });
  }
};

// ==========================================
// 4. CANCEL SUBSCRIPTION (TURNS OFF AUTO-RENEW)
// ==========================================
export const cancelSubscription = async (req, res) => {
  const { userId: bodyUserId } = req.body;
  const callerId = req.userId ? String(req.userId) : "";
  const userId = bodyUserId || callerId;

  if (!callerId || (String(userId) !== callerId && callerId !== "admin")) {
    return res.status(403).json({ message: "Forbidden: Cannot cancel another user's subscription." });
  }

  try {
    const user = await users.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    if (user.subscription) {
      user.subscription.autoRenew = false;
      await user.save();
    }

    return res.status(200).json({
      success: true,
      message: "Auto-renewal cancelled. You will continue to have access until your current validity period ends.",
      user,
    });
  } catch (error) {
    console.error("cancelSubscription error:", error);
    return res.status(500).json({ message: "Failed to cancel subscription" });
  }
};

// ==========================================
// 5. GET SUBSCRIPTION STATUS & AUTO-DOWNGRADE EXPIRED
// ==========================================
export const getSubscriptionStatus = async (req, res) => {
  const { userId } = req.params;
  const callerId = req.userId ? String(req.userId) : "";

  if (!callerId || (String(userId) !== callerId && callerId !== "admin")) {
    return res.status(403).json({ message: "Forbidden: Cannot inspect another user's subscription." });
  }

  try {
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(200).json({
        plan: "Free",
        status: "active",
        dailyDownloads: 1,
        maxQuality: "480p",
      });
    }

    const user = await users.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    // Check expiration and automatically downgrade to Free if expired
    const sub = user.subscription || { plan: "Free", status: "active" };
    const now = new Date();

    if (sub.expiresAt && new Date(sub.expiresAt) < now && sub.plan !== "Free") {
      console.log(`[Auto-Downgrade] User ${userId}'s ${sub.plan} subscription expired. Downgrading to Free.`);
      user.subscription.status = "expired";
      user.subscription.plan = "Free";
      user.subscription.autoRenew = false;
      await user.save();
    }

    const activePlan = user.subscription?.plan || "Free";
    const pricing = PLAN_PRICING[activePlan] || { dailyDownloads: 1, maxQuality: "480p" };

    return res.status(200).json({
      subscription: user.subscription,
      dailyDownloads: pricing.dailyDownloads || 1,
      maxQuality: pricing.maxQuality || "480p",
      features: {
        adFree: activePlan !== "Free",
        priorityContent: ["Silver", "Gold"].includes(activePlan),
        exclusiveCourses: activePlan === "Gold",
        offlineDownloads: activePlan !== "Free",
        maxQuality: pricing.maxQuality || "480p",
      },
    });
  } catch (error) {
    console.error("getSubscriptionStatus error:", error);
    return res.status(500).json({ message: "Failed to retrieve subscription status" });
  }
};

// ==========================================
// 6. RECORD FAILED OR CANCELLED PAYMENT ATTEMPT
// ==========================================
export const recordPaymentFailure = async (req, res) => {
  const {
    userId: bodyUserId,
    orderId,
    paymentId,
    plan = "Bronze",
    billingCycle = "monthly",
    status = "failed",
    reason = "Payment transaction was not completed.",
  } = req.body;

  const callerId = req.userId ? String(req.userId) : "";
  const userId = bodyUserId || callerId;

  if (!callerId || (String(userId) !== callerId && callerId !== "admin")) {
    return res.status(403).json({ message: "Forbidden: Cannot record payment attempts for another user." });
  }

  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    return res.status(400).json({ message: "Valid userId is required" });
  }

  try {
    const user = await users.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    const normalizedStatus = ["failed", "cancelled"].includes(status) ? status : "failed";
    const safeOrderId = orderId || `order_rzp_${Date.now()}`;
    const safePaymentId =
      paymentId ||
      `pay_${normalizedStatus === "cancelled" ? "cancel" : "fail"}_${Date.now()}_${crypto.randomBytes(2).toString("hex")}`;
    const amountInRupees = PLAN_PRICING[plan]?.[billingCycle] || 199;
    const invoiceNumber = `ATT-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

    const existing = await SubscriptionPayment.findOne({ paymentId: safePaymentId });
    if (existing) {
      return res.status(200).json({ success: true, payment: existing });
    }

    const attemptRecord = new SubscriptionPayment({
      userId: user._id,
      paymentId: safePaymentId,
      orderId: safeOrderId,
      signature: "",
      invoiceNumber,
      plan: PLAN_PRICING[plan] ? plan : "Bronze",
      billingCycle: ["monthly", "quarterly", "yearly"].includes(billingCycle) ? billingCycle : "monthly",
      amount: amountInRupees,
      currency: "INR",
      paymentStatus: normalizedStatus,
      startDate: new Date(),
      expiresAt: new Date(),
      autoRenew: false,
      customerEmail: user.email || "customer@yourtube.com",
      customerName: user.name || "Subscriber",
      invoiceDetails: {
        items: [
          {
            name: `${plan} Membership (${billingCycle}) — ${normalizedStatus.toUpperCase()}`,
            description: reason,
            amount: amountInRupees,
          },
        ],
        subtotal: amountInRupees,
        taxAmount: 0,
        total: amountInRupees,
        paymentMethod: "Razorpay Test Gateway",
        supportContact: "support@yourtube.com",
      },
    });

    await attemptRecord.save();
    return res.status(200).json({
      success: true,
      message: `Recorded ${normalizedStatus} payment attempt`,
      payment: attemptRecord,
    });
  } catch (error) {
    console.error("recordPaymentFailure error:", error);
    return res.status(500).json({ message: "Failed to log payment attempt" });
  }
};

// ==========================================
// 7. DOWNGRADE OR CANCEL TO LOWER PLAN
// ==========================================
export const downgradeSubscription = async (req, res) => {
  const { userId: bodyUserId, targetPlan = "Free" } = req.body;
  const PLAN_RANK = { Free: 0, Bronze: 1, Silver: 2, Gold: 3 };
  const callerId = req.userId ? String(req.userId) : "";
  const userId = bodyUserId || callerId;

  if (!callerId || (String(userId) !== callerId && callerId !== "admin")) {
    return res.status(403).json({ message: "Forbidden: Cannot downgrade another user's subscription." });
  }

  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    return res.status(400).json({ message: "Valid userId is required" });
  }
  if (!(targetPlan in PLAN_RANK)) {
    return res.status(400).json({ message: "Invalid target plan" });
  }

  try {
    const user = await users.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    const currentPlan = user.subscription?.plan || "Free";
    if (PLAN_RANK[targetPlan] >= PLAN_RANK[currentPlan]) {
      return res.status(400).json({
        message: `Use checkout to upgrade from ${currentPlan} to ${targetPlan}.`,
      });
    }

    if (targetPlan === "Free") {
      user.subscription = {
        plan: "Free",
        status: "cancelled",
        startDate: user.subscription?.startDate || new Date(),
        expiresAt: null,
        billingCycle: "monthly",
        autoRenew: false,
      };
    } else {
      user.subscription = {
        plan: targetPlan,
        status: "active",
        startDate: user.subscription?.startDate || new Date(),
        expiresAt: user.subscription?.expiresAt || calculateExpiryDate(new Date(), "monthly"),
        billingCycle: user.subscription?.billingCycle || "monthly",
        autoRenew: true,
      };
    }

    await user.save();
    return res.status(200).json({
      success: true,
      message:
        targetPlan === "Free"
          ? "Subscription cancelled and switched to Free plan."
          : `Plan downgraded to ${targetPlan}. Daily quota and perks updated.`,
      user,
    });
  } catch (error) {
    console.error("downgradeSubscription error:", error);
    return res.status(500).json({ message: "Failed to downgrade subscription" });
  }
};

// ==========================================
// 8. TOGGLE AUTO-RENEWAL
// ==========================================
export const toggleAutoRenew = async (req, res) => {
  const { userId: bodyUserId, autoRenew } = req.body;
  const callerId = req.userId ? String(req.userId) : "";
  const userId = bodyUserId || callerId;

  if (!callerId || (String(userId) !== callerId && callerId !== "admin")) {
    return res.status(403).json({ message: "Forbidden: Cannot modify another user's renewal settings." });
  }

  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    return res.status(400).json({ message: "Valid userId is required" });
  }
  try {
    const user = await users.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    if (!user.subscription || user.subscription.plan === "Free") {
      return res.status(400).json({ message: "Auto-renewal is only applicable to paid plans." });
    }

    user.subscription.autoRenew =
      typeof autoRenew === "boolean" ? autoRenew : !user.subscription.autoRenew;
    await user.save();

    return res.status(200).json({
      success: true,
      autoRenew: user.subscription.autoRenew,
      message: user.subscription.autoRenew
        ? "Auto-renewal re-enabled for your membership."
        : "Auto-renewal turned off.",
      user,
    });
  } catch (error) {
    console.error("toggleAutoRenew error:", error);
    return res.status(500).json({ message: "Failed to update auto-renewal preference" });
  }
};

// ==========================================
// 9. GET INVOICE DETAILS FOR PRINTING / DOWNLOAD
// ==========================================
export const getInvoice = async (req, res) => {
  const { paymentId } = req.params;
  const callerId = req.userId ? String(req.userId) : "";

  try {
    const payment = await SubscriptionPayment.findOne({
      $or: [{ paymentId }, { invoiceNumber: paymentId }],
    }).populate("userId", "name email");

    if (!payment) {
      return res.status(404).json({ message: "Invoice not found" });
    }

    const ownerId = String(payment.userId?._id || payment.userId);
    if (!callerId || (ownerId !== callerId && callerId !== "admin")) {
      return res.status(403).json({ message: "Forbidden: You are not authorized to view this invoice." });
    }

    return res.status(200).json(payment);
  } catch (error) {
    console.error("getInvoice error:", error);
    return res.status(500).json({ message: "Error retrieving invoice" });
  }
};

// ==========================================
// 10. BACKGROUND WORKER: AUTO-RENEW OR DOWNGRADE EXPIRED SUBSCRIPTIONS
// ==========================================
export const checkAndDowngradeExpiredSubscriptions = async () => {
  let downgradedCount = 0;
  let renewedCount = 0;
  try {
    const now = new Date();
    const expiredUsers = await users.find({
      "subscription.expiresAt": { $lt: now },
      "subscription.plan": { $ne: "Free" },
      "subscription.status": "active",
    });

    if (expiredUsers.length > 0) {
      console.log(`[Subscription Worker] Found ${expiredUsers.length} expired subscription(s). Checking auto-renewal preferences...`);
      for (const u of expiredUsers) {
        const currentPlan = u.subscription.plan;
        const cycle = ["monthly", "quarterly", "yearly"].includes(u.subscription.billingCycle)
          ? u.subscription.billingCycle
          : "monthly";

        if (u.subscription.autoRenew && PLAN_PRICING[currentPlan]) {
          const amount = PLAN_PRICING[currentPlan][cycle] || PLAN_PRICING[currentPlan].monthly;
          const nextExpiry = calculateExpiryDate(now, cycle);
          const stamp = Date.now();
          const rand = crypto.randomBytes(3).toString("hex");
          const paymentId = `pay_autorenew_${stamp}_${rand}`;
          const invoiceNumber = `INV-AR-${stamp.toString().slice(-6)}-${rand.toUpperCase()}`;

          await SubscriptionPayment.create({
            userId: u._id,
            paymentId,
            orderId: `order_autorenew_${stamp}_${rand}`,
            invoiceNumber,
            plan: currentPlan,
            billingCycle: cycle,
            amount,
            currency: "INR",
            paymentStatus: "completed",
            startDate: now,
            expiresAt: nextExpiry,
            autoRenew: true,
            isAutoRenewal: true,
            customerEmail: u.email || "",
            customerName: u.name || "YourTube User",
            emailDeliveryStatus: "pending",
            invoiceDetails: {
              items: [
                {
                  name: `${currentPlan} Plan Auto-Renewal (${cycle})`,
                  description: `Automated ${cycle} renewal for ${currentPlan} membership`,
                  amount,
                },
              ],
              taxAmount: 0,
              subtotal: amount,
              total: amount,
              paymentMethod: isLiveRazorpayConfigured()
                ? "Razorpay Recurring Mandate (Test)"
                : "Razorpay Test Simulator Auto-Renewal",
              supportContact: "support@yourtube.com",
            },
          });

          u.subscription.startDate = now;
          u.subscription.expiresAt = nextExpiry;
          u.subscription.status = "active";
          await u.save();

          if (u.email) {
            await sendSubscriptionEmail(u.email, {
              invoiceNumber,
              paymentId,
              plan: currentPlan,
              billingCycle: cycle,
              amount,
              startDate: now,
              expiresAt: nextExpiry,
            }).catch(() => {});
          }

          renewedCount++;
          console.log(`[Subscription Worker] Auto-renewed user ${u._id} (${currentPlan} - ${cycle}) until ${nextExpiry.toISOString()}.`);
        } else {
          console.log(`[Subscription Worker] Downgrading user ${u._id} (${currentPlan}) to Free.`);
          u.subscription.status = "expired";
          u.subscription.plan = "Free";
          u.subscription.autoRenew = false;
          await u.save();
          downgradedCount++;
        }
      }
    }
    return { downgradedCount, renewedCount };
  } catch (err) {
    console.error("Error in checkAndDowngradeExpiredSubscriptions worker:", err.message);
    return { downgradedCount, renewedCount };
  }
};

export const cronExpireSubscriptions = async (req, res) => {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.authorization || "";
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return res.status(401).json({ ok: false, message: "Unauthorized cron trigger." });
  }

  const { downgradedCount, renewedCount } = await checkAndDowngradeExpiredSubscriptions();
  return res.status(200).json({
    ok: true,
    renewedCount,
    downgradedCount,
    checkedAt: new Date().toISOString(),
  });
};
