import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { isValidObjectId } from 'mongoose';
import { Dealer, Order, Product, User } from '../models.js';
import { RETURN_DAYS, moveOrder } from '../orders.js';
import { issueOtp, useOtp } from '../otp.js';
import { HttpError, notifyDealer, requireAuth, requireCustomer, signToken, text, today } from '../util.js';
import { liveProducts } from './catalog.js';

export const account = Router();

const GST_RATE = 0.18;

async function publicUser(u) {
  const dealer = await Dealer.findOne({ owner: u._id }).select('name status');
  return {
    id: u._id, name: u.name, email: u.email, phone: u.phone, role: u.role, wishlist: u.wishlist,
    dealer: dealer && { name: dealer.name, status: dealer.status },
  };
}

const readEmail = (body) => {
  const email = text(body?.email, 120).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'Enter a valid email');
  return email;
};
const readPassword = (body) => {
  const password = typeof body?.password === 'string' ? body.password : '';
  if (password.length < 8 || password.length > 72) throw new HttpError(400, 'Password must be 8 to 72 characters');
  return password;
};

export function authRoutes() {
  const router = Router();
  const authLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: Number(process.env.AUTH_RATE_LIMIT || 40),
    message: { error: 'Too many attempts, try again later' },
  });
  const signedIn = async (res, user, status = 200) => {
    if (user.blocked) throw new HttpError(403, 'This account is blocked. Contact support.');
    res.status(status).json({ token: signToken(user), user: await publicUser(user) });
  };

  router.post('/auth/otp', authLimit, async (req, res) => {
    const email = readEmail(req.body);
    const purpose = text(req.body?.purpose, 10);
    if (!['register', 'login', 'reset'].includes(purpose)) throw new HttpError(400, 'Unknown request');
    const exists = Boolean(await User.exists({ email }));
    if (purpose === 'register' && exists) throw new HttpError(409, 'That email is already registered');
    // Sign-in and reset answer the same way whether or not the account exists.
    res.json(await issueOtp(email, purpose, purpose === 'register' || exists));
  });

  router.post('/auth/register', authLimit, async (req, res) => {
    const name = text(req.body?.name, 80);
    if (!name) throw new HttpError(400, 'Enter your name');
    const email = readEmail(req.body);
    const password = readPassword(req.body);
    if (await User.exists({ email })) throw new HttpError(409, 'That email is already registered');
    await useOtp(email, 'register', text(req.body?.code, 6));
    const user = await User.create({
      name, email, phone: text(req.body?.phone, 15), emailVerified: true, passwordHash: await bcrypt.hash(password, 10),
      // Safe because the emailed code has just proved ownership of the address.
      role: email === process.env.ADMIN_EMAIL?.toLowerCase() ? 'admin' : 'customer',
    });
    await signedIn(res, user, 201);
  });

  router.post('/auth/login', authLimit, async (req, res) => {
    const email = text(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const user = await User.findOne({ email });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(401, 'Wrong email or password');
    await signedIn(res, user);
  });

  router.post('/auth/login-code', authLimit, async (req, res) => {
    const email = readEmail(req.body);
    await useOtp(email, 'login', text(req.body?.code, 6));
    const user = await User.findOneAndUpdate({ email }, { emailVerified: true }, { returnDocument: 'after' });
    if (!user) throw new HttpError(400, 'That code is wrong or has expired');
    await signedIn(res, user);
  });

  router.post('/auth/reset', authLimit, async (req, res) => {
    const email = readEmail(req.body);
    const password = readPassword(req.body);
    await useOtp(email, 'reset', text(req.body?.code, 6));
    const user = await User.findOneAndUpdate(
      { email },
      { passwordHash: await bcrypt.hash(password, 10), passwordChangedAt: new Date(), emailVerified: true },
      { returnDocument: 'after' },
    );
    if (!user) throw new HttpError(400, 'That code is wrong or has expired');
    await signedIn(res, user);
  });

  return router;
}

account.get('/auth/me', requireAuth, async (req, res) => {
  res.json(await publicUser(req.user));
});

account.put('/wishlist', requireAuth, async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter((id) => isValidObjectId(id)).slice(0, 200) : [];
  await User.updateOne({ _id: req.userId }, { wishlist: ids });
  res.json({ ids });
});

// Prices always come from the database, never from the client.
async function priceCart(rawItems) {
  if (!Array.isArray(rawItems) || !rawItems.length || rawItems.length > 30) throw new HttpError(400, 'Your cart is empty');
  const wanted = new Map();
  for (const item of rawItems) {
    const qty = Number(item?.qty);
    if (!isValidObjectId(item?.productId) || !Number.isInteger(qty) || qty < 1 || qty > 20) {
      throw new HttpError(400, 'Invalid cart item');
    }
    wanted.set(String(item.productId), (wanted.get(String(item.productId)) || 0) + qty);
  }
  const products = await Product.find({ $and: [{ _id: { $in: [...wanted.keys()] } }, await liveProducts()] })
    .populate('dealer')
    .lean();
  if (products.length !== wanted.size) throw new HttpError(400, 'An item in your cart is no longer available');

  // One group (and so one order) per dealer.
  const groups = new Map();
  for (const p of products) {
    const key = String(p.dealer._id);
    if (!groups.has(key)) groups.set(key, { dealer: p.dealer, items: [], installation: 0 });
    const group = groups.get(key);
    const qty = wanted.get(String(p._id));
    group.items.push({ product: p._id, name: p.name, image: p.images[0], price: p.price, qty, stock: p.stock, dealerName: p.dealer.name });
    group.installation += p.installationCharge * qty;
  }

  const orders = [...groups.values()].map(({ dealer, items, installation }) => {
    const goods = items.reduce((sum, i) => sum + i.price * i.qty, 0);
    const delivery = dealer.deliveryCharge;
    const gst = Math.round((goods + delivery + installation) * GST_RATE);
    return { dealer, items, breakdown: { products: goods, delivery, installation, gst, total: goods + delivery + installation + gst } };
  });
  const breakdown = {};
  for (const key of ['products', 'delivery', 'installation', 'gst', 'total']) {
    breakdown[key] = orders.reduce((sum, o) => sum + o.breakdown[key], 0);
  }
  return { orders, items: orders.flatMap((o) => o.items), breakdown };
}

