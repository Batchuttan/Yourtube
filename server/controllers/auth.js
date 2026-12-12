import mongoose from "mongoose";
import users from "../Modals/Auth.js";
import PlayerPreference from "../Modals/PlayerPreference.js";
import requestIp from "request-ip";
import { UAParser } from "ua-parser-js";
import axios from "axios";
import crypto from "crypto";
import nodemailer from "nodemailer";
import twilio from "twilio";
import jwt from "jsonwebtoken";
import { generateToken } from "../middleware/auth.js";

const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "yourtube-aedab";
let firebaseCertCache = { certs: null, expiresAt: 0 };

const verifyFirebaseIdToken = async (idToken) => {
  if (!idToken || typeof idToken !== "string") return null;
  try {
    const decodedHeader = jwt.decode(idToken, { complete: true });
    const kid = decodedHeader?.header?.kid;
    if (!kid) return null;

    if (!firebaseCertCache.certs || Date.now() >= firebaseCertCache.expiresAt) {
      const certRes = await axios.get(
        "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com",
        { timeout: 5000 }
      );
      const cacheControl = String(certRes.headers?.["cache-control"] || "");
      const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
      const maxAgeSec = maxAgeMatch ? parseInt(maxAgeMatch[1], 10) : 3600;
      firebaseCertCache = {
        certs: certRes.data || {},
        expiresAt: Date.now() + maxAgeSec * 1000,
      };
    }

    const publicKey = firebaseCertCache.certs?.[kid];
    if (!publicKey) return null;

    return jwt.verify(idToken, publicKey, {
      algorithms: ["RS256"],
      audience: FIREBASE_PROJECT_ID,
      issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
    });
  } catch (err) {
    console.warn("Firebase token verification failed:", err.message);
    return null;
  }
};

const isNonRoutableTestEmail = (email = "") => {
  const lower = String(email).trim().toLowerCase();
  return (
    !lower ||
    lower.endsWith(".invalid") ||
    lower.endsWith("@example.com") ||
    lower.endsWith("@test.local") ||
    lower.startsWith("e2e-") ||
    lower.startsWith("test_")
  );
};

