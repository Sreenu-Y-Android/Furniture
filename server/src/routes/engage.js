import { randomBytes } from 'node:crypto';
import express, { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { isValidObjectId } from 'mongoose';
import { Appointment, Category, CustomRequest, Dealer, Image, Notification, Order, Product, Review, Thread, User } from '../models.js';
import { webPushConfig } from '../push.js';
import { HttpError, notify, notifyDealer, requireAuth, requireCustomer, text, today } from '../util.js';
import { liveProducts } from './catalog.js';

export const engage = Router();

/* ---------- Reviews ---------- */

async function shiftRating(productId, addStars, addCount) {
  const p = await Product.findById(productId);
  if (!p) return;
  const count = Math.max(0, p.ratingCount + addCount);
  const rating = count ? Math.round(((p.rating * p.ratingCount + addStars) / count) * 100) / 100 : 0;
  await Product.updateOne({ _id: productId }, { rating: Math.min(5, Math.max(0, rating)), ratingCount: count });
}
export { shiftRating };

engage.post('/products/:id/reviews', requireAuth, requireCustomer, async (req, res) => {
  const rating = Number(req.body?.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HttpError(400, 'Choose 1 to 5 stars');
  const product = isValidObjectId(req.params.id)
    && (await Product.findOne({ $and: [{ _id: req.params.id }, await liveProducts()] }));
  if (!product) throw new HttpError(404, 'Product not found');
  // "Verified Purchase" only for something actually delivered through the platform.
  const verified = Boolean(await Order.exists({ user: req.userId, status: 'Delivered', 'items.product': product._id }));
  const before = await Review.findOne({ product: product._id, user: req.userId });
  if (before?.hiddenByAdmin) throw new HttpError(403, 'Your review was removed by a moderator');
  await Review.findOneAndUpdate(
    { product: product._id, user: req.userId },
    { rating, text: text(req.body?.text, 800), userName: req.user.name, verified },
    { upsert: true, runValidators: true },
  );
  await shiftRating(product._id, rating - (before?.rating || 0), before ? 0 : 1);
  res.status(201).json({ verified });
});

/* ---------- Private dealer chat ---------- */

engage.post('/threads', requireAuth, requireCustomer, async (req, res) => {
  const message = text(req.body?.message, 1000);
  if (!message) throw new HttpError(400, 'Write a message to the dealer');
  const product = isValidObjectId(req.body?.productId)
    && (await Product.findOne({ $and: [{ _id: req.body.productId }, await liveProducts()] }));
  if (!product) throw new HttpError(404, 'Product not found');
  const thread = (await Thread.findOne({ user: req.userId, product: product._id }))
    || new Thread({ user: req.userId, userName: req.user.name, dealer: product.dealer, product: product._id, messages: [] });
  thread.messages.push({ from: 'customer', text: message, at: new Date() });
  await thread.save();
  await notifyDealer(thread.dealer, 'New enquiry', `${req.user.name}: ${message.slice(0, 80)}`);
  res.status(201).json({ id: thread._id });
});

// A thread is visible only to its customer and to the dealer's owner.
async function findThread(req) {
  const thread = isValidObjectId(req.params.id) && (await Thread.findById(req.params.id));
  if (thread) {
    if (String(thread.user) === req.userId) return { thread, side: 'customer' };
    if (await Dealer.exists({ _id: thread.dealer, owner: req.userId, status: 'approved' })) return { thread, side: 'dealer' };
  }
  throw new HttpError(404, 'Conversation not found');
}

engage.get('/threads', requireAuth, async (req, res) => {
  res.json(await Thread.find({ user: req.userId }).sort({ updatedAt: -1 }).populate('dealer product', 'name').lean());
});

engage.get('/threads/:id', requireAuth, async (req, res) => {
  const { thread, side } = await findThread(req);
  await thread.populate('dealer product', 'name');
  res.json({ ...thread.toObject(), side });
});

engage.post('/threads/:id/messages', requireAuth, async (req, res) => {
  const message = text(req.body?.message, 1000);
  if (!message) throw new HttpError(400, 'Write a message');
  const { thread, side } = await findThread(req);
  if (thread.messages.length >= 500) throw new HttpError(409, 'This conversation is full');
  thread.messages.push({ from: side, text: message, at: new Date() });
  await thread.save();
  if (side === 'dealer') await notify(thread.user, 'Dealer replied', message.slice(0, 100), `/chat/${thread._id}`);
  else await notifyDealer(thread.dealer, 'New message', `${thread.userName}: ${message.slice(0, 80)}`);
  res.status(201).json({ ok: true });
});

/* ---------- Showroom and measurement visits ---------- */

engage.post('/appointments', requireAuth, requireCustomer, async (req, res) => {
  const b = req.body || {};
  const dealer = isValidObjectId(b.dealerId) && (await Dealer.findOne({ _id: b.dealerId, status: 'approved' }));
  if (!dealer) throw new HttpError(404, 'Store not found');
  if (!/^[6-9]\d{9}$/.test(text(b.phone, 15))) throw new HttpError(400, 'Enter a 10-digit mobile number');
  if (text(b.date, 10) <= today()) throw new HttpError(400, 'Choose a date after today');
  if (b.type === 'measurement' && !text(b.address)) throw new HttpError(400, 'Enter the address to measure');
  await Appointment.create({
    user: req.userId,
    dealer: dealer._id,
    type: text(b.type, 20),
    name: req.user.name,
    phone: text(b.phone, 15),
    address: text(b.address, 250),
    date: text(b.date, 10),
    slot: text(b.slot, 30),
    note: text(b.note, 300),
  });
  await notifyDealer(dealer._id, 'Visit requested', `${req.user.name} on ${text(b.date, 10)}`);
  res.status(201).json({ ok: true });
});

engage.get('/appointments', requireAuth, async (req, res) => {
  res.json(await Appointment.find({ user: req.userId }).sort({ date: -1 }).populate('dealer', 'name').lean());
});

engage.post('/appointments/:id/cancel', requireAuth, async (req, res) => {
  const found = isValidObjectId(req.params.id) && (await Appointment.findOneAndUpdate(
    { _id: req.params.id, user: req.userId, status: { $in: ['Requested', 'Confirmed'] } },
    { status: 'Cancelled' },
  ));
  if (!found) throw new HttpError(409, 'This visit cannot be cancelled');
  await notifyDealer(found.dealer, 'Visit cancelled', `${found.name} on ${found.date}`);
  res.json({ ok: true });
});

/* ---------- Custom furniture requests ---------- */

engage.post('/custom-requests', requireAuth, requireCustomer, async (req, res) => {
  const b = req.body || {};
  if (!(await Category.exists({ slug: text(b.category, 30) }))) throw new HttpError(400, 'Choose a furniture type');
  if (!/^[6-9]\d{9}$/.test(text(b.phone, 15))) throw new HttpError(400, 'Enter a 10-digit mobile number');
  if (!text(b.details) || !text(b.city)) throw new HttpError(400, 'Describe what you need and where');
  await CustomRequest.create({
    user: req.userId,
    userName: req.user.name,
    phone: text(b.phone, 15),
    category: text(b.category, 30),
    city: text(b.city, 60),
    details: text(b.details, 1000),
    quantity: Number(b.quantity) || 1,
    budget: Number(b.budget) || undefined,
  });
  res.status(201).json({ ok: true });
});

engage.get('/custom-requests', requireAuth, async (req, res) => {
  res.json(await CustomRequest.find({ user: req.userId }).sort({ createdAt: -1 }).lean());
});

engage.post('/custom-requests/:id/accept', requireAuth, async (req, res) => {
  const { dealerId } = req.body || {};
  const request = isValidObjectId(req.params.id) && isValidObjectId(dealerId) && (await CustomRequest.findOneAndUpdate(
    { _id: req.params.id, user: req.userId, status: 'Open', 'quotes.dealer': dealerId },
    { status: 'Accepted', acceptedDealer: dealerId },
  ));
  if (!request) throw new HttpError(409, 'That quotation can no longer be accepted');
  await notifyDealer(dealerId, 'Quotation accepted', `${request.userName} accepted your quote`);
  res.json({ ok: true });
});

/* ---------- Notifications ---------- */

engage.get('/notifications', requireAuth, async (req, res) => {
  res.json(await Notification.find({ user: req.userId }).sort({ createdAt: -1 }).limit(50).lean());
});

engage.post('/notifications/read', requireAuth, async (req, res) => {
  await Notification.updateMany({ user: req.userId, read: false }, { read: true });
  res.json({ ok: true });
});

/* ---------- Push notification devices ---------- */

engage.get('/push/config', (req, res) => res.json(webPushConfig() || {}));

engage.post('/push/token', requireAuth, async (req, res) => {
  const token = text(req.body?.token, 4096);
  if (token.length < 20) throw new HttpError(400, 'Invalid device');
  // A browser belongs to whoever signed in on it last; keep the newest five per user.
  await User.updateMany({ pushTokens: token }, { $pull: { pushTokens: token } });
  await User.updateOne({ _id: req.userId }, { $push: { pushTokens: { $each: [token], $slice: -5 } } });
  res.status(201).json({ ok: true });
});

engage.delete('/push/token', requireAuth, async (req, res) => {
  await User.updateOne({ _id: req.userId }, { $pull: { pushTokens: text(req.body?.token, 4096) } });
  res.json({ ok: true });
});

/* ---------- Image uploads (product photos, delivery proof) ---------- */

const signatures = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b.subarray(0, 4).toString('hex') === '89504e47',
  'image/webp': (b) => b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
};

engage.post(
  '/images',
  requireAuth,
  rateLimit({ windowMs: 60 * 60 * 1000, limit: 100, message: { error: 'Too many uploads, try again later' } }),
  express.raw({ type: Object.keys(signatures), limit: '2mb' }),
  async (req, res) => {
    if (req.user.role !== 'admin' && !(await Dealer.exists({ owner: req.userId, status: 'approved' }))) {
      throw new HttpError(403, 'Only dealers can upload images');
    }
    const type = req.headers['content-type'];
    // Check the file's own header, not just the declared type.
    if (!Buffer.isBuffer(req.body) || !signatures[type]?.(req.body)) throw new HttpError(400, 'Upload a JPG, PNG or WebP image');
    const key = randomBytes(16).toString('hex');
    await Image.create({ key, owner: req.userId, type, data: req.body });
    res.status(201).json({ url: `/api/images/${key}` });
  },
);
