import video from "../Modals/video.js";
import fs from "fs";
import path from "path";
import ffmpeg from "fluent-ffmpeg";
import ffmpegStatic from "ffmpeg-static";
import ffprobeStatic from "ffprobe-static";
import { put } from "@vercel/blob";
import { handleUpload } from "@vercel/blob/client";

if (ffmpegStatic) {
  ffmpeg.setFfmpegPath(ffmpegStatic);
}
if (ffprobeStatic?.path) {
  ffmpeg.setFfprobePath(ffprobeStatic.path);
}

const resolveAssetPath = (rawPath) => {
  if (!rawPath) return "";
  const normalized = String(rawPath).replace(/\\/g, "/").replace(/^\/+/, "");
  const primary = path.resolve(process.cwd(), normalized);
  if (fs.existsSync(primary)) return primary;
  const tmpCandidate = path.resolve("/tmp", normalized);
  if (fs.existsSync(tmpCandidate)) return tmpCandidate;
  return primary;
};

let precomputedMetaCache = null;
const loadPrecomputedMeta = () => {
  if (precomputedMetaCache !== null) return precomputedMetaCache;
  try {
    const metaPath = path.resolve(process.cwd(), "uploads/thumbnails/metadata.json");
    if (fs.existsSync(metaPath)) {
      precomputedMetaCache = JSON.parse(fs.readFileSync(metaPath, "utf-8"));
      return precomputedMetaCache;
    }
  } catch { }
  precomputedMetaCache = {};
  return precomputedMetaCache;
};

// Helper: Transcode video into multiple resolutions asynchronously
const transcodeVideoResolutions = async (videoDocId, inputPath) => {
  const ext = path.extname(inputPath);
  const dir = path.dirname(inputPath);
  const name = path.basename(inputPath, ext);

  const resolutions = [
    { name: "1080p", size: "1920x1080", bitrate: "3500k" },
    { name: "720p", size: "?x720", bitrate: "1500k" },
    { name: "480p", size: "?x480", bitrate: "800k" },
    { name: "360p", size: "?x360", bitrate: "400k" },
  ];

  let completedCount = 0;
  let hasError = false;

  resolutions.forEach((res) => {
    const outputPath = path.join(dir, `${name}-${res.name}${ext}`);
    const command = ffmpeg(inputPath)
      .size(res.size)
      .videoCodec("libx264")
      .audioCodec("aac");

    if (res.bitrate) {
      command.videoBitrate(res.bitrate);
    }

    command
      .output(outputPath)
      .on("end", async () => {
        console.log(`Transcoded ${res.name} variant successfully: ${outputPath}`);
        completedCount++;
        if (completedCount === resolutions.length && !hasError) {
          await video.findByIdAndUpdate(videoDocId, { transcodingStatus: "completed" });
        }
      })
      .on("error", async (err) => {
        console.warn(`Transcoding ${res.name} variant skipped/error:`, err.message);
        hasError = true;
        await video.findByIdAndUpdate(videoDocId, { transcodingStatus: "error" });
      })
      .run();
  });
};

