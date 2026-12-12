import mongoose from "mongoose";

const callSignalSchema = new mongoose.Schema({
  roomId: { type: String, required: true, index: true },
  fromPeerId: { type: String, required: true },
  toPeerId: { type: String, default: null, index: true }, // null = broadcast to all peers in room
  event: { type: String, required: true },
  payload: { type: mongoose.Schema.Types.Mixed, default: {} },
  createdAt: { type: Date, default: Date.now, index: { expires: 120 } },
});

callSignalSchema.index({ roomId: 1, createdAt: 1 });

export default mongoose.model("CallSignal", callSignalSchema);
