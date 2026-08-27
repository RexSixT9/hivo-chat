// One-off migration:
//  - Drops the legacy `participants_1` unique multikey index (broken: it
//    allowed each user to belong to only ONE conversation -> E11000).
//  - Backfills `participantsKey` (sorted participant ids) on existing docs.
//  - Ensures the new unique `participantsKey_1` index.
//
// Usage: npx tsx scripts/migrate-conversations.ts
import "dotenv/config";
import mongoose from "mongoose";

// Same algorithm as src/models/conversation.model.ts buildParticipantsKey()
function participantsKey(participants: any[]): string {
  return [...participants].map((p) => String(p)).sort().join("__");
}

async function migrate() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not set in server/.env");
  }

  // Disable model autoIndex here so we control index creation/migration order.
  mongoose.set("autoIndex", false);
  await mongoose.connect(uri);
  const coll = mongoose.connection.collection("conversations");

  // 1) Drop the legacy broken index if it still exists.
  const currentIndexes = await coll.indexes();
  const hasLegacy = currentIndexes.some((i) => i.name === "participants_1");
  if (hasLegacy) {
    await coll.dropIndex("participants_1");
    console.log("Dropped legacy unique index participants_1");
  } else {
    console.log("participants_1 index not present; skipping drop");
  }

  // 2) Backfill participantsKey for docs created before the migration.
  const docs = await coll
    .find({ participantsKey: { $exists: false } })
    .toArray();
  let backfilled = 0;
  for (const doc of docs) {
    if (Array.isArray(doc.participants) && doc.participants.length > 0) {
      await coll.updateOne(
        { _id: doc._id },
        { $set: { participantsKey: participantsKey(doc.participants) } },
      );
      backfilled += 1;
    }
  }
  console.log(`Backfilled participantsKey on ${backfilled}/${docs.length} document(s)`);

  // 3) Ensure the correct unique index exists.
  const hasKeyIndex = (await coll.indexes()).some(
    (i) => i.name === "participantsKey_1",
  );
  if (hasKeyIndex) {
    await coll.dropIndex("participantsKey_1");
  }
  await coll.createIndex(
    { participantsKey: 1 },
    { unique: true, name: "participantsKey_1" },
  );
  console.log("Ensured unique index participantsKey_1");

  await mongoose.disconnect();
  console.log("Migration complete.");
}

migrate()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Migration failed:", error);
    process.exit(1);
  });