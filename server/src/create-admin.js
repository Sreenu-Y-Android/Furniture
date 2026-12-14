// Usage: npm run create-admin -- you@example.com
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDb } from './db.js';
import { User } from './models.js';

const email = process.argv[2]?.toLowerCase();
if (!/^\S+@\S+\.\S+$/.test(email || '')) {
  console.error('Usage: npm run create-admin -- you@example.com');
  process.exit(1);
}
await connectDb();
const existing = await User.findOne({ email });
if (existing) {
  existing.role = 'admin';
  await existing.save();
  console.log(`${email} is now an admin (password unchanged).`);
} else {
  const password = randomBytes(12).toString('base64url');
  await User.create({ email, name: 'Admin', role: 'admin', passwordHash: await bcrypt.hash(password, 10) });
  console.log(`Admin created: ${email}\nPassword (shown once): ${password}`);
}
await mongoose.disconnect();
process.exit(0);
