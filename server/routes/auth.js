import express from "express";
import { authenticate, requireAuth } from "../middleware/auth.js";
import {
  login,
  updateprofile,
  subscribeChannel,
  getUserSubscriptions,
  getChannelInfo,
  getUser,
  verifyOtp,
  updateTheme,
  updateCompletionThreshold,
  getPlayerPreferences,
  updatePlayerPreferences,
  revokeTrustedDevice,
} from "../controllers/auth.js";

const routes = express.Router();

routes.post("/login", login);
routes.post("/verify-otp", verifyOtp);
routes.patch("/theme/:id", requireAuth, updateTheme);
routes.patch("/threshold/:id", requireAuth, updateCompletionThreshold);
routes.get("/player-preferences/:id", getPlayerPreferences);
routes.patch("/player-preferences/:id", updatePlayerPreferences);
routes.delete("/trusted-device/:id/:deviceObjectId", requireAuth, revokeTrustedDevice);
routes.patch("/update/:id", requireAuth, updateprofile);
routes.get("/subscriptions/:userId", requireAuth, getUserSubscriptions);
routes.get("/channel-info/:identifier", getChannelInfo);
routes.post("/subscribe", requireAuth, subscribeChannel);
routes.get("/:id", authenticate, getUser);

export default routes;