// ===============================
// Upload Video
// ===============================
export const uploadvideo = async (req, res) => {
  if (req.file === undefined && (!req.files || !req.files.file)) {
    return res
      .status(404)
      .json({ message: "Please upload an mp4 video file only" });
  }

  const videoFile = req.files?.file?.[0] || req.file;
  const subtitleFile = req.files?.subtitle?.[0];

  try {
    let rawTitle = req.body.videotitle || videoFile.originalname || "Untitled Video";
    const cleanedTitle = rawTitle.replace(/\.(mp4|webm|mov|avi|mkv|flv|wmv)$/i, "").trim() || "Untitled Video";

    const channelName = (req.body.videochanel || "").trim();
    if (!channelName || channelName === "guest") {
      return res.status(400).json({
        message: "A channel is required before uploading videos. Please create a channel first.",
      });
    }

    const isPremium = req.body.isPremium === "true" || req.body.isPremium === true;
    const isCourse = req.body.isCourse === "true" || req.body.isCourse === true;
    const requiredPlan = ["Free", "Bronze", "Silver", "Gold"].includes(req.body.requiredPlan)
      ? req.body.requiredPlan
      : isPremium
        ? "Bronze"
        : "Free";

    let resolvedFilePath = videoFile.path;
    let blobUrl = "";
    let resolvedSubtitlePath = subtitleFile ? subtitleFile.path : "";
    let subtitleBlobUrl = "";

    // Persist new uploads to Vercel Blob when configured (prevents ephemeral /tmp loss on Serverless)
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      try {
        const videoBuf = fs.readFileSync(videoFile.path);
        const safeVideoName = (videoFile.originalname || "video.mp4").replace(/[^a-zA-Z0-9._-]/g, "_");
        const uploadedVideoBlob = await put(`videos/${Date.now()}-${safeVideoName}`, videoBuf, {
          access: "public",
          contentType: videoFile.mimetype || "video/mp4",
          addRandomSuffix: true,
        });
        blobUrl = uploadedVideoBlob.url;
        if (process.env.VERCEL) {
          resolvedFilePath = uploadedVideoBlob.url;
        }
      } catch (blobErr) {
        console.warn("Vercel Blob video upload fallback to local disk:", blobErr.message);
      }

      if (subtitleFile) {
        try {
          let subContent = fs.readFileSync(subtitleFile.path, "utf-8");
          if (subtitleFile.path.endsWith(".srt") || !subContent.trim().startsWith("WEBVTT")) {
            subContent = "WEBVTT\n\n" + subContent.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
          }
          const safeSubName = (subtitleFile.originalname || "captions.vtt")
            .replace(/\.(srt|vtt)$/i, "")
            .replace(/[^a-zA-Z0-9._-]/g, "_");
          const uploadedSubBlob = await put(`subtitles/${Date.now()}-${safeSubName}.vtt`, subContent, {
            access: "public",
            contentType: "text/vtt; charset=utf-8",
            addRandomSuffix: true,
          });
          subtitleBlobUrl = uploadedSubBlob.url;
          if (process.env.VERCEL) {
            resolvedSubtitlePath = uploadedSubBlob.url;
          }
        } catch (subBlobErr) {
          console.warn("Vercel Blob subtitle upload fallback to local disk:", subBlobErr.message);
        }
      }
    }

    const file = new video({
      videotitle: cleanedTitle,
      filename: videoFile.originalname,
      filepath: resolvedFilePath,
      blobUrl,
      filetype: videoFile.mimetype,
      filesize: videoFile.size,
      videochanel: channelName,
      uploader: req.body.uploader,
      subtitlepath: resolvedSubtitlePath,
      subtitleBlobUrl,
      transcodingStatus: process.env.VERCEL && blobUrl ? "ready" : "pending",
      isPremium,
      isCourse,
      requiredPlan,
    });

    await file.save();

    // Trigger async transcoding for multi-quality streaming on persistent Node hosts
    if (!process.env.VERCEL && fs.existsSync(path.resolve(videoFile.path))) {
      transcodeVideoResolutions(file._id, path.resolve(videoFile.path));
    } else if (process.env.VERCEL && blobUrl) {
      // Clean up temporary /tmp uploads once persisted cleanly to Blob
      fs.unlink(videoFile.path, () => {});
      if (subtitleFile?.path) fs.unlink(subtitleFile.path, () => {});
    }

    return res.status(201).json({
      message: "File uploaded successfully",
      video: file,
    });
  } catch (error) {
    console.error("Upload error:", error);

    return res.status(500).json({
      message: "Something went wrong",
      error: error.message,
    });
  }
};

// ===============================
// Get All Videos
// ===============================
export const getallvideo = async (req, res) => {
  try {
    const files = await video.find();
    return res.status(200).json(files);
  } catch (error) {
    console.error("Get videos error:", error);

    return res.status(500).json({
      message: "Something went wrong",
      error: error.message,
    });
  }
};

// ===============================
// Increase Video Views
// ===============================
export const increaseviews = async (req, res) => {
  try {
    const { id } = req.params;

    const updatedVideo = await video.findByIdAndUpdate(
      id,
      { $inc: { views: 1 } },
      { new: true }
    );

    if (!updatedVideo) {
      return res.status(404).json({
        message: "Video not found",
      });
    }

    return res.status(200).json({
      message: "View counted",
      views: updatedVideo.views,
    });
  } catch (error) {
    console.error("View error:", error);

    return res.status(500).json({
      message: "Something went wrong",
      error: error.message,
    });
  }
};