// Setup Nodemailer transporter
const sendOtpEmail = async (email, otp) => {
  if (isNonRoutableTestEmail(email)) {
    console.log(`[Test Email Skipped] OTP for ${email} logged only (${otp})`);
    return { delivered: false, skipped: true };
  }

  console.log("\n\n=== OTP for " + email + " is: " + otp + " ===\n\n");

  if (
    !process.env.EMAIL_USER ||
    process.env.EMAIL_USER === "your_email@gmail.com" ||
    !process.env.EMAIL_PASS ||
    process.env.EMAIL_PASS === "your_app_password"
  ) {
    console.warn(
      "Gmail credentials are set to placeholders in server/.env. Use the OTP printed above in the terminal, or update EMAIL_USER and EMAIL_PASS with your Gmail App Password."
    );
    return { delivered: false, skipped: true };
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });

  const mailOptions = {
    from: `"YourTube Security" <${process.env.EMAIL_USER}>`,
    replyTo: process.env.EMAIL_USER,
    to: email,
    subject: `Your YourTube Login Verification Code: ${otp}`,
    text:
      `Your YourTube verification code is: ${otp}\n\n` +
      `This one-time code expires in 10 minutes.\n` +
      `If you did not try to sign in, you can safely ignore this email.`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px; background-color: #ffffff; color: #111827;">
        <h2 style="margin: 0 0 8px; font-size: 20px; color: #dc2626;">YourTube Security Verification</h2>
        <p style="margin: 0 0 18px; font-size: 14px; color: #4b5563;">Use the verification code below to finish signing in to your YourTube account:</p>
        <div style="background-color: #f3f4f6; border-radius: 8px; padding: 16px; text-align: center; margin-bottom: 18px;">
          <span style="font-size: 32px; font-weight: 700; letter-spacing: 6px; color: #111827; font-family: monospace;">${otp}</span>
        </div>
        <p style="margin: 0 0 8px; font-size: 13px; color: #6b7280;">This code expires in <strong>10 minutes</strong>. Do not share it with anyone.</p>
        <p style="margin: 0; font-size: 12px; color: #9ca3af;">If you did not request this sign-in attempt, you can ignore this email.</p>
      </div>
    `,
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log("OTP Email sent successfully to", email, "msgId:", info?.messageId);
    return { delivered: true, messageId: info?.messageId };
  } catch (error) {
    console.error("Error sending OTP email to", email, ":", error.message);
    throw error;
  }
};

const sendOtpMobile = async (mobile, otp) => {
  console.log("\n\n=== OTP for mobile " + mobile + " is: " + otp + " ===\n\n");
  try {
    if (
      !process.env.TWILIO_ACCOUNT_SID ||
      process.env.TWILIO_ACCOUNT_SID === "your_twilio_account_sid" ||
      !process.env.TWILIO_AUTH_TOKEN ||
      !process.env.TWILIO_PHONE_NUMBER
    ) {
      console.warn(
        "Twilio credentials are not set in server/.env. Use the OTP printed above in the terminal, or update your Twilio settings to send real SMS."
      );
      return;
    }

    const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    await client.messages.create({
      body: `YourTube Security: Your login OTP is ${otp}. It expires in 10 minutes.`,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: mobile.startsWith("+") ? mobile : `+${mobile}` // Ensure E.164 formatting
    });
    console.log("OTP SMS sent successfully via Twilio to", mobile);
  } catch (error) {
    console.error("Error sending OTP SMS via Twilio:", error.message);
  }
};

// Helper: Get Public IP, Browser, OS, Device Type/Model, City, State, Country & Location
export const getClientContext = async (req) => {
  let clientIp = requestIp.getClientIp(req) || "127.0.0.1";
  if (clientIp === "::1") clientIp = "127.0.0.1";

  const parser = new UAParser(req.headers["user-agent"]);
  const uaResult = parser.getResult();
  const browser = (
    (uaResult.browser.name || "Unknown") +
    " " +
    (uaResult.browser.version || "")
  ).trim();
  const os = (
    (uaResult.os.name || "Unknown") +
    " " +
    (uaResult.os.version || "")
  ).trim();
  const rawType = uaResult.device.type;
  const uaString = req.headers["user-agent"] || "";
  const isTablet = /ipad|tablet/i.test(uaString);
  const isMobile = /mobile|iphone|android/i.test(uaString);
  const deviceType = rawType
    ? rawType.charAt(0).toUpperCase() + rawType.slice(1)
    : isTablet
      ? "Tablet"
      : isMobile || uaResult.device.model
        ? "Mobile"
        : "Desktop";
  const deviceModel =
    uaResult.device.vendor && uaResult.device.model
      ? uaResult.device.vendor + " " + uaResult.device.model
      : uaResult.device.model || "Standard PC / Mac";

  let city = "Unknown",
    state = "Unknown",
    country = "Unknown",
    locationString = "Unknown";

  try {
    const isLocal =
      clientIp === "127.0.0.1" ||
      clientIp.startsWith("192.168.") ||
      clientIp.startsWith("10.");
    const url = isLocal
      ? "https://ipinfo.io/json"
      : "https://ipinfo.io/" + clientIp + "/json";
    const locRes = await axios.get(url, { timeout: 4000 });
    if (locRes.data && locRes.data.city) {
      clientIp = locRes.data.ip || clientIp;
      city = locRes.data.city || "Unknown";
      state = locRes.data.region || "Unknown";
      country = locRes.data.country || "Unknown";
      locationString =
        city +
        ", " +
        state +
        ", " +
        country +
        " (Loc: " +
        (locRes.data.loc || "0,0") +
        ")";
    }
  } catch (error) {
    console.log("Location fetch error:", error.message);
  }

  return {
    clientIp,
    browser,
    os,
    deviceType,
    deviceModel,
    city,
    state,
    country,
    locationString,
  };
};

// Helper: Strip sensitive OTP fields from user responses
const sanitizeUser = (userDoc) => {
  if (!userDoc) return null;
  const obj = typeof userDoc.toObject === "function" ? userDoc.toObject() : { ...userDoc };
  delete obj.otp;
  delete obj.otpExpires;
  return obj;
};

// Helper: 5:00 AM to 12:00 PM IST -> 'light', otherwise -> 'dark'
const getIstCalculatedTheme = () => {
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istTime = new Date(now.getTime() + istOffset);
  const hours = istTime.getUTCHours();
  return hours >= 5 && hours < 12 ? "light" : "dark";
};

export const login = async (req, res) => {
  const {
    email: rawEmail,
    mobile: rawMobile,
    name,
    image,
    deviceId,
    clientDeviceId,
    trustDays,
    firebaseIdToken,
    preferEmailOtp,
    browser: hintBrowser,
    browserVersion: hintBrowserVersion,
    os: hintOs,
    deviceType: hintDeviceType,
    ipAddress: hintIp,
    city: hintCity,
    state: hintState,
    country: hintCountry,
  } = req.body;

  const verifiedFirebase = firebaseIdToken
    ? await verifyFirebaseIdToken(firebaseIdToken)
    : null;
  const isFirebasePhoneVerified = Boolean(
    verifiedFirebase &&
    verifiedFirebase.firebase?.sign_in_provider === "phone" &&
    verifiedFirebase.phone_number
  );
  const email = rawEmail ? String(rawEmail).trim().toLowerCase() : undefined;
  const cleanedRawMobile = rawMobile ? String(rawMobile).replace(/[\s()-]/g, "").trim() : undefined;
  const mobile = isFirebasePhoneVerified
    ? verifiedFirebase.phone_number
    : cleanedRawMobile;

  if (!email && !mobile) {
    return res.status(400).json({ message: "Email or Mobile is required" });
  }

  const ctx = await getClientContext(req);
  if (ctx.city === "Unknown" && hintCity) ctx.city = hintCity;
  if (ctx.state === "Unknown" && hintState) ctx.state = hintState;
  if (ctx.country === "Unknown" && hintCountry) ctx.country = hintCountry;
  if (ctx.locationString === "Unknown" && ctx.city !== "Unknown") {
    ctx.locationString = `${ctx.city}, ${ctx.state}, ${ctx.country}`;
  }
  if (ctx.browser === "Unknown" && hintBrowser) {
    ctx.browser = `${hintBrowser} ${hintBrowserVersion || ""}`.trim();
  }
  if (ctx.os === "Unknown" && hintOs) ctx.os = hintOs;
  if (hintDeviceType) ctx.deviceType = hintDeviceType;
  if (hintIp && (ctx.clientIp === "127.0.0.1" || !ctx.clientIp)) ctx.clientIp = hintIp;

  const calculatedTheme = getIstCalculatedTheme();

  const loginRecord = {
    ip: ctx.clientIp,
    browser: ctx.browser,
    os: ctx.os,
    deviceType: ctx.deviceType,
    deviceModel: ctx.deviceModel,
    city: ctx.city,
    state: ctx.state,
    country: ctx.country,
    locationString: ctx.locationString,
    timestamp: new Date(),
    status: "Pending OTP",
  };

  try {
    let existingUser = null;
    if (email) {
      existingUser = await users.findOne({ email });
    }
    if (!existingUser && mobile) {
      const mobileCandidate = await users.findOne({ mobile });
      // Do not hijack an unrelated account that already owns a different email
      if (mobileCandidate && (!email || !mobileCandidate.email || mobileCandidate.email === email)) {
        existingUser = mobileCandidate;
      }
    }
    const currentDeviceId = deviceId || clientDeviceId || crypto.randomBytes(16).toString("hex");

    if (!existingUser) {
      if (isFirebasePhoneVerified) {
        const trustDuration = Number(trustDays ?? 30);
        const trustedList =
          trustDuration > 0
            ? [
                {
                  deviceId: currentDeviceId,
                  browser: ctx.browser,
                  os: ctx.os,
                  deviceType: ctx.deviceType,
                  ip: ctx.clientIp,
                  city: ctx.city,
                  state: ctx.state,
                  expiresOn: new Date(Date.now() + trustDuration * 24 * 60 * 60 * 1000),
                },
              ]
            : [];
        loginRecord.status = "Success";
        const phoneUser = await users.create({
          mobile,
          email,
          name: name || mobile || "My Channel",
          channelname: "My Channel",
          image,
          theme: calculatedTheme,
          themeManualOverride: false,
          completionThreshold: 90,
          loginHistory: [loginRecord],
          trustedDevices: trustedList,
        });
        const token = generateToken(phoneUser);
        return res.status(200).json({
          result: sanitizeUser(phoneUser),
          token,
          effectiveTheme: calculatedTheme,
          deviceId: currentDeviceId,
        });
      }

      if (mobile && !email && preferEmailOtp) {
        return res.status(200).json({
          requiresEmailForOtp: true,
          message: "No email is linked to this mobile number yet. Please enter your email to receive the OTP.",
          mobile,
        });
      }

      const otp = crypto.randomInt(100000, 1000000).toString();
      const newUser = await users.create({
        email,
        mobile,
        name: name || (email ? email.split("@")[0] : mobile) || "My Channel",
        channelname: "My Channel",
        image,
        theme: calculatedTheme,
        themeManualOverride: false,
        completionThreshold: 90,
        otp,
        otpExpires: new Date(Date.now() + 10 * 60000),
        loginHistory: [loginRecord],
        trustedDevices: [],
      });

      if (email) await sendOtpEmail(email, otp);
      else if (mobile) await sendOtpMobile(mobile, otp);

      return res.status(200).json({
        requiresOtp: true,
        message: email
          ? `OTP sent to ${email}`
          : "OTP sent to registered mobile",
        email,
        mobile,
        deviceId: currentDeviceId,
      });
    }

    // Link missing email or mobile cleanly if user provided both
    if (email && !existingUser.email) {
      const emailTaken = await users.findOne({ email, _id: { $ne: existingUser._id } });
      if (!emailTaken) existingUser.email = email;
    }
    if (mobile && !existingUser.mobile) {
      const mobileTaken = await users.findOne({ mobile, _id: { $ne: existingUser._id } });
      if (!mobileTaken) existingUser.mobile = mobile;
    }

    // Ensure existing user has channelname set
    if (!existingUser.channelname) {
      existingUser.channelname = "My Channel";
    }

    // Filter out expired trusted devices
    existingUser.trustedDevices = existingUser.trustedDevices.filter(
      (d) => !d.expiresOn || new Date(d.expiresOn) > new Date()
    );

    // If user verified SMS OTP via Firebase Phone Auth on this request, trust this device and proceed
    if (isFirebasePhoneVerified) {
      const trustDuration = Number(trustDays ?? 30);
      const alreadyTrusted = existingUser.trustedDevices.some(
        (d) => d.deviceId === currentDeviceId && d.browser === ctx.browser && d.os === ctx.os
      );
      if (!alreadyTrusted && trustDuration > 0) {
        existingUser.trustedDevices.push({
          deviceId: currentDeviceId,
          browser: ctx.browser,
          os: ctx.os,
          deviceType: ctx.deviceType,
          ip: ctx.clientIp,
          city: ctx.city,
          state: ctx.state,
          expiresOn: new Date(Date.now() + trustDuration * 24 * 60 * 60 * 1000),
        });
      }
    } else {
      // Verify if device, browser, and OS are registered as trusted
      const isTrustedDevice = existingUser.trustedDevices.some(
        (d) => d.deviceId === currentDeviceId && d.browser === ctx.browser && d.os === ctx.os
      );

      // Verify if the incoming IP has been successfully authenticated before
      const isRecognizedIp = existingUser.loginHistory.some(
        (h) => h.status === "Success" && h.ip === ctx.clientIp
      );

      // Verify if the location has been previously used
      const isRecognizedLocation = existingUser.loginHistory.some(
        (h) =>
          h.status === "Success" &&
          (ctx.city !== "Unknown" ? h.city === ctx.city : true) &&
          (ctx.state !== "Unknown" ? h.state === ctx.state : true)
      );

      // Prompt OTP if the device is untrusted OR if logging in from an unverified IP or location
      let requiresOtp = !isTrustedDevice || !isRecognizedIp || !isRecognizedLocation;

      if (requiresOtp) {
        const deliveryEmail = existingUser.email || email;
        if (mobile && !deliveryEmail && preferEmailOtp) {
          return res.status(200).json({
            requiresEmailForOtp: true,
            message: "No email is linked to this mobile number yet. Please enter your email to receive the OTP.",
            mobile,
          });
        }

        const nowMs = Date.now();
        const msLeft = existingUser.otpExpires ? new Date(existingUser.otpExpires).getTime() - nowMs : 0;
        const elapsedMs = 10 * 60000 - msLeft;
        const canReuseOtp = Boolean(existingUser.otp && msLeft > 60000 && elapsedMs < 45000);
        const isRapidDoubleClick = Boolean(existingUser.otp && msLeft > 60000 && elapsedMs >= 0 && elapsedMs < 12000);

        const otp = canReuseOtp
          ? existingUser.otp
          : crypto.randomInt(100000, 1000000).toString();
        existingUser.otp = otp;
        existingUser.otpExpires = new Date(nowMs + 10 * 60000);

        // Avoid redundant bursts of loginHistory/emails on accidental double-clicks within 12s
        if (!isRapidDoubleClick) {
          loginRecord.status = "Pending OTP";
          existingUser.loginHistory.push(loginRecord);
        }
        await existingUser.save();

        if (!isRapidDoubleClick) {
          if (deliveryEmail) {
            try {
              await sendOtpEmail(deliveryEmail, otp);
            } catch (mailErr) {
              return res.status(502).json({
                message: `Could not deliver OTP email to ${deliveryEmail}: ${mailErr.message}`,
              });
            }
          } else if (mobile) {
            await sendOtpMobile(mobile, otp);
          }
        }

        return res.status(200).json({
          requiresOtp: true,
          reused: isRapidDoubleClick,
          message: deliveryEmail
            ? `OTP sent to ${deliveryEmail}`
            : "OTP sent to registered mobile",
          email: deliveryEmail,
          mobile: existingUser.mobile || mobile,
          deviceId: currentDeviceId,
        });
      }
    }

    // Trusted Login: Auto-adapt by IST time unless user manually pinned a theme
    loginRecord.status = "Success";
    existingUser.loginHistory.push(loginRecord);

    const effectiveTheme =
      !existingUser.themeManualOverride || !existingUser.theme || existingUser.theme === "system"
        ? calculatedTheme
        : existingUser.theme;

    if (existingUser.themeManualOverride && existingUser.theme !== "system") {
      existingUser.theme = effectiveTheme;
    } else {
      existingUser.theme = "system";
    }
    await existingUser.save();

    const token = generateToken(existingUser);

    return res.status(200).json({
      result: sanitizeUser(existingUser),
      token,
      effectiveTheme,
      deviceId: currentDeviceId,
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

export const verifyOtp = async (req, res) => {
  const rawEmail = req.body.email;
  const rawMobile = req.body.mobile;
  const { otp, deviceId, trustDays = 30 } = req.body;
  const email = rawEmail ? String(rawEmail).trim().toLowerCase() : undefined;
  const mobile = rawMobile ? String(rawMobile).replace(/[\s()-]/g, "").trim() : undefined;

  if (!email && !mobile) {
    return res.status(400).json({ message: "Email or Mobile is required" });
  }

  try {
    let user = null;
    if (mobile) user = await users.findOne({ mobile });
    if (!user && email) user = await users.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found" });

    if (
      !user.otp ||
      user.otp !== String(otp).trim() ||
      new Date() > new Date(user.otpExpires)
    ) {
      if (user.loginHistory.length > 0) {
        user.loginHistory[user.loginHistory.length - 1].status = "Failed OTP";
        await user.save();
      }
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    user.otp = undefined;
    user.otpExpires = undefined;
    if (!user.channelname) {
      user.channelname = "My Channel";
    }

    if (user.loginHistory.length > 0) {
      user.loginHistory[user.loginHistory.length - 1].status = "Success";
    }

    if (deviceId && Number(trustDays) > 0) {
      const ctx = await getClientContext(req);
      const expiresOn = new Date(
        Date.now() + Number(trustDays) * 24 * 60 * 60 * 1000
      );

      user.trustedDevices = user.trustedDevices.filter(
        (d) => d.deviceId !== deviceId
      );

      user.trustedDevices.push({
        deviceId,
        browser: ctx.browser,
        os: ctx.os,
        deviceType: ctx.deviceType,
        deviceModel: ctx.deviceModel,
        ip: ctx.clientIp,
        city: ctx.city,
        state: ctx.state,
        country: ctx.country,
        locationString: ctx.locationString,
        addedOn: new Date(),
        expiresOn,
      });
    }

    await user.save();

    const calculatedTheme = getIstCalculatedTheme();
    const effectiveTheme =
      !user.themeManualOverride || !user.theme || user.theme === "system"
        ? calculatedTheme
        : user.theme;

    if (!user.themeManualOverride) {
      user.theme = "system";
    }
    await user.save();

    const token = generateToken(user);

    return res.status(200).json({ result: sanitizeUser(user), token, effectiveTheme });
  } catch (error) {
    console.error("Verify OTP error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

export const updateTheme = async (req, res) => {
  const { id } = req.params;
  const { theme } = req.body;
  const callerId = req.userId ? String(req.userId) : "";
  if (!callerId || (String(id) !== callerId && callerId !== "admin")) {
    return res.status(403).json({ message: "Forbidden: Cannot change theme for another user." });
  }
  if (!["light", "dark", "system"].includes(theme)) {
    return res.status(400).json({ message: "Invalid theme value" });
  }
  try {
    const isManual = theme === "light" || theme === "dark";
    const user = await users
      .findByIdAndUpdate(
        id,
        { theme, themeManualOverride: isManual },
        { new: true }
      )
      .select("-otp -otpExpires");
    res.status(200).json(user);
  } catch (error) {
    res.status(500).json({ message: "Error updating theme" });
  }
};

export const updateCompletionThreshold = async (req, res) => {
  const { id } = req.params;
  const { threshold } = req.body;
  const callerId = req.userId ? String(req.userId) : "";
  if (!callerId || (String(id) !== callerId && callerId !== "admin")) {
    return res.status(403).json({ message: "Forbidden: Cannot modify another user's threshold." });
  }
  try {
    const user = await users
      .findByIdAndUpdate(
        id,
        { completionThreshold: Number(threshold) },
        { new: true }
      )
      .select("-otp -otpExpires");
    res.status(200).json(user);
  } catch (error) {
    res.status(500).json({ message: "Error updating completion threshold" });
  }
};

const sanitizePlayerPrefs = (raw = {}) => {
  const clean = {};
  if (typeof raw.stableVolume === "boolean") clean.stableVolume = raw.stableVolume;
  if (typeof raw.voiceBoost === "boolean") clean.voiceBoost = raw.voiceBoost;
  if (typeof raw.ambientMode === "boolean") clean.ambientMode = raw.ambientMode;
  if (typeof raw.autoplay === "boolean") clean.autoplay = raw.autoplay;
  if (typeof raw.playbackSpeed === "number" && raw.playbackSpeed >= 0.25 && raw.playbackSpeed <= 2) {
    clean.playbackSpeed = raw.playbackSpeed;
  }
  if (
    typeof raw.preferredQuality === "string" &&
    ["Auto", "1080p", "720p", "480p", "360p"].includes(raw.preferredQuality)
  ) {
    clean.preferredQuality = raw.preferredQuality;
  }
  if (raw.sleepTimerOption !== undefined) {
    if (
      raw.sleepTimerOption === null ||
      raw.sleepTimerOption === "end_of_video" ||
      (typeof raw.sleepTimerOption === "number" && [10, 15, 20, 30, 45, 60].includes(raw.sleepTimerOption))
    ) {
      clean.sleepTimerOption = raw.sleepTimerOption;
      if (typeof raw.sleepTimerOption === "number") {
        clean.sleepTimerEndsAt = raw.sleepTimerEndsAt
          ? new Date(raw.sleepTimerEndsAt)
          : new Date(Date.now() + raw.sleepTimerOption * 60 * 1000);
      } else {
        clean.sleepTimerEndsAt = null;
      }
    }
  }
  return clean;
};

export const getPlayerPreferences = async (req, res) => {
  const { id } = req.params;
  if (!id) return res.status(400).json({ message: "Identifier required" });

  try {
    let prefs = null;
    if (mongoose.Types.ObjectId.isValid(id)) {
      const user = await users.findById(id).select("playerPreferences");
      if (user?.playerPreferences) {
        prefs = user.playerPreferences.toObject ? user.playerPreferences.toObject() : user.playerPreferences;
      }
    }
    if (!prefs) {
      const guestDoc = await PlayerPreference.findOne({ ownerKey: id }).lean();
      if (guestDoc) prefs = guestDoc;
    }

    const result = {
      stableVolume: Boolean(prefs?.stableVolume),
      voiceBoost: Boolean(prefs?.voiceBoost),
      ambientMode: Boolean(prefs?.ambientMode),
      autoplay: prefs?.autoplay !== undefined ? Boolean(prefs.autoplay) : true,
      playbackSpeed: typeof prefs?.playbackSpeed === "number" ? prefs.playbackSpeed : 1,
      preferredQuality: prefs?.preferredQuality || "Auto",
      sleepTimerOption: prefs?.sleepTimerOption ?? null,
      sleepTimerEndsAt: prefs?.sleepTimerEndsAt ?? null,
    };

    // Clear expired timed sleep timer cleanly
    if (typeof result.sleepTimerOption === "number" && result.sleepTimerEndsAt) {
      if (new Date(result.sleepTimerEndsAt).getTime() <= Date.now()) {
        result.sleepTimerOption = null;
        result.sleepTimerEndsAt = null;
      }
    }

    return res.status(200).json({ success: true, playerPreferences: result });
  } catch (error) {
    console.error("getPlayerPreferences error:", error);
    return res.status(500).json({ message: "Error retrieving player preferences" });
  }
};

export const updatePlayerPreferences = async (req, res) => {
  const { id } = req.params;
  if (!id) {
    return res.status(400).json({ message: "User or Device identifier required" });
  }

  const clean = sanitizePlayerPrefs(req.body);
  try {
    if (mongoose.Types.ObjectId.isValid(id)) {
      const updates = {};
      Object.entries(clean).forEach(([k, v]) => {
        updates[`playerPreferences.${k}`] = v;
      });
      const user = await users.findByIdAndUpdate(id, { $set: updates }, { new: true });
      if (user) {
        return res.status(200).json({ success: true, playerPreferences: user.playerPreferences, user });
      }
    }

    // Fallback or guest device persistence in MongoDB
    const doc = await PlayerPreference.findOneAndUpdate(
      { ownerKey: id },
      { $set: { ownerKey: id, ...clean } },
      { new: true, upsert: true }
    );
    return res.status(200).json({ success: true, playerPreferences: doc });
  } catch (error) {
    console.error("updatePlayerPreferences error:", error);
    return res.status(500).json({ message: "Error updating player preferences" });
  }
};

export const revokeTrustedDevice = async (req, res) => {
  const { id, deviceObjectId } = req.params;
  const callerId = req.userId ? String(req.userId) : "";
  if (!callerId || (String(id) !== callerId && callerId !== "admin")) {
    return res.status(403).json({ message: "Forbidden: Cannot revoke devices for another account." });
  }
  try {
    const user = await users
      .findByIdAndUpdate(
        id,
        { $pull: { trustedDevices: { _id: deviceObjectId } } },
        { new: true }
      )
      .select("-otp -otpExpires");
    return res.status(200).json(user);
  } catch (error) {
    console.error("Revoke device error:", error);
    return res.status(500).json({ message: "Error revoking trusted device" });
  }
};

export const updateprofile = async (req, res) => {
  const { id: _id } = req.params;
  const { channelname, description } = req.body;
  const callerId = req.userId ? String(req.userId) : "";
  if (!callerId || (String(_id) !== callerId && callerId !== "admin")) {
    return res.status(403).json({ message: "Forbidden: Cannot edit another user's channel profile." });
  }
  if (!mongoose.Types.ObjectId.isValid(_id)) {
    return res.status(500).json({ message: "User unavailable..." });
  }
  try {
    const updatedata = await users
      .findByIdAndUpdate(
        _id,
        {
          $set: {
            channelname: channelname,
            description: description,
          },
        },
        { new: true }
      )
      .select("-otp -otpExpires");
    return res.status(201).json(updatedata);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

export const subscribeChannel = async (req, res) => {
  const effectiveUserId = req.userId ? String(req.userId) : "";
  const { channelId } = req.body;
  try {
    if (!effectiveUserId || !mongoose.Types.ObjectId.isValid(effectiveUserId)) {
      return res.status(401).json({ message: "Authentication required" });
    }
    const user = await users.findById(effectiveUserId);
    if (!user) return res.status(404).json({ message: "User not found" });

    // Resolve target channel user
    let channelUser = null;
    if (channelId && mongoose.Types.ObjectId.isValid(channelId)) {
      channelUser = await users.findById(channelId);
    }
    if (!channelUser && channelId) {
      channelUser = await users.findOne({
        $or: [{ channelname: channelId }, { name: channelId }],
      });
    }
    if (!channelUser) {
      channelUser = await users.findOne({ channelname: "My Channel" });
    }
    if (!channelUser) {
      return res.status(404).json({ message: "Target channel not found" });
    }

    const targetId = channelUser._id;
    const currentSubs = Array.isArray(user.subscribedChannels)
      ? user.subscribedChannels
      : [];
    const isSubscribed = currentSubs.some(
      (id) => id.toString() === targetId.toString()
    );

    if (isSubscribed) {
      await users.findByIdAndUpdate(effectiveUserId, {
        $pull: { subscribedChannels: targetId },
      });
      const updatedChannel = await users.findByIdAndUpdate(
        targetId,
        { $inc: { subscribers: -1 } },
        { new: true }
      );
      const safeSubCount = Math.max(0, updatedChannel?.subscribers ?? 0);
      if (updatedChannel && updatedChannel.subscribers < 0) {
        await users.findByIdAndUpdate(targetId, { $set: { subscribers: 0 } });
      }

      return res.status(200).json({
        subscribed: false,
        subscribers: safeSubCount,
        channelId: targetId,
        channelName: channelUser.channelname || channelUser.name || "My Channel",
        message: "Unsubscribed successfully",
      });
    } else {
      await users.findByIdAndUpdate(effectiveUserId, {
        $addToSet: { subscribedChannels: targetId },
      });
      const updatedChannel = await users.findByIdAndUpdate(
        targetId,
        { $inc: { subscribers: 1 } },
        { new: true }
      );
      const safeSubCount = Math.max(1, updatedChannel?.subscribers ?? 1);

      return res.status(200).json({
        subscribed: true,
        subscribers: safeSubCount,
        channelId: targetId,
        channelName: channelUser.channelname || channelUser.name || "My Channel",
        message: "Subscribed successfully",
      });
    }
  } catch (error) {
    console.error("Subscribe error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

export const getUserSubscriptions = async (req, res) => {
  const { userId } = req.params;
  const callerId = req.userId ? String(req.userId) : "";
  if (!callerId || (String(userId) !== callerId && callerId !== "admin")) {
    return res.status(403).json({ message: "Forbidden: Cannot inspect another user's subscriptions." });
  }
  try {
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(200).json([]);
    }
    const user = await users
      .findById(userId)
      .populate("subscribedChannels", "name channelname image subscribers description")
      .lean();
    if (!user) return res.status(404).json({ message: "User not found" });
    return res.status(200).json(user.subscribedChannels || []);
  } catch (error) {
    console.error("getUserSubscriptions error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

export const getChannelInfo = async (req, res) => {
  const { identifier } = req.params;
  try {
    let channel = null;
    if (mongoose.Types.ObjectId.isValid(identifier)) {
      channel = await users
        .findById(identifier, "name channelname image subscribers description joinedon")
        .lean();
    }
    if (!channel) {
      channel = await users
        .findOne(
          { $or: [{ channelname: identifier }, { name: identifier }] },
          "name channelname image subscribers description joinedon"
        )
        .lean();
    }
    if (!channel) {
      channel = await users
        .findOne(
          { channelname: "My Channel" },
          "name channelname image subscribers description joinedon"
        )
        .lean();
    }
    if (!channel) {
      return res.status(404).json({ message: "Channel not found" });
    }
    return res.status(200).json(channel);
  } catch (err) {
    return res.status(500).json({ message: "Error fetching channel info" });
  }
};

export const getUser = async (req, res) => {
  const { id } = req.params;
  try {
    let user = null;
    if (mongoose.Types.ObjectId.isValid(id)) {
      user = await users
        .findById(id)
        .select("-otp -otpExpires")
        .populate("subscribedChannels", "name channelname image subscribers description");
    }
    if (!user) {
      user = await users
        .findOne({ $or: [{ channelname: id }, { name: id }] })
        .select("-otp -otpExpires")
        .populate("subscribedChannels", "name channelname image subscribers description");
    }
    if (!user && (id === "my-channel" || id === "My Channel")) {
      user = await users
        .findOne({ channelname: "My Channel" })
        .select("-otp -otpExpires")
        .populate("subscribedChannels", "name channelname image subscribers description");
    }
    if (!user) return res.status(404).json({ message: "User not found" });

    if (!user.subscription || !user.subscription.plan) {
      user.subscription = {
        plan: "Free",
        status: "active",
        startDate: user.joinedon || new Date(),
        expiresAt: null,
        billingCycle: "monthly",
        autoRenew: true,
      };
      await user.save();
    }

    const isOwnerOrAdmin =
      req.user &&
      req.userId &&
      (String(req.userId) === String(user._id) || req.userId === "admin");

    if (isOwnerOrAdmin) {
      return res.status(200).json(sanitizeUser(user));
    }

    // Public channel summary only: never expose loginHistory, trustedDevices, or private email/mobile to unauthenticated callers
    return res.status(200).json({
      _id: user._id,
      name: user.name,
      channelname: user.channelname,
      description: user.description,
      image: user.image,
      subscribers: user.subscribers,
      joinedon: user.joinedon,
    });
  } catch (error) {
    console.error("getUser error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};