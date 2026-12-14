import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'test-secret';
process.env.AUTH_RATE_LIMIT = '1000';

const inbox = []; // emails the app tried to send
const lastCode = (to) => inbox.findLast((m) => m.to === to)?.text.match(/\b\d{6}\b/)[0];

let mongo;
let server;
let base;
const t = {}; // tokens and ids shared between steps

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri(), { dbName: 'test' });
  const { createApp } = await import('../src/app.js');
  const { setMailSender } = await import('../src/mail.js');
  setMailSender(async (mail) => inbox.push(mail));
  const { seed } = await import('../src/seed-data.js');
  const { seedDemoAccounts } = await import('../src/demo.js');
  await mongoose.syncIndexes();
  await seed();
  await seedDemoAccounts();
  server = createApp().listen(0);
  base = `http://localhost:${server.address().port}/api`;
});

after(async () => {
  server?.close();
  await mongoose.disconnect();
  await mongo?.stop();
});

async function call(path, { token, body, method = body ? 'POST' : 'GET', raw, type } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': type || 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: raw || (body && JSON.stringify(body)),
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}
const ok = async (...args) => {
  const res = await call(...args);
  assert.ok(res.status < 300, `${args[0]} -> ${res.status} ${JSON.stringify(res.data)}`);
  return res.data;
};
const login = async (email) => (await ok('/auth/login', { body: { email, password: 'demo12345' } })).token;
const sendCode = (email, purpose) => ok('/auth/otp', { body: { email, purpose } });
const register = async (email) => {
  await sendCode(email, 'register');
  return (await ok('/auth/register', { body: { name: 'Test', email, password: 'password123', code: lastCode(email) } })).token;
};
const product = async (slug) => (await ok('/products')).find((p) => p.slug === slug);
const address = { name: 'Test', phone: '9876543210', line: '1 Street', city: 'Hyderabad', state: 'Telangana', pincode: '500029' };
const application = {
  name: 'New Showroom', address: '5 Road', city: 'Hyderabad', state: 'Telangana', lat: 17.4, lng: 78.45, phone: '9876543211',
  gstin: '36ABCDE1234F1Z5', pan: 'ABCDE1234F', ifsc: 'HDFC0001234', accountNumber: '123456789012', bankHolder: 'Owner',
};

test('sign in as each role', async () => {
  t.admin = await login('admin@demo.local');
  t.dealer = await login('dealer@demo.local');
  t.customer = await register('customer@example.com');
  t.other = await register('other@example.com');
  assert.equal((await call('/admin/summary', { token: t.customer })).status, 403);
  assert.equal((await call('/dealer/orders', { token: t.customer })).status, 403);
  assert.equal((await call('/admin/summary')).status, 401);
});

test('registration needs the emailed code, which works once and limits guesses', async () => {
  const email = 'otp@example.com';
  const join = (code) => call('/auth/register', { body: { name: 'O', email, password: 'password123', code } });
  assert.equal((await join('123456')).status, 400);
  const sent = await sendCode(email, 'register');
  assert.equal(sent.devCode, undefined);
  const code = lastCode(email);
  assert.equal((await call('/auth/otp', { body: { email, purpose: 'register' } })).status, 429);
  const wrong = code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i += 1) assert.equal((await join(wrong)).status, 400);
  assert.equal((await join(code)).status, 400); // locked after five wrong tries
});

test('sign in by code, and reset the password', async () => {
  const email = 'customer@example.com';
  await sendCode(email, 'login');
  const code = lastCode(email);
  assert.equal((await call('/auth/reset', { body: { email, password: 'newpassword1', code } })).status, 400); // wrong purpose
  await ok('/auth/login-code', { body: { email, code } });
  assert.equal((await call('/auth/login-code', { body: { email, code } })).status, 400); // single use

  const before = inbox.length;
  assert.deepEqual(await sendCode('nobody@example.com', 'login'), { sent: true });
  assert.equal(inbox.length, before);

  await new Promise((r) => setTimeout(r, 1100)); // tokens are stamped to the second
  await sendCode(email, 'reset');
  const { token } = await ok('/auth/reset', { body: { email, password: 'newpassword1', code: lastCode(email) } });
  assert.equal((await call('/auth/me', { token: t.customer })).status, 401);
  assert.equal((await call('/auth/login', { body: { email, password: 'password123' } })).status, 401);
  await ok('/auth/login', { body: { email, password: 'newpassword1' } });
  t.customer = token;
});

