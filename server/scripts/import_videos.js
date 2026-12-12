import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import mongoose from "mongoose";

const DB_URL = process.env.DB_URL || "mongodb://127.0.0.1:27017/yourtube";
const serverDir = path.resolve(process.cwd());
const uploadsDir = path.join(serverDir, "uploads");

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const uploadedVideoSpecs = [
  {
    sourcePath: "C:/Users/User/.gemini/antigravity/brain/92b4fcab-6726-4cf4-bc7a-9960a198f97e/.user_uploaded/media_1794582497103_07f00863.mp4",
    originalName: "A_person_jumping(1).mp4",
    title: "A Person Jumping - Long Jump & High Jump Technique (Part 1)",
    channel: "Athletics Academy",
    uploader: "6ab683de97805964d6ecda16",
    views: 4820,
    likes: 342,
    dateOffsetHours: 24,
    subtitles: `WEBVTT

00:00:00.500 --> 00:00:03.000
Welcome to Athletics Academy jump mechanics.

00:00:03.200 --> 00:00:06.500
Notice the controlled approach run and lowered center of gravity.

00:00:06.800 --> 00:00:09.500
Explosive knee drive off the takeoff foot converts horizontal velocity to vertical lift.

00:00:09.800 --> 00:00:11.800
Maintain aerodynamic posture and prepare for a safe, balanced landing.
`,
    comments: [
      {
        usercommented: "Coach Marcus",
        userlocation: "London, UK",
        commentbody: "Outstanding explosive takeoff! The knee drive here is textbook mechanics.",
        likesCount: 19,
      },
      {
        usercommented: "Elena Rostova",
        userlocation: "Berlin, Germany",
        commentbody: "The slow-motion breakdown really highlights the hip extension angle. Helpful guide!",
        likesCount: 12,
      },
      {
        usercommented: "David Kim",
        userlocation: "Seoul, South Korea",
        commentbody: "Can you do a follow-up explaining takeoff foot angle on the board?",
        likesCount: 8,
      },
    ],
  },
  {
    sourcePath: "C:/Users/User/.gemini/antigravity/brain/92b4fcab-6726-4cf4-bc7a-9960a198f97e/.user_uploaded/media_1794582497118_b46b885f.mp4",
    originalName: "A_person_jumping(2).mp4",
    title: "A Person Jumping - Plyometric Training & Vertical Leap (Part 2)",
    channel: "Athletics Academy",
    uploader: "6ab683de97805964d6ecda16",
    views: 3150,
    likes: 218,
    dateOffsetHours: 20,
    subtitles: `WEBVTT

00:00:00.500 --> 00:00:03.000
Plyometric jumping drill: Maximizing vertical power output.

00:00:03.200 --> 00:00:06.000
Quick ground contact time maximizes elastic energy return from the Achilles tendon.

00:00:06.300 --> 00:00:09.500
Triple extension through ankles, knees, and hips generates maximum peak height.
`,
    comments: [
      {
        usercommented: "Jordan Miller",
        userlocation: "Chicago, USA",
        commentbody: "Ground contact time is ridiculously fast! Great drill for dunk training.",
        likesCount: 15,
      },
      {
        usercommented: "Priya Sharma",
        userlocation: "Mumbai, India",
        commentbody: "Added this to my track warmup routine. Already seeing improvements in springiness.",
        likesCount: 9,
      },
    ],
  },
  {
    sourcePath: "C:/Users/User/.gemini/antigravity/brain/92b4fcab-6726-4cf4-bc7a-9960a198f97e/.user_uploaded/media_1794582497123_792038ca.mp4",
    originalName: "A_person_running(3).mp4",
    title: "A Person Running - Sprint Mechanics & Form Breakdown",
    channel: "Speed & Track Pro",
    uploader: "6aca51e3e01aca59ae631f94",
    views: 6240,
    likes: 512,
    dateOffsetHours: 18,
    subtitles: `WEBVTT

00:00:00.500 --> 00:00:02.500
Sprint form analysis: High knee lift and dorsiflexed foot.

00:00:02.800 --> 00:00:04.500
Aggressive arm swing synchronized with hip propulsion.

00:00:04.800 --> 00:00:05.500
Forefoot strike directly beneath the center of mass.
`,
    comments: [
      {
        usercommented: "Usman Ali",
        userlocation: "Dubai, UAE",
        commentbody: "The arm pump mechanics here are flawless. Zero wasted side-to-side energy.",
        likesCount: 27,
      },
      {
        usercommented: "Sarah Jenkins",
        userlocation: "Sydney, Australia",
        commentbody: "Smooth transition into top speed. Loving the sports tutorial series!",
        likesCount: 14,
      },
    ],
  },
  {
    sourcePath: "C:/Users/User/.gemini/antigravity/brain/92b4fcab-6726-4cf4-bc7a-9960a198f97e/.user_uploaded/media_1794582497142_5f9b5ce0.mp4",
    originalName: "A_person_throwing_a_shot_put(1).mp4",
    title: "A Person Throwing a Shot Put - Glide Technique & Power Release (Part 1)",
    channel: "Olympic Throws Club",
    uploader: "6aca57393eb0cc13187b979c",
    views: 2890,
    likes: 195,
    dateOffsetHours: 14,
    subtitles: `WEBVTT

00:00:00.500 --> 00:00:02.500
Shot put glide fundamentals: Balance over the dominant heel.

00:00:02.800 --> 00:00:04.500
Drive backwards with flat trajectory across the circle.

00:00:04.800 --> 00:00:05.900
Explosive hip turn and reverse extension at a 42-degree launch angle.
`,
    comments: [
      {
        usercommented: "Thorsten Bauer",
        userlocation: "Munich, Germany",
        commentbody: "The patience over the right leg during the glide is superb. Solid release angle!",
        likesCount: 18,
      },
      {
        usercommented: "Mateo Rossi",
        userlocation: "Rome, Italy",
        commentbody: "Clean delivery! Very few throwers control the reverse this cleanly.",
        likesCount: 10,
      },
    ],
  },
  {
    sourcePath: "C:/Users/User/.gemini/antigravity/brain/92b4fcab-6726-4cf4-bc7a-9960a198f97e/.user_uploaded/media_1794582498545_9c3046db.mp4",
    originalName: "A_person_squatting(2).mp4",
    title: "A Person Squatting - Perfect Barbell Squat Form & Depth (Part 1)",
    channel: "Fitness & Strength Lab",
    uploader: "6ab683de97805964d6ecda16",
    views: 5410,
    likes: 430,
    dateOffsetHours: 12,
    subtitles: `WEBVTT

00:00:00.500 --> 00:00:02.500
Squat form clinic: Setting feet shoulder-width with toes slightly flared.

00:00:02.800 --> 00:00:04.500
Brace your core, hinge hips backwards, and break parallel with knees tracking over toes.

00:00:04.800 --> 00:00:06.000
Drive through mid-foot and engage glutes to return to full lockout.
`,
    comments: [
      {
        usercommented: "Chris Evans",
        userlocation: "Toronto, Canada",
        commentbody: "Great depth! Hit right below parallel with a perfectly neutral spine.",
        likesCount: 22,
      },
      {
        usercommented: "Chloe Chen",
        userlocation: "San Francisco, USA",
        commentbody: "The tempo control on the descent is top notch. Zero knee cave.",
        likesCount: 11,
      },
    ],
  },
  {
    sourcePath: "C:/Users/User/.gemini/antigravity/brain/92b4fcab-6726-4cf4-bc7a-9960a198f97e/.user_uploaded/media_1794582498568_45b4ef67.mp4",
    originalName: "A_person_throwing_a_shot_put(2).mp4",
    title: "A Person Throwing a Shot Put - Rotational Spin Technique (Part 2)",
    channel: "Olympic Throws Club",
    uploader: "6aca57393eb0cc13187b979c",
    views: 2100,
    likes: 160,
    dateOffsetHours: 8,
    subtitles: `WEBVTT

00:00:00.300 --> 00:00:01.500
Rotational spin shot put: Sweeping entry around the left side.

00:00:01.600 --> 00:00:02.800
Snap the hips through power position with continuous rotational torque.
`,
    comments: [
      {
        usercommented: "Viktor Petrov",
        userlocation: "Sofia, Bulgaria",
        commentbody: "The rotational spin technique creates massive torque. Incredible acceleration into the strike!",
        likesCount: 13,
      },
    ],
  },
  {
    sourcePath: "C:/Users/User/.gemini/antigravity/brain/92b4fcab-6726-4cf4-bc7a-9960a198f97e/.user_uploaded/media_1794582498585_76162aa0.mp4",
    originalName: "A_person_squatting(3).mp4",
    title: "A Person Squatting - Deep Squats & Knee Positioning (Part 2)",
    channel: "Fitness & Strength Lab",
    uploader: "6ab683de97805964d6ecda16",
    views: 4320,
    likes: 310,
    dateOffsetHours: 5,
    subtitles: `WEBVTT

00:00:00.500 --> 00:00:03.500
Deep squat variation: Emphasizing ankle mobility and quad recruitment.

00:00:03.800 --> 00:00:07.500
Maintain upright chest angle and active abdominal brace throughout range of motion.

00:00:08.000 --> 00:00:11.000
Smooth concentric drive finishing with strong hip extension.
`,
    comments: [
      {
        usercommented: "Ananya Iyer",
        userlocation: "Bangalore, India",
        commentbody: "Ankle mobility goals right here. Beautiful smooth rep tempo!",
        likesCount: 16,
      },
      {
        usercommented: "Liam O'Connor",
        userlocation: "Dublin, Ireland",
        commentbody: "Deep squats done right with zero lower back rounding. Saving this for form reference.",
        likesCount: 14,
      },
    ],
  },
  {
    sourcePath: "C:/Users/User/.gemini/antigravity/brain/92b4fcab-6726-4cf4-bc7a-9960a198f97e/.user_uploaded/media_1794582498598_635f7640.mp4",
    originalName: "A_person_jumping(3).mp4",
    title: "A Person Jumping - Explosive Box Jump Power & Recovery (Part 3)",
    channel: "Athletics Academy",
    uploader: "6ab683de97805964d6ecda16",
    views: 3890,
    likes: 275,
    dateOffsetHours: 2,
    subtitles: `WEBVTT

00:00:00.500 --> 00:00:04.000
Box jump conditioning: Loading hips back into power position.

00:00:04.300 --> 00:00:08.000
Explosive upward swing with arms propelling the body onto the platform.

00:00:08.500 --> 00:00:12.500
Soft landing absorbing shock with knees slightly bent and torso balanced.
`,
    comments: [
      {
        usercommented: "Tariq Mansoor",
        userlocation: "Cairo, Egypt",
        commentbody: "That soft landing is so important for preserving joint health. Perfect technique!",
        likesCount: 20,
      },
      {
        usercommented: "Jessica Taylor",
        userlocation: "Auckland, New Zealand",
        commentbody: "Great series on athletic jumps! Looking forward to more plyometric workouts.",
        likesCount: 17,
      },
    ],
  },
];