// ===============================
// Direct Browser-to-Blob Upload Token & Registration (bypasses 4.5 MB Serverless cap)
// ===============================
export const handleBlobUpload = async (req, res) => {
  try {
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return res.status(503).json({
        message: "Direct Blob upload unavailable: BLOB_READ_WRITE_TOKEN is not configured.",
      });
    }

    const jsonResponse = await handleUpload({
      body: req.body,
      request: req,
      token: process.env.BLOB_READ_WRITE_TOKEN,
      onBeforeGenerateToken: async () => ({
        allowedContentTypes: [
          "video/mp4",
          "video/webm",
          "video/quicktime",
          "video/x-msvideo",
          "video/x-matroska",
          "video/ogg",
          "text/vtt",
          "text/plain",
          "application/x-subrip",
          "application/octet-stream",
        ],
        maximumSizeInBytes: 150 * 1024 * 1024,
        addRandomSuffix: true,
      }),
      onUploadCompleted: async () => {},
    });

    return res.status(200).json(jsonResponse);
  } catch (error) {
    console.error("Blob client upload token error:", error);
    return res.status(400).json({ error: error.message || "Failed to generate Blob upload token" });
  }
};

export const registerBlobVideo = async (req, res) => {
  try {
    const {
      videotitle,
      filename,
      filetype,
      filesize,
      blobUrl,
      subtitleBlobUrl = "",
      videochanel,
      uploader,
      isPremium,
      isCourse,
      requiredPlan,
    } = req.body || {};

    if (!blobUrl || !String(blobUrl).startsWith("https://")) {
      return res.status(400).json({ message: "Valid Vercel Blob URL is required." });
    }

    const channelName = String(videochanel || "").trim();
    if (!channelName || channelName === "guest") {
      return res.status(400).json({
        message: "A channel is required before uploading videos. Please create a channel first.",
      });
    }

    const rawTitle = videotitle || filename || "Untitled Video";
    const cleanedTitle =
      String(rawTitle).replace(/\.(mp4|webm|mov|avi|mkv|flv|wmv)$/i, "").trim() || "Untitled Video";

    const premiumFlag = isPremium === true || isPremium === "true";
    const courseFlag = isCourse === true || isCourse === "true";
    const plan = ["Free", "Bronze", "Silver", "Gold"].includes(requiredPlan)
      ? requiredPlan
      : premiumFlag
        ? "Bronze"
        : "Free";

    const file = new video({
      videotitle: cleanedTitle,
      filename: filename || `${cleanedTitle}.mp4`,
      filepath: blobUrl,
      blobUrl,
      filetype: filetype || "video/mp4",
      filesize: Number(filesize) || 0,
      videochanel: channelName,
      uploader,
      subtitlepath: subtitleBlobUrl || "",
      subtitleBlobUrl: subtitleBlobUrl || "",
      transcodingStatus: "ready",
      isPremium: premiumFlag,
      isCourse: courseFlag,
      requiredPlan: plan,
    });

    await file.save();

    return res.status(201).json({
      message: "File uploaded directly to cloud storage successfully",
      video: file,
    });
  } catch (error) {
    console.error("registerBlobVideo error:", error);
    return res.status(500).json({
      message: "Failed to register uploaded video",
      error: error.message,
    });
  }
};