test('a mixed cart becomes one order per dealer', async () => {
  t.sofa = await product('fabric-sofa-3');
  t.bed = await product('queen-bed');
  const items = [{ productId: t.sofa._id, qty: 1 }, { productId: t.bed._id, qty: 2 }];
  const quote = await ok('/quote', { body: { items } });
  const { orders } = await ok('/orders', { token: t.customer, body: { items, address } });
  assert.equal(orders.length, 2);
  assert.equal(orders.reduce((s, o) => s + o.breakdown.total, 0), quote.breakdown.total);
  t.order = orders.find((o) => o.dealerName === 'Sri Sai Furniture').orderId;
  t.otherDealerOrder = orders.find((o) => o.dealerName === 'Home Comforts').orderId;
  assert.equal((await product('queen-bed')).stock, t.bed.stock - 2);
  assert.equal((await call(`/orders/${t.order}`, { token: t.other })).status, 404);
});

test('cannot order more than the stock', async () => {
  const before = (await product('fabric-sofa-3')).stock;
  const res = await call('/orders', { token: t.customer, body: { items: [{ productId: t.sofa._id, qty: 20 }], address } });
  assert.equal(res.status, 409);
  assert.equal((await product('fabric-sofa-3')).stock, before);
});

test('cancelling restores stock once', async () => {
  await ok(`/orders/${t.otherDealerOrder}/cancel`, { token: t.customer, method: 'POST' });
  assert.equal((await call(`/orders/${t.otherDealerOrder}/cancel`, { token: t.customer, method: 'POST' })).status, 409);
  assert.equal((await product('queen-bed')).stock, t.bed.stock);
});

test('dealer moves only their own order, and needs delivery proof', async () => {
  const move = (id, status, extra) => call(`/dealer/orders/${id}/status`, { token: t.dealer, body: { status, ...extra } });
  assert.equal((await move(t.otherDealerOrder, 'Confirmed')).status, 409);
  assert.equal((await move(t.order, 'Delivered')).status, 400);
  assert.equal((await move(t.order, 'Confirmed')).status, 200);
  assert.equal((await move(t.order, 'Out for delivery')).status, 200);
  assert.equal((await call(`/orders/${t.order}/cancel`, { token: t.customer, method: 'POST' })).status, 409);
  await ok(`/orders/${t.order}/received`, { token: t.customer, method: 'POST' });
  const order = (await ok('/dealer/orders', { token: t.dealer })).find((o) => o.orderId === t.order);
  assert.equal(order.commission, Math.round(order.breakdown.products * 0.1));
  assert.equal(order.payout.status, 'Due');
  assert.equal((await ok(`/orders/${t.order}`, { token: t.customer })).payout, undefined);
});

test('reviews are Verified Purchase only after a delivery', async () => {
  const path = `/products/${t.sofa._id}/reviews`;
  assert.equal((await ok(path, { token: t.customer, body: { rating: 5 } })).verified, true);
  assert.equal((await ok(path, { token: t.other, body: { rating: 4 } })).verified, false);
  await ok(path, { token: t.other, body: { rating: 2 } });
  const { product: p, reviews } = await ok(`/products/${t.sofa._id}`);
  assert.equal(p.ratingCount, t.sofa.ratingCount + 2);
  assert.equal(reviews[0].user, undefined);
});

