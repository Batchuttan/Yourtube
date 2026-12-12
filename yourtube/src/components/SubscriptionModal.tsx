import React, { useState } from "react";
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
  XCircle,
  WifiOff,
} from "lucide-react";
import { Button } from "./ui/button";
import axiosInstance from "@/lib/axiosinstance";
import { toast } from "sonner";

interface SubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  currentPlan?: string;
  isExpired?: boolean;
  expiresAt?: string | null;
  quotaInfo?: any;
  onPlanUpdated: (updatedUser?: any) => void;
}

const PLANS = [
  {
    id: "Free",
    name: "Free",
    monthlyPrice: 0,
    quarterlyPrice: 0,
    yearlyPrice: 0,
    period: "forever",
    limit: "1 download / day",
    dailyQuota: 1,
    concurrent: 1,
    color: "from-gray-500 to-gray-700",
    badgeColor: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200 border-gray-300",
    features: [
      "1 video download per day",
      "1 simultaneous download",
      "Standard SD streaming (480p)",
      "Daily quota resets at 00:00 UTC",
      "Automatic 24h re-download grace",
    ],
  },
  {
    id: "Bronze",
    name: "Bronze",
    monthlyPrice: 199,
    quarterlyPrice: 499,
    yearlyPrice: 1499,
    period: "/ mo",
    limit: "5 downloads / day",
    dailyQuota: 5,
    concurrent: 2,
    color: "from-amber-600 to-amber-800",
    badgeColor: "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300",
    popular: false,
    features: [
      "5 video downloads per day",
      "2 simultaneous downloads",
      "720p & 1080p streaming unlocked",
      "Ad-free viewing experience",
      "Automatic 24h re-download grace",
    ],
  },
  {
    id: "Silver",
    name: "Silver",
    monthlyPrice: 399,
    quarterlyPrice: 999,
    yearlyPrice: 2999,
    period: "/ mo",
    limit: "15 downloads / day",
    dailyQuota: 15,
    concurrent: 3,
    color: "from-slate-400 to-slate-600",
    badgeColor: "bg-slate-200 text-slate-900 dark:bg-slate-800 dark:text-slate-200 border-slate-400",
    popular: true,
    features: [
      "15 video downloads per day",
      "3 simultaneous downloads",
      "Full HD 1080p streaming",
      "Ad-free + Priority bandwidth",
      "Registered device security lock",
    ],
  },
  {
    id: "Gold",
    name: "Gold",
    monthlyPrice: 799,
    quarterlyPrice: 1999,
    yearlyPrice: 5999,
    period: "/ mo",
    limit: "50 downloads / day",
    dailyQuota: 50,
    concurrent: 5,
    color: "from-yellow-500 via-amber-500 to-yellow-600",
    badgeColor: "bg-yellow-100 text-yellow-900 dark:bg-yellow-950/60 dark:text-yellow-300 border-yellow-400 shadow-sm",
    popular: false,
    features: [
      "50 video downloads per day",
      "5 simultaneous downloads",
      "Ultra Full HD 1080p & premium courses",
      "Priority VIP customer queue",
      "Offline Vault & Audit Log",
    ],
  },
];

const PLAN_RANK: Record<string, number> = { Free: 0, Bronze: 1, Silver: 2, Gold: 3 };

