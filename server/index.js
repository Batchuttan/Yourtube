import express from "express";
import http from "http";
import cors from "cors";
import dotenv from "dotenv";
import bodyParser from "body-parser";
import mongoose from "mongoose";
import path from "path";

import userroutes from "./routes/auth.js";
import videoroutes from "./routes/video.js";
import likeroutes from "./routes/like.js";
import watchlaterroutes from "./routes/watchlater.js";
import historyrroutes from "./routes/history.js";
import commentroutes from "./routes/comment.js";
import downloadroutes from "./routes/download.js";
import subscriptionroutes from "./routes/subscription.js";
import callroutes from "./routes/call.js";
import feedbackroutes from "./routes/feedback.js";
import { getthumbnail, streamsubtitles } from "./controllers/video.js";
import { initCallSocket } from "./socket/callSocket.js";
import { checkAndDowngradeExpiredSubscriptions } from "./controllers/subscription.js";

dotenv.config();

const app = express();

// Trust reverse proxy for accurate public client IP detection behind Cloudflare, Nginx, or AWS load balancers
app.set("trust proxy", 1);

app.use(cors({ origin: true, credentials: true }));

let dbConnectPromise = null;
const ensureDbConnected = async () => {
  if (mongoose.connection.readyState === 1) return;
  if (!dbConnectPromise) {
    const DBURL = process.env.DB_URL;
    if (!DBURL) throw new Error("DB_URL environment variable is missing");
    dbConnectPromise = mongoose
      .connect(DBURL)
      .then((conn) => {
        console.log("Mongodb connected");
        return conn;
      })
      .catch((err) => {
        dbConnectPromise = null;
        throw err;
      });
  }
  await dbConnectPromise;
};

app.use(async (_req, res, next) => {
  try {
    await ensureDbConnected();
    next();
  } catch (err) {
    console.error("MongoDB connection error:", err.message);
    res.status(500).json({ message: "Database connection unavailable" });
  }
});

// Parse text/plain to accept navigator.sendBeacon requests without triggering CORS preflights
app.use(express.text({ type: "text/plain" }));
app.use(express.json({ limit: "30mb" }));
app.use(express.urlencoded({ limit: "30mb", extended: true }));

// Serve static uploads with explicit VTT header mapping
app.use(
  "/uploads",
  express.static(path.join(process.cwd(), "uploads"), {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith(".vtt")) {
        res.setHeader("Content-Type", "text/vtt; charset=utf-8");
      }
    },
  })
);

app.get("/", (req, res) => {
  res.send("You tube backend is working");
});

app.use(bodyParser.json());

app.use("/user", userroutes);
app.use("/video", videoroutes);
app.use("/like", likeroutes);
app.use("/watch", watchlaterroutes);
app.use("/history", historyrroutes);
app.use("/comment", commentroutes);
app.use("/download", downloadroutes);
app.use("/subscription", subscriptionroutes);
app.use("/call", callroutes);
app.use("/feedback", feedbackroutes);
app.get("/thumbnail/:id", getthumbnail);
app.get("/subtitles/:id", streamsubtitles);

const PORT = process.env.PORT || 5000;

const httpServer = http.createServer(app);
initCallSocket(httpServer);

if (!process.env.VERCEL) {
  httpServer.listen(PORT, () => {
    console.log(`server running on port ${PORT} with WebRTC Socket.IO signaling`);
  });

  ensureDbConnected()
    .then(() => {
      checkAndDowngradeExpiredSubscriptions();
      setInterval(checkAndDowngradeExpiredSubscriptions, 60 * 1000);
    })
    .catch((error) => {
      console.log("MongoDB connection error:", error);
    });
}

export default httpServer;