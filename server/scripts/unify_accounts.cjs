const mongoose = require('mongoose');

async function unify() {
  await mongoose.connect('mongodb://127.0.0.1:27017/yourtube');
  console.log('Connected to MongoDB');

  const usersCol = mongoose.connection.collection('users');
  const videoCol = mongoose.connection.collection('videofiles');
  const historyCol = mongoose.connection.collection('histories');

  // 1. Update primary user 6ab683de97805964d6ecda16
  await usersCol.updateOne(
    { _id: new mongoose.Types.ObjectId('6ab683de97805964d6ecda16') },
    {
      $set: {
        channelname: 'My Channel',
        name: 'AIZAL BEGENE MELITE'
      }
    }
  );
  console.log('Updated primary user 6ab683de97805964d6ecda16 to channelname: "My Channel"');

  // 2. Also ensure college/alternate email account has channelname: "My Channel"
  await usersCol.updateMany(
    { email: { $in: ['aizalbegenemeliteachu@gmail.com', 'aizal24cs@cce.edu.in'] } },
    { $set: { channelname: 'My Channel' } }
  );

  // 3. Migrate any history or records from duplicate 6ab683de97805964d6ecda18 to 6ab683de97805964d6ecda16
  const dupId = new mongoose.Types.ObjectId('6ab683de97805964d6ecda18');
  const primaryId = new mongoose.Types.ObjectId('6ab683de97805964d6ecda16');

  await historyCol.updateMany({ viewer: dupId }, { $set: { viewer: primaryId } });
  await usersCol.deleteOne({ _id: dupId });
  console.log('Removed duplicate user record and consolidated history.');

  // 4. Update Random Video in videofiles to have videochanel: "My Channel" and uploader: 6ab683de97805964d6ecda16
  await videoCol.updateMany(
    {},
    {
      $set: {
        videochanel: 'My Channel',
        uploader: '6ab683de97805964d6ecda16'
      }
    }
  );
  console.log('All videos updated to videochanel: "My Channel"');

  const allVids = await videoCol.find({}, { projection: { videotitle: 1, videochanel: 1, uploader: 1 } }).toArray();
  console.log('Videos after update:', allVids);

  const allUsers = await usersCol.find({}, { projection: { email: 1, name: 1, channelname: 1 } }).toArray();
  console.log('Users after update:', allUsers);

  await mongoose.disconnect();
}

unify().catch(err => {
  console.error(err);
  process.exit(1);
});

