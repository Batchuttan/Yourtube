import React, { useEffect, useState } from "react";
import { Button } from "../ui/button";
import {
  ShieldAlert,
  X,
  CheckCircle,
  Trash2,
  FileText,
  Activity,
  AlertTriangle,
  RefreshCw,
  Clock,
  User,
} from "lucide-react";
import axiosInstance from "@/lib/axiosinstance";
import { CommentItem, ReportItem, ModerationLogItem } from "./types";
import { format } from "date-fns";

const safeFormat = (date: any, fmt: string, fallback: string = "") => {
  if (!date) return fallback;
  const d = new Date(date);
  return isNaN(d.getTime()) ? fallback : format(d, fmt);
};

interface AdminModerationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCommentStatusChanged?: () => void;
}

export const AdminModerationModal: React.FC<AdminModerationModalProps> = ({
  isOpen,
  onClose,
  onCommentStatusChanged,
}) => {
  const [activeTab, setActiveTab] = useState<"flagged" | "reports" | "logs">("flagged");
  const [flaggedComments, setFlaggedComments] = useState<any[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [logs, setLogs] = useState<ModerationLogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen, activeTab]);

  const loadData = async () => {
    setLoading(true);
    try {
      if (activeTab === "flagged") {
        const res = await axiosInstance.get("/comment/admin/flagged");
        setFlaggedComments(res.data);
      } else if (activeTab === "reports") {
        const res = await axiosInstance.get("/comment/admin/reports");
        setReports(res.data);
      } else if (activeTab === "logs") {
        const res = await axiosInstance.get("/comment/admin/logs");
        setLogs(res.data);
      }
    } catch (err) {
      console.error("Failed to load moderation data:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (commentId: string, action: "approve_keep" | "remove") => {
    setActionLoadingId(commentId);
    try {
      await axiosInstance.post(`/comment/admin/action/${commentId}`, {
        action,
        moderatorName: "Lead Administrator",
        moderatorNotes:
          action === "approve_keep"
            ? "Comment reviewed and determined compliant with community guidelines."
            : "Comment removed for violating platform rules.",
      });

      // Update state locally
      setFlaggedComments((prev) => prev.filter((c) => c._id !== commentId));
      if (onCommentStatusChanged) onCommentStatusChanged();
    } catch (err) {
      console.error("Moderation action failed:", err);
    } finally {
      setActionLoadingId(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/40">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-bold text-lg text-gray-900 dark:text-gray-100">
                Administrator Moderation Panel
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Review flagged comments, audit report logs & enforce community standards
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadData}
              title="Refresh"
              className="p-2 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 rounded-lg hover:bg-gray-200/50 dark:hover:bg-gray-800 transition"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              onClick={onClose}
              className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg hover:bg-gray-200/50 dark:hover:bg-gray-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-gray-200 dark:border-gray-800 px-5 gap-2 bg-white dark:bg-gray-900">
          <button
            onClick={() => setActiveTab("flagged")}
            className={`py-3 px-4 font-medium text-xs border-b-2 flex items-center gap-2 transition ${activeTab === "flagged"
                ? "border-purple-600 text-purple-600 dark:text-purple-400"
                : "border-transparent text-gray-500 hover:text-gray-800 dark:hover:text-gray-300"
              }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Flagged Comments ({flaggedComments.length})
          </button>
          <button
            onClick={() => setActiveTab("reports")}
            className={`py-3 px-4 font-medium text-xs border-b-2 flex items-center gap-2 transition ${activeTab === "reports"
                ? "border-purple-600 text-purple-600 dark:text-purple-400"
                : "border-transparent text-gray-500 hover:text-gray-800 dark:hover:text-gray-300"
              }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Report Logs
          </button>
          <button
            onClick={() => setActiveTab("logs")}
            className={`py-3 px-4 font-medium text-xs border-b-2 flex items-center gap-2 transition ${activeTab === "logs"
                ? "border-purple-600 text-purple-600 dark:text-purple-400"
                : "border-transparent text-gray-500 hover:text-gray-800 dark:hover:text-gray-300"
              }`}
          >
            <Activity className="w-3.5 h-3.5" />
            Moderation Audit Trail
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 flex-1 overflow-y-auto">
          {loading ? (
            <div className="py-16 text-center text-sm text-gray-500">
              Loading moderation data...
            </div>
          ) : activeTab === "flagged" ? (
            flaggedComments.length === 0 ? (
              <div className="py-16 text-center text-sm text-gray-500 flex flex-col items-center gap-2">
                <CheckCircle className="w-10 h-10 text-emerald-500" />
                <span>Zero pending flagged comments. All comments are currently in good standing!</span>
              </div>
            ) : (
              <div className="space-y-4">
                {flaggedComments.map((item) => (
                  <div
                    key={item._id}
                    className="p-4 rounded-xl border border-red-200 dark:border-red-950/60 bg-red-50/20 dark:bg-red-950/10 space-y-3"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
                        <span className="font-semibold text-gray-900 dark:text-gray-200">
                          {item.usercommented}
                        </span>
                        <span>•</span>
                        <span>{item.userlocation || "Global"}</span>
                        <span>•</span>
                        <span>
                          {safeFormat(item.commentedon, "PPp", "Recent")}
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 dark:bg-red-900/60 text-red-700 dark:text-red-300">
                        {item.reportCount || 1} report(s)
                      </span>
                    </div>

                    <div className="p-3 rounded-lg bg-white dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 text-sm text-gray-800 dark:text-gray-200">
                      {item.commentbody}
                    </div>

                    {/* Associated user reports */}
                    {item.reports && item.reports.length > 0 && (
                      <div className="text-xs space-y-1.5 pt-1">
                        <span className="font-medium text-gray-500 uppercase tracking-wider text-[10px]">
                          Report Details:
                        </span>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {item.reports.map((r: any) => (
                            <div
                              key={r._id}
                              className="p-2 rounded bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 text-[11px]"
                            >
                              <div className="font-semibold text-red-600 dark:text-red-400">
                                {r.reasonLabel || r.reason}
                              </div>
                              <div className="text-gray-500">
                                By: {r.reportedByName}
                              </div>
                              {r.details && (
                                <div className="text-gray-600 dark:text-gray-300 italic">
                                  "{r.details}"
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-red-100 dark:border-red-900/30">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={actionLoadingId === item._id}
                        onClick={() => handleAction(item._id, "approve_keep")}
                        className="rounded-lg text-emerald-600 dark:text-emerald-400 border-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-xs flex items-center gap-1.5"
                      >
                        <CheckCircle className="w-3.5 h-3.5" />
                        Approve & Keep
                      </Button>
                      <Button
                        size="sm"
                        disabled={actionLoadingId === item._id}
                        onClick={() => handleAction(item._id, "remove")}
                        className="bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove Comment
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : activeTab === "reports" ? (
            reports.length === 0 ? (
              <div className="py-16 text-center text-sm text-gray-500">
                No user reports on record.
              </div>
            ) : (
              <div className="space-y-3">
                {reports.map((rep) => (
                  <div
                    key={rep._id}
                    className="p-3.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/40 flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs text-red-600 dark:text-red-400 uppercase">
                          {rep.reasonLabel || rep.reason}
                        </span>
                        <span className="text-xs text-gray-400">•</span>
                        <span className="text-xs text-gray-600 dark:text-gray-400 flex items-center gap-1">
                          <User className="w-3 h-3" /> Reported by {rep.reportedByName}
                        </span>
                      </div>
                      {rep.details && (
                        <p className="text-xs text-gray-700 dark:text-gray-300">
                          {rep.details}
                        </p>
                      )}
                      <div className="text-[11px] text-gray-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {safeFormat(rep.createdAt, "PPp")}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] uppercase font-semibold ${rep.status === "dismissed"
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                          : rep.status === "removed"
                            ? "bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300"
                            : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                        }`}
                    >
                      {rep.status}
                    </span>
                  </div>
                ))}
              </div>
            )
          ) : (
            logs.length === 0 ? (
              <div className="py-16 text-center text-sm text-gray-500">
                No moderation logs recorded.
              </div>
            ) : (
              <div className="space-y-2.5">
                {logs.map((log) => (
                  <div
                    key={log._id}
                    className="p-3 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/40 dark:bg-gray-800/30 flex items-center justify-between text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-semibold uppercase tracking-wider text-[10px] px-1.5 py-0.5 rounded ${log.action === "approved_kept"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : log.action === "removed"
                                ? "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300"
                                : "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                            }`}
                        >
                          {log.action.replace("_", " ")}
                        </span>
                        <span className="font-medium text-gray-800 dark:text-gray-200">
                          {log.moderatorName}
                        </span>
                      </div>
                      <p className="text-gray-500 text-[11px]">{log.reason}</p>
                    </div>
                    <div className="text-[11px] text-gray-400 shrink-0">
                      {safeFormat(log.timestamp, "PPp")}
                    </div>
                  </div>
                ))}
              </div>
            )
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-100 dark:border-gray-800 bg-gray-50/40 dark:bg-gray-800/30 flex justify-end">
          <Button variant="ghost" onClick={onClose} className="rounded-xl text-sm">
            Close Panel
          </Button>
        </div>
      </div>
    </div>
  );
};
