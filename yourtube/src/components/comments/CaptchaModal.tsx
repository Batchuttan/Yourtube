import React, { useEffect, useState } from "react";
import { Button } from "../ui/button";
import { ShieldCheck, RefreshCw, X, AlertCircle } from "lucide-react";
import axiosInstance from "@/lib/axiosinstance";
import { CaptchaData } from "./types";

interface CaptchaModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSolved: (token: string, answer: string) => void;
  reason?: string;
}

export const CaptchaModal: React.FC<CaptchaModalProps> = ({
  isOpen,
  onClose,
  onSolved,
  reason,
}) => {
  const [captcha, setCaptcha] = useState<CaptchaData | null>(null);
  const [userAnswer, setUserAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      fetchNewCaptcha();
      setUserAnswer("");
      setErrorMsg(null);
    }
  }, [isOpen]);

  const fetchNewCaptcha = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await axiosInstance.get("/comment/captcha/get");
      setCaptcha(res.data);
    } catch (err) {
      console.error("Failed to load captcha:", err);
      setErrorMsg("Failed to generate security challenge. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userAnswer.trim() || !captcha) {
      setErrorMsg("Please enter your answer.");
      return;
    }
    // Pass solved token and answer back to submission handler
    onSolved(captcha.token, userAnswer.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-lg text-gray-900 dark:text-gray-100">
                Security Verification
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Quick human verification check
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

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs text-gray-600 dark:text-gray-300">
            {reason ||
              "To maintain a spam-free community and prevent comment flooding, please solve this quick verification puzzle before posting."}
          </p>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* CAPTCHA Display Card */}
          <div className="p-4 rounded-xl border border-dashed border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-xs uppercase tracking-wider font-semibold text-gray-400">
                Math Puzzle:
              </span>
              <div className="text-xl font-bold font-mono tracking-wider text-gray-900 dark:text-white">
                {captcha?.question || "Loading..."}
              </div>
              <div className="text-[11px] text-gray-500">
                Or enter security code:{" "}
                <span className="font-mono font-bold tracking-widest text-blue-600 dark:text-blue-400 select-all">
                  {captcha?.visualCode || "----"}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={fetchNewCaptcha}
              disabled={loading}
              title="Refresh challenge"
              className="p-2.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 transition"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
              Your Answer
            </label>
            <input
              type="text"
              autoFocus
              value={userAnswer}
              onChange={(e) => setUserAnswer(e.target.value)}
              placeholder="Enter result or security code"
              className="w-full text-base font-medium p-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100 dark:border-gray-800">
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              className="rounded-xl text-sm"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading || !userAnswer.trim()}
              className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm px-5"
            >
              Verify & Post
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
