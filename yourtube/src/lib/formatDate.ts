import { format } from "date-fns";

/**
 * Converts any date input into authentic YouTube relative time strings:
 * - < 1 min: "Just now"
 * - < 1 hour: "X minutes ago" (e.g. "48 minutes ago", "53 minutes ago")
 * - < 24 hours: "X hours ago" (e.g. "1 hour ago", "2 hours ago")
 * - < 7 days: "X days ago" (e.g. "1 day ago", "3 days ago")
 * - < 30 days: "X weeks ago" (e.g. "1 week ago")
 * - < 365 days: "X months ago" (e.g. "1 month ago")
 * - 1+ years: "X years ago"
 * Prevents Invalid time value crashes and persists stable countdowns.
 */
export function formatTimeAgo(dateInput: any): string {
  if (!dateInput) return "Just now";
  try {
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return "Just now";

    const now = Date.now();
    const diffSec = Math.floor((now - d.getTime()) / 1000);

    // Negative / future clock skew guard
    if (diffSec < 60) return "Just now";

    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) {
      return `${diffMin} ${diffMin === 1 ? "minute" : "minutes"} ago`;
    }

    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) {
      return `${diffHours} ${diffHours === 1 ? "hour" : "hours"} ago`;
    }

    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) {
      return `${diffDays} ${diffDays === 1 ? "day" : "days"} ago`;
    }

    if (diffDays < 30) {
      const diffWeeks = Math.max(1, Math.floor(diffDays / 7));
      return `${diffWeeks} ${diffWeeks === 1 ? "week" : "weeks"} ago`;
    }

    if (diffDays < 365) {
      const diffMonths = Math.min(11, Math.max(1, Math.floor(diffDays / 30)));
      return `${diffMonths} ${diffMonths === 1 ? "month" : "months"} ago`;
    }

    const diffYears = Math.max(1, Math.floor(diffDays / 365));
    return `${diffYears} ${diffYears === 1 ? "year" : "years"} ago`;
  } catch {
    return "Just now";
  }
}

/**
 * Strips common file extensions (.mp4, .webm, .mov, .avi, .mkv, .flv, .wmv) from video titles for clean display.
 */
export function cleanVideoTitle(title?: string): string {
  if (!title) return "";
  return title.replace(/\.(mp4|webm|mov|avi|mkv|flv|wmv)$/i, "").trim();
}

/**
 * Safely formats a date with date-fns format() without throwing Invalid time value.
 */
export function safeFormatDate(
  dateInput: any,
  formatPattern: string,
  fallback: string = ""
): string {
  if (!dateInput) return fallback;
  try {
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return fallback;
    return format(d, formatPattern);
  } catch {
    return fallback;
  }
}

