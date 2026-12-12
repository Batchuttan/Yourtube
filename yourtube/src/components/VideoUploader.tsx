import { Check, FileText, FileVideo, Upload, X } from "lucide-react";
import React, { ChangeEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Progress } from "./ui/progress";
import { upload as blobClientUpload } from "@vercel/blob/client";
import axiosInstance from "@/lib/axiosinstance";

const VideoUploader = ({
  channelId,
  channelName,
  onUploadSuccess,
  onCancel,
}: any) => {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [subtitleFile, setSubtitleFile] = useState<File | null>(null);
  const [videoTitle, setVideoTitle] = useState("");
  const [isPremium, setIsPremium] = useState(false);
  const [isCourse, setIsCourse] = useState(false);
  const [requiredPlan, setRequiredPlan] = useState<"Free" | "Bronze" | "Silver" | "Gold">("Free");
  const [uploadComplete, setUploadComplete] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const subtitleInputRef = useRef<HTMLInputElement>(null);

  const handlefilechange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const file = files[0];
      if (!file.type.startsWith("video/")) {
        toast.error("Please upload a valid video file.");
        return;
      }
      if (file.size > 100 * 1024 * 1024) {
        toast.error("File size exceeds 100MB limit.");
        return;
      }
      setVideoFile(file);
      const filename = file.name;
      const cleanName = filename.replace(/\.(mp4|webm|mov|avi|mkv|flv|wmv)$/i, "").trim();
      if (!videoTitle) {
        setVideoTitle(cleanName);
      }
    }
  };

  const handlesubtitlechange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const file = files[0];
      if (!file.name.endsWith(".vtt") && !file.name.endsWith(".srt")) {
        toast.error("Please upload a .vtt or .srt subtitle file.");
        return;
      }
      setSubtitleFile(file);
    }
  };

  const resetForm = () => {
    setVideoFile(null);
    setSubtitleFile(null);
    setVideoTitle("");
    setIsPremium(false);
    setIsCourse(false);
    setRequiredPlan("Free");
    setIsUploading(false);
    setUploadProgress(0);
    setUploadComplete(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    if (subtitleInputRef.current) {
      subtitleInputRef.current.value = "";
    }
  };

  const cancelUpload = () => {
    if (isUploading) {
      toast.error("Your video upload has been cancelled");
    }
    resetForm();
    if (onCancel) onCancel();
  };

  const handleUpload = async () => {
    if (!channelName || !channelName.trim()) {
      toast.error("Please create a channel before uploading videos.");
      return;
    }
    if (!videoFile || !videoTitle.trim()) {
      toast.error("Please provide file and title");
      return;
    }
    const cleanTitle = videoTitle.replace(/\.(mp4|webm|mov|avi|mkv|flv|wmv)$/i, "").trim() || "Untitled Video";
    const backendUrl =
      process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";
    const resolvedPlan = isPremium ? (requiredPlan === "Free" ? "Bronze" : requiredPlan) : "Free";
    const useDirectBlob =
      !backendUrl.includes("localhost") && !backendUrl.includes("127.0.0.1");

    try {
      setIsUploading(true);
      setUploadProgress(0);

      if (useDirectBlob || videoFile.size > 4 * 1024 * 1024) {
        try {
          const safeVideoName = videoFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
          const uploadedVideo = await blobClientUpload(
            `videos/${Date.now()}-${safeVideoName}`,
            videoFile,
            {
              access: "public",
              handleUploadUrl: `${backendUrl}/video/blob-upload`,
              multipart: videoFile.size > 5 * 1024 * 1024,
              contentType: videoFile.type || "video/mp4",
              onUploadProgress: (evt) => {
                setUploadProgress(Math.min(96, Math.round(evt.percentage)));
              },
            }
          );

          let subtitleBlobUrl = "";
          if (subtitleFile) {
            let subPayload: File | string = subtitleFile;
            let subContentType = "text/vtt; charset=utf-8";
            if (subtitleFile.name.endsWith(".srt")) {
              const rawSub = await subtitleFile.text();
              subPayload =
                "WEBVTT\n\n" + rawSub.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
            }
            const safeSubName = subtitleFile.name
              .replace(/\.(srt|vtt)$/i, "")
              .replace(/[^a-zA-Z0-9._-]/g, "_");
            const uploadedSub = await blobClientUpload(
              `subtitles/${Date.now()}-${safeSubName}.vtt`,
              new Blob([subPayload], { type: subContentType }),
              {
                access: "public",
                handleUploadUrl: `${backendUrl}/video/blob-upload`,
                contentType: subContentType,
              }
            );
            subtitleBlobUrl = uploadedSub.url;
          }

          await axiosInstance.post("/video/register-blob", {
            videotitle: cleanTitle,
            filename: videoFile.name,
            filetype: videoFile.type || "video/mp4",
            filesize: videoFile.size,
            blobUrl: uploadedVideo.url,
            subtitleBlobUrl,
            videochanel: channelName,
            uploader: channelId,
            isPremium,
            isCourse,
            requiredPlan: resolvedPlan,
          });
          setUploadProgress(100);
          toast.success("Upload successfully");
          resetForm();
          if (onUploadSuccess) onUploadSuccess();
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("yourtube:video-uploaded"));
          }
          return;
        } catch (blobErr: any) {
          // If local dev lacks BLOB_READ_WRITE_TOKEN and file is small, fall back to Express multer upload
          if (videoFile.size > 4 * 1024 * 1024) {
            throw blobErr;
          }
          console.warn("Direct Blob upload skipped, falling back to multipart:", blobErr?.message);
        }
      }

      const formdata = new FormData();
      formdata.append("file", videoFile);
      if (subtitleFile) {
        formdata.append("subtitle", subtitleFile);
      }
      formdata.append("videotitle", cleanTitle);
      formdata.append("videochanel", channelName);
      formdata.append("uploader", channelId);
      formdata.append("isPremium", String(isPremium));
      formdata.append("isCourse", String(isCourse));
      formdata.append("requiredPlan", resolvedPlan);

      await axiosInstance.post("/video/upload", formdata, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
        onUploadProgress: (progresEvent: any) => {
          const progress = Math.round(
            (progresEvent.loaded * 100) / progresEvent.total
          );
          setUploadProgress(progress);
        },
      });
      toast.success("Upload successfully");
      resetForm();
      if (onUploadSuccess) onUploadSuccess();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("yourtube:video-uploaded"));
      }
    } catch (error) {
      console.error("Error uploading video:", error);
      toast.error("There was an error uploading your video. Please try again.");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="w-full">
      <div className="space-y-4">
        {!videoFile ? (
          <div
            className="border-2 border-dashed border-gray-300 dark:border-gray-700 hover:border-gray-400 dark:hover:border-gray-500 rounded-2xl p-8 sm:p-12 text-center cursor-pointer bg-gray-50 dark:bg-[#181818] hover:bg-gray-100 dark:hover:bg-[#202020] transition-all flex flex-col items-center justify-center min-h-[280px]"
            onClick={() => fileInputRef.current?.click()}
          >
            <div className="w-20 h-20 rounded-full bg-gray-200/80 dark:bg-[#282828] flex items-center justify-center mb-5 text-gray-500 dark:text-gray-300 shadow-inner">
              <Upload className="w-10 h-10" />
            </div>
            <p className="text-lg font-semibold text-gray-900 dark:text-white">
              Drag and drop video files to upload
            </p>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              or click to select files
            </p>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-6">
              MP4, WebM, MOV or AVI • Up to 100MB
            </p>
            <input
              type="file"
              ref={fileInputRef}
              className="hidden"
              accept="video/*"
              onChange={handlefilechange}
            />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-3 bg-white dark:bg-gray-900 rounded-lg border dark:border-gray-700">
              <div className="bg-blue-100 dark:bg-blue-950 p-2 rounded-md">
                <FileVideo className="w-6 h-6 text-blue-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{videoFile.name}</p>
                <p className="text-sm text-gray-500">
                  {(videoFile.size / (1024 * 1024)).toFixed(2)} MB
                </p>
              </div>
              {!isUploading && (
                <Button variant="ghost" size="icon" onClick={cancelUpload}>
                  <X className="w-5 h-5" />
                </Button>
              )}
              {uploadComplete && (
                <div className="bg-green-100 p-1 rounded-full">
                  <Check className="w-5 h-5 text-green-600" />
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <Label htmlFor="title">Title (required)</Label>
                <Input
                  id="title"
                  value={videoTitle}
                  onChange={(e) => setVideoTitle(e.target.value)}
                  placeholder="Add a title that describes your video"
                  disabled={isUploading || uploadComplete}
                  className="mt-1"
                />
              </div>

              {/* Subtitles Input */}
              <div className="space-y-2">
                <Label htmlFor="subtitles">Subtitles / Captions (optional, .vtt or .srt)</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="subtitles"
                    type="file"
                    ref={subtitleInputRef}
                    accept=".vtt,.srt"
                    onChange={handlesubtitlechange}
                    disabled={isUploading || uploadComplete}
                  />
                  {subtitleFile && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        setSubtitleFile(null);
                        if (subtitleInputRef.current) subtitleInputRef.current.value = "";
                      }}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  )}
                </div>
                {subtitleFile && (
                  <p className="text-xs text-green-600 flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5" /> {subtitleFile.name}
                  </p>
                )}
              </div>

              {/* Premium / Exclusive Course Options */}
              <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-[#1a1a1a] p-3 space-y-2.5">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isPremium}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setIsPremium(checked);
                        if (checked && requiredPlan === "Free") setRequiredPlan("Bronze");
                        if (!checked && !isCourse) setRequiredPlan("Free");
                      }}
                      disabled={isUploading || uploadComplete}
                      className="rounded border-gray-400"
                    />
                    <span className="font-medium">Members-only / Premium video</span>
                  </label>
                  <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isCourse}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setIsCourse(checked);
                        if (checked && !isPremium) {
                          setIsPremium(true);
                          if (requiredPlan === "Free") setRequiredPlan("Bronze");
                        }
                      }}
                      disabled={isUploading || uploadComplete}
                      className="rounded border-gray-400"
                    />
                    <span className="font-medium">Exclusive Course</span>
                  </label>
                </div>

                {(isPremium || isCourse) && (
                  <div className="flex items-center gap-2 pt-1">
                    <Label htmlFor="requiredPlan" className="text-xs text-gray-600 dark:text-gray-400 shrink-0">
                      Minimum Plan:
                    </Label>
                    <select
                      id="requiredPlan"
                      value={requiredPlan === "Free" ? "Bronze" : requiredPlan}
                      onChange={(e) => setRequiredPlan(e.target.value as any)}
                      disabled={isUploading || uploadComplete}
                      className="text-xs rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-[#222] px-2.5 py-1 text-gray-900 dark:text-white"
                    >
                      <option value="Bronze">Bronze</option>
                      <option value="Silver">Silver</option>
                      <option value="Gold">Gold</option>
                    </select>
                  </div>
                )}
              </div>
            </div>

            {isUploading && (
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span>Uploading...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <Progress value={uploadProgress} className="h-2" />
              </div>
            )}

            <div className="flex justify-end gap-3">
              {!uploadComplete && (
                <>
                  <Button onClick={cancelUpload} disabled={uploadComplete}>
                    Cancel
                  </Button>
                  <Button
                    onClick={handleUpload}
                    disabled={
                      isUploading || !videoTitle.trim() || uploadComplete
                    }
                  >
                    {isUploading ? "Uploading..." : "Upload"}
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default VideoUploader;