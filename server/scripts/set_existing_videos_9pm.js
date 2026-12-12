import mongoose from "mongoose";

await mongoose.connect("mongodb://127.0.0.1:27017/yourtube");

// Today 9:00 PM IST (UTC 15:30:00.000Z)
const uploadTime9pm = new Date("2026-11-13T15:30:00.000Z");

const res = await mongoose.connection.collection("videofiles").updateMany(
  {},
  {
    $set: {
      createdAt: uploadTime9pm,
      videochanel: "My Channel",
      uploader: "6ab683de97805964d6ecda16",
    },
  }
);

console.log("Set existing videos createdAt to 9:00 PM IST (15:30 UTC):", res.modifiedCount);

const vids = await mongoose.connection.collection("videofiles").find({}).toArray();
vids.forEach((v) => {
  console.log(v.videotitle, "| Views:", v.views, "| Likes:", v.Like, "| CreatedAt:", v.createdAt.toISOString());
});

await mongoose.disconnect();

