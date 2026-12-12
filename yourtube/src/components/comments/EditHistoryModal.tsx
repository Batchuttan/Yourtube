import React, { useEffect, useState } from "react";
import { Button } from "../ui/button";
import { History, X, Clock, CheckCircle } from "lucide-react";
import axiosInstance from "@/lib/axiosinstance";
import { EditHistoryItem } from "./types";
import { format } from "date-fns";

const safeFormat = (date: any, fmt: string, fallback: string = "Earlier") => {
  if (!date) return fallback;
  const d = new Date(date);
  return isNaN(d.getTime()) ? fallback : format(d, fmt);
};

interface EditHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  commentId: string;
}

export const EditHistoryModal: React.FC<EditHistoryModalProps> = ({
  isOpen,
  onClose,
  commentId,
}) => {
  const [loading, setLoading] = useState(true);
  const [historyData, setHistoryData] = useState<{
    currentText: string;
    version: number;
    editHistory: EditHistoryItem[];
  } | null>(null);

  useEffect(() => {
    if (isOpen && commentId) {
      loadHistory();
    }
  }, [isOpen, commentId]);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const res = await axiosInstance.get(`/comment/history/${commentId}`);
      setHistoryData(res.data);
    } catch (err) {
      console.error("Failed to fetch comment history:", err);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-lg text-gray-900 dark:text-gray-100">
                Comment Revision History
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Audit trail of changes made to this comment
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

        {/* Content */}
        <div className="p-5 max-h-[60vh] overflow-y-auto space-y-4">
          {loading ? (
            <div className="py-8 text-center text-sm text-gray-500">
              Loading revision logs...
            </div>
          ) : !historyData || (historyData.editHistory.length === 0 && !historyData.currentText) ? (
            <div className="py-8 text-center text-sm text-gray-500">
              No previous revisions recorded.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Current Version */}
              <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/40 dark:bg-blue-950/20 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300">
                    <CheckCircle className="w-3.5 h-3.5" /> Current Version (v{historyData.version || 1})
                  </span>
                </div>
                <p className="text-sm text-gray-800 dark:text-gray-200 whitespace-pre-wrap">
                  {historyData.currentText}
                </p>
              </div>

              {/* Historical revisions */}
              {historyData.editHistory.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Previous Versions ({historyData.editHistory.length})
                  </div>
                  {[...historyData.editHistory].reverse().map((item, idx) => (
                    <div
                      key={item._id || idx}
                      className="p-3.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/40 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
                        <span className="font-medium text-gray-700 dark:text-gray-300">
                          Version {item.version || historyData.editHistory.length - idx}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {safeFormat(item.editedAt, "PPp")}
                        </span>
                      </div>
                      <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
                        {item.commentbody}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-100 dark:border-gray-800 flex justify-end">
          <Button variant="ghost" onClick={onClose} className="rounded-xl text-sm">
            Close
          </Button>
        </div>
      </div>
    </div>
  );
};
