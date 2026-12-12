import mongoose from "mongoose";

// Safe non-destructive status check (DO NOT RESET REAL-TIME VIEWS OR LIKES)
await mongoose.connect("mongodb://127.0.0.1:27017/yourtube");

const vids = await mongoose.connection.collection("videofiles").find({}).toArray();
console.log(`Current video database status (${vids.length} videos):`);
vids.forEach((v) => {
  console.log(`${v.videotitle} => Channel: ${v.videochanel} | Views: ${v.views} | Likes: ${v.Like} | Uploaded: ${v.createdAt?.toISOString()}`);
});

const channelUser = await mongoose.connection.collection("users").findOne({ channelname: "My Channel" });
console.log(`My Channel Subscribers: ${channelUser?.subscribers ?? 0}`);

await mongoose.disconnect();
