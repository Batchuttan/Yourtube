import React, { useEffect, useState } from "react";
import Head from "next/head";
import {
  Crown,
  Check,
  Zap,
  Shield,
  Clock,
  Sparkles,
  AlertTriangle,
  Smartphone,
  X,
  RefreshCw,
  CreditCard,
  FileText,
  Download,
  Printer,
  ChevronRight,
  ShieldCheck,
  CheckCircle2,
  Calendar,
  XCircle,
  WifiOff,
  ArrowDownCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";
import { toast } from "sonner";

// Extend Window interface for Razorpay Checkout
declare global {
  interface Window {
    Razorpay: any;
  }
}

// Plan Configurations
const PLANS = [
  {
    id: "Free",
    name: "Free",
    monthlyPrice: 0,
    quarterlyPrice: 0,
    yearlyPrice: 0,
    period: "forever",
    description: "Essential viewing with daily quotas",
    color: "from-gray-500 to-gray-700",
    badgeColor: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200 border-gray-300",
    features: [
      { text: "1 video download per day", included: true },
      { text: "Standard SD streaming (up to 480p)", included: true },
      { text: "1 simultaneous device stream", included: true },
      { text: "Full HD 1080p streaming", included: false },
      { text: "Ad-free uninterrupted viewing", included: false },
      { text: "Priority content & premium courses", included: false },
      { text: "Priority 24/7 customer support", included: false },
    ],
  },
  {
    id: "Bronze",
    name: "Bronze",
    monthlyPrice: 199,
    quarterlyPrice: 499,
    yearlyPrice: 1499,
    period: "/ mo",
    description: "Enhanced viewing & multi-downloads",
    color: "from-amber-600 to-amber-800",
    badgeColor: "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300",
    features: [
      { text: "5 video downloads per day", included: true },
      { text: "HD 720p streaming quality", included: true },
      { text: "2 simultaneous device streams", included: true },
      { text: "Ad-free viewing experience", included: true },
      { text: "Full HD 1080p streaming", included: false },
      { text: "Exclusive premium courses", included: false },
      { text: "Priority 24/7 customer support", included: false },
    ],
  },
  {
    id: "Silver",
    name: "Silver",
    popular: true,
    monthlyPrice: 399,
    quarterlyPrice: 999,
    yearlyPrice: 2999,
    period: "/ mo",
    description: "Our most popular full HD experience",
    color: "from-slate-400 to-slate-600",
    badgeColor: "bg-slate-200 text-slate-900 dark:bg-slate-800 dark:text-slate-200 border-slate-400",
    features: [
      { text: "15 video downloads per day", included: true },
      { text: "Full HD 1080p streaming", included: true },
      { text: "3 simultaneous device streams", included: true },
      { text: "Ad-free viewing experience", included: true },
      { text: "Priority content bandwidth", included: true },
      { text: "Registered device security lock", included: true },
      { text: "Priority 24/7 customer support", included: false },
    ],
  },
  {
    id: "Gold",
    name: "Gold VIP",
    monthlyPrice: 799,
    quarterlyPrice: 1999,
    yearlyPrice: 5999,
    period: "/ mo",
    description: "Maximum bandwidth, VIP features & courses",
    color: "from-yellow-500 via-amber-500 to-yellow-600",
    badgeColor: "bg-yellow-100 text-yellow-900 dark:bg-yellow-950/60 dark:text-yellow-300 border-yellow-400 shadow-sm",
    features: [
      { text: "50 video downloads per day", included: true },
      { text: "Ultra Full HD 1080p & 4K ready", included: true },
      { text: "5 simultaneous device streams", included: true },
      { text: "Ad-free viewing experience", included: true },
      { text: "Exclusive premium courses & workshops", included: true },
      { text: "Offline Vault & priority download queue", included: true },
      { text: "Priority 24/7 VIP customer support", included: true },
    ],
  },
];

const PLAN_RANK: Record<string, number> = { Free: 0, Bronze: 1, Silver: 2, Gold: 3 };

export default function SubscriptionPage() {
  const { user, login } = useUser();
  const [billingCycle, setBillingCycle] = useState<"monthly" | "quarterly" | "yearly">("monthly");
  const [subStatus, setSubStatus] = useState<any>(null);
  const [billingHistory, setBillingHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingPlan, setProcessingPlan] = useState<string | null>(null);
  const [activeInvoice, setActiveInvoice] = useState<any>(null);
  const [pendingRecovery, setPendingRecovery] = useState<any>(null);
  const [testGatewayModal, setTestGatewayModal] = useState<{ orderData: any; planId: string } | null>(null);

  // Load Razorpay Checkout Script & Check Pending Interrupted Payment Verification
  useEffect(() => {
    const loadRazorpayScript = () => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      document.body.appendChild(script);
    };
    loadRazorpayScript();

    try {
      const savedPending = localStorage.getItem("yourtube_pending_payment");
      if (savedPending) {
        setPendingRecovery(JSON.parse(savedPending));
      }
    } catch { }
  }, []);

  // Fetch Live Subscription Status & Billing History
  useEffect(() => {
    if (user?._id) {
      loadData();
    } else {
      setLoading(false);
    }
  }, [user]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [statusRes, historyRes] = await Promise.all([
        axiosInstance.get(`/subscription/status/${user._id}`),
        axiosInstance.get(`/subscription/billing-history/${user._id}`),
      ]);
      setSubStatus(statusRes.data);
      setBillingHistory(historyRes.data);
    } catch (error) {
      console.error("Error loading subscription data:", error);
    } finally {
      setLoading(false);
    }
  };

  // Verify Payment (with network-interruption persistence & duplicate recovery)
  const executePaymentVerification = async (
    payload: {
      userId: string;
      orderId: string;
      paymentId: string;
      signature: string;
      plan: string;
      billingCycle: string;
      amountInRupees?: number;
    },
    simulateNetworkDrop = false
  ) => {
    try {
      let finalPayload = { ...payload };
      if (
        (!finalPayload.signature || finalPayload.signature === "test_signature_valid") &&
        String(finalPayload.orderId).startsWith("order_rzp_")
      ) {
        const signRes = await axiosInstance.post("/subscription/test-sign", {
          orderId: finalPayload.orderId,
          paymentId: finalPayload.paymentId,
        });
        finalPayload.signature = signRes.data.signature;
      }

      localStorage.setItem("yourtube_pending_payment", JSON.stringify({ ...finalPayload, timestamp: Date.now() }));
      setPendingRecovery({ ...finalPayload, timestamp: Date.now() });

      if (simulateNetworkDrop) {
        throw new Error("Simulated network interruption during payment confirmation");
      }

      toast.loading("Verifying your payment securely...", { id: "verify-toast" });
      const verifyRes = await axiosInstance.post("/subscription/verify-payment", finalPayload);
      toast.dismiss("verify-toast");

      localStorage.removeItem("yourtube_pending_payment");
      setPendingRecovery(null);

      if (verifyRes.data.success) {
        toast.success(`${payload.plan} plan activated! Invoice #${verifyRes.data.invoiceNumber}`);
        login(verifyRes.data.user);
        loadData();
      }
    } catch (err: any) {
      toast.dismiss("verify-toast");
      if (err.response?.status === 409) {
        // Payment was actually confirmed prior to connection drop
        localStorage.removeItem("yourtube_pending_payment");
        setPendingRecovery(null);
        toast.info("This payment was already confirmed. Refreshing your membership status.");
        loadData();
      } else if (simulateNetworkDrop || !err.response) {
        toast.error("Connection interrupted while confirming payment! Click 'Retry Confirmation' above to complete activation.");
      } else {
        localStorage.removeItem("yourtube_pending_payment");
        setPendingRecovery(null);
        console.error("Verification failed:", err);
        toast.error(err.response?.data?.message || "Payment verification failed.");
      }
    } finally {
      setProcessingPlan(null);
      setTestGatewayModal(null);
    }
  };

  const logPaymentAttemptOutcome = async (
    orderData: any,
    planId: string,
    status: "failed" | "cancelled",
    reason: string
  ) => {
    try {
      await axiosInstance.post("/subscription/record-failure", {
        userId: user?._id,
        orderId: orderData?.orderId,
        plan: planId,
        billingCycle,
        status,
        reason,
      });
      loadData();
    } catch { }
  };

  // Razorpay Checkout Payment Flow
  const handleCheckout = async (planId: string) => {
    if (!user?._id) {
      toast.error("Please sign in to purchase or manage a subscription.");
      return;
    }

    if (planId === "Free") {
      if (currentPlanName !== "Free") {
        await handleDowngrade("Free");
      } else {
        toast.info("You already have access to the Free plan.");
      }
      return;
    }

    const isLowerTier = !isCurrentExpired && (PLAN_RANK[planId] ?? 0) < (PLAN_RANK[currentPlanName] ?? 0);
    if (isLowerTier) {
      await handleDowngrade(planId);
      return;
    }

    try {
      setProcessingPlan(planId);

      // 1. Create Razorpay Order on Backend
      const orderRes = await axiosInstance.post("/subscription/create-order", {
        userId: user._id,
        plan: planId,
        billingCycle,
      });

      const orderData = orderRes.data;

      // 2. Configure Razorpay Options
      const options = {
        key: orderData.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "rzp_test_YourTube100pctKey",
        amount: orderData.amount,
        currency: orderData.currency || "INR",
        name: "YourTube Subscription",
        description: `${planId} Plan (${billingCycle}) - Premium Membership`,
        image: "/favicon.ico",
        order_id: orderData.orderId,
        prefill: {
          name: user.name || "Subscriber",
          email: user.email || "subscriber@yourtube.com",
          contact: user.mobile || "9999999999",
        },
        theme: {
          color: "#dc2626", // YourTube Red
        },
        handler: async function (response: any) {
          await executePaymentVerification({
            userId: user._id,
            orderId: response.razorpay_order_id || orderData.orderId,
            paymentId: response.razorpay_payment_id || `pay_test_${Date.now()}`,
            signature: response.razorpay_signature || "test_signature_valid",
            plan: planId,
            billingCycle,
            amountInRupees: orderData.amountInRupees,
          });
        },
        modal: {
          ondismiss: async function () {
            await logPaymentAttemptOutcome(
              orderData,
              planId,
              "cancelled",
              "User closed Razorpay checkout window before completing payment."
            );
            setProcessingPlan(null);
            toast.info("Payment cancelled. Recorded cleanly in billing history.");
          },
        },
      };

      // 3. Open Razorpay Modal (Live Mode) or Interactive Razorpay Test Payment Simulator
      if (orderData.mode !== "test_simulator" && typeof window !== "undefined" && window.Razorpay) {
        const rzp = new window.Razorpay(options);
        rzp.on("payment.failed", async function (response: any) {
          await logPaymentAttemptOutcome(
            orderData,
            planId,
            "failed",
            response.error?.description || "Payment declined by test gateway."
          );
          setProcessingPlan(null);
          toast.error(`Payment failed: ${response.error?.description || "Transaction declined"}`);
        });
        rzp.open();
      } else {
        setTestGatewayModal({ orderData, planId });
      }
    } catch (err: any) {
      console.error("Checkout initialization failed:", err);
      toast.error(err.response?.data?.message || "Failed to initiate payment gateway");
      setProcessingPlan(null);
    }
  };

  const handleDowngrade = async (targetPlan: string) => {
    if (!user?._id) return;
    const confirmed = window.confirm(
      targetPlan === "Free"
        ? "Cancel your paid membership and downgrade immediately to the Free plan (1 download/day)?"
        : `Downgrade your plan from ${currentPlanName} to ${targetPlan}?`
    );
    if (!confirmed) return;

    try {
      setProcessingPlan(targetPlan);
      const res = await axiosInstance.post("/subscription/downgrade", {
        userId: user._id,
        targetPlan,
      });
      if (res.data.success) {
        toast.success(res.data.message);
        login(res.data.user);
        loadData();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to switch plan");
    } finally {
      setProcessingPlan(null);
    }
  };

  const handleCancelAutoRenew = async () => {
    if (!user?._id) return;
    try {
      const confirmed = window.confirm("Are you sure you want to cancel auto-renewal for your subscription?");
      if (!confirmed) return;

      const res = await axiosInstance.post("/subscription/cancel", { userId: user._id });
      if (res.data.success) {
        toast.info(res.data.message);
        if (res.data.user) login(res.data.user);
        loadData();
      }
    } catch (err) {
      toast.error("Failed to cancel auto-renewal.");
    }
  };

  const handleToggleAutoRenew = async (enable: boolean) => {
    if (!user?._id) return;
    try {
      const res = await axiosInstance.post("/subscription/renew-toggle", {
        userId: user._id,
        autoRenew: enable,
      });
      if (res.data.success) {
        toast.success(res.data.message);
        if (res.data.user) login(res.data.user);
        loadData();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update renewal preference.");
    }
  };

  const currentPlanName = subStatus?.subscription?.plan || user?.subscription?.plan || "Free";
  const isCurrentExpired = subStatus?.subscription?.status === "expired";
  const expiresAtDate = subStatus?.subscription?.expiresAt
    ? new Date(subStatus.subscription.expiresAt)
    : null;

  const daysRemaining = expiresAtDate
    ? Math.max(0, Math.ceil((expiresAtDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
    : null;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 p-4 sm:p-8">
      <Head>
        <title>Subscription & Membership Management - YourTube</title>
      </Head>

      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header Title */}
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 text-xs font-bold uppercase tracking-wider">
            <Crown size={15} /> YourTube Memberships
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-gray-900 dark:text-white tracking-tight">
            Flexible Plans for Every Viewer
          </h1>
          <p className="text-gray-600 dark:text-gray-400 text-sm sm:text-base">
            Upgrade your plan to unlock high-speed downloads, full 1080p streaming, ad-free viewing, and exclusive premium courses.
          </p>
        </div>

        {/* Pending Payment Recovery Banner (Network Interruption Edge Case) */}
        {pendingRecovery && (
          <div className="p-4 sm:p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-400 dark:border-amber-700 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-md">
            <div className="flex items-start gap-3">
              <WifiOff className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-bold text-sm text-amber-900 dark:text-amber-200">
                  Unconfirmed Payment Verification Detected ({pendingRecovery.plan} • ₹{pendingRecovery.amountInRupees || ""})
                </h4>
                <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                  A network interruption occurred while verifying Order{" "}
                  <code className="font-mono">{pendingRecovery.orderId}</code>. Retry safely without creating a duplicate charge.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                onClick={() => executePaymentVerification(pendingRecovery, false)}
                className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
              >
                <RefreshCw size={13} className="mr-1.5" /> Retry Confirmation
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  localStorage.removeItem("yourtube_pending_payment");
                  setPendingRecovery(null);
                }}
                className="text-xs text-amber-800 dark:text-amber-300"
              >
                Dismiss
              </Button>
            </div>
          </div>
        )}

        {/* Current Active Plan Card */}
        {user && (
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-2xl bg-gradient-to-br from-red-500 to-amber-600 text-white shadow-lg shadow-red-500/20">
                <Crown size={28} />
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h3 className="text-xl font-bold text-gray-900 dark:text-white">
                    {currentPlanName} Plan
                  </h3>
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded-full font-semibold border ${isCurrentExpired
                        ? "bg-red-100 text-red-700 border-red-300 dark:bg-red-950 dark:text-red-300"
                        : currentPlanName !== "Free"
                          ? "bg-green-100 text-green-700 border-green-300 dark:bg-green-950 dark:text-green-300"
                          : "bg-gray-100 text-gray-700 border-gray-300 dark:bg-gray-800 dark:text-gray-300"
                      }`}
                  >
                    {isCurrentExpired ? "Expired" : currentPlanName !== "Free" ? "Active" : "Default"}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1">
                  {currentPlanName === "Free" ? (
                    "Basic plan with 1 video download per day and standard streaming quality."
                  ) : expiresAtDate ? (
                    <>
                      Valid until{" "}
                      <strong className="text-gray-800 dark:text-gray-200">
                        {expiresAtDate.toLocaleDateString()}
                      </strong>{" "}
                      ({daysRemaining} days remaining) •{" "}
                      {subStatus?.subscription?.autoRenew ? "Auto-renews" : "Manual renewal"}
                    </>
                  ) : (
                    "Active subscription"
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
              {currentPlanName !== "Free" && subStatus?.subscription?.autoRenew && !isCurrentExpired && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleCancelAutoRenew}
                  className="text-xs text-red-600 border-red-200 hover:bg-red-50 dark:border-red-900/60 dark:hover:bg-red-950/40"
                >
                  Cancel Auto-Renew
                </Button>
              )}
              {currentPlanName !== "Free" && !subStatus?.subscription?.autoRenew && !isCurrentExpired && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleToggleAutoRenew(true)}
                  className="text-xs text-emerald-600 border-emerald-300 hover:bg-emerald-50 dark:border-emerald-900/60 dark:hover:bg-emerald-950/40"
                >
                  Re-enable Auto-Renew
                </Button>
              )}
              {currentPlanName !== "Free" && isCurrentExpired && (
                <Button
                  size="sm"
                  onClick={() => handleCheckout(currentPlanName)}
                  disabled={processingPlan === currentPlanName}
                  className="bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs"
                >
                  <RefreshCw size={14} className="mr-1.5" /> Renew {currentPlanName}
                </Button>
              )}
              {currentPlanName !== "Free" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDowngrade("Free")}
                  disabled={processingPlan === "Free"}
                  className="text-xs border-gray-300 dark:border-gray-700"
                >
                  Cancel Membership
                </Button>
              )}
              {currentPlanName !== "Gold" && (
                <Button
                  size="sm"
                  onClick={() => handleCheckout("Gold")}
                  disabled={processingPlan === "Gold"}
                  className="bg-red-600 hover:bg-red-700 text-white font-semibold text-xs shadow-md shadow-red-600/30"
                >
                  <Sparkles size={14} className="mr-1.5" />
                  Upgrade to Gold
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Billing Cycle Selector Toggle */}
        <div className="flex items-center justify-center">
          <div className="bg-gray-100 dark:bg-gray-900 p-1 sm:p-1.5 rounded-2xl sm:rounded-full border border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-center gap-1 shadow-inner">
            <button
              onClick={() => setBillingCycle("monthly")}
              className={`px-3 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer ${billingCycle === "monthly"
                  ? "bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-sm"
                  : "text-gray-500 hover:text-gray-900 dark:hover:text-white"
                }`}
            >
              Monthly
            </button>
            <button
              onClick={() => setBillingCycle("quarterly")}
              className={`px-3 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${billingCycle === "quarterly"
                  ? "bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-sm"
                  : "text-gray-500 hover:text-gray-900 dark:hover:text-white"
                }`}
            >
              Quarterly
              <span className="text-[10px] bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300 px-1.5 py-0.5 rounded-full font-bold">
                15% OFF
              </span>
            </button>
            <button
              onClick={() => setBillingCycle("yearly")}
              className={`px-3 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${billingCycle === "yearly"
                  ? "bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-sm"
                  : "text-gray-500 hover:text-gray-900 dark:hover:text-white"
                }`}
            >
              Yearly
              <span className="text-[10px] bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300 px-1.5 py-0.5 rounded-full font-bold">
                35% OFF
              </span>
            </button>
          </div>
        </div>

        {/* Pricing & Comparison Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {PLANS.map((plan) => {
            const price =
              billingCycle === "yearly"
                ? plan.yearlyPrice
                : billingCycle === "quarterly"
                  ? plan.quarterlyPrice
                  : plan.monthlyPrice;

            const isCurrent = currentPlanName === plan.id;
            const isProcessing = processingPlan === plan.id;

            return (
              <div
                key={plan.id}
                className={`relative bg-white dark:bg-gray-900 rounded-2xl border transition-all flex flex-col justify-between overflow-hidden ${plan.popular
                    ? "border-red-500 dark:border-red-500 shadow-xl ring-2 ring-red-500/20"
                    : "border-gray-200 dark:border-gray-800 hover:border-gray-300 shadow-sm"
                  }`}
              >
                {plan.popular && (
                  <div className="absolute top-0 right-0 bg-red-600 text-white text-[10px] font-extrabold uppercase tracking-widest px-3 py-1 rounded-bl-xl shadow-md">
                    Most Popular
                  </div>
                )}

                <div className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-xl font-bold text-gray-900 dark:text-white">
                      {plan.name}
                    </h3>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mb-4 min-h-[32px]">
                    {plan.description}
                  </p>

                  <div className="flex items-baseline gap-1 mb-6">
                    <span className="text-3xl font-extrabold text-gray-900 dark:text-white font-mono">
                      {price === 0 ? "Free" : `₹${price}`}
                    </span>
                    {price > 0 && (
                      <span className="text-xs text-gray-500 dark:text-gray-400 font-medium">
                        /{billingCycle === "yearly" ? "yr" : billingCycle === "quarterly" ? "3 mos" : "mo"}
                      </span>
                    )}
                  </div>

                  {/* Feature List */}
                  <div className="space-y-3 border-t border-gray-100 dark:border-gray-800 pt-4">
                    {plan.features.map((feat, idx) => (
                      <div
                        key={idx}
                        className={`flex items-start gap-2.5 text-xs ${feat.included
                            ? "text-gray-700 dark:text-gray-300"
                            : "text-gray-400 dark:text-gray-600 line-through"
                          }`}
                      >
                        {feat.included ? (
                          <Check size={16} className="text-green-500 flex-shrink-0 mt-0.5" />
                        ) : (
                          <X size={16} className="text-gray-300 dark:text-gray-700 flex-shrink-0 mt-0.5" />
                        )}
                        <span>{feat.text}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-6 pt-0">
                  {isCurrent && !isCurrentExpired ? (
                    <Button
                      disabled
                      className="w-full bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-semibold cursor-default"
                    >
                      <CheckCircle2 size={16} className="mr-1.5 text-green-500" />
                      Current Plan
                    </Button>
                  ) : plan.id === "Free" ? (
                    currentPlanName !== "Free" ? (
                      <Button
                        variant="outline"
                        onClick={() => handleDowngrade("Free")}
                        disabled={isProcessing}
                        className="w-full font-semibold border-amber-400 text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/40 cursor-pointer"
                      >
                        <ArrowDownCircle size={15} className="mr-1.5" />
                        {isProcessing ? "Switching..." : "Downgrade to Free"}
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        disabled
                        className="w-full font-semibold"
                      >
                        Default Plan
                      </Button>
                    )
                  ) : !isCurrentExpired && (PLAN_RANK[plan.id] ?? 0) < (PLAN_RANK[currentPlanName] ?? 0) ? (
                    <Button
                      variant="outline"
                      onClick={() => handleDowngrade(plan.id)}
                      disabled={isProcessing}
                      className="w-full font-semibold border-amber-400 text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/40 cursor-pointer"
                    >
                      <ArrowDownCircle size={15} className="mr-1.5" />
                      {isProcessing ? "Switching..." : `Downgrade to ${plan.name}`}
                    </Button>
                  ) : (
                    <Button
                      onClick={() => handleCheckout(plan.id)}
                      disabled={isProcessing}
                      className={`w-full font-semibold cursor-pointer shadow-md ${plan.popular
                          ? "bg-red-600 hover:bg-red-700 text-white shadow-red-600/30"
                          : "bg-gray-900 hover:bg-black text-white dark:bg-white dark:hover:bg-gray-100 dark:text-gray-900"
                        }`}
                    >
                      {isProcessing ? (
                        <div className="flex items-center gap-2">
                          <RefreshCw size={14} className="animate-spin" />
                          Processing...
                        </div>
                      ) : isCurrent && isCurrentExpired ? (
                        <div className="flex items-center gap-1.5">
                          <RefreshCw size={15} />
                          Renew with Razorpay
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <CreditCard size={15} />
                          Upgrade with Razorpay
                        </div>
                      )}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Full Feature Comparison Matrix Table */}
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 sm:p-8 shadow-sm">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-6 flex items-center gap-2">
            <Zap className="text-red-500" size={22} />
            Complete Feature Comparison Matrix
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-800 text-xs uppercase tracking-wider text-gray-500">
                  <th className="py-3 px-4">Feature Benefit</th>
                  <th className="py-3 px-4">Free</th>
                  <th className="py-3 px-4">Bronze</th>
                  <th className="py-3 px-4 text-red-600 font-bold">Silver</th>
                  <th className="py-3 px-4 text-amber-600 font-bold">Gold VIP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-xs sm:text-sm">
                <tr>
                  <td className="py-3.5 px-4 font-medium">Daily Download Quota</td>
                  <td className="py-3.5 px-4 text-gray-600">1 video / day</td>
                  <td className="py-3.5 px-4 font-semibold text-amber-700">5 videos / day</td>
                  <td className="py-3.5 px-4 font-semibold text-blue-600">15 videos / day</td>
                  <td className="py-3.5 px-4 font-extrabold text-amber-600">50 videos / day</td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 font-medium">Maximum Video Streaming Quality</td>
                  <td className="py-3.5 px-4 text-gray-600">480p SD</td>
                  <td className="py-3.5 px-4 text-gray-700">720p HD</td>
                  <td className="py-3.5 px-4 font-bold text-red-600">1080p Full HD</td>
                  <td className="py-3.5 px-4 font-bold text-amber-600">1080p Ultra HD</td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 font-medium">Simultaneous Streaming Devices</td>
                  <td className="py-3.5 px-4 text-gray-600">1 device</td>
                  <td className="py-3.5 px-4 text-gray-700">2 devices</td>
                  <td className="py-3.5 px-4 text-gray-700">3 devices</td>
                  <td className="py-3.5 px-4 font-bold text-gray-900 dark:text-white">5 devices</td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 font-medium">Ad-Free Viewing Experience</td>
                  <td className="py-3.5 px-4 text-gray-400">—</td>
                  <td className="py-3.5 px-4 text-green-600 font-semibold">Included</td>
                  <td className="py-3.5 px-4 text-green-600 font-semibold">Included</td>
                  <td className="py-3.5 px-4 text-green-600 font-semibold">Included</td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 font-medium">Exclusive Courses & Workshops</td>
                  <td className="py-3.5 px-4 text-gray-400">—</td>
                  <td className="py-3.5 px-4 text-gray-400">—</td>
                  <td className="py-3.5 px-4 text-gray-400">—</td>
                  <td className="py-3.5 px-4 text-amber-600 font-bold">Full Access</td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 font-medium">Priority Download Bandwidth</td>
                  <td className="py-3.5 px-4 text-gray-600">Standard</td>
                  <td className="py-3.5 px-4 text-gray-700">Fast</td>
                  <td className="py-3.5 px-4 font-semibold text-blue-600">High-Speed</td>
                  <td className="py-3.5 px-4 font-bold text-amber-600">Ultra-Fast VIP</td>
                </tr>
                <tr>
                  <td className="py-3.5 px-4 font-medium">Automatic 24-Hour Re-Download Grace</td>
                  <td className="py-3.5 px-4 text-green-600">Included</td>
                  <td className="py-3.5 px-4 text-green-600">Included</td>
                  <td className="py-3.5 px-4 text-green-600">Included</td>
                  <td className="py-3.5 px-4 text-green-600">Included</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Billing History & Invoice Records */}
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <FileText className="text-blue-500" size={22} />
              Billing History & Tax Invoices
            </h2>
            <Button
              variant="outline"
              size="sm"
              onClick={loadData}
              className="text-xs"
            >
              <RefreshCw size={13} className="mr-1.5" /> Refresh
            </Button>
          </div>

          {billingHistory.length === 0 ? (
            <div className="text-center py-10 text-gray-500 text-sm border border-dashed border-gray-200 dark:border-gray-800 rounded-xl">
              No transactions recorded yet. When you upgrade using Razorpay, your receipts will be safely archived here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-gray-800 text-xs uppercase tracking-wider text-gray-500">
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Plan & Cycle</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Payment ID</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-xs sm:text-sm">
                  {billingHistory.map((item) => (
                    <tr key={item._id} className="hover:bg-gray-50/50 dark:hover:bg-gray-800/30">
                      <td className="py-3 px-4 font-mono font-semibold text-gray-900 dark:text-white">
                        {item.invoiceNumber}
                      </td>
                      <td className="py-3 px-4 text-gray-600 dark:text-gray-400">
                        {new Date(item.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 font-medium text-gray-800 dark:text-gray-200 capitalize">
                        {item.plan} ({item.billingCycle})
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-gray-900 dark:text-white">
                        ₹{item.amount}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-gray-500">
                        {item.paymentId}
                      </td>
                      <td className="py-3 px-4">
                        {item.paymentStatus === "failed" ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 bg-red-100 dark:bg-red-950 dark:text-red-300 px-2 py-0.5 rounded-full">
                            <XCircle size={12} /> Failed
                          </span>
                        ) : item.paymentStatus === "cancelled" ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-100 dark:bg-amber-950 dark:text-amber-300 px-2 py-0.5 rounded-full">
                            <AlertTriangle size={12} /> Cancelled
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-green-700 bg-green-100 dark:bg-green-950 dark:text-green-300 px-2 py-0.5 rounded-full">
                            <CheckCircle2 size={12} /> Paid
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {item.paymentStatus === "completed" || !item.paymentStatus ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setActiveInvoice(item)}
                            className="text-xs text-blue-600 hover:text-blue-700"
                          >
                            <FileText size={14} className="mr-1" /> View Invoice
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleCheckout(item.plan)}
                            className="text-xs text-amber-600 hover:text-amber-700"
                          >
                            <RefreshCw size={14} className="mr-1" /> Retry Payment
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Razorpay Test Gateway Modal (Fallback / Sandbox Testing) */}
      {testGatewayModal && user?._id && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="relative w-full max-w-md bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-800 p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-red-100 dark:bg-red-950/60 text-red-600">
                  <CreditCard size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 dark:text-white text-base">
                    Razorpay Test Payment Simulator
                  </h3>
                  <p className="text-xs text-gray-500">
                    {testGatewayModal.planId} Plan ({billingCycle})
                  </p>
                </div>
              </div>
              <span className="font-mono font-black text-lg text-gray-900 dark:text-white">
                ₹{testGatewayModal.orderData.amountInRupees}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800/60 text-xs text-gray-600 dark:text-gray-300 space-y-1">
              <p>
                <strong>Order ID:</strong>{" "}
                <span className="font-mono">{testGatewayModal.orderData.orderId}</span>
              </p>
              <p>
                <strong>Account:</strong> {user.email || user.name}
              </p>
            </div>

            <div className="space-y-2.5">
              <Button
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs py-2.5"
                onClick={async () => {
                  const paymentId = `pay_test_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                  await executePaymentVerification(
                    {
                      userId: user._id,
                      orderId: testGatewayModal.orderData.orderId,
                      paymentId,
                      signature: "",
                      plan: testGatewayModal.planId,
                      billingCycle,
                      amountInRupees: testGatewayModal.orderData.amountInRupees,
                    },
                    false
                  );
                }}
              >
                <CheckCircle2 size={15} className="mr-1.5" /> Complete Test Payment & Activate
              </Button>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs text-red-600 border-red-200 hover:bg-red-50 dark:border-red-900"
                  onClick={async () => {
                    await logPaymentAttemptOutcome(
                      testGatewayModal.orderData,
                      testGatewayModal.planId,
                      "failed",
                      "Simulated bank card decline in Razorpay test gateway."
                    );
                    setTestGatewayModal(null);
                    setProcessingPlan(null);
                    toast.error("Payment declined (simulated failure). Logged to billing history.");
                  }}
                >
                  <XCircle size={13} className="mr-1" /> Simulate Failure
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs text-amber-700 border-amber-300 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300"
                  onClick={async () => {
                    const paymentId = `pay_test_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                    await executePaymentVerification(
                      {
                        userId: user._id,
                        orderId: testGatewayModal.orderData.orderId,
                        paymentId,
                        signature: "",
                        plan: testGatewayModal.planId,
                        billingCycle,
                        amountInRupees: testGatewayModal.orderData.amountInRupees,
                      },
                      true
                    );
                  }}
                >
                  <WifiOff size={13} className="mr-1" /> Simulate Disconnect
                </Button>
              </div>

              <Button
                variant="ghost"
                size="sm"
                className="w-full text-xs text-gray-500"
                onClick={async () => {
                  await logPaymentAttemptOutcome(
                    testGatewayModal.orderData,
                    testGatewayModal.planId,
                    "cancelled",
                    "User cancelled payment at Razorpay test checkout."
                  );
                  setTestGatewayModal(null);
                  setProcessingPlan(null);
                  toast.info("Payment cancelled.");
                }}
              >
                Cancel Checkout
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Invoice Modal */}
      {activeInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="relative w-full max-w-2xl bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-800 p-8 overflow-y-auto max-h-[90vh]">
            <button
              onClick={() => setActiveInvoice(null)}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1"
            >
              <X size={20} />
            </button>

            {/* Printable Content Area */}
            <div id="invoice-printable" className="space-y-6">
              <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-800 pb-6">
                <div>
                  <h2 className="text-2xl font-black text-red-600 tracking-tight">YourTube Entertainment</h2>
                  <p className="text-xs text-gray-500 mt-1">GSTIN: 29AABCU9603R1ZM • support@yourtube.com</p>
                </div>
                <div className="text-right">
                  <span className="text-xs uppercase tracking-widest text-gray-400 font-bold block">Tax Invoice</span>
                  <span className="text-sm font-mono font-bold text-gray-900 dark:text-white">
                    {activeInvoice.invoiceNumber}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="text-gray-400 font-semibold uppercase">Billed To:</p>
                  <p className="font-bold text-gray-900 dark:text-white mt-1">
                    {activeInvoice.customerName || user?.name || "Subscriber"}
                  </p>
                  <p className="text-gray-500">{activeInvoice.customerEmail || user?.email}</p>
                </div>
                <div className="text-right">
                  <p className="text-gray-400 font-semibold uppercase">Transaction Details:</p>
                  <p className="text-gray-600 dark:text-gray-400 mt-1">
                    Date: {new Date(activeInvoice.createdAt).toLocaleDateString()}
                  </p>
                  <p className="text-gray-600 dark:text-gray-400">
                    Payment Gateway: Razorpay Test
                  </p>
                  <p className="text-gray-500 font-mono text-[11px] mt-0.5">
                    Ref ID: {activeInvoice.paymentId}
                  </p>
                </div>
              </div>

              <div className="border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-800 text-gray-500 uppercase tracking-wider font-semibold">
                    <tr>
                      <th className="py-2.5 px-4">Item Description</th>
                      <th className="py-2.5 px-4">Billing Cycle</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="py-3 px-4 font-medium text-gray-900 dark:text-white">
                        YourTube {activeInvoice.plan} Membership Plan
                      </td>
                      <td className="py-3 px-4 capitalize text-gray-600 dark:text-gray-400">
                        {activeInvoice.billingCycle}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-gray-900 dark:text-white">
                        ₹{activeInvoice.amount}
                      </td>
                    </tr>
                  </tbody>
                  <tfoot className="border-t border-gray-200 dark:border-gray-800 font-bold bg-gray-50/50 dark:bg-gray-800/40">
                    <tr>
                      <td colSpan={2} className="py-3 px-4 text-right">Total Paid (Inclusive of Taxes):</td>
                      <td className="py-3 px-4 text-right text-red-600 font-mono text-sm">
                        ₹{activeInvoice.amount}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-xl text-xs text-gray-500 space-y-1">
                <p>
                  <strong>Validity Period:</strong> Active from{" "}
                  {new Date(activeInvoice.startDate).toLocaleDateString()} to{" "}
                  {new Date(activeInvoice.expiresAt).toLocaleDateString()}.
                </p>
                <p>For any billing inquiries or assistance, please reach out to support@yourtube.com.</p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t border-gray-100 dark:border-gray-800">
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.print()}
                className="text-xs"
              >
                <Printer size={14} className="mr-1.5" /> Print Receipt
              </Button>
              <Button
                size="sm"
                onClick={() => setActiveInvoice(null)}
                className="text-xs bg-red-600 hover:bg-red-700 text-white font-semibold"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

