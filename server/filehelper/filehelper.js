"use strict";
import multer from "multer";
import path from "path";
import fs from "fs";

const uploadDir = process.env.VERCEL ? path.join("/tmp", "uploads") : "uploads";

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    try {
      fs.mkdirSync(uploadDir, { recursive: true });
    } catch { }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    cb(
      null,
      new Date().toISOString().replace(/:/g, "-") + "-" + file.originalname
    );
  },
});

const filefilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (
    file.mimetype === "video/mp4" ||
    file.mimetype === "text/vtt" ||
    ext === ".vtt" ||
    ext === ".srt"
  ) {
    cb(null, true);
  } else {
    cb(null, false);
  }
};

const upload = multer({ storage: storage, fileFilter: filefilter });
export default upload;