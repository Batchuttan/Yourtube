import mongoose from "mongoose";

await mongoose.connect("mongodb://127.0.0.1:27017/yourtube");

const channelId = new mongoose.Types.ObjectId("6ab683de97805964d6ecda16");

const updateRes = await mongoose.connection.collection("users").updateOne(
  { _id: channelId },
  {
    $set: {
      channelname: "My Channel",
      name: "My Channel",
      subscribers: 0,
      subscribedChannels: [],
    },
  }
);

console.log("Updated channel user:", updateRes.modifiedCount);

const u = await mongoose.connection.collection("users").findOne({ _id: channelId });
console.log("Verified channel user:", u._id, "channelname:", u.channelname, "subscribers:", u.subscribers);

// Also make sure all 9 videos have uploader set to this channel ID
const vidRes = await mongoose.connection.collection("videofiles").updateMany(
  {},
  {
    $set: {
      uploader: "6ab683de97805964d6ecda16",
      videochanel: "My Channel",
    },
  }
);
console.log("Updated videos uploader link:", vidRes.modifiedCount);

await mongoose.disconnect();
