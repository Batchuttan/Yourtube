import crypto from "crypto";
import axios from "axios";
import comment from "../Modals/comment.js";
import UsedCaptcha from "../Modals/UsedCaptcha.js";

const CAPTCHA_SECRET =
  process.env.CAPTCHA_SECRET ||
  process.env.JWT_SECRET ||
  "yourtube_stateless_captcha_secret_2026";

// ==========================================
// 1. PROFANITY & ABUSIVE WORDS BLOCKLIST
// ==========================================
// Includes common offensive terms, slurs, vulgarities across multiple languages (EN, ES, HI, FR, DE, etc.)
const PROFANE_WORDS = new Set([
  // English
  "abuse", "idiot", "stupid", "moron", "asshole", "bastard", "bitch", "cunt",
  "dick", "fuck", "fucking", "fucker", "f***k", "f*ck", "b*tch", "shit", "bullshit",
  "whore", "slut", "nigger", "nigga", "faggot", "retard", "scumbag", "kill yourself",
  "die in a fire", "hate you", "piece of shit", "motherfucker", "dumbass", "jackass",
  // Hindi / Hinglish abusive terms
  "madarchod", "bhenchod", "chutiya", "gandu", "bhosdike", "harami", "kamine",
  "saala", "kutti", "randi", "bhadwe", "laude", "lawde", "chodu", "gaand",
  // Spanish abusive terms
  "puta", "mierda", "pendejo", "cabron", "hijo de puta", "maricon", "imbecil", "zorra",
  // French abusive terms
  "merde", "putain", "connard", "salope", "encule", "fils de pute",
  // German abusive terms
  "arschloch", "schlampe", "hurensohn", "wichser", "scheisse"
]);

// Normalize text: replace common leetspeak substitutions (e.g., @ -> a, 1 -> i/l, 0 -> o, $ -> s)
const normalizeLeetspeak = (text) => {
  return text
    .toLowerCase()
    .replace(/[@4]/g, "a")
    .replace(/[3]/g, "e")
    .replace(/[1!|]/g, "i")
    .replace(/[0]/g, "o")
    .replace(/[$5]/g, "s")
    .replace(/[7]/g, "t")
    .replace(/[^a-z0-9\s]/g, " ");
};

export const checkProfanity = (text) => {
  if (!text) return { isProfane: false };
  const lower = text.toLowerCase();

  // Exact phrase check
  for (const word of PROFANE_WORDS) {
    if (word.includes(" ")) {
      if (lower.includes(word)) {
        return { isProfane: true, matchedWord: word };
      }
    }
  }

  // Token check & leetspeak check
  const normalized = normalizeLeetspeak(text);
  const words = normalized.split(/\s+/);
  for (const word of words) {
    if (PROFANE_WORDS.has(word)) {
      return { isProfane: true, matchedWord: word };
    }
  }

  return { isProfane: false };
};

// ==========================================
// 2. SPAM PATTERNS DETECTION
// ==========================================
const SPAM_PATTERNS = [
  /free\s+money/i,
  /crypto\s+giveaway/i,
  /whatsapp\s+(\+|0|9)/i,
  /telegram\s+(@|channel|bot)/i,
  /subscribe\s+to\s+my\s+channel/i,
  /click\s+here\s+to\s+win/i,
  /earn\s+\$?\d+[\d,]*\s*(daily|weekly|hourly|per\s+day)/i,
  /check\s+my\s+profile\s+for/i,
  /invest\s+now\s+and\s+get/i,
  /gift\s*card\s*code/i,
  /follow\s+back\s+guaranteed/i,
  /sub4sub/i,
  /dm\s+me\s+on\s+insta/i,
];

export const checkSpam = (text) => {
  if (!text) return { isSpam: false };
  for (const pattern of SPAM_PATTERNS) {
    if (pattern.test(text)) {
      return { isSpam: true, reason: "Promotional or bot spam pattern detected." };
    }
  }
  return { isSpam: false };
};

