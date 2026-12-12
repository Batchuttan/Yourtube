import React, { useState, useEffect } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import {
  User,
  CreditCard,
  Download,
  ShieldCheck,
  Sliders,
  Palette,
  Check,
  Crown,
  ExternalLink,
  Clock,
  Smartphone,
  Laptop,
  Trash2,
  AlertCircle,
  Calendar,
  ChevronRight,
  Shield,
  HelpCircle,
  FileText,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useUser, getIstCalculatedTheme } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import SubscriptionModal from "@/components/SubscriptionModal";

type SettingsTab =
  | "account"
  | "purchases"
  | "downloads"
  | "security"
  | "playback"
  | "appearance"
  | "help";

export default function SettingsPage() {
  const router = useRouter();
  const { user, login } = useUser();
  const [activeTab, setActiveTab] = useState<SettingsTab>("account");

  // Tab synchronization from query parameter
  useEffect(() => {
    if (router.query.tab) {
      const tab = router.query.tab as SettingsTab;
      if (
        [
          "account",
          "purchases",
          "downloads",
          "security",
          "playback",
          "appearance",
          "help",
        ].includes(tab)
      ) {
        setActiveTab(tab);
      }
    }
  }, [router.query.tab]);

  // Settings State
  const [loading, setLoading] = useState(false);
  const [threshold, setThreshold] = useState<number>(user?.completionThreshold || 90);
  const [thresholdSaved, setThresholdSaved] = useState(false);

  // Subscriptions & Purchases State
  const [billingCycle, setBillingCycle] = useState<"monthly" | "quarterly" | "yearly">("monthly");
  const [isSubModalOpen, setIsSubModalOpen] = useState(false);
  const [billingHistory, setBillingHistory] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Downloads State
  const [quotaInfo, setQuotaInfo] = useState<any>(null);
  const [recentDownloads, setRecentDownloads] = useState<any[]>([]);

  // Security State
  const [loginHistory, setLoginHistory] = useState<any[]>([]);
  const [trustedDevices, setTrustedDevices] = useState<any[]>([]);

  // Fetch contextual tab data
  useEffect(() => {
    if (!user?._id) return;

    if (activeTab === "purchases" || activeTab === "account") {
      setLoadingHistory(true);
      axiosInstance
        .get(`/subscription/billing-history/${user._id}`)
        .then((res) => setBillingHistory(res.data || []))
        .catch(() => { })
        .finally(() => setLoadingHistory(false));
    }

    if (activeTab === "downloads") {
      axiosInstance
        .get(`/download/history/${user._id}`)
        .then((res) => {
          setRecentDownloads(res.data.history || res.data.downloads || []);
          setQuotaInfo(res.data.quotaInfo || res.data.quota || null);
        })
        .catch(() => { });
    }

    if (activeTab === "security") {
      axiosInstance
        .get(`/user/${user._id}`)
        .then((res) => {
          const doc = res.data.result || res.data;
          setLoginHistory(doc.loginHistory || []);
          setTrustedDevices(doc.trustedDevices || []);
        })
        .catch(() => { });
    }
  }, [activeTab, user?._id]);

  if (!user) {
    return (
      <main className="flex-1 p-8 flex flex-col items-center justify-center min-h-[70vh]">
        <div className="text-center max-w-md">
          <User className="w-16 h-16 mx-auto mb-4 text-gray-400" />
          <h2 className="text-2xl font-bold mb-2">Sign in to view settings</h2>
          <p className="text-gray-500 mb-6 text-sm">
            Manage your account, memberships, download quotas, and privacy preferences.
          </p>
          <Button asChild className="bg-blue-600 hover:bg-blue-700 text-white">
            <Link href="/">Go to Home</Link>
          </Button>
        </div>
      </main>
    );
  }

  // Theme Update
  const toggleTheme = async (newTheme: string) => {
    setLoading(true);
    try {
      const res = await axiosInstance.patch(`/user/theme/${user._id}`, {
        theme: newTheme,
      });
      const effective =
        newTheme === "system" ? getIstCalculatedTheme() : newTheme;
      login(res.data, effective);
    } catch (error) {
      console.error("Failed to update theme", error);
    } finally {
      setLoading(false);
    }
  };

  // Watch Threshold Update
  const handleThresholdSave = async (val: number) => {
    setLoading(true);
    try {
      const res = await axiosInstance.patch(`/user/threshold/${user._id}`, {
        threshold: val,
      });
      login(res.data);
      setThresholdSaved(true);
      setTimeout(() => setThresholdSaved(false), 2500);
    } catch (error) {
      console.error("Failed to update threshold", error);
    } finally {
      setLoading(false);
    }
  };

  // Revoke Trusted Device
  const handleRevokeDevice = async (deviceObjectId: string) => {
    try {
      await axiosInstance.delete(`/user/trusted-device/${user._id}/${deviceObjectId}`);
      setTrustedDevices((prev) => prev.filter((d) => d._id !== deviceObjectId));
    } catch (err) {
      console.error("Failed to revoke device:", err);
    }
  };

  const selectedMode = user.theme || "system";
  const currentPlan = user.subscription?.plan || "Free";
  const isPaid = currentPlan !== "Free" && user.subscription?.status === "active";

  const tabs = [
    { id: "account", label: "Account", icon: User },
    { id: "purchases", label: "Purchases and memberships", icon: CreditCard },
    { id: "downloads", label: "Downloads & Quotas", icon: Download },
    { id: "security", label: "Privacy & Security", icon: ShieldCheck },
    { id: "playback", label: "Playback and performance", icon: Sliders },
    { id: "appearance", label: "Appearance & Location", icon: Palette },
    { id: "help", label: "Help & Support", icon: HelpCircle },
  ];

  return (
    <div className="flex-1 min-h-screen bg-white dark:bg-[#0f0f0f] text-gray-900 dark:text-[#f1f1f1]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col md:flex-row gap-8">
        {/* ========================================================= */}
        {/* LEFT SIDEBAR: YOUTUBE AUTHENTIC SETTINGS TABS             */}
        {/* ========================================================= */}
        <aside className="w-full md:w-64 shrink-0">
          <div className="sticky top-6">
            <h1 className="text-xl font-bold px-3 pb-4 mb-2 border-b dark:border-gray-800">
              Settings
            </h1>
            <nav className="space-y-1">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setActiveTab(tab.id as SettingsTab);
                      router.push(`/settings?tab=${tab.id}`, undefined, { shallow: true });
                    }}
                    className={`w-full flex items-center gap-3.5 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors text-left cursor-pointer ${isActive
                      ? "bg-gray-100 dark:bg-[#272727] text-gray-900 dark:text-white font-semibold"
                      : "text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-[#1f1f1f] hover:text-gray-900 dark:hover:text-white"
                      }`}
                  >
                    <Icon size={18} className={isActive ? "text-red-600 dark:text-red-500" : "text-gray-500"} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* ========================================================= */}
        {/* RIGHT CONTENT PANE                                        */}
        {/* ========================================================= */}
        <main className="flex-1 min-w-0 max-w-4xl">
          {/* ------------------------------------------------------- */}
          {/* TAB 1: ACCOUNT                                          */}
          {/* ------------------------------------------------------- */}
          {activeTab === "account" && (
            <div className="space-y-8 animate-in fade-in">
              <div>
                <h2 className="text-2xl font-bold mb-1">Account</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Manage your channel identity, account details, and subscription overview.
                </p>
              </div>

              {/* Channel Profile Card */}
              <div className="p-6 rounded-2xl border border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-[#181818] flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <Avatar className="h-16 w-16">
                    <AvatarImage src={user.image} alt={user.name} />
                    <AvatarFallback className="bg-red-600 text-white font-bold text-xl">
                      {user.name?.[0]?.toUpperCase() || "U"}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <h3 className="text-lg font-bold">{user.name || "User"}</h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">{user.email}</p>
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-semibold">
                        {user.channelname ? `@${user.channelname}` : "No channel created"}
                      </span>
                    </div>
                  </div>
                </div>

                {user.channelname ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/channel/${user._id}`}>View channel</Link>
                  </Button>
                ) : (
                  <Button size="sm" onClick={() => router.push("/")}>
                    Create channel
                  </Button>
                )}
              </div>

              {/* Membership Summary Card */}
              <div className="p-6 rounded-2xl border border-amber-500/20 bg-gradient-to-r from-amber-500/5 via-yellow-500/5 to-transparent dark:border-amber-500/30">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-amber-500/20 rounded-xl text-amber-500">
                      <Crown size={22} />
                    </div>
                    <div>
                      <h4 className="font-bold text-base">YourTube Membership</h4>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Current plan: <strong className="text-amber-600 dark:text-amber-400 uppercase">{currentPlan}</strong>
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      setActiveTab("purchases");
                      router.push("/settings?tab=purchases", undefined, { shallow: true });
                    }}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    Manage membership <ChevronRight size={14} />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 bg-white dark:bg-[#202020] rounded-xl border dark:border-gray-800">
                    <span className="text-gray-400 block mb-1">Daily Downloads</span>
                    <span className="font-bold text-sm">
                      {currentPlan === "Gold" ? "50/day" : currentPlan === "Silver" ? "15/day" : currentPlan === "Bronze" ? "5/day" : "1/day"}
                    </span>
                  </div>
                  <div className="p-3 bg-white dark:bg-[#202020] rounded-xl border dark:border-gray-800">
                    <span className="text-gray-400 block mb-1">Streaming Clarity</span>
                    <span className="font-bold text-sm">
                      {isPaid ? "1080p Full HD" : "Up to 720p HD"}
                    </span>
                  </div>
                  <div className="p-3 bg-white dark:bg-[#202020] rounded-xl border dark:border-gray-800">
                    <span className="text-gray-400 block mb-1">Status</span>
                    <span className={`font-bold text-sm capitalize ${isPaid ? "text-emerald-500" : "text-gray-400"}`}>
                      {user.subscription?.status || "Free tier"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ------------------------------------------------------- */}
          {/* TAB 2: PURCHASES AND MEMBERSHIPS                        */}
          {/* ------------------------------------------------------- */}
          {activeTab === "purchases" && (
            <div className="space-y-8 animate-in fade-in">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold mb-1">Purchases and memberships</h2>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Upgrade to Bronze, Silver, or Gold to unlock higher daily download limits and 1080p Full HD streaming.
                  </p>
                </div>

                <Button asChild className="bg-amber-500 hover:bg-amber-600 text-black font-semibold text-xs shadow-md">
                  <Link href="/subscription" className="flex items-center gap-1.5">
                    <Crown size={14} /> Full Plan Hub
                  </Link>
                </Button>
              </div>

              {/* Billing Cycle Switcher */}
              <div className="flex justify-center">
                <div className="bg-gray-100 dark:bg-[#212121] p-1 rounded-full flex items-center gap-1 text-xs font-semibold border dark:border-gray-800">
                  <button
                    onClick={() => setBillingCycle("monthly")}
                    className={`px-4 py-1.5 rounded-full transition-all cursor-pointer ${billingCycle === "monthly"
                      ? "bg-white dark:bg-[#383838] text-gray-900 dark:text-white shadow-sm"
                      : "text-gray-500 hover:text-gray-900 dark:hover:text-white"
                      }`}
                  >
                    Monthly
                  </button>
                  <button
                    onClick={() => setBillingCycle("quarterly")}
                    className={`px-4 py-1.5 rounded-full transition-all flex items-center gap-1.5 cursor-pointer ${billingCycle === "quarterly"
                      ? "bg-white dark:bg-[#383838] text-gray-900 dark:text-white shadow-sm"
                      : "text-gray-500 hover:text-gray-900 dark:hover:text-white"
                      }`}
                  >
                    Quarterly <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-1.5 py-0.2 rounded font-bold">15% OFF</span>
                  </button>
                  <button
                    onClick={() => setBillingCycle("yearly")}
                    className={`px-4 py-1.5 rounded-full transition-all flex items-center gap-1.5 cursor-pointer ${billingCycle === "yearly"
                      ? "bg-white dark:bg-[#383838] text-gray-900 dark:text-white shadow-sm"
                      : "text-gray-500 hover:text-gray-900 dark:hover:text-white"
                      }`}
                  >
                    Yearly <span className="text-[10px] bg-amber-500/20 text-amber-400 px-1.5 py-0.2 rounded font-bold">35% OFF</span>
                  </button>
                </div>
              </div>

              {/* Plan Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {[
                  {
                    name: "Bronze",
                    price: billingCycle === "monthly" ? "₹199" : billingCycle === "quarterly" ? "₹499" : "₹1,499",
                    period: billingCycle === "monthly" ? "/month" : billingCycle === "quarterly" ? "/3 months" : "/year",
                    downloads: "5 downloads/day",
                    features: ["5 Videos Daily Download", "HD Streaming (720p)", "2 Devices Registered", "Standard Support"],
                  },
                  {
                    name: "Silver",
                    price: billingCycle === "monthly" ? "₹399" : billingCycle === "quarterly" ? "₹999" : "₹2,999",
                    period: billingCycle === "monthly" ? "/month" : billingCycle === "quarterly" ? "/3 months" : "/year",
                    downloads: "15 downloads/day",
                    popular: true,
                    features: ["15 Videos Daily Download", "Full HD 1080p Streaming", "Priority Content Access", "3 Devices Registered", "24/7 Support"],
                  },
                  {
                    name: "Gold",
                    price: billingCycle === "monthly" ? "₹799" : billingCycle === "quarterly" ? "₹1,999" : "₹5,999",
                    period: billingCycle === "monthly" ? "/month" : billingCycle === "quarterly" ? "/3 months" : "/year",
                    downloads: "50 downloads/day",
                    features: ["50 Videos Daily Download", "Full HD 1080p + 60fps", "Exclusive Premium Courses", "Unlimited Devices", "Dedicated VIP Concierge"],
                  },
                ].map((plan) => {
                  const isCurrent = currentPlan.toLowerCase() === plan.name.toLowerCase() && isPaid;
                  return (
                    <div
                      key={plan.name}
                      className={`relative p-5 rounded-2xl border flex flex-col justify-between transition-all ${plan.popular
                        ? "border-amber-500 bg-amber-500/5 dark:bg-amber-500/10 shadow-lg"
                        : "border-gray-200 dark:border-gray-800 bg-white dark:bg-[#1a1a1a]"
                        }`}
                    >
                      {plan.popular && (
                        <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-amber-500 text-black text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                          Most Popular
                        </div>
                      )}
                      <div>
                        <h4 className="text-lg font-bold mb-1">{plan.name}</h4>
                        <div className="flex items-baseline gap-1 mb-2">
                          <span className="text-2xl font-black">{plan.price}</span>
                          <span className="text-xs text-gray-500">{plan.period}</span>
                        </div>
                        <p className="text-xs text-amber-600 dark:text-amber-400 font-semibold mb-4">
                          {plan.downloads}
                        </p>
                        <ul className="space-y-2 text-xs mb-6">
                          {plan.features.map((feat, idx) => (
                            <li key={idx} className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
                              <Check size={14} className="text-emerald-500 shrink-0" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <Button
                        disabled={isCurrent}
                        onClick={() => setIsSubModalOpen(true)}
                        className={`w-full text-xs font-bold rounded-lg py-2 cursor-pointer ${isCurrent
                          ? "bg-emerald-600 text-white cursor-default opacity-90"
                          : plan.popular
                            ? "bg-amber-500 hover:bg-amber-600 text-black"
                            : "bg-gray-900 hover:bg-black text-white dark:bg-white dark:text-black dark:hover:bg-gray-100"
                          }`}
                      >
                        {isCurrent ? "Current Plan" : "Upgrade Plan"}
                      </Button>
                    </div>
                  );
                })}
              </div>

              {/* Billing History Section */}
              <div className="pt-6 border-t dark:border-gray-800">
                <h3 className="text-lg font-bold mb-3 flex items-center gap-2">
                  <FileText size={18} className="text-blue-500" /> Billing History & Invoices
                </h3>
                {loadingHistory ? (
                  <p className="text-xs text-gray-400">Loading billing history...</p>
                ) : billingHistory.length === 0 ? (
                  <p className="text-xs text-gray-400 italic">No past payment transactions recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border dark:border-gray-800">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50 dark:bg-[#1a1a1a] border-b dark:border-gray-800 text-gray-500">
                        <tr>
                          <th className="p-3">Invoice</th>
                          <th className="p-3">Plan</th>
                          <th className="p-3">Amount</th>
                          <th className="p-3">Date</th>
                          <th className="p-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y dark:divide-gray-800">
                        {billingHistory.map((item) => (
                          <tr key={item._id} className="hover:bg-gray-50/50 dark:hover:bg-[#181818]">
                            <td className="p-3 font-mono font-semibold">{item.invoiceNumber || "INV-2026"}</td>
                            <td className="p-3 font-semibold">{item.plan} ({item.billingCycle})</td>
                            <td className="p-3">₹{item.amount}</td>
                            <td className="p-3 text-gray-500">{new Date(item.startDate).toLocaleDateString()}</td>
                            <td className="p-3">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${item.paymentStatus === "failed"
                                    ? "bg-red-500/20 text-red-500"
                                    : item.paymentStatus === "cancelled"
                                      ? "bg-amber-500/20 text-amber-500"
                                      : "bg-emerald-500/20 text-emerald-400"
                                  }`}
                              >
                                {item.paymentStatus}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ------------------------------------------------------- */}
          {/* TAB 3: DOWNLOADS & QUOTAS                               */}
          {/* ------------------------------------------------------- */}
          {activeTab === "downloads" && (
            <div className="space-y-8 animate-in fade-in">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold mb-1">Downloads & Daily Quotas</h2>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Track your daily video download quota, registered devices, and offline access records.
                  </p>
                </div>
                <Button asChild variant="outline" size="sm" className="text-xs">
                  <Link href="/downloads">View Downloads Page</Link>
                </Button>
              </div>

              {/* Quota Progress Meter */}
              <div className="p-6 rounded-2xl border dark:border-gray-800 bg-gray-50 dark:bg-[#181818]">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                    Today's Download Allowance
                  </span>
                  <span className="text-xs font-mono text-gray-400">
                    Resets at 00:00:00 UTC
                  </span>
                </div>

                <div className="flex items-baseline gap-2 mb-3">
                  <span className="text-3xl font-black text-blue-600 dark:text-blue-400">
                    {quotaInfo?.remainingQuota ?? (isPaid ? 15 : 1)}
                  </span>
                  <span className="text-sm text-gray-500">
                    downloads left of {quotaInfo?.dailyQuotaLimit ?? (isPaid ? 15 : 1)} daily quota
                  </span>
                </div>

                <div className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full transition-all"
                    style={{
                      width: `${Math.min(
                        100,
                        (((quotaInfo?.dailyQuotaLimit || 1) - (quotaInfo?.remainingQuota || 0)) /
                          (quotaInfo?.dailyQuotaLimit || 1)) *
                        100
                      )}%`,
                    }}
                  />
                </div>
              </div>

              {/* Recent Download History */}
              <div>
                <h3 className="text-base font-bold mb-3">Recent Download History</h3>
                {recentDownloads.length === 0 ? (
                  <p className="text-xs text-gray-400 italic">No videos downloaded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {recentDownloads.slice(0, 5).map((dl: any) => (
                      <div
                        key={dl._id}
                        className="p-3 rounded-xl border dark:border-gray-800 bg-white dark:bg-[#181818] flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-3">
                          <Download size={16} className="text-blue-500 shrink-0" />
                          <div>
                            <p className="font-semibold">{dl.videoTitle || "Untitled Video"}</p>
                            <p className="text-[11px] text-gray-400">
                              {new Date(dl.downloadTimestamp).toLocaleString()} • {dl.fileSizeFormatted || "Standard"}
                            </p>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[10px] font-bold uppercase">
                          {dl.downloadStatus}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ------------------------------------------------------- */}
          {/* TAB 4: PRIVACY & SECURITY                               */}
          {/* ------------------------------------------------------- */}
          {activeTab === "security" && (
            <div className="space-y-8 animate-in fade-in">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold mb-1">Your data in YouTube (Security)</h2>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Review active trusted devices, past login attempts, and geo-location audit logs.
                  </p>
                </div>
                <Button asChild variant="outline" size="sm" className="text-xs">
                  <Link href="/security">Full Security Page</Link>
                </Button>
              </div>

              {/* Trusted Devices Section */}
              <div>
                <h3 className="text-base font-bold mb-3 flex items-center gap-2">
                  <Laptop size={18} className="text-emerald-500" /> Trusted Devices ({trustedDevices.length})
                </h3>
                {trustedDevices.length === 0 ? (
                  <p className="text-xs text-gray-400 italic">No trusted devices registered yet.</p>
                ) : (
                  <div className="space-y-2">
                    {trustedDevices.map((device: any) => (
                      <div
                        key={device._id}
                        className="p-3.5 rounded-xl border dark:border-gray-800 bg-white dark:bg-[#181818] flex items-center justify-between text-xs"
                      >
                        <div>
                          <p className="font-semibold">{device.browser || "Web Browser"} on {device.os || "Device"}</p>
                          <p className="text-[11px] text-gray-400">
                            Location: {device.city || "Unknown"}, {device.country || "IN"} • Valid until {new Date(device.expiresOn).toLocaleDateString()}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRevokeDevice(device._id)}
                          className="text-red-500 hover:text-red-600 hover:bg-red-500/10 text-xs h-7"
                        >
                          Revoke
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Login History */}
              <div>
                <h3 className="text-base font-bold mb-3 flex items-center gap-2">
                  <Clock size={18} className="text-blue-500" /> Recent Login Audits (Last 5)
                </h3>
                <div className="space-y-2">
                  {loginHistory.slice(-5).reverse().map((log: any) => (
                    <div
                      key={log._id}
                      className="p-3 rounded-xl border dark:border-gray-800 bg-white dark:bg-[#181818] flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-semibold">{log.browser || "Browser"} • {log.os || "OS"}</p>
                        <p className="text-[11px] text-gray-400">
                          IP: {log.ip} • {log.city}, {log.country} • {new Date(log.timestamp).toLocaleString()}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${log.status === "Success"
                          ? "bg-emerald-500/20 text-emerald-400"
                          : "bg-amber-500/20 text-amber-400"
                          }`}
                      >
                        {log.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ------------------------------------------------------- */}
          {/* TAB 5: PLAYBACK AND PERFORMANCE                         */}
          {/* ------------------------------------------------------- */}
          {activeTab === "playback" && (
            <div className="space-y-8 animate-in fade-in">
              <div>
                <h2 className="text-2xl font-bold mb-1">Playback and performance</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Control video streaming preferences and watch progress completion marks.
                </p>
              </div>

              {/* Watch Completion Threshold Slider */}
              <div className="p-6 rounded-2xl border dark:border-gray-800 bg-gray-50 dark:bg-[#181818]">
                <h3 className="text-base font-bold mb-1">Watch History Completion Percentage</h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-6">
                  Videos will automatically be marked as completed in your watch history once you reach this percentage of playback.
                </p>

                <div className="max-w-md space-y-4">
                  <div className="flex justify-between items-center text-sm font-semibold">
                    <span>Configured Percentage:</span>
                    <span className="px-3 py-1 bg-red-600 text-white rounded-lg font-bold font-mono">
                      {threshold}%
                    </span>
                  </div>

                  <input
                    type="range"
                    min="50"
                    max="100"
                    step="5"
                    value={threshold}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                    onMouseUp={() => handleThresholdSave(threshold)}
                    onTouchEnd={() => handleThresholdSave(threshold)}
                    className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer accent-red-600"
                  />

                  <div className="flex justify-between text-xs text-gray-400 font-mono">
                    <span>50%</span>
                    <span>75%</span>
                    <span>90% (Standard)</span>
                    <span>100%</span>
                  </div>

                  {thresholdSaved && (
                    <p className="text-xs text-emerald-500 font-bold flex items-center gap-1.5 animate-in fade-in">
                      <Check size={14} /> Completion threshold saved to your profile!
                    </p>
                  )}
                </div>
              </div>

              {/* Streaming Clarity Information */}
              <div className="p-6 rounded-2xl border dark:border-gray-800 bg-gray-50 dark:bg-[#181818]">
                <h3 className="text-base font-bold mb-1">Max Streaming Clarity</h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
                  Free members stream up to 480p SD. Bronze unlocks 720p HD, while Silver and Gold unlock Full HD 1080p streaming.
                </p>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-semibold px-3 py-1 rounded bg-gray-200 dark:bg-gray-800">
                    Current Max:{" "}
                    {currentPlan === "Silver" || currentPlan === "Gold"
                      ? "1080p Full HD"
                      : currentPlan === "Bronze"
                        ? "720p HD (Upgrade to Silver for 1080p)"
                        : "480p SD (Upgrade for HD & Full HD)"}
                  </span>
                  {currentPlan !== "Silver" && currentPlan !== "Gold" && (
                    <button
                      onClick={() => setIsSubModalOpen(true)}
                      className="text-xs text-amber-500 hover:underline font-bold cursor-pointer"
                    >
                      Unlock 1080p Full HD
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ------------------------------------------------------- */}
          {/* TAB 6: APPEARANCE & LOCATION                            */}
          {/* ------------------------------------------------------- */}
          {activeTab === "appearance" && (
            <div className="space-y-8 animate-in fade-in">
              <div>
                <h2 className="text-2xl font-bold mb-1">Appearance & Location</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Select your theme preference and geographical region.
                </p>
              </div>

              {/* Theme Selector */}
              <div className="p-6 rounded-2xl border dark:border-gray-800 bg-gray-50 dark:bg-[#181818]">
                <h3 className="text-base font-bold mb-1">Theme Preference</h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-6">
                  <strong>Time-Based (5:00 AM – 12:00 PM IST)</strong> automatically adapts to Light mode in the morning and Dark mode in the evening.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <button
                    disabled={loading}
                    onClick={() => toggleTheme("light")}
                    className={`p-4 rounded-xl border-2 flex flex-col items-center gap-3 transition-all cursor-pointer ${selectedMode === "light"
                      ? "border-blue-600 bg-blue-50 dark:bg-blue-900/20"
                      : "border-gray-200 dark:border-gray-800 hover:border-gray-400"
                      }`}
                  >
                    <div className="w-16 h-10 bg-white border border-gray-300 rounded shadow-sm flex items-center justify-center">
                      <div className="w-4 h-4 bg-gray-200 rounded-full" />
                    </div>
                    <span className="text-xs font-bold">Light Theme</span>
                  </button>

                  <button
                    disabled={loading}
                    onClick={() => toggleTheme("dark")}
                    className={`p-4 rounded-xl border-2 flex flex-col items-center gap-3 transition-all cursor-pointer ${selectedMode === "dark"
                      ? "border-blue-600 bg-blue-50 dark:bg-blue-900/20"
                      : "border-gray-200 dark:border-gray-800 hover:border-gray-400"
                      }`}
                  >
                    <div className="w-16 h-10 bg-[#121212] border border-gray-700 rounded shadow-sm flex items-center justify-center">
                      <div className="w-4 h-4 bg-gray-600 rounded-full" />
                    </div>
                    <span className="text-xs font-bold">Dark Theme</span>
                  </button>

                  <button
                    disabled={loading}
                    onClick={() => toggleTheme("system")}
                    className={`p-4 rounded-xl border-2 flex flex-col items-center gap-3 transition-all cursor-pointer ${selectedMode === "system"
                      ? "border-blue-600 bg-blue-50 dark:bg-blue-900/20"
                      : "border-gray-200 dark:border-gray-800 hover:border-gray-400"
                      }`}
                  >
                    <div className="w-16 h-10 bg-gradient-to-r from-white via-gray-400 to-[#121212] border border-gray-400 rounded shadow-sm" />
                    <span className="text-xs font-bold">Time-Based (IST Auto)</span>
                  </button>
                </div>
              </div>

              {/* Location display */}
              <div className="p-6 rounded-2xl border dark:border-gray-800 bg-gray-50 dark:bg-[#181818] flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold mb-1">Detected Region & Location</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Your location is detected via IP for localized trends and regional suggestions.
                  </p>
                </div>
                <span className="px-3 py-1.5 rounded-lg bg-gray-200 dark:bg-gray-800 font-semibold text-xs">
                  India (IN)
                </span>
              </div>
            </div>
          )}

          {/* ------------------------------------------------------- */}
          {/* TAB 7: HELP & SUPPORT                                   */}
          {/* ------------------------------------------------------- */}
          {activeTab === "help" && (
            <div className="space-y-6 animate-in fade-in">
              <div>
                <h2 className="text-2xl font-bold mb-1">Help & Support</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Frequently asked questions and support contact details.
                </p>
              </div>

              <div className="space-y-3">
                {[
                  {
                    q: "How do download limits work?",
                    a: "Free accounts can download 1 video daily. Subscribed accounts receive higher daily limits (Bronze: 5, Silver: 15, Gold: 50). All daily quotas reset at 00:00:00 UTC.",
                  },
                  {
                    q: "What payment methods are supported?",
                    a: "We support Razorpay Test Gateway allowing all simulated card, UPI, and Netbanking payments with HMAC SHA256 security.",
                  },
                  {
                    q: "Why did I get prompted for an OTP?",
                    a: "For your security, logging in from a new browser, device, unrecognized IP, or different city/state triggers a 6-digit OTP challenge to your email/mobile.",
                  },
                  {
                    q: "How does the time-based theme work?",
                    a: "When set to Time-Based (Auto), YourTube switches to Light theme between 5:00 AM and 12:00 PM IST (Indian Standard Time) and Dark theme during all other hours.",
                  },
                ].map((faq, i) => (
                  <div key={i} className="p-4 rounded-xl border dark:border-gray-800 bg-gray-50 dark:bg-[#181818]">
                    <h4 className="text-sm font-bold mb-1">{faq.q}</h4>
                    <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">{faq.a}</p>
                  </div>
                ))}
              </div>

              <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs text-blue-600 dark:text-blue-400 flex items-center justify-between">
                <span>Need priority assistance? Reach out to support team at <strong>support@yourtube.com</strong></span>
              </div>
            </div>
          )}
        </main>
      </div>

      <SubscriptionModal
        isOpen={isSubModalOpen}
        onClose={() => setIsSubModalOpen(false)}
        userId={user?._id}
        currentPlan={currentPlan}
        isExpired={user.subscription?.status === "expired"}
        expiresAt={user.subscription?.expiresAt}
        onPlanUpdated={(updatedUser?: any) => {
          if (updatedUser) {
            login(updatedUser, updatedUser?.theme);
          } else {
            axiosInstance.get(`/user/${user._id}`).then((res) => {
              login(res.data.result || res.data);
            });
          }
          axiosInstance
            .get(`/subscription/billing-history/${user._id}`)
            .then((res) => setBillingHistory(res.data || []))
            .catch(() => { });
        }}
      />
    </div>
  );
}
