import express from "express";
import { requireAuth } from "../middleware/auth.js";
import {
  postcomment,
  getallcomment,
  editcomment,
  deletecomment,
  likecomment,
  dislikecomment,
  reportcomment,
  translatetext,
  getcaptcha,
  getcommenthistory,
  getusersuggestions,
  getuserlocation,
  getflaggedcomments,
  adminactioncomment,
  getmoderationlogs,
  getallreports,
} from "../controllers/comment.js";

const routes = express.Router();

// Public & Community Comment Endpoints
routes.get("/captcha/get", getcaptcha);
routes.get("/users/suggestions", getusersuggestions);
routes.get("/user/location", getuserlocation);
routes.post("/translate", translatetext);
routes.get("/history/:id", getcommenthistory);

// Comment Operations (strict Bearer JWT authentication)
routes.post("/postcomment", requireAuth, postcomment);
routes.post("/editcomment/:id", requireAuth, editcomment);
routes.delete("/deletecomment/:id", requireAuth, deletecomment);
routes.post("/like/:id", requireAuth, likecomment);
routes.post("/dislike/:id", requireAuth, dislikecomment);
routes.post("/report/:id", requireAuth, reportcomment);

// Admin Moderation Endpoints (strict authentication required)
routes.get("/admin/flagged", requireAuth, getflaggedcomments);
routes.post("/admin/action/:id", requireAuth, adminactioncomment);
routes.get("/admin/reports", requireAuth, getallreports);
routes.get("/admin/logs", requireAuth, getmoderationlogs);

// Video Comments Query (Parameterized route must come after specific GET routes)
routes.get("/:videoid", getallcomment);

export default routes;