test('payout waits for the return window to close', async () => {
  const pay = () => call(`/admin/orders/${t.order}/payout`, { token: t.admin, method: 'POST' });
  assert.equal((await pay()).status, 409);
  // Pretend the delivery happened eight days ago.
  await mongoose.connection.collection('orders').updateOne(
    { orderId: t.order, 'timeline.status': 'Delivered' },
    { $set: { 'timeline.$.at': new Date(Date.now() - 8 * 86400000) } },
  );
  assert.equal((await pay()).status, 200);
  assert.equal((await call(`/orders/${t.order}/return`, { token: t.customer, body: { reason: 'Late' } })).status, 409);
  await mongoose.connection.collection('orders').updateOne(
    { orderId: t.order, 'timeline.status': 'Delivered' },
    { $set: { 'timeline.$.at': new Date(), 'payout.status': 'Due' } },
  );
});

test('an approved return restocks and reverses the payout', async () => {
  const before = (await product('fabric-sofa-3')).stock;
  await ok(`/orders/${t.order}/return`, { token: t.customer, body: { reason: 'Damaged' } });
  await ok(`/dealer/orders/${t.order}/return`, { token: t.dealer, body: { approve: true } });
  assert.equal((await product('fabric-sofa-3')).stock, before + 1);
  assert.equal((await call(`/admin/orders/${t.order}/payout`, { token: t.admin, method: 'POST' })).status, 409);
});

test('dealer onboarding needs a showroom visit, and hides bank details', async () => {
  t.newbie = await register('newbie@example.com');
  await ok('/dealer/application', { token: t.newbie, body: application });
  const pending = (await ok('/admin/dealers', { token: t.admin })).find((d) => d.name === 'New Showroom');
  assert.equal(pending.business.accountLast4, '9012');
  assert.ok(!JSON.stringify(pending).includes('123456789012'));
  t.newDealerId = pending._id;
  assert.equal((await call(`/admin/dealers/${pending._id}`, { token: t.admin, body: { status: 'approved' } })).status, 400);
  await ok(`/admin/dealers/${pending._id}`, { token: t.admin, body: { status: 'approved', showroomVisited: true } });
  const listed = (await ok('/dealers')).find((d) => d.name === 'New Showroom');
  for (const secret of ['business', 'owner', 'statusNote', 'showroomVisited']) assert.equal(listed[secret], undefined);
});

test('new products stay hidden until approved; other dealers cannot edit them', async () => {
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
  assert.equal((await call('/images', { token: t.customer, method: 'POST', raw: jpg, type: 'image/jpeg' })).status, 403);
  assert.equal((await call('/images', { token: t.newbie, method: 'POST', raw: Buffer.from('<svg/>'), type: 'image/png' })).status, 400);
  const { url } = await ok('/images', { token: t.newbie, method: 'POST', raw: jpg, type: 'image/jpeg' });
  t.draft = { name: 'Test Recliner', category: 'sofas', price: 9000, mrp: 10000, stock: 2, deliveryDays: 4, images: [url] };
  const created = await ok('/dealer/products', { token: t.newbie, body: t.draft });
  assert.equal(await product(created.slug), undefined);
  assert.equal((await call(`/dealer/products/${created._id}`, { token: t.dealer, method: 'PUT', body: t.draft })).status, 404);
  await ok(`/admin/products/${created._id}`, { token: t.admin, body: { status: 'approved' } });
  assert.ok(await product(created.slug));

  // Price change: stays live and tells wishlisters. Name change: back to approval.
  await ok('/wishlist', { token: t.customer, method: 'PUT', body: { ids: [created._id] } });
  await ok(`/dealer/products/${created._id}`, { token: t.newbie, method: 'PUT', body: { ...t.draft, price: 8000 } });
  assert.ok((await ok('/notifications', { token: t.customer })).some((n) => n.title === 'Price drop'));
  await ok(`/dealer/products/${created._id}`, { token: t.newbie, method: 'PUT', body: { ...t.draft, name: 'Renamed' } });
  assert.equal(await product(created.slug), undefined);

  await ok(`/admin/dealers/${t.newDealerId}`, { token: t.admin, body: { status: 'suspended', note: 'Test' } });
  assert.equal((await call('/dealer/orders', { token: t.newbie })).status, 403);
});