account.post('/quote', async (req, res) => {
  const { items, breakdown } = await priceCart(req.body?.items);
  res.json({ items, breakdown });
});

account.post('/orders', requireAuth, requireCustomer, async (req, res) => {
  const a = req.body?.address || {};
  const address = {
    name: text(a.name, 80),
    phone: text(a.phone, 15),
    line: text(a.line, 250),
    city: text(a.city, 60),
    state: text(a.state, 40),
    pincode: text(a.pincode, 6),
  };
  if (Object.values(address).some((v) => !v)) throw new HttpError(400, 'Fill in the full delivery address');
  if (!/^[6-9]\d{9}$/.test(address.phone)) throw new HttpError(400, 'Enter a 10-digit mobile number');
  if (!['Telangana', 'Andhra Pradesh'].includes(address.state)) throw new HttpError(400, 'We deliver only in Telangana and Andhra Pradesh');
  if (!/^5\d{5}$/.test(address.pincode)) throw new HttpError(400, 'Enter a valid Telangana or Andhra Pradesh PIN code');
  const preferredDate = text(req.body?.preferredDate, 10);
  if (preferredDate && preferredDate <= today()) throw new HttpError(400, 'Choose a delivery date after today');

  const cart = await priceCart(req.body?.items);

  // Reserve stock item by item; undo if any item can't be fulfilled.
  const reserved = [];
  const created = [];
  try {
    for (const item of cart.items) {
      const ok = await Product.updateOne({ _id: item.product, stock: { $gte: item.qty } }, { $inc: { stock: -item.qty } });
      if (!ok.modifiedCount) throw new HttpError(409, `Not enough stock for ${item.name}`);
      reserved.push(item);
    }
    for (const group of cart.orders) {
      created.push(await Order.create({
        orderId: `FH-${today().slice(2).replaceAll('-', '')}-${randomBytes(3).toString('hex').toUpperCase()}`,
        user: req.userId,
        dealer: group.dealer._id,
        dealerName: group.dealer.name,
        items: group.items,
        address,
        breakdown: group.breakdown,
        preferredDate,
        preferredSlot: text(req.body?.preferredSlot, 30),
        timeline: [{ status: 'Placed', at: new Date() }],
      }));
    }
  } catch (err) {
    await Order.deleteMany({ _id: { $in: created.map((o) => o._id) } });
    await Promise.all(reserved.map((i) => Product.updateOne({ _id: i.product }, { $inc: { stock: i.qty } })));
    throw err;
  }
  await Promise.all(created.map((o) => notifyDealer(o.dealer, 'New order', `${o.orderId} is waiting for confirmation`)));
  res.status(201).json({ orders: created });
});

account.get('/orders', requireAuth, async (req, res) => {
  res.json(await Order.find({ user: req.userId }).sort({ createdAt: -1 }).select('-commission -payout').lean());
});

account.get('/orders/:orderId', requireAuth, async (req, res) => {
  const order = await Order.findOne({ orderId: req.params.orderId, user: req.userId }).select('-commission -payout').lean();
  if (!order) throw new HttpError(404, 'Order not found');
  res.json(order);
});

const mine = (req) => ({ orderId: req.params.orderId, user: req.userId });

account.post('/orders/:orderId/cancel', requireAuth, async (req, res) => {
  await moveOrder(mine(req), ['Placed'], 'Cancelled');
  res.json({ ok: true });
});

// Customer confirmation is one of the two accepted forms of delivery proof.
account.post('/orders/:orderId/received', requireAuth, async (req, res) => {
  const order = await moveOrder(mine(req), ['Out for delivery'], 'Delivered', { note: 'Confirmed by customer' });
  await notifyDealer(order.dealer, 'Delivery confirmed', order.orderId);
  res.json({ ok: true });
});

account.post('/orders/:orderId/return', requireAuth, async (req, res) => {
  const reason = text(req.body?.reason, 500);
  if (!reason) throw new HttpError(400, 'Tell us why you want to return it');
  const cutoff = new Date(Date.now() - RETURN_DAYS * 86400000);
  const order = await Order.findOneAndUpdate(
    {
      ...mine(req),
      status: 'Delivered',
      returnRequest: null,
      timeline: { $elemMatch: { status: 'Delivered', at: { $gte: cutoff } } },
    },
    {
      $set: { returnRequest: { status: 'Requested', reason, at: new Date() } },
      $push: { timeline: { status: 'Return requested', at: new Date() } },
    },
    { returnDocument: 'after' },
  );
  if (!order) throw new HttpError(409, `Returns are accepted once, within ${RETURN_DAYS} days of delivery`);
  await notifyDealer(order.dealer, 'Return requested', order.orderId);
  res.json({ ok: true });
});
