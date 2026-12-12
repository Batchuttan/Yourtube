import express from "express";
import {
  getallhistoryVideo,
  handlehistory,
  deletehistory,
  handleview,
  updateProgress,
  getProgress,
  getAllUserProgress,
} from "../controllers/history.js";

const routes = express.Router();
routes.get("/all-progress/:userId", getAllUserProgress);
routes.get("/progress/:userId/:videoId", getProgress);
routes.get("/:userId", getallhistoryVideo);
routes.delete("/:historyId", deletehistory);
routes.post("/views/:videoId", handleview);
routes.post("/:videoId", handlehistory);
routes.post("/progress/:videoId", updateProgress);
export default routes;
