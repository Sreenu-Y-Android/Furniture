import mongoose from 'mongoose';
import { connectDb } from './db.js';
import { seed } from './seed-data.js';

await connectDb();
await seed();
console.log(`Seeded demo catalogue into database "${mongoose.connection.name}"`);
await mongoose.disconnect();
process.exit(0);
