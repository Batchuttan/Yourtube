import mongoose from "mongoose";

async function run() {
  await mongoose.connect("mongodb://127.0.0.1:27017/yourtube");
  const comments = await mongoose.connection.db.collection("comments").find({}).toArray();
  console.log("COMMENTS_COUNT:", comments.length);
  for (const c of comments) {
    console.log(`ID: ${c._id} | User: ${c.usercommented} | commentedon: ${c.commentedon} | text: "${c.commentbody}"`);
  }
  process.exit(0);
}
run();
