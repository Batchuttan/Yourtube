import mongoose from "mongoose";

const usedCaptchaSchema = new mongoose.Schema({
  nonce: { type: String, required: true, unique: true, index: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});

export default mongoose.model("UsedCaptcha", usedCaptchaSchema);
