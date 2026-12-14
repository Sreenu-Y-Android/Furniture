import bcrypt from 'bcryptjs';
import { Dealer, User } from './models.js';

export const DEMO_PASSWORD = 'demo12345';

// Sign-ins for the LOCAL database only. Never called against Atlas.
export async function seedDemoAccounts() {
  const account = async (email, name, role) =>
    (await User.findOne({ email }))
    || User.create({ email, name, role, phone: '9000000000', passwordHash: await bcrypt.hash(DEMO_PASSWORD, 10) });

  await account('customer@demo.local', 'Demo Customer', 'customer');
  await account('admin@demo.local', 'Demo Admin', 'admin');
  const owner = await account('dealer@demo.local', 'Demo Dealer', 'customer');
  await Dealer.updateOne({ slug: 'sri-sai', owner: null }, { owner: owner._id });
  console.log(`Demo sign-ins: customer@demo.local / dealer@demo.local / admin@demo.local, password ${DEMO_PASSWORD}`);
}
