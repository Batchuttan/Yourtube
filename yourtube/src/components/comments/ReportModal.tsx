import React, { useState } from "react";
import { PREDEFINED_REPORT_REASONS } from "./types";
import { Button } from "../ui/button";
import { AlertTriangle, CheckCircle2, Flag, X, ShieldAlert } from "lucide-react";
import axiosInstance from "@/lib/axiosinstance";

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  commentId: string;
  commentSnippet?: string;
  currentUserId?: string;
  currentUserName?: string;
  onReportSubmitted?: () => void;
}

export const ReportModal: React.FC<ReportModalProps> = ({
  isOpen,
  onClose,
  commentId,
  commentSnippet,
  currentUserId,
  currentUserName,
  onReportSubmitted,
}) => {
  const [selectedReason, setSelectedReason] = useState<string>("spam");
  const [details, setDetails] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setStatusMessage(null);

    const reasonObj = PREDEFINED_REPORT_REASONS.find((r) => r.id === selectedReason);

    try {
      const res = await axiosInstance.post(`/comment/report/${commentId}`, {
        reportedBy: currentUserId || "guest",
        reportedByName: currentUserName || "Community Member",
        reason: selectedReason,
        reasonLabel: reasonObj?.label || selectedReason,
        details: details.trim(),
      });

      if (res.data?.success) {
        setStatusMessage({
          type: "success",
          text: "Report submitted. The comment has been flagged for administrator review.",
        });
        if (onReportSubmitted) onReportSubmitted();
        setTimeout(() => {
          onClose();
          setStatusMessage(null);
          setDetails("");
        }, 1800);
      }
    } catch (error: any) {
      const errMsg =
        error.response?.data?.message ||
        "Failed to submit report. Please try again.";
      const isDuplicate = error.response?.data?.error === "duplicate_report";

      setStatusMessage({
        type: isDuplicate ? "info" : "error",
        text: errMsg,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-full bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400">
              <Flag className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-lg text-gray-900 dark:text-gray-100">
                Report Comment
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Flag for administrator review. Community dislikes do not delete comments.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {commentSnippet && (
            <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-800/60 border border-gray-200/60 dark:border-gray-700/60 text-xs text-gray-600 dark:text-gray-300 italic line-clamp-2">
              "{commentSnippet}"
            </div>
          )}

          {/* Feedback message banner */}
          {statusMessage && (
            <div
              className={`p-3.5 rounded-xl flex items-start gap-2.5 text-sm ${statusMessage.type === "success"
                  ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                  : statusMessage.type === "info"
                    ? "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
                    : "bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-800"
                }`}
            >
              {statusMessage.type === "success" ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : statusMessage.type === "info" ? (
                <ShieldAlert className="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400" />
              ) : (
                <AlertTriangle className="w-5 h-5 shrink-0 text-red-600 dark:text-red-400" />
              )}
              <span className="text-xs leading-relaxed">{statusMessage.text}</span>
            </div>
          )}

          {/* Predefined Reasons */}
          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">
              Reason for reporting
            </label>
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {PREDEFINED_REPORT_REASONS.map((r) => (
                <label
                  key={r.id}
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition text-left ${selectedReason === r.id
                      ? "border-red-500 bg-red-50/50 dark:bg-red-950/20 text-gray-900 dark:text-white"
                      : "border-gray-200 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/40 text-gray-700 dark:text-gray-300"
                    }`}
                >
                  <input
                    type="radio"
                    name="reportReason"
                    value={r.id}
                    checked={selectedReason === r.id}
                    onChange={() => setSelectedReason(r.id)}
                    className="mt-0.5 text-red-600 focus:ring-red-500"
                  />
                  <div>
                    <div className="text-sm font-medium">{r.label}</div>
                    <div className="text-xs text-gray-500 dark:text-gray-400">
                      {r.description}
                    </div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Additional Details */}
          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
              Additional Details (optional)
            </label>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Provide any additional context for the administrator..."
              rows={2}
              className="w-full text-sm p-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/50 text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-hidden focus:ring-2 focus:ring-red-500/50"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl text-sm"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm px-5"
            >
              {isSubmitting ? "Submitting..." : "Submit Report"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
