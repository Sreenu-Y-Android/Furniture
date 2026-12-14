import { createApp } from './app.js';
import { connectDb } from './db.js';
import { seedDemoAccounts } from './demo.js';
import { User } from './models.js';
import { seed } from './seed-data.js';

if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is missing from server/.env');

try {
  await connectDb();
} catch (err) {
  console.error(`\nCould not connect to MongoDB: ${err.message}`);
  console.error('Check the Atlas IP access list and that your network allows outbound port 27017.');
  console.error('To develop offline run:  npm run dev:local\n');
  process.exit(1);
}

const local = Boolean(process.env.USE_LOCAL_DB);
if (local) {
  await seed();
  await seedDemoAccounts();
}

// Hosted setups have no shell, so these replace `npm run seed` and `create-admin`.
if (!local && process.env.SEED_DEMO) await seed();
if (process.env.ADMIN_EMAIL) {
  await User.updateOne({ email: process.env.ADMIN_EMAIL.toLowerCase(), emailVerified: true }, { role: 'admin' });
}

const port = process.env.PORT || 5050;
// The local demo has well-known passwords, so it only listens on this computer.
createApp().listen(port, local ? '127.0.0.1' : undefined, () => console.log(`API on http://localhost:${port}`));
