import mongoose from "mongoose";

await mongoose.connect("mongodb://127.0.0.1:27017/yourtube");

const ids = [
  "6af729ee2810d04ef8fac639",
  "6af72a062810d04ef8fac656",
  "6af729f12810d04ef8fac63e",
  "6af729f92810d04ef8fac648",
];
const objIds = ids.map((id) => new mongoose.Types.ObjectId(id));
const allTargetIds = [...ids, ...objIds];

const delHist = await mongoose.connection.collection("histories").deleteMany({
  videoid: { $in: allTargetIds },
});
console.log("Deleted from histories:", delHist.deletedCount);

const delWl = await mongoose.connection.collection("watchlaters").deleteMany({
  videoid: { $in: allTargetIds },
});
console.log("Deleted from watchlaters:", delWl.deletedCount);

const remainingHist = await mongoose.connection.collection("histories").countDocuments({
  videoid: { $in: allTargetIds },
});
console.log("Remaining of these 4 in histories:", remainingHist);

await mongoose.disconnect();

