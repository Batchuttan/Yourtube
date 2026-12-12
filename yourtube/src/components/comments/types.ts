export interface EditHistoryItem {
  _id?: string;
  commentbody: string;
  editedAt: string;
  editedBy: string;
  version: number;
}

export interface CommentItem {
  _id: string;
  videoid: string;
  userid: string;
  commentbody: string;
  usercommented: string;
  userimage?: string;
  userlocation?: string;
  parentCommentId?: string | null;
  likes: string[];
  dislikes: string[];
  isEdited?: boolean;
  editedAt?: string | null;
  version?: number;
  editHistory?: EditHistoryItem[];
  isDeleted?: boolean;
  mentions?: string[];
  detectedLanguage?: string;
  isFlagged?: boolean;
  reportCount?: number;
  commentedon: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ReportItem {
  _id: string;
  commentId: string;
  videoid?: string;
  reportedBy: string;
  reportedByName: string;
  reason: "spam" | "harassment" | "offensive" | "malicious_links" | "misinformation" | "other";
  reasonLabel?: string;
  details?: string;
  status: "pending" | "reviewed" | "dismissed" | "removed";
  moderatorNotes?: string;
  createdAt: string;
}

export interface ModerationLogItem {
  _id: string;
  commentId?: string;
  commentSnippet?: string;
  action: "flagged" | "reviewed" | "approved_kept" | "removed" | "warning_issued" | "dismissed_reports";
  moderatorId?: string;
  moderatorName: string;
  reason?: string;
  timestamp: string;
}

export interface CaptchaData {
  token: string;
  question: string;
  visualCode: string;
  expiresInSeconds: number;
}

export interface TranslationData {
  translatedText: string;
  detectedLang: string;
  targetLang: string;
  service?: string;
}

export const SUPPORTED_LANGUAGES = [
  { code: "en", name: "English" },
  { code: "es", name: "Spanish (Español)" },
  { code: "hi", name: "Hindi (हिन्दी)" },
  { code: "fr", name: "French (Français)" },
  { code: "de", name: "German (Deutsch)" },
  { code: "ja", name: "Japanese (日本語)" },
  { code: "zh", name: "Chinese (中文)" },
  { code: "ar", name: "Arabic (العربية)" },
  { code: "ru", name: "Russian (Русский)" },
  { code: "pt", name: "Portuguese (Português)" },
  { code: "it", name: "Italian (Italiano)" },
  { code: "ko", name: "Korean (한국어)" },
  { code: "bn", name: "Bengali (বাংলা)" },
  { code: "te", name: "Telugu (తెలుగు)" },
  { code: "ml", name: "Malayalam" },
  { code: "ta", name: "Tamil (தமிழ்)" },
];

export const PREDEFINED_REPORT_REASONS = [
  {
    id: "spam",
    label: "Spam or commercial content",
    description: "Advertisements, crypto giveaways, promotional links, or bot messages",
  },
  {
    id: "harassment",
    label: "Harassment or bullying",
    description: "Targeted harassment, personal attacks, or threatening behavior",
  },
  {
    id: "offensive",
    label: "Offensive content / Hate speech",
    description: "Slurs, profanity, abusive words, or discriminatory remarks",
  },
  {
    id: "malicious_links",
    label: "Malicious links or phishing",
    description: "Suspicious URLs, IP grabbers, shortened links, or malware",
  },
  {
    id: "misinformation",
    label: "Misinformation or deception",
    description: "Harmful false claims, fake news, or deceptive narratives",
  },
  {
    id: "other",
    label: "Other community violation",
    description: "Other issues violating platform safety guidelines",
  },
];
