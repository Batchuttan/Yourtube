import mongoose from "mongoose";
import video from "../Modals/video.js";
import history from "../Modals/history.js";

export const handlehistory = async (req, res) => {
  const { userId } = req.body;
  const { videoId } = req.params;
  try {
    if (!mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(videoId)) {
      return res.status(200).json({ history: false });
    }
    await history.findOneAndUpdate(
      { viewer: userId, videoid: videoId },
      { $set: { likedon: Date.now() } },
      { new: true, upsert: true }
    );
    return res.status(200).json({ history: true });
  } catch (error) {
    console.error(" error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

export const deletehistory = async (req, res) => {
  const { historyId } = req.params;
  try {
    if (!mongoose.Types.ObjectId.isValid(historyId)) {
      return res.status(400).json({ message: "Invalid history ID" });
    }
    await history.findByIdAndDelete(historyId);
    return res.status(200).json({ deleted: true });
  } catch (error) {
    console.error("deletehistory error:", error);
    return res.status(500).json({ message: "Failed to remove history entry" });
  }
};

export const handleview = async (req, res) => {
  const { videoId } = req.params;
  try {
    const updated = await video.findByIdAndUpdate(
      videoId,
      { $inc: { views: 1 } },
      { new: true }
    );
    return res.status(200).json(updated);
  } catch (error) {
    console.error(" error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

export const getallhistoryVideo = async (req, res) => {
  const { userId } = req.params;
  try {
    const historyvideo = await history
      .find({ viewer: userId })
      .populate({
        path: "videoid",
        model: "videofiles",
      })
      .sort({ likedon: -1, updatedAt: -1 })
      .exec();
    return res.status(200).json(historyvideo.filter((h) => h.videoid !== null));
  } catch (error) {
    console.error(" error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

export const updateProgress = async (req, res) => {
  const { videoId } = req.params;
  let userId, progress, duration, completed, percent;

  // Handle standard JSON and text/plain beacon payloads seamlessly
  if (typeof req.body === "string") {
    try {
      const parsed = JSON.parse(req.body);
      userId = parsed.userId;
      progress = parsed.progress;
      duration = parsed.duration;
      completed = parsed.completed;
      percent = parsed.percent;
    } catch (e) {
      // Ignored
    }
  } else if (req.body) {
    userId = req.body.userId;
    progress = req.body.progress;
    duration = req.body.duration;
    completed = req.body.completed;
    percent = req.body.percent;
  }

  if (!userId) {
    return res.status(400).json({ message: "userId is required" });
  }

  const numProgress = Number(progress) || 0;
  const numDuration = Number(duration) || 0;
  const isCompleted = Boolean(completed);
  let numPercent = Number(percent);
  if (isNaN(numPercent) || numPercent <= 0) {
    numPercent = numDuration > 0 ? Math.min(100, Math.max(0, (numProgress / numDuration) * 100)) : 0;
  }

  // Gracefully handle non-ObjectId guests or invalid IDs
  if (!mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(videoId)) {
    return res.status(200).json({
      viewer: userId,
      videoid: videoId,
      progress: numProgress,
      duration: numDuration,
      percent: numPercent,
      completed: isCompleted,
      resumeTime: isCompleted ? 0 : numProgress,
      shouldResume: !isCompleted && numProgress > 2,
      autoplay: true,
      guest: true,
    });
  }

  try {
    const updateDoc = {
      progress: numProgress,
      duration: numDuration,
      percent: numPercent,
      completed: isCompleted,
      likedon: Date.now(),
    };

    const updated = await history.findOneAndUpdate(
      { viewer: userId, videoid: videoId },
      updateDoc,
      { new: true, upsert: true }
    );

    return res.status(200).json({
      ...updated.toObject(),
      progress: numProgress,
      duration: numDuration,
      percent: numPercent,
      resumeTime: isCompleted ? 0 : numProgress,
      shouldResume: !isCompleted && numProgress > 2,
      autoplay: true,
    });
  } catch (error) {
    console.error("updateProgress error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

export const getAllUserProgress = async (req, res) => {
  const { userId } = req.params;
  try {
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(200).json({});
    }
    const records = await history.find({ viewer: userId });
    const progressMap = {};
    records.forEach((r) => {
      const vId = r.videoid?.toString();
      if (vId) {
        const p = Number(r.progress) || 0;
        const d = Number(r.duration) || 0;
        const comp = Boolean(r.completed);
        let pct = Number(r.percent);
        if (isNaN(pct) || pct <= 0) {
          pct = d > 0 ? Math.min(100, Math.round((p / d) * 100)) : 0;
        }
        progressMap[vId] = {
          progress: p,
          duration: d,
          percent: comp ? 100 : pct,
          completed: comp,
        };
      }
    });
    return res.status(200).json(progressMap);
  } catch (error) {
    console.error("getAllUserProgress error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

export const getProgress = async (req, res) => {
  const { userId, videoId } = req.params;
  try {
    if (!mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(videoId)) {
      return res.status(200).json({
        progress: 0,
        completed: false,
        resumeTime: 0,
        shouldResume: false,
        autoplay: true,
        status: "new",
      });
    }

    const record = await history.findOne({ viewer: userId, videoid: videoId });
    if (!record) {
      return res.status(200).json({
        progress: 0,
        completed: false,
        resumeTime: 0,
        shouldResume: false,
        autoplay: true,
        status: "new",
      });
    }

    const rawProgress = Number(record.progress) || 0;
    const isCompleted = Boolean(record.completed);
    const rawDuration = Number(record.duration) || 0;
    const calcPercent =
      Number(record.percent) ||
      (rawDuration > 0 ? Math.min(100, Math.round((rawProgress / rawDuration) * 100)) : 0);

    // 1. Video already finished playing before:
    // Should NOT resume from end; it should restart from 0:00 and automatically start playing!
    if (isCompleted) {
      return res.status(200).json({
        ...record.toObject(),
        progress: 0, // Reset position for fresh replay
        duration: rawDuration,
        percent: 100,
        completed: true,
        resumeTime: 0,
        shouldResume: false,
        autoplay: true,
        status: "completed_before",
        message: "Video previously completed. Auto-starting from beginning (0:00).",
      });
    }

    // 2. Video is half played only:
    // Automatically start playing from that checkpoint onwards without user needing to click resume!
    if (rawProgress > 2) {
      return res.status(200).json({
        ...record.toObject(),
        progress: rawProgress,
        duration: rawDuration,
        percent: calcPercent,
        completed: false,
        resumeTime: rawProgress,
        shouldResume: true,
        autoplay: true,
        status: "half_played",
        message: `Video half played. Auto-starting from checkpoint (${rawProgress}s).`,
      });
    }

    // 3. Video not played yet (progress <= 2s):
    // Automatically start playing from 0:00!
    return res.status(200).json({
      ...record.toObject(),
      progress: 0,
      completed: false,
      resumeTime: 0,
      shouldResume: false,
      autoplay: true,
      status: "new",
      message: "Video not played yet. Auto-starting from beginning (0:00).",
    });
  } catch (error) {
    console.error("getProgress error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};