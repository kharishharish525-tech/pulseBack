import { MongoClient } from "mongodb";

let database;

export async function connectDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is required. Add it to backend/.env.");
  }

  const client = new MongoClient(uri);
  await client.connect();
  database = client.db();
  await database.collection("users").createIndex({ email: 1 }, { unique: true });
  await database.collection("chats").createIndex({ ownerId: 1, updatedAt: -1 });
  return client;
}

export function getDatabase() {
  if (!database) {
    throw new Error("MongoDB has not been connected.");
  }
  return database;
}