// ===============================
// Stream Video (Multi-Resolution)
// ===============================
export const streamvideo = async (req, res) => {
  try {
    const { id } = req.params;
    const { quality } = req.query; // e.g. 1080p, 720p, 480p, 360p
    const videoFile = await video.findById(id);

    if (!videoFile) {
      return res.status(404).send("Video not found");
    }

    const rawFilePath = String(videoFile.filepath || "");
    const remoteBlobUrl =
      videoFile.blobUrl ||
      (rawFilePath.startsWith("http://") || rawFilePath.startsWith("https://") ? rawFilePath : "");

    let videoPath = rawFilePath.startsWith("http") ? "" : resolveAssetPath(rawFilePath);

    // If transcoded quality variant exists, route to that file
    if (videoPath && quality && quality !== "Auto") {
      const ext = path.extname(videoPath);
      const dir = path.dirname(videoPath);
      const name = path.basename(videoPath, ext);
      const variantPath = path.join(dir, `${name}-${quality}${ext}`);
      if (fs.existsSync(variantPath)) {
        videoPath = variantPath;
        console.log(`[Stream] Streaming ${quality} clarity variant: ${variantPath}`);
      } else {
        console.warn(`[Stream] Quality variant ${quality} not found on disk at ${variantPath}, streaming source video.`);
      }
    }

    if (!videoPath || !fs.existsSync(videoPath)) {
      if (remoteBlobUrl) {
        return res.redirect(302, remoteBlobUrl);
      }
      return res.status(404).send("Video file not found on server");
    }

    const stat = fs.statSync(videoPath);
    const fileSize = stat.size;
    const range = req.headers.range;
    const MAX_CHUNK = 1572864; // 1.5 MB per range chunk (keeps responses < Vercel 4.5 MB limit)

    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const requestedEnd = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      const end = Math.min(requestedEnd, start + MAX_CHUNK - 1, fileSize - 1);

      if (start >= fileSize) {
        res.status(416).send("Requested range not satisfiable\n" + start + " >= " + fileSize);
        return;
      }

      const chunksize = end - start + 1;
      const file = fs.createReadStream(videoPath, { start, end });
      const head = {
        "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        "Accept-Ranges": "bytes",
        "Content-Length": chunksize,
        "Content-Type": videoFile.filetype || "video/mp4",
        "Access-Control-Allow-Origin": "*",
      };

      res.writeHead(206, head);
      file.pipe(res);
    } else if (process.env.VERCEL && fileSize > 4 * 1024 * 1024) {
      // Initial chunk fallback under Vercel 4.5 MB response limit when Range header is omitted
      const end = Math.min(MAX_CHUNK - 1, fileSize - 1);
      const head = {
        "Content-Range": `bytes 0-${end}/${fileSize}`,
        "Accept-Ranges": "bytes",
        "Content-Length": end + 1,
        "Content-Type": videoFile.filetype || "video/mp4",
        "Access-Control-Allow-Origin": "*",
      };
      res.writeHead(206, head);
      fs.createReadStream(videoPath, { start: 0, end }).pipe(res);
    } else {
      const head = {
        "Content-Length": fileSize,
        "Content-Type": videoFile.filetype || "video/mp4",
        "Accept-Ranges": "bytes",
        "Access-Control-Allow-Origin": "*",
      };
      res.writeHead(200, head);
      fs.createReadStream(videoPath).pipe(res);
    }
  } catch (error) {
    console.error("Stream video error:", error);
    res.status(500).send("Server Error");
  }
};

// In-memory caches for high-speed hover scrubbing & metadata lookups
const thumbCache = new Map();
const metaCache = new Map();

// ===============================
// Get Video Metadata (Real Duration & Resolution via ffprobe)
// ===============================
export const getVideoMetadata = async (req, res) => {
  try {
    const { id } = req.params;
    if (metaCache.has(id)) {
      return res.status(200).json(metaCache.get(id));
    }

    const precomputed = loadPrecomputedMeta();
    if (precomputed[id]) {
      metaCache.set(id, precomputed[id]);
      return res.status(200).json(precomputed[id]);
    }

    const videoFile = await video.findById(id).lean();
    if (!videoFile) return res.status(404).json({ message: "Video not found" });

    const rawFilePath = String(videoFile.filepath || "");
    const localVideoPath = rawFilePath.startsWith("http") ? "" : resolveAssetPath(rawFilePath);
    const probeTarget =
      localVideoPath && fs.existsSync(localVideoPath)
        ? localVideoPath
        : videoFile.blobUrl || (rawFilePath.startsWith("http") ? rawFilePath : "");

    if (!probeTarget) {
      return res.status(200).json({
        _id: videoFile._id,
        videotitle: videoFile.videotitle,
        videochanel: videoFile.videochanel,
        duration: 0,
        width: 1280,
        height: 720,
      });
    }

    ffmpeg.ffprobe(probeTarget, (err, metadata) => {
      const formatDuration = Number(metadata?.format?.duration) || 0;
      const vStream = (metadata?.streams || []).find((s) => s.codec_type === "video");
      const payload = {
        _id: videoFile._id,
        videotitle: videoFile.videotitle,
        videochanel: videoFile.videochanel,
        duration: formatDuration,
        width: vStream?.width || 1280,
        height: vStream?.height || 720,
      };
      if (!err && formatDuration > 0) {
        if (metaCache.size > 400) metaCache.clear();
        metaCache.set(id, payload);
      }
      if (!res.headersSent) {
        return res.status(200).json(payload);
      }
    });
  } catch (error) {
    console.error("Metadata error:", error);
    if (!res.headersSent) res.status(500).json({ message: "Server Error" });
  }
};