export default function SubscriptionModal({
  isOpen,
  onClose,
  userId,
  currentPlan = "Free",
  isExpired = false,
  expiresAt,
  quotaInfo,
  onPlanUpdated,
}: SubscriptionModalProps) {
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [billingCycle, setBillingCycle] = useState<"monthly" | "quarterly" | "yearly">("monthly");
  const [testCheckoutOrder, setTestCheckoutOrder] = useState<any>(null);

  if (!isOpen) return null;

  const verifyOrderPayment = async (orderData: any, planId: string, simulateNetworkDrop = false) => {
    const paymentId = `pay_test_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let signedSignature = "";
    try {
      const signRes = await axiosInstance.post("/subscription/test-sign", {
        orderId: orderData.orderId,
        paymentId,
      });
      signedSignature = signRes.data.signature;
    } catch { }

    const pendingPayload = {
      userId,
      orderId: orderData.orderId,
      paymentId,
      signature: signedSignature,
      plan: planId,
      billingCycle,
      amountInRupees: orderData.amountInRupees,
      timestamp: Date.now(),
    };

    try {
      if (typeof window !== "undefined") {
        localStorage.setItem("yourtube_pending_payment", JSON.stringify(pendingPayload));
      }

      if (simulateNetworkDrop) {
        throw new Error("Simulated network interruption during payment confirmation");
      }

      toast.loading("Verifying your payment securely...", { id: "modal-verify" });
      const verifyRes = await axiosInstance.post("/subscription/verify-payment", pendingPayload);
      toast.dismiss("modal-verify");
      if (typeof window !== "undefined") {
        localStorage.removeItem("yourtube_pending_payment");
      }
      if (verifyRes.data.success) {
        toast.success(`${planId} plan activated! Invoice #${verifyRes.data.invoiceNumber}`);
        setTestCheckoutOrder(null);
        onPlanUpdated(verifyRes.data.user);
        setTimeout(() => onClose(), 500);
      }
    } catch (e: any) {
      toast.dismiss("modal-verify");
      if (simulateNetworkDrop || !e.response) {
        toast.error(
          "Network interrupted while confirming payment! Your pending confirmation was saved and can be retried."
        );
      } else {
        toast.error(e.response?.data?.message || "Payment verification failed");
      }
    } finally {
      setLoadingPlan(null);
      setTestCheckoutOrder(null);
    }
  };

  const recordAttemptOutcome = async (
    orderData: any,
    planId: string,
    status: "failed" | "cancelled",
    reason: string
  ) => {
    try {
      await axiosInstance.post("/subscription/record-failure", {
        userId,
        orderId: orderData?.orderId,
        plan: planId,
        billingCycle,
        status,
        reason,
      });
    } catch { }
  };

  const handleDowngrade = async (targetPlan: string) => {
    if (!userId) return;
    const confirmed = window.confirm(
      targetPlan === "Free"
        ? "Cancel paid subscription and downgrade to the Free plan (1 download/day)?"
        : `Switch your plan from ${currentPlan} down to ${targetPlan}?`
    );
    if (!confirmed) return;

    try {
      setLoadingPlan(targetPlan);
      const res = await axiosInstance.post("/subscription/downgrade", {
        userId,
        targetPlan,
      });
      if (res.data.success) {
        toast.success(res.data.message);
        onPlanUpdated(res.data.user);
        setTimeout(() => onClose(), 400);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to downgrade plan");
    } finally {
      setLoadingPlan(null);
    }
  };

  const handleSelectPlan = async (planId: string, simulateExpireFlag = false) => {
    if (!userId) {
      toast.error("Please sign in to manage your subscription.");
      return;
    }

    if (simulateExpireFlag) {
      try {
        setLoadingPlan(planId);
        const res = await axiosInstance.post("/download/plan/update", {
          userId,
          plan: planId,
          simulateExpired: true,
        });
        if (res.status === 200) {
          toast.warning(`Simulated expired subscription for ${planId} plan.`);
          onPlanUpdated(res.data.user);
          setTimeout(() => onClose(), 600);
        }
      } catch (err: any) {
        toast.error("Failed to simulate expired status");
      } finally {
        setLoadingPlan(null);
      }
      return;
    }

    if (!isExpired && (PLAN_RANK[planId] ?? 0) < (PLAN_RANK[currentPlan] ?? 0)) {
      await handleDowngrade(planId);
      return;
    }

    if (planId === "Free") {
      toast.info("You already have access to the Free plan.");
      return;
    }

    try {
      setLoadingPlan(planId);
      const orderRes = await axiosInstance.post("/subscription/create-order", {
        userId,
        plan: planId,
        billingCycle,
      });

      const orderData = orderRes.data;

      const options = {
        key: orderData.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "rzp_test_YourTube100pctKey",
        amount: orderData.amount,
        currency: "INR",
        name: "YourTube Subscription",
        description: `${planId} Plan (${billingCycle}) - Premium Membership`,
        order_id: orderData.orderId,
        theme: { color: "#dc2626" },
        handler: async function (response: any) {
          try {
            toast.loading("Verifying your payment securely...", { id: "modal-verify" });
            const verifyRes = await axiosInstance.post("/subscription/verify-payment", {
              userId,
              orderId: response.razorpay_order_id || orderData.orderId,
              paymentId: response.razorpay_payment_id || `pay_test_${Date.now()}`,
              signature: response.razorpay_signature || "test_signature_valid",
              plan: planId,
              billingCycle,
            });
            toast.dismiss("modal-verify");
            if (verifyRes.data.success) {
              toast.success(`${planId} plan activated! Invoice #${verifyRes.data.invoiceNumber}`);
              onPlanUpdated(verifyRes.data.user);
              setTimeout(() => onClose(), 500);
            }
          } catch (e: any) {
            toast.dismiss("modal-verify");
            toast.error(e.response?.data?.message || "Payment verification failed");
          } finally {
            setLoadingPlan(null);
          }
        },
        modal: {
          ondismiss: async function () {
            await recordAttemptOutcome(orderData, planId, "cancelled", "Checkout closed before payment completion.");
            setLoadingPlan(null);
            toast.info("Payment cancelled. No charges were made.");
          },
        },
      };

      if (orderData.mode !== "test_simulator" && typeof window !== "undefined" && (window as any).Razorpay) {
        const rzp = new (window as any).Razorpay(options);
        rzp.on("payment.failed", async function (response: any) {
          await recordAttemptOutcome(
            orderData,
            planId,
            "failed",
            response?.error?.description || "Transaction declined by issuer."
          );
          setLoadingPlan(null);
          toast.error(`Payment failed: ${response.error?.description || "Transaction declined"}`);
        });
        rzp.open();
      } else {
        setTestCheckoutOrder({ orderData, planId });
      }
    } catch (err: any) {
      console.error("Error creating subscription order:", err);
      toast.error(err.response?.data?.message || "Failed to initiate payment gateway");
      setLoadingPlan(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-5xl bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-800 overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start sm:items-center justify-between p-4 sm:p-6 border-b border-gray-100 dark:border-gray-800 bg-gradient-to-r from-gray-50 via-white to-gray-50 dark:from-gray-900 dark:via-gray-850 dark:to-gray-900 gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-red-100 dark:bg-red-950/50 rounded-xl text-red-600 dark:text-red-400 shrink-0">
              <Crown className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg sm:text-2xl font-bold text-gray-900 dark:text-white flex flex-wrap items-center gap-2">
                Subscription & Download Plans
                {currentPlan && (
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded-full font-semibold border ${isExpired
                      ? "bg-red-100 text-red-700 border-red-300 dark:bg-red-950 dark:text-red-300"
                      : "bg-blue-100 text-blue-700 border-blue-300 dark:bg-blue-950 dark:text-blue-300"
                      }`}
                  >
                    Current: {currentPlan} {isExpired ? "(Expired)" : "(Active)"}
                  </span>
                )}
              </h2>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
                Upgrade, downgrade, or renew with Razorpay. Limits reset at 00:00 UTC.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Plan Cards Grid */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1">
          {/* Billing Cycle Selector */}
          <div className="flex justify-center mb-6">
            <div className="bg-gray-100 dark:bg-gray-800 p-1 rounded-full flex items-center gap-1 text-xs font-semibold border border-gray-200 dark:border-gray-700">
              {(["monthly", "quarterly", "yearly"] as const).map((cycle) => (
                <button
                  key={cycle}
                  onClick={() => setBillingCycle(cycle)}
                  className={`px-3 sm:px-4 py-1.5 rounded-full capitalize transition-all cursor-pointer ${billingCycle === cycle
                      ? "bg-white dark:bg-gray-900 text-gray-900 dark:text-white shadow-sm"
                      : "text-gray-500 hover:text-gray-900 dark:hover:text-white"
                    }`}
                >
                  {cycle}
                  {cycle === "quarterly" && <span className="ml-1 text-[10px] text-emerald-600 font-bold">-15%</span>}
                  {cycle === "yearly" && <span className="ml-1 text-[10px] text-amber-600 font-bold">-35%</span>}
                </button>
              ))}
            </div>
          </div>

          {isExpired && (
            <div className="mb-6 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
              <div>
                <h4 className="font-semibold text-amber-900 dark:text-amber-200 text-sm">
                  Your {currentPlan} subscription has expired
                </h4>
                <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                  Downloads are currently restricted. Renew or select any plan below to restore permissions immediately.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {PLANS.map((plan) => {
              const isCurrent = currentPlan === plan.id && !isExpired;
              const isCurrentExpired = currentPlan === plan.id && isExpired;
              const isDowngrade = !isExpired && (PLAN_RANK[plan.id] ?? 0) < (PLAN_RANK[currentPlan] ?? 0);
              const price =
                billingCycle === "yearly"
                  ? plan.yearlyPrice
                  : billingCycle === "quarterly"
                    ? plan.quarterlyPrice
                    : plan.monthlyPrice;

              return (
                <div
                  key={plan.id}
                  className={`relative rounded-xl border flex flex-col justify-between transition-all duration-200 ${plan.popular
                    ? "border-blue-500 dark:border-blue-500 ring-2 ring-blue-500/20 shadow-lg"
                    : isCurrent
                      ? "border-green-500 dark:border-green-600 bg-green-50/20 dark:bg-green-950/10"
                      : "border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700"
                    } p-5 bg-white dark:bg-gray-850`}
                >
                  {plan.popular && (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-[11px] font-bold px-3 py-0.5 rounded-full uppercase tracking-wider shadow">
                      Most Popular
                    </span>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span className={`text-xs px-2.5 py-1 rounded-md font-semibold border ${plan.badgeColor}`}>
                        {plan.name}
                      </span>
                      {isCurrent && (
                        <span className="text-[11px] font-bold text-green-600 dark:text-green-400 flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> Active
                        </span>
                      )}
                    </div>

                    <div className="mb-4">
                      <div className="flex items-baseline gap-1">
                        <span className="text-3xl font-extrabold text-gray-900 dark:text-white font-mono">
                          {price === 0 ? "Free" : `₹${price}`}
                        </span>
                        {price > 0 && (
                          <span className="text-xs text-gray-500 dark:text-gray-400">
                            /{billingCycle === "yearly" ? "yr" : billingCycle === "quarterly" ? "3 mos" : "mo"}
                          </span>
                        )}
                      </div>
                      <div className="mt-2 text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 p-2 rounded-lg flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>{plan.limit}</span>
                      </div>
                    </div>

                    <ul className="space-y-2 mb-6 text-xs text-gray-600 dark:text-gray-300">
                      {plan.features.map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-green-500 mt-0.5 flex-shrink-0" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                    <Button
                      onClick={() => handleSelectPlan(plan.id, false)}
                      disabled={loadingPlan !== null || isCurrent}
                      variant={isCurrent ? "outline" : isDowngrade ? "outline" : plan.popular ? "default" : "secondary"}
                      className={`w-full text-xs font-semibold py-2.5 rounded-lg ${isCurrent
                        ? "border-green-500 text-green-600 dark:text-green-400"
                        : isDowngrade
                          ? "border-amber-400 text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/40"
                          : plan.popular
                            ? "bg-blue-600 hover:bg-blue-700 text-white"
                            : "bg-gray-900 hover:bg-gray-800 text-white dark:bg-gray-100 dark:hover:bg-white dark:text-gray-900"
                        }`}
                    >
                      {loadingPlan === plan.id ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : isCurrent ? (
                        "Current Plan"
                      ) : isCurrentExpired ? (
                        "Renew Plan"
                      ) : isDowngrade ? (
                        `Downgrade to ${plan.name}`
                      ) : (
                        `Upgrade to ${plan.name}`
                      )}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Interactive Razorpay Test Gateway Simulator (Fallback when offline/sandboxed) */}
          {testCheckoutOrder && (
            <div className="mt-6 p-5 rounded-xl border-2 border-blue-500 bg-blue-50/60 dark:bg-blue-950/30 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm text-gray-900 dark:text-white">
                  <CreditCard className="w-4 h-4 text-blue-600" />
                  <span>Razorpay Test Payment Simulator — {testCheckoutOrder.planId} ({billingCycle})</span>
                </div>
                <span className="font-mono font-bold text-sm text-blue-700 dark:text-blue-300">
                  ₹{testCheckoutOrder.orderData.amountInRupees}
                </span>
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-300">
                Order ID: <code className="font-mono">{testCheckoutOrder.orderData.orderId}</code>. Choose a test payment scenario:
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  onClick={() => verifyOrderPayment(testCheckoutOrder.orderData, testCheckoutOrder.planId, false)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                >
                  <Check className="w-3.5 h-3.5 mr-1" /> Pay & Activate Now
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    await recordAttemptOutcome(
                      testCheckoutOrder.orderData,
                      testCheckoutOrder.planId,
                      "failed",
                      "Simulated bank card decline in Razorpay test checkout."
                    );
                    toast.error("Payment failed (simulated card decline). Attempt logged in billing history.");
                    setTestCheckoutOrder(null);
                    setLoadingPlan(null);
                  }}
                  className="text-xs text-red-600 border-red-300 hover:bg-red-50"
                >
                  <XCircle className="w-3.5 h-3.5 mr-1" /> Simulate Payment Failure
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => verifyOrderPayment(testCheckoutOrder.orderData, testCheckoutOrder.planId, true)}
                  className="text-xs text-amber-700 border-amber-300 hover:bg-amber-50"
                >
                  <WifiOff className="w-3.5 h-3.5 mr-1" /> Simulate Network Interruption
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    await recordAttemptOutcome(
                      testCheckoutOrder.orderData,
                      testCheckoutOrder.planId,
                      "cancelled",
                      "User cancelled test checkout."
                    );
                    toast.info("Payment cancelled by user.");
                    setTestCheckoutOrder(null);
                    setLoadingPlan(null);
                  }}
                  className="text-xs"
                >
                  Cancel Checkout
                </Button>
              </div>
            </div>
          )}

          {/* Testing Edge Cases Controls */}
          <div className="mt-8 p-4 rounded-xl border border-dashed border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-850/50">
            <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-purple-500" />
              Edge Case & Simulation Testing Controls
            </h4>
            <p className="text-xs text-gray-500 mb-3">
              Use these buttons to test download restriction behaviors, such as expired subscriptions or plan transitions.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                className="text-xs text-red-600 border-red-200 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950/40"
                onClick={() => handleSelectPlan(currentPlan === "Free" ? "Bronze" : currentPlan, true)}
                disabled={loadingPlan !== null}
              >
                <AlertTriangle className="w-3 h-3 mr-1" />
                Simulate Expired Subscription
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="text-xs text-green-600 border-green-200 hover:bg-green-50 dark:border-green-900 dark:hover:bg-green-950/40"
                onClick={() => handleSelectPlan(currentPlan === "Free" ? "Bronze" : currentPlan, false)}
                disabled={loadingPlan !== null}
              >
                <Check className="w-3 h-3 mr-1" />
                Restore / Renew Active Subscription
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