// ==========================================
// 3. REPEATED SPECIAL-CHARACTER & EMOJI DETECTION
// ==========================================
export const checkRepetitiveCharactersAndEmojis = (text) => {
  if (!text) return { isRepetitive: false };

  // 1. Check for 4+ consecutive identical special characters (e.g., !!!!!!!!, ???????, ......., @@@@@@)
  const repeatedSpecialCharRegex = /([!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`])\1{3,}/;
  if (repeatedSpecialCharRegex.test(text)) {
    return {
      isRepetitive: true,
      reason: "Repeated special characters detected (e.g. '!!!!' or '????').",
    };
  }

  // 2. Check for consecutive identical characters (e.g. "aaaaaa", "looooool" > 5 repetitions)
  const repeatedCharRegex = /(.)\1{5,}/iu;
  if (repeatedCharRegex.test(text)) {
    return {
      isRepetitive: true,
      reason: "Excessive character repetition detected.",
    };
  }

  // 3. Check for emoji flooding: 4+ consecutive identical emojis or excessive emoji ratio
  // Unicode Emoji Regex
  const emojiRegex = /(\p{Extended_Pictographic})/gu;
  const emojis = text.match(emojiRegex) || [];

  if (emojis.length > 0) {
    // 4+ consecutive identical emojis
    const repeatedEmojiRegex = /(\p{Extended_Pictographic})\1{3,}/u;
    if (repeatedEmojiRegex.test(text)) {
      return {
        isRepetitive: true,
        reason: "Excessive repeated emojis detected (e.g. multiple identical emojis in a row).",
      };
    }

    // If comment is overwhelmingly emojis (>60% of non-whitespace characters) and total emojis >= 5
    const nonWhitespaceCount = text.replace(/\s+/g, "").length;
    if (nonWhitespaceCount > 4 && (emojis.length / nonWhitespaceCount) > 0.6) {
      return {
        isRepetitive: true,
        reason: "Comment contains excessive emoji flooding without substantive content.",
      };
    }
  }

  return { isRepetitive: false };
};

// ==========================================
// 4. MALICIOUS LINKS & SUSPICIOUS URLS
// ==========================================
const URL_REGEX = /(https?:\/\/[^\s]+|www\.[^\s]+|[a-zA-Z0-9-]+\.(?:com|org|net|xyz|top|tk|ru|cc|to|ly|cn|info|biz|link|site|online|live)[^\s]*)/i;

const SUSPICIOUS_DOMAINS = [
  "grabify", "iplogger", "bit.ly", "tinyurl", "cutt.ly", "is.gd", "t.co",
  "goo.gl", "free-cash", "crypto-airdrop", "gift-card", "free-vbucks"
];

export const checkMaliciousLinks = (text) => {
  if (!text) return { hasMaliciousLink: false };

  // Detect any external URLs or link schemes
  if (URL_REGEX.test(text)) {
    const lower = text.toLowerCase();
    for (const sus of SUSPICIOUS_DOMAINS) {
      if (lower.includes(sus)) {
        return {
          hasMaliciousLink: true,
          isHighRisk: true,
          reason: `High-risk / IP-grabber / shortened URL detected (${sus}).`,
        };
      }
    }
    return {
      hasMaliciousLink: true,
      isHighRisk: false,
      reason: "External URLs and links are prohibited in comments for community safety.",
    };
  }

  return { hasMaliciousLink: false };
};

// ==========================================
// 5. MULTI-INSTANCE RATE LIMITER & FLOODING (MongoDB + Memory Fallback)
// ==========================================
const postingHistory = new Map(); // local fallback key -> [timestamp1, ...]

export const checkRateLimit = async (key, userid = null) => {
  const now = Date.now();
  const windowMs = 60 * 1000; // 60 seconds
  const maxCommentsPerWindow = 4;
  const rapidThreshold = 2; // rapid posts trigger CAPTCHA requirement

  let recentInWindow = [];
  let rapidRecent = [];

  // Shared multi-instance state via MongoDB for authenticated users
  if (userid && userid !== "guest") {
    try {
      const recentDocs = await comment
        .find({
          userid: String(userid),
          commentedon: { $gte: new Date(now - windowMs) },
        })
        .select("commentedon")
        .sort({ commentedon: 1 })
        .lean();

      recentInWindow = recentDocs.map((d) => new Date(d.commentedon).getTime());
      rapidRecent = recentInWindow.filter((t) => t > now - 45 * 1000);
    } catch {
      // Fallback to local map if DB query fails
    }
  }

  // Merge with local history (also covers unauthenticated/guest IP requests)
  const localHistory = postingHistory.get(key) || [];
  const localRecent = localHistory.filter((t) => t > now - windowMs);
  if (localRecent.length > recentInWindow.length) {
    recentInWindow = localRecent;
    rapidRecent = localHistory.filter((t) => t > now - 45 * 1000);
  }

  if (recentInWindow.length >= maxCommentsPerWindow) {
    return {
      exceeded: true,
      requireCaptcha: true,
      remainingSeconds: Math.max(
        1,
        Math.ceil((recentInWindow[0] + windowMs - now) / 1000)
      ),
      reason: "Rate limit exceeded. Too many comments posted in a short time.",
    };
  }

  const requireCaptcha = rapidRecent.length >= rapidThreshold;
  return {
    exceeded: false,
    requireCaptcha,
    reason: requireCaptcha
      ? "Frequent posting detected. Please complete CAPTCHA to verify you are human."
      : null,
  };
};

export const recordPostAttempt = (key) => {
  const now = Date.now();
  const cutoff = now - 5 * 60 * 1000;
  const history = (postingHistory.get(key) || []).filter((t) => t > cutoff);
  history.push(now);
  postingHistory.set(key, history);
};

// ==========================================
// 6. STATELESS HMAC CAPTCHA GENERATOR & VERIFIER
// ==========================================
const hashAnswer = (val) =>
  crypto.createHash("sha256").update(String(val).trim().toLowerCase()).digest("hex");

export const generateCaptcha = () => {
  const num1 = Math.floor(Math.random() * 15) + 3;
  const num2 = Math.floor(Math.random() * 12) + 2;
  const operators = ["+", "-", "x"];
  const op = operators[Math.floor(Math.random() * operators.length)];

  let answer = 0;
  if (op === "+") answer = num1 + num2;
  else if (op === "-") answer = num1 - num2;
  else if (op === "x") answer = num1 * num2;

  const codeChars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let visualCode = "";
  for (let i = 0; i < 4; i++) {
    visualCode += codeChars.charAt(Math.floor(Math.random() * codeChars.length));
  }

  const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes validity
  const payload = {
    n: crypto.randomBytes(12).toString("hex"),
    ah: hashAnswer(answer),
    vh: hashAnswer(visualCode),
    exp: expiresAt,
  };

  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", CAPTCHA_SECRET)
    .update(payloadB64)
    .digest("base64url");

  return {
    token: `${payloadB64}.${sig}`,
    question: `What is ${num1} ${op} ${num2}?`,
    visualCode,
    expiresInSeconds: 300,
  };
};

export const verifyCaptcha = async (token, userAnswer) => {
  if (!token || !userAnswer) {
    return { success: false, message: "CAPTCHA token and answer required." };
  }

  const parts = String(token).split(".");
  if (parts.length !== 2) {
    return { success: false, message: "CAPTCHA expired or invalid. Please request a new one." };
  }

  const [payloadB64, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", CAPTCHA_SECRET)
    .update(payloadB64)
    .digest("base64url");

  if (sig !== expectedSig) {
    return { success: false, message: "Invalid CAPTCHA signature. Please request a new one." };
  }

  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    return { success: false, message: "Malformed CAPTCHA token." };
  }

  if (!parsed?.exp || Date.now() > parsed.exp) {
    return { success: false, message: "CAPTCHA has expired. Please try again." };
  }

  const userHash = hashAnswer(userAnswer);
  if (userHash !== parsed.ah && userHash !== parsed.vh) {
    return { success: false, message: "Incorrect CAPTCHA answer. Please try again." };
  }

  // Enforce single-use across all Serverless instances via MongoDB TTL collection
  if (parsed.n) {
    try {
      const existing = await UsedCaptcha.findOne({ nonce: parsed.n }).lean();
      if (existing) {
        return { success: false, message: "CAPTCHA token has already been used. Please request a new one." };
      }
      await UsedCaptcha.create({
        nonce: parsed.n,
        expiresAt: new Date(parsed.exp),
      });
    } catch (err) {
      if (err?.code === 11000) {
        return { success: false, message: "CAPTCHA token has already been used. Please request a new one." };
      }
    }
  }

  return { success: true };
};

// ==========================================
// 7. MULTILINGUAL TRANSLATION ENGINE & CACHE
// ==========================================
const translationCache = new Map(); // key: `${text}::${targetLang}` -> { translatedText, detectedLang }

// Local dictionary fallback for common phrases across major languages
const FALLBACK_TRANSLATIONS = {
  es: {
    hello: "hola", "thank you": "gracias", "great video": "gran video",
    "awesome": "increíble", "amazing": "asombroso", "i love this": "me encanta esto",
    "good content": "buen contenido", "subscribe": "suscríbete"
  },
  fr: {
    hello: "bonjour", "thank you": "merci", "great video": "super vidéo",
    "awesome": "génial", "amazing": "incroyable", "i love this": "j'adore ça",
    "good content": "bon contenu"
  },
  de: {
    hello: "hallo", "thank you": "danke", "great video": "tolles video",
    "awesome": "fantastisch", "amazing": "erstaunlich", "i love this": "ich liebe das"
  },
  hi: {
    hello: "नमस्ते", "thank you": "धन्यवाद", "great video": "बहुत बढ़िया वीडियो",
    "awesome": "शानदार", "amazing": "अद्भुत", "i love this": "मुझे यह बहुत पसंद है"
  },
  ja: {
    hello: "こんにちは", "thank you": "ありがとう", "great video": "素晴らしい動画",
    "awesome": "最高", "amazing": "すごい", "i love this": "これが大好きです"
  },
  zh: {
    hello: "你好", "thank you": "谢谢", "great video": "很棒的视频",
    "awesome": "太棒了", "amazing": "太神奇了", "i love this": "我喜欢这个"
  },
  ar: {
    hello: "مرحبا", "thank you": "شكرا", "great video": "فيديو رائع",
    "awesome": "رائع", "amazing": "مذهل", "i love this": "أنا أحب هذا"
  },
  ru: {
    hello: "здравствуйте", "thank you": "спасибо", "great video": "отличное видео",
    "awesome": "потрясающе", "amazing": "удивительно", "i love this": "мне это нравится"
  }
};

export const translateText = async (text, targetLang = "en") => {
  if (!text || !text.trim()) {
    return { success: false, message: "Empty text cannot be translated." };
  }

  const cacheKey = `${text.trim()}::${targetLang.toLowerCase()}`;
  if (translationCache.has(cacheKey)) {
    return { success: true, ...translationCache.get(cacheKey) };
  }

  // 1. Primary: Use Google Translate public single translation endpoint
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
      targetLang
    )}&dt=t&q=${encodeURIComponent(text.trim())}`;

    const res = await axios.get(url, { timeout: 4500 });
    if (res.data && Array.isArray(res.data[0])) {
      const translatedParts = res.data[0].map((item) => item[0]).filter(Boolean);
      const translatedText = translatedParts.join("");
      const detectedLang = res.data[2] || "auto";

      const result = {
        translatedText,
        detectedLang,
        targetLang,
        service: "google",
      };
      translationCache.set(cacheKey, result);
      return { success: true, ...result };
    }
  } catch (err) {
    console.warn("Primary Google translation failed, trying fallback:", err.message);
  }

  // 2. Secondary: MyMemory Translation API
  try {
    const memUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      text.trim()
    )}&langpair=autodetect|${encodeURIComponent(targetLang)}`;
    const res = await axios.get(memUrl, { timeout: 4000 });
    if (res.data?.responseData?.translatedText) {
      const translatedText = res.data.responseData.translatedText;
      const detectedLang = res.data.responseData.detectedLanguage || "auto";

      const result = {
        translatedText,
        detectedLang,
        targetLang,
        service: "mymemory",
      };
      translationCache.set(cacheKey, result);
      return { success: true, ...result };
    }
  } catch (err) {
    console.warn("Secondary MyMemory translation failed:", err.message);
  }

  // 3. Fallback: Local Dictionary matching
  const lowerText = text.trim().toLowerCase();
  const dict = FALLBACK_TRANSLATIONS[targetLang];
  if (dict && dict[lowerText]) {
    const result = {
      translatedText: dict[lowerText],
      detectedLang: "en",
      targetLang,
      service: "dictionary_fallback",
    };
    translationCache.set(cacheKey, result);
    return { success: true, ...result };
  }

  // 4. Edge Case: Translation failure handling
  // Return a graceful failure object so caller does not crash and UI can display friendly message
  return {
    success: false,
    originalText: text,
    targetLang,
    message: "Translation service temporarily unreachable or language not supported. Displaying original text.",
  };
};

// ==========================================
// 8. EXTRACT MENTIONS (@username)
// ==========================================
export const extractMentions = (text) => {
  if (!text) return [];
  // Match @username (alphanumeric, underscores, hyphens, periods)
  const regex = /@([a-zA-Z0-9_\-\.]+)/g;
  const matches = [];
  let match;
  while ((match = regex.exec(text)) !== null) {
    matches.push(match[1]);
  }
  return [...new Set(matches)];
};
