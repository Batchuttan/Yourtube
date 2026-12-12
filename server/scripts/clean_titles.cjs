const mongoose = require('mongoose');

async function cleanTitles() {
  await mongoose.connect('mongodb://127.0.0.1:27017/yourtube');
  console.log('Connected to MongoDB');

  const videos = await mongoose.connection.collection('videofiles').find({}).toArray();
  for (const v of videos) {
    const clean = (v.videotitle || '').replace(/\.(mp4|webm|mov|avi|mkv|flv|wmv)$/i, '').trim();
    if (clean !== v.videotitle) {
      await mongoose.connection.collection('videofiles').updateOne(
        { _id: v._id },
        { $set: { videotitle: clean } }
      );
      console.log(`Updated video ${v._id}: "${v.videotitle}" -> "${clean}"`);
    }
  }

  const allAfter = await mongoose.connection.collection('videofiles').find(
    {},
    { projection: { videotitle: 1, videochanel: 1, views: 1, createdAt: 1 } }
  ).toArray();
  console.log('Current videos in DB:', JSON.stringify(allAfter, null, 2));

  await mongoose.disconnect();
}

cleanTitles().catch(err => {
  console.error(err);
  process.exit(1);
});
