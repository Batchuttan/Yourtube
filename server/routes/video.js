import express from "express";
import {
  getallvideo,
  increaseviews,
  streamvideo,
  streamsubtitles,
  uploadvideo,
  getthumbnail,
  getVideoMetadata,
  handleBlobUpload,
  registerBlobVideo,
} from "../controllers/video.js";
import upload from "../filehelper/filehelper.js";

const routes = express.Router();

routes.post(
  "/upload",
  upload.fields([
    { name: "file", maxCount: 1 },
    { name: "subtitle", maxCount: 1 },
  ]),
  uploadvideo
);
routes.post("/blob-upload", handleBlobUpload);
routes.post("/register-blob", registerBlobVideo);
routes.get("/getall", getallvideo);
routes.put("/view/:id", increaseviews);
routes.get("/stream/:id", streamvideo);
routes.get("/subtitles/:id", streamsubtitles);
routes.get("/thumbnail/:id", getthumbnail);
routes.get("/metadata/:id", getVideoMetadata);

export default routes;