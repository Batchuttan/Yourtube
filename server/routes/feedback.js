import express from "express";
import { sendFeedback } from "../controllers/feedback.js";

const router = express.Router();

router.post("/send", sendFeedback);

export default router;

