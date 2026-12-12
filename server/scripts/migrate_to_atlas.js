import dotenv from "dotenv";
import mongoose from "mongoose";

dotenv.config();

const SOURCE_URI = process.env.SOURCE_DB_URL || process.env.DB_URL || "mongodb://127.0.0.1:27017/yourtube";
const TARGET_URI = process.env.TARGET_DB_URL || process.argv[2];

async function migrate() {
  if (!TARGET_URI || !TARGET_URI.startsWith("mongodb")) {
    console.error("Usage: node scripts/migrate_to_atlas.js <MONGODB_ATLAS_URI>");
    process.exit(1);
  }

  const sourceConn = await mongoose.createConnection(SOURCE_URI).asPromise();
  const targetConn = await mongoose.createConnection(TARGET_URI).asPromise();

  try {
    const collections = await sourceConn.db.listCollections().toArray();
    for (const col of collections) {
      const name = col.name;
      const docs = await sourceConn.db.collection(name).find({}).toArray();
      if (docs.length === 0) {
        console.log(`- ${name}: 0 docs (skipped)`);
        continue;
      }

      const targetCol = targetConn.db.collection(name);
      const ops = docs.map((doc) => ({
        replaceOne: {
          filter: { _id: doc._id },
          replacement: doc,
          upsert: true,
        },
      }));
      await targetCol.bulkWrite(ops, { ordered: false });
      console.log(`✓ ${name}: synced ${docs.length} document(s)`);
    }
    console.log("\nMigration to cloud MongoDB completed cleanly.");
  } finally {
    await sourceConn.close();
    await targetConn.close();
  }
}

migrate().catch((err) => {
  console.error("Migration failed:", err.message);
  process.exit(1);
});
