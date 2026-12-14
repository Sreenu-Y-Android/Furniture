import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import 'dotenv/config';

export async function connectDb() {
  let uri = process.env.MONGODB_URI;
  if (process.env.USE_LOCAL_DB) {
    // Development fallback for networks that block Atlas (port 27017).
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const dbPath = process.env.LOCAL_DB_PATH || fileURLToPath(new URL('../.data', import.meta.url));
    mkdirSync(dbPath, { recursive: true });
    const local = await MongoMemoryServer.create({ instance: { dbPath, storageEngine: 'wiredTiger' } });
    uri = local.getUri();
    console.log('Using LOCAL MongoDB in server/.data (not Atlas)');
  }
  if (!uri) throw new Error('MONGODB_URI is missing from server/.env');
  await mongoose.connect(uri, {
    dbName: process.env.DB_NAME || 'furniturehub',
    serverSelectionTimeoutMS: 15000,
  });
}
