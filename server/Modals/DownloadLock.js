import mongoose from "mongoose";

const downloadLockSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true, index: true },
  lockId: { type: String, required: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});

export default mongoose.model("DownloadLock", downloadLockSchema);