// ===============================
// Get Video Thumbnail
// ===============================
export const getthumbnail = async (req, res) => {
  try {
    const { id } = req.params;
    const hd = req.query.hd === "1" || req.query.hd === "true";
    const timeVal = Math.max(0, Math.floor(parseFloat(req.query.time) || 0));
    const sizeStr = hd ? "640x360" : "240x135";
    const cacheKey = `${id}_${timeVal}_${hd ? "hd" : "sd"}`;

    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "public, max-age=86400");

    if (thumbCache.has(cacheKey)) {
      return res.send(thumbCache.get(cacheKey));
    }

    const staticThumbPath = path.resolve(process.cwd(), `uploads/thumbnails/${id}.jpg`);
    // Card thumbnails request no time or time=2&hd=1 -> serve instant cached poster JPEG
    if (fs.existsSync(staticThumbPath) && (!req.query.time || timeVal === 2)) {
      const staticBuf = fs.readFileSync(staticThumbPath);
      thumbCache.set(cacheKey, staticBuf);
      return res.send(staticBuf);
    }

    const videoFile = await video.findById(id);
    if (!videoFile) return res.status(404).send("Video not found");

    const rawFilePath = String(videoFile.filepath || "");
    const localVideoPath = rawFilePath.startsWith("http") ? "" : resolveAssetPath(rawFilePath);
    const ffmpegInput =
      localVideoPath && fs.existsSync(localVideoPath)
        ? localVideoPath
        : videoFile.blobUrl || (rawFilePath.startsWith("http") ? rawFilePath : "");

    if (!ffmpegInput) {
      if (fs.existsSync(staticThumbPath)) return res.send(fs.readFileSync(staticThumbPath));
      return res.status(404).send("File not found");
    }

    const extractFrame = (seekSec) =>
      new Promise((resolve) => {
        const buffers = [];
        const command = ffmpeg(ffmpegInput)
          .seekInput(seekSec)
          .frames(1)
          .size(sizeStr)
          .outputFormat("mjpeg")
          .on("error", () => resolve(Buffer.alloc(0)));

        const stream = command.pipe();
        stream.on("data", (chunk) => buffers.push(chunk));
        stream.on("end", () => resolve(Buffer.concat(buffers)));

        req.on("close", () => {
          try {
            command.kill("SIGKILL");
          } catch (e) { }
        });
      });

    let fullBuffer = await extractFrame(timeVal);
    if (fullBuffer.length === 0 && timeVal > 0) {
      fullBuffer = await extractFrame(0);
    }

    if (fullBuffer.length === 0 && fs.existsSync(staticThumbPath)) {
      fullBuffer = fs.readFileSync(staticThumbPath);
    }

    if (fullBuffer.length > 0) {
      if (thumbCache.size > 400) thumbCache.clear();
      thumbCache.set(cacheKey, fullBuffer);
    }
    if (!res.headersSent) res.send(fullBuffer);
  } catch (error) {
    console.error("Thumbnail error:", error);
    if (!res.headersSent) res.status(500).send("Server Error");
  }
};

// ===============================
// Stream Subtitles (Auto-converts SRT to VTT / Dynamic Fallback)
// ===============================
export const streamsubtitles = async (req, res) => {
  try {
    const { id } = req.params;
    const videoFile = await video.findById(id);

    if (!videoFile) {
      return res.status(404).send("Video not found");
    }

    let content = "";
    const rawSubPath = String(videoFile.subtitleBlobUrl || videoFile.subtitlepath || "");
    if (rawSubPath) {
      if (rawSubPath.startsWith("http://") || rawSubPath.startsWith("https://")) {
        try {
          const remoteRes = await fetch(rawSubPath);
          if (remoteRes.ok) {
            content = await remoteRes.text();
          }
        } catch { }
      } else {
        const subPath = resolveAssetPath(rawSubPath);
        if (fs.existsSync(subPath)) {
          content = fs.readFileSync(subPath, "utf-8");
        }
      }
      if (content && (rawSubPath.endsWith(".srt") || !content.trim().startsWith("WEBVTT"))) {
        content = "WEBVTT\n\n" + content.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
      }
    }

    // Default clean captions if no subtitle file exists
    if (!content) {
      content = `WEBVTT\n\n00:00:01.000 --> 00:00:05.000\n[Now Playing: ${videoFile.videotitle}]\n\n00:00:05.500 --> 00:00:10.000\nChannel: ${videoFile.videochanel || "YourTube"}\n\n00:00:10.500 --> 00:00:16.000\nShortcuts: Space (Play/Pause), Left/Right (Seek 10s), M (Mute), F (Fullscreen)\n`;
    }

    res.setHeader("Content-Type", "text/vtt; charset=utf-8");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.send(content);
  } catch (error) {
    console.error("Subtitle stream error:", error);
    res.status(500).send("Server error streaming subtitles");
  }
};