async function run() {
  console.log("Connecting to MongoDB at:", DB_URL);
  await mongoose.connect(DB_URL);
  const db = mongoose.connection.db;

  const videofilesColl = db.collection("videofiles");
  const commentsColl = db.collection("comments");
  const likesColl = db.collection("likes");
  const historiesColl = db.collection("histories");

  // 1. Update / Enhance "My first youtube video"
  console.log("\n--- Checking and Enhancing 'My first youtube video' ---");
  const existingFirst = await videofilesColl.findOne({
    $or: [
      { videotitle: /first/i },
      { filename: "vdo.mp4" },
    ],
  });

  let firstVideoId;
  if (existingFirst) {
    firstVideoId = existingFirst._id;
    console.log("Found existing first video:", existingFirst._id, existingFirst.videotitle);

    // Create a rich subtitle file for it if missing
    const firstVttPath = path.join(uploadsDir, "2026-09-25T14-09-54.616Z-vdo.vtt");
    const firstVttContent = `WEBVTT

00:00:01.000 --> 00:00:05.000
Welcome to My First YouTube Video on YourTube!

00:00:05.500 --> 00:00:09.500
In this clone, you can watch in 1080p, 720p, 480p, or 360p clarity.

00:00:10.000 --> 00:00:15.000
Explore timeline hover scrub previews, keyboard shortcuts, and dark mode.

00:00:15.500 --> 00:00:20.000
Enjoy commenting, liking, downloading, and subscribing to your favorite creators!
`;
    fs.writeFileSync(firstVttPath, firstVttContent, "utf-8");

    await videofilesColl.updateOne(
      { _id: existingFirst._id },
      {
        $set: {
          videotitle: "My First YouTube Video",
          subtitlepath: "uploads\\2026-09-25T14-09-54.616Z-vdo.vtt",
          transcodingStatus: "completed",
          videochanel: "My Channel",
          Like: Math.max(existingFirst.Like || 0, 128),
          views: Math.max(existingFirst.views || 0, 1250),
        },
      }
    );
    console.log("Updated first video metadata and subtitle.");

    // Add comments to first video if none exist
    const firstCommentCount = await commentsColl.countDocuments({ videoid: existingFirst._id });
    if (firstCommentCount === 0) {
      const initialComments = [
        {
          videoid: existingFirst._id,
          userid: "6ab683de97805964d6ecda16",
          usercommented: "AIZAL BEGENE MELITE",
          userimage: "https://lh3.googleusercontent.com/a/ACg8ocKFJMnXVmCP8S5v6NW2ltzycpiFU0lKpPEVNDF9SB7aSe7Rao1A=s96-c",
          userlocation: "Kochi, Kerala, India",
          commentbody: "Welcome everyone to our channel! This is our very first video on the platform. Let us know what you think!",
          likes: ["user_fan_1", "user_fan_2", "user_fan_3"],
          dislikes: [],
          isEdited: false,
          version: 1,
          createdAt: new Date("2026-09-25T15:00:00.000Z"),
          updatedAt: new Date("2026-09-25T15:00:00.000Z"),
        },
        {
          videoid: existingFirst._id,
          userid: "user_developer_99",
          usercommented: "Alex Dev",
          userimage: "https://api.dicebear.com/7.x/bottts/svg?seed=Alex",
          userlocation: "San Jose, CA",
          commentbody: "The video player controls, timeline hover previews, and resolution selector are so smooth! Fantastic clone.",
          likes: ["6ab683de97805964d6ecda16"],
          dislikes: [],
          isEdited: false,
          version: 1,
          createdAt: new Date("2026-09-26T10:30:00.000Z"),
          updatedAt: new Date("2026-09-26T10:30:00.000Z"),
        },
        {
          videoid: existingFirst._id,
          userid: "user_fitness_guru",
          usercommented: "Fitness Journey",
          userimage: "https://api.dicebear.com/7.x/bottts/svg?seed=Fitness",
          userlocation: "London, UK",
          commentbody: "Congratulations on launching the channel! Looking forward to more content.",
          likes: [],
          dislikes: [],
          isEdited: false,
          version: 1,
          createdAt: new Date("2026-10-01T12:00:00.000Z"),
          updatedAt: new Date("2026-10-01T12:00:00.000Z"),
        },
      ];
      await commentsColl.insertMany(initialComments);
      console.log("Added 3 comments to 'My First YouTube Video'");
    }
  }

  // 2. Process each of the 8 uploaded videos
  console.log("\n--- Processing 8 Uploaded Videos ---");

  const resolutions = [
    { name: "1080p", height: 1080, bitrate: "3500k" },
    { name: "720p", height: 720, bitrate: "1500k" },
    { name: "480p", height: 480, bitrate: "800k" },
    { name: "360p", height: 360, bitrate: "400k" },
  ];

  for (let i = 0; i < uploadedVideoSpecs.length; i++) {
    const spec = uploadedVideoSpecs[i];
    console.log(`\n[${i + 1}/${uploadedVideoSpecs.length}] Processing: ${spec.originalName} (${spec.title})`);

    const dateStr = new Date(Date.now() - spec.dateOffsetHours * 3600 * 1000)
      .toISOString()
      .replace(/:/g, "-");

    const baseName = `${dateStr}-${spec.originalName}`;
    const mainMp4Filename = `${baseName}.mp4`;
    const targetMainMp4 = path.join(uploadsDir, mainMp4Filename);
    const vttFilename = `${baseName}.vtt`;
    const targetVtt = path.join(uploadsDir, vttFilename);

    // Save Subtitles
    fs.writeFileSync(targetVtt, spec.subtitles, "utf-8");
    console.log(`Saved subtitle to ${vttFilename}`);

    // Check if source file has audio stream
    let hasAudio = false;
    try {
      const probeAudio = execSync(
        `ffprobe -v error -select_streams a -show_entries stream=codec_name -of default=noprint_wrappers=1:nokey=1 "${spec.sourcePath}"`
      ).toString().trim();
      hasAudio = probeAudio.length > 0;
    } catch (e) {
      hasAudio = false;
    }
    console.log(`Audio detected: ${hasAudio}`);

    // Encode main MP4 in universal H.264 / AAC for 100% browser compatibility
    console.log(`Encoding universal base MP4 -> ${mainMp4Filename}...`);
    let baseCmd;
    if (hasAudio) {
      baseCmd = `ffmpeg -y -i "${spec.sourcePath}" -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" -c:v libx264 -pix_fmt yuv420p -preset fast -c:a aac -b:a 128k -movflags +faststart "${targetMainMp4}"`;
    } else {
      // Add silent audio track for seamless web playback
      baseCmd = `ffmpeg -y -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=48000 -i "${spec.sourcePath}" -c:v libx264 -pix_fmt yuv420p -preset fast -c:a aac -b:a 128k -shortest -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" -movflags +faststart "${targetMainMp4}"`;
    }
    execSync(baseCmd, { stdio: "ignore" });
    const mainStat = fs.statSync(targetMainMp4);
    console.log(`Base MP4 ready (${(mainStat.size / 1024 / 1024).toFixed(2)} MB)`);

    // Transcode into 1080p, 720p, 480p, 360p
    const ext = path.extname(targetMainMp4);
    const stem = path.basename(targetMainMp4, ext);

    for (const res of resolutions) {
      const variantFilename = `${stem}-${res.name}${ext}`;
      const targetVariant = path.join(uploadsDir, variantFilename);
      console.log(`  Generating ${res.name} variant -> ${variantFilename}...`);
      const transCmd = `ffmpeg -y -i "${targetMainMp4}" -vf "scale=trunc(oh*a/2)*2:${res.height}" -c:v libx264 -pix_fmt yuv420p -preset fast -b:v ${res.bitrate} -c:a copy -movflags +faststart "${targetVariant}"`;
      try {
        execSync(transCmd, { stdio: "ignore" });
        console.log(`  ✓ ${res.name} generated successfully.`);
      } catch (err) {
        console.warn(`  ! Fallback scale for ${res.name}:`, err.message);
        const fallbackCmd = `ffmpeg -y -i "${targetMainMp4}" -vf "scale=-2:${res.height}" -c:v libx264 -pix_fmt yuv420p -preset fast -b:v ${res.bitrate} -c:a copy -movflags +faststart "${targetVariant}"`;
        execSync(fallbackCmd, { stdio: "ignore" });
        console.log(`  ✓ ${res.name} generated with fallback scale.`);
      }
    }

    // Insert or update in videofiles collection
    const relativeFilePath = `uploads\\${mainMp4Filename}`;
    const relativeSubPath = `uploads\\${vttFilename}`;

    const existingDoc = await videofilesColl.findOne({
      $or: [
        { filename: spec.originalName },
        { videotitle: spec.title },
      ],
    });

    let videoDocId;
    const docData = {
      videotitle: spec.title,
      filename: spec.originalName,
      filetype: "video/mp4",
      filepath: relativeFilePath,
      filesize: mainStat.size,
      videochanel: spec.channel,
      Like: spec.likes,
      views: spec.views,
      uploader: spec.uploader,
      subtitlepath: relativeSubPath,
      transcodingStatus: "completed",
      createdAt: new Date(Date.now() - spec.dateOffsetHours * 3600 * 1000),
      updatedAt: new Date(),
    };

    if (existingDoc) {
      videoDocId = existingDoc._id;
      await videofilesColl.updateOne({ _id: existingDoc._id }, { $set: docData });
      console.log(`Updated video document: ${videoDocId}`);
    } else {
      const insertRes = await videofilesColl.insertOne(docData);
      videoDocId = insertRes.insertedId;
      console.log(`Inserted new video document: ${videoDocId}`);
    }

    // Insert Comments
    await commentsColl.deleteMany({ videoid: videoDocId });
    const commentsToInsert = spec.comments.map((c, cIdx) => ({
      videoid: videoDocId,
      userid: `user_${spec.channel.toLowerCase().replace(/[^a-z0-9]/g, "_")}_${cIdx}`,
      usercommented: c.usercommented,
      userimage: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(c.usercommented)}`,
      userlocation: c.userlocation,
      commentbody: c.commentbody,
      likes: Array.from({ length: c.likesCount }, (_, k) => `liker_${k}`),
      dislikes: [],
      isEdited: false,
      version: 1,
      createdAt: new Date(Date.now() - (spec.dateOffsetHours - 1 - cIdx) * 3600 * 1000),
      updatedAt: new Date(Date.now() - (spec.dateOffsetHours - 1 - cIdx) * 3600 * 1000),
    }));
    await commentsColl.insertMany(commentsToInsert);
    console.log(`Added ${commentsToInsert.length} comments for video.`);

    // Add like record for user 6ab683de97805964d6ecda16
    await likesColl.deleteMany({ videoid: videoDocId });
    await likesColl.insertOne({
      viewer: "6ab683de97805964d6ecda16",
      videoid: videoDocId,
      likedon: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Add history record for user 6ab683de97805964d6ecda16
    await historiesColl.insertOne({
      viewer: "6ab683de97805964d6ecda16",
      videoid: videoDocId,
      likedon: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  // Summary
  console.log("\n==========================================");
  const totalVideos = await videofilesColl.countDocuments();
  const totalComments = await commentsColl.countDocuments();
  console.log(`IMPORT COMPLETE! Total videos in database: ${totalVideos}`);
  console.log(`Total comments in database: ${totalComments}`);
  console.log("==========================================");

  const allVids = await videofilesColl.find().toArray();
  allVids.forEach((v) => {
    console.log(`- [${v._id}] ${v.videotitle} | Channel: ${v.videochanel} | Views: ${v.views} | Likes: ${v.Like} | Transcoding: ${v.transcodingStatus}`);
  });

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("FATAL ERROR in import_videos:", err);
  process.exit(1);
});