test('chat is private to the customer and that dealer', async () => {
  const { id } = await ok('/threads', { token: t.customer, body: { productId: t.sofa._id, message: 'Is it washable?' } });
  assert.equal((await call(`/threads/${id}`, { token: t.other })).status, 404);
  await ok(`/threads/${id}/messages`, { token: t.dealer, body: { message: 'Yes' } });
  const thread = await ok(`/threads/${id}`, { token: t.customer });
  assert.deepEqual(thread.messages.map((m) => m.from), ['customer', 'dealer']);
});

test('quotes stay private and contact is shared only with the chosen dealer', async () => {
  await ok('/custom-requests', { token: t.customer, body: { category: 'wardrobes', city: 'Hyderabad', details: 'Corner unit', phone: '9876543210' } });
  let [seen] = await ok('/dealer/custom-requests', { token: t.dealer });
  assert.equal(seen.phone, undefined);
  await ok(`/dealer/custom-requests/${seen._id}/quote`, { token: t.dealer, body: { price: 25000, days: 15 } });
  const [mine] = await ok('/custom-requests', { token: t.customer });
  await ok(`/custom-requests/${mine._id}/accept`, { token: t.customer, body: { dealerId: mine.quotes[0].dealer } });
  [seen] = await ok('/dealer/custom-requests', { token: t.dealer });
  assert.equal(seen.phone, '9876543210');
});

test('notifications are pushed to the right devices, and dead ones are dropped', async () => {
  const sent = [];
  const { setPushSender } = await import('../src/push.js');
  setPushSender(async (message) => {
    sent.push(message);
    return { responses: message.tokens.map((token) => (token.startsWith('dead') ? { error: { code: 'messaging/registration-token-not-registered' } } : {})) };
  });
  const phone = 'phone-token-0000000000';
  await ok('/push/token', { token: t.dealer, body: { token: phone } });
  await ok('/push/token', { token: t.customer, body: { token: 'dead-token-00000000000' } });
  await ok('/push/token', { token: t.customer, body: { token: 'live-token-00000000000' } });
  const { id } = await ok('/threads', { token: t.customer, body: { productId: t.sofa._id, message: 'Hello' } });
  await ok(`/threads/${id}/messages`, { token: t.dealer, body: { message: 'Hi there' } });
  await new Promise((r) => setTimeout(r, 300)); // pushes are not awaited
  assert.deepEqual(sent.find((m) => m.data.title === 'New enquiry').tokens, [phone]);
  assert.equal(sent.find((m) => m.data.title === 'Dealer replied').data.link, `/chat/${id}`);
  const saved = await mongoose.connection.collection('users').findOne({ email: 'customer@example.com' });
  assert.deepEqual(saved.pushTokens, ['live-token-00000000000']);
});

test('blocking a user takes effect immediately', async () => {
  const user = (await ok('/admin/users', { token: t.admin })).find((u) => u.email === 'other@example.com');
  await ok(`/admin/users/${user._id}`, { token: t.admin, body: { blocked: true } });
  assert.equal((await call('/orders', { token: t.other })).status, 401);
});

test('dealer and admin accounts cannot shop', async () => {
  const item = (await ok('/products'))[0];
  for (const token of [t.dealer, t.admin]) {
    for (const [path, body] of [
      ['/orders', { items: [{ productId: item._id, qty: 1 }], address }],
      ['/threads', { productId: item._id, message: 'Hi' }],
      ['/appointments', {}],
      ['/custom-requests', {}],
      [`/products/${item._id}/reviews`, { rating: 5 }],
    ]) assert.equal((await call(path, { token, body })).status, 403, path);
  }
});
