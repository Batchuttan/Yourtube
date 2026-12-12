import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { useState, createContext, useEffect, useContext, useRef } from "react";
import {
  provider,
  auth,
  RecaptchaVerifier,
  signInWithPhoneNumber,
} from "./firebase";
import axiosInstance from "./axiosinstance";
import { useTheme } from "next-themes";

const UserContext = createContext();

export const getIstCalculatedTheme = () => {
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istTime = new Date(now.getTime() + istOffset);
  const hours = istTime.getUTCHours();
  return hours >= 5 && hours < 12 ? "light" : "dark";
};

export const UserProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [otpRequired, setOtpRequired] = useState(false);
  const [tempData, setTempData] = useState(null);
  const [otpInput, setOtpInput] = useState("");
  const [trustDays, setTrustDays] = useState(30);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpSubmitting, setOtpSubmitting] = useState(false);
  const [otpErrorMsg, setOtpErrorMsg] = useState("");
  const { setTheme } = useTheme();
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const openLoginModal = () => setIsLoginModalOpen(true);
  const closeLoginModal = () => setIsLoginModalOpen(false);
  const isSigningInRef = useRef(false);
  const recaptchaVerifierRef = useRef(null);
  const phoneConfirmationRef = useRef(null);

  useEffect(() => {
    let timer;
    if (resendCooldown > 0) {
      timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const applyUserTheme = (userData, effectiveThemeFromServer) => {
    if (effectiveThemeFromServer) {
      setTheme(effectiveThemeFromServer);
    } else if (!userData?.theme || userData.theme === "system") {
      const savedTheme = localStorage.getItem("theme");
      setTheme(savedTheme || getIstCalculatedTheme());
    } else {
      setTheme(userData.theme);
    }
  };

  const login = (userdata, effectiveTheme) => {
    setUser(userdata);
    localStorage.setItem("user", JSON.stringify(userdata));
    if (effectiveTheme) localStorage.setItem("theme", effectiveTheme);
    applyUserTheme(userdata, effectiveTheme);
  };

  const logout = async () => {
    setUser(null);
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Error during sign out:", error);
    }
  };

  // Restore user and persisted theme on page refresh
  useEffect(() => {
    const savedUser = localStorage.getItem("user");
    if (savedUser) {
      try {
        const parsed = JSON.parse(savedUser);
        setUser(parsed);
        applyUserTheme(parsed);

        // Fetch latest profile state from backend to ensure channelname is up to date
        const uid = parsed?._id || parsed?.id;
        if (uid) {
          axiosInstance
            .get(`/user/${uid}`)
            .then((res) => {
              if (res.data) {
                const refreshed = { ...parsed, ...res.data };
                setUser(refreshed);
                localStorage.setItem("user", JSON.stringify(refreshed));
              }
            })
            .catch(() => {});
        }
      } catch (error) {
        console.error("Failed to parse saved user:", error);
      }
    }
  }, []);

  const handleLoginResponse = async (response) => {
    if (response.data.requiresOtp) {
      setTempData({
        email: response.data.email,
        mobile: response.data.mobile,
        deviceId: response.data.deviceId,
      });
      setOtpRequired(true);
      // Ensure client-side Firebase session is disconnected so it doesn't bypass OTP
      try { await signOut(auth); } catch (e) { }
    } else {
      const userData = response.data.result;
      if (response.data.token) {
        localStorage.setItem("token", response.data.token);
      }
      if (response.data.deviceId) {
        localStorage.setItem("deviceId", response.data.deviceId);
      }
      login(userData, response.data.effectiveTheme);
      setOtpRequired(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || otpSubmitting) return;
    setOtpErrorMsg("");
    setOtpSubmitting(true);
    try {
      const payload = {
        email: tempData.email,
        mobile: tempData.mobile,
        deviceId: tempData.deviceId,
      };
      await axiosInstance.post("/user/login", payload);
      setResendCooldown(60);
    } catch (error) {
      setOtpErrorMsg(error?.response?.data?.message || "Failed to resend OTP.");
    } finally {
      setOtpSubmitting(false);
    }
  };

  const submitOtp = async () => {
    if (otpSubmitting || !otpInput.trim()) return;
    setOtpErrorMsg("");
    setOtpSubmitting(true);
    try {
      const response = await axiosInstance.post("/user/verify-otp", {
        email: tempData.email,
        mobile: tempData.mobile,
        otp: otpInput,
        deviceId: tempData.deviceId,
        trustDays,
      });

      const userData = response.data.result;
      if (response.data.token) {
        localStorage.setItem("token", response.data.token);
      }
      if (Number(trustDays) > 0 && tempData.deviceId) {
        localStorage.setItem("deviceId", tempData.deviceId);
      }
      login(userData, response.data.effectiveTheme);
      setOtpRequired(false);
      setOtpInput("");
    } catch (error) {
      setOtpErrorMsg(
        error?.response?.data?.message ||
          "Invalid or expired OTP. Please check your inbox and Spam/Junk folder."
      );
    } finally {
      setOtpSubmitting(false);
    }
  };

  const handlegooglesignin = async () => {
    try {
      isSigningInRef.current = true;
      const result = await signInWithPopup(auth, provider);
      const firebaseuser = result.user;
      const firebaseIdToken = await firebaseuser.getIdToken();
      const deviceId = localStorage.getItem("deviceId");
      const payload = {
        email: firebaseuser.email,
        name: firebaseuser.displayName,
        image: firebaseuser.photoURL || "https://github.com/shadcn.png",
        deviceId,
        firebaseIdToken,
      };
      const response = await axiosInstance.post("/user/login", payload);
      await handleLoginResponse(response);
      return true;
    } catch (error) {
      console.error("Firebase Google Sign-In error:", error);
      throw error;
    } finally {
      setTimeout(() => {
        isSigningInRef.current = false;
      }, 1500);
    }
  };

  const resetPhoneAuth = () => {
    phoneConfirmationRef.current = null;
    if (recaptchaVerifierRef.current) {
      try {
        recaptchaVerifierRef.current.clear();
      } catch {}
      recaptchaVerifierRef.current = null;
    }
  };

  const normalizePhoneNumber = (rawPhone) => {
    const cleaned = String(rawPhone || "").replace(/[\s()-]/g, "").trim();
    if (!cleaned) return "";
    if (cleaned.startsWith("+")) return cleaned;
    if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
    return `+${cleaned}`;
  };

  const sendPhoneOtp = async (rawPhone, deliveryEmail = "") => {
    const formattedPhone = normalizePhoneNumber(rawPhone);
    if (!/^\+\d{8,15}$/.test(formattedPhone)) {
      throw new Error("Please enter a valid mobile number with country code (e.g., +919876543210).");
    }

    const cleanedEmail = String(deliveryEmail || "").trim().toLowerCase();
    if (cleanedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      throw new Error("Please enter a valid email address to receive your OTP.");
    }

    const deviceId = localStorage.getItem("deviceId");
    const response = await axiosInstance.post("/user/login", {
      mobile: formattedPhone,
      email: cleanedEmail || undefined,
      name: cleanedEmail ? cleanedEmail.split("@")[0] : formattedPhone,
      image: "https://github.com/shadcn.png",
      deviceId,
      preferEmailOtp: true,
    });

    if (response.data?.requiresEmailForOtp) {
      return {
        provider: "email_needed",
        phone: formattedPhone,
        message: response.data.message,
      };
    }

    await handleLoginResponse(response);
    return {
      provider: "email_otp",
      phone: formattedPhone,
      email: response.data?.email || cleanedEmail,
      requiresOtp: Boolean(response.data?.requiresOtp),
    };
  };

  const verifyPhoneOtp = async (otpCode, trustDeviceDays = 30) => {
    if (!phoneConfirmationRef.current) {
      throw new Error("Please request an OTP first.");
    }
    const code = String(otpCode || "").trim();
    if (!code) {
      throw new Error("Please enter the 6-digit OTP sent to your phone.");
    }

    const result = await phoneConfirmationRef.current.confirm(code);
    const firebaseuser = result.user;
    const firebaseIdToken = await firebaseuser.getIdToken();
    const deviceId = localStorage.getItem("deviceId");
    const mobile = firebaseuser.phoneNumber;

    const response = await axiosInstance.post("/user/login", {
      mobile,
      name: firebaseuser.displayName || mobile || "YourTube User",
      image: firebaseuser.photoURL || "https://github.com/shadcn.png",
      deviceId,
      trustDays: trustDeviceDays,
      firebaseIdToken,
    });

    await handleLoginResponse(response);
    resetPhoneAuth();
    return true;
  };

  const handleGoogleJwtSignin = async (credential) => {
    try {
      const decoded = JSON.parse(atob(credential.split('.')[1]));
      const deviceId = localStorage.getItem("deviceId");
      const payload = {
        email: decoded.email,
        name: decoded.name,
        image: decoded.picture || "https://github.com/shadcn.png",
        deviceId,
      };
      const response = await axiosInstance.post("/user/login", payload);
      await handleLoginResponse(response);
    } catch (error) {
      console.error(error);
      alert("Google Sign-In failed.");
    }
  };

  useEffect(() => {
    const unsubcribe = onAuthStateChanged(auth, async (firebaseuser) => {
      // Firebase auth state observer. We intentionally do NOT auto-trigger 
      // backend login here to prevent ghost OTP modals. Backend login is only 
      // triggered explicitly via handlegooglesignin or handleManualLogin.
    });
    return () => unsubcribe();
  }, [user, otpRequired]);

  const handleManualLogin = async (identifier) => {
    if (!identifier?.trim()) return;
    const deviceId = localStorage.getItem("deviceId");
    const isEmail = identifier.includes("@");
    const payload = {
      email: isEmail ? identifier.trim() : undefined,
      mobile: !isEmail ? identifier.trim() : undefined,
      name: identifier.split("@")[0],
      image: "https://github.com/shadcn.png",
      deviceId,
    };
    const response = await axiosInstance.post("/user/login", payload);
    await handleLoginResponse(response);
    return response.data;
  };

  return (
    <UserContext.Provider
      value={{
        user,
        login,
        logout,
        handlegooglesignin,
        handleGoogleJwtSignin,
        handleManualLogin,
        sendPhoneOtp,
        verifyPhoneOtp,
        resetPhoneAuth,
        isLoginModalOpen,
        setIsLoginModalOpen,
        openLoginModal,
        closeLoginModal,
      }}
    >
      {children}
      {otpRequired && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-gray-900 p-6 rounded-lg w-full max-w-sm shadow-xl text-black dark:text-white border dark:border-gray-800">
            <h2 className="text-xl font-bold mb-2">Security Verification</h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">
              We detected a new login context (New Browser, Device, IP, or
              City/State). An OTP has been sent to your registered{" "}
              {tempData?.email
                ? `email (${tempData.email})`
                : `mobile (${tempData?.mobile})`}
              .
            </p>
            {tempData?.email && (
              <p className="text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 rounded px-2.5 py-1.5 mb-3">
                Sent from <strong>YourTube Security</strong>. If you don&apos;t see it in Inbox, please check your <strong>Spam / Junk</strong> or <strong>Promotions</strong> folder.
              </p>
            )}
            <input
              type="text"
              placeholder="Enter 6-digit OTP"
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && otpInput.trim() && !otpSubmitting) {
                  submitOtp();
                }
              }}
              className="w-full border dark:border-gray-700 bg-transparent p-2 rounded mb-3 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {otpErrorMsg && (
              <p className="text-xs text-red-600 dark:text-red-400 mb-3">{otpErrorMsg}</p>
            )}
            <div className="mb-4">
              <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">
                Trust this device/browser for:
              </label>
              <select
                value={trustDays}
                onChange={(e) => setTrustDays(Number(e.target.value))}
                className="w-full border dark:border-gray-700 bg-white dark:bg-gray-800 p-2 rounded text-sm"
              >
                <option value={7}>7 Days</option>
                <option value={30}>30 Days</option>
                <option value={90}>90 Days</option>
                <option value={0}>Do not trust (Always ask for OTP)</option>
              </select>
            </div>
            <div className="flex justify-between items-center mt-2">
              <button
                onClick={handleResendOtp}
                disabled={resendCooldown > 0 || otpSubmitting}
                className={`text-sm ${resendCooldown > 0 || otpSubmitting ? "text-gray-400" : "text-blue-500 hover:text-blue-600"} focus:outline-none`}
              >
                {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : "Resend OTP"}
              </button>
              <div className="flex gap-2">
                <button
                  disabled={otpSubmitting}
                  onClick={() => {
                    setOtpRequired(false);
                    setOtpErrorMsg("");
                    setTempData(null);
                    logout();
                  }}
                  className="px-4 py-2 border dark:border-gray-700 rounded hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  Cancel
                </button>
                <button
                  disabled={otpSubmitting || !otpInput.trim()}
                  onClick={submitOtp}
                  className="px-4 py-2 bg-blue-600 disabled:opacity-50 text-white rounded hover:bg-blue-700"
                >
                  {otpSubmitting ? "Verifying..." : "Verify"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </UserContext.Provider>
  );
};

export const useUser = () => useContext(UserContext);