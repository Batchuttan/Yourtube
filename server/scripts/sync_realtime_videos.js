import mongoose from "mongoose";

const DB_URL = process.env.DB_URL || "mongodb://127.0.0.1:27017/yourtube";

async function syncRealtime() {
  console.log("Connecting to MongoDB:", DB_URL);
  await mongoose.connect(DB_URL);
  const db = mongoose.connection.db;

  const videofilesColl = db.collection("videofiles");
  const commentsColl = db.collection("comments");

  const now = new Date();
  console.log("Setting real-time timestamp to now:", now.toISOString());

  // 1. Update ALL videos:
  // - videochanel: "My Channel"
  // - views: 0
  // - Like: 0
  // - createdAt: now
  // - updatedAt: now
  const updateResult = await videofilesColl.updateMany(
    {},
    {
      $set: {
        videochanel: "My Channel",
        views: 0,
        Like: 0,
        createdAt: now,
        updatedAt: now,
      },
    }
  );
  console.log(`Updated ${updateResult.modifiedCount} video documents:`);
  console.log(`- Channel: "My Channel"`);
  console.log(`- Views: 0`);
  console.log(`- Likes: 0`);
  console.log(`- Upload time: ${now.toISOString()} (Just now)`);

  // 2. Ensure all comments have a valid commentedon Date
  const allComments = await commentsColl.find().toArray();
  for (const c of allComments) {
    const validDate = c.commentedon ? new Date(c.commentedon) : (c.createdAt ? new Date(c.createdAt) : now);
    await commentsColl.updateOne(
      { _id: c._id },
      {
        $set: {
          commentedon: isNaN(validDate.getTime()) ? now : validDate,
          createdAt: c.createdAt || now,
          updatedAt: c.updatedAt || now,
        },
      }
    );
  }
  console.log(`Updated ${allComments.length} comment documents with valid commentedon dates.`);

  // Print all videos to verify
  const vids = await videofilesColl.find().toArray();
  vids.forEach((v) => {
    console.log(`- [${v._id}] "${v.videotitle}" | Channel: "${v.videochanel}" | Views: ${v.views} | Likes: ${v.Like} | CreatedAt: ${v.createdAt.toISOString()}`);
  });

  await mongoose.disconnect();
  console.log("Done!");
}

syncRealtime().catch((err) => {
  console.error("Error in syncRealtime:", err);
  process.exit(1);
});

