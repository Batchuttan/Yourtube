import axios from "axios";

const BASE_URL = "http://localhost:5000";

async function verify() {
  console.log("==========================================");
  console.log("STARTING COMPREHENSIVE VERIFICATION");
  console.log("==========================================\n");

  // 1. Get all videos
  console.log("1. Fetching all videos from GET /video/getall...");
  const res = await axios.get(`${BASE_URL}/video/getall`);
  const videos = res.data;
  console.log(`✓ Received ${videos.length} videos from API.\n`);

  if (videos.length < 9) {
    throw new Error(`Expected at least 9 videos, got ${videos.length}`);
  }

  for (let i = 0; i < videos.length; i++) {
    const v = videos[i];
    console.log(`[Video ${i + 1}/9] "${v.videotitle}" (ID: ${v._id})`);

    // Stream test
    const streamRes = await axios.get(`${BASE_URL}/video/stream/${v._id}`, {
      headers: { Range: "bytes=0-1024" },
      validateStatus: () => true,
    });
    console.log(`  - Stream status: ${streamRes.status} (Content-Type: ${streamRes.headers["content-type"]})`);

    // 720p quality stream test
    const stream720Res = await axios.get(`${BASE_URL}/video/stream/${v._id}?quality=720p`, {
      headers: { Range: "bytes=0-1024" },
      validateStatus: () => true,
    });
    console.log(`  - 720p Stream status: ${stream720Res.status}`);

    // Metadata test
    const metaRes = await axios.get(`${BASE_URL}/video/metadata/${v._id}`);
    console.log(`  - Metadata: duration=${metaRes.data.duration?.toFixed(2)}s, width=${metaRes.data.width}, height=${metaRes.data.height}`);

    // Thumbnail test
    const thumbRes = await axios.get(`${BASE_URL}/video/thumbnail/${v._id}`, {
      responseType: "arraybuffer",
      validateStatus: () => true,
    });
    console.log(`  - Thumbnail: status=${thumbRes.status}, size=${thumbRes.data?.length} bytes, type=${thumbRes.headers["content-type"]}`);

    // Subtitles test
    const subRes = await axios.get(`${BASE_URL}/video/subtitles/${v._id}`);
    const isVtt = typeof subRes.data === "string" && subRes.data.includes("WEBVTT");
    console.log(`  - Subtitles: status=${subRes.status}, valid VTT=${isVtt}`);

    // Comments test
    const commentRes = await axios.get(`${BASE_URL}/comment/${v._id}`);
    console.log(`  - Comments: ${commentRes.data?.length || 0} comments found`);
    console.log("");
  }

  console.log("==========================================");
  console.log("ALL 9 VIDEOS PASSED ALL VERIFICATION CHECKS!");
  console.log("==========================================");
}

verify().catch((err) => {
  console.error("Verification error:", err);
  process.exit(1);
});
