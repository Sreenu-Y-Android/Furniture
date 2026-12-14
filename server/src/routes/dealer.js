import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { Appointment, Category, CustomRequest, Dealer, Order, Product, Thread, User } from '../models.js';
import { announceRestock, decideReturn, moveOrder } from '../orders.js';
import { HttpError, inr, notify, requireAuth, requireDealer, text } from '../util.js';

export const dealer = Router();

const slugify = (s) => `${s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item'}-${randomBytes(3).toString('hex')}`;
const isImage = (url) => /^\/(api\/images\/[a-f0-9]{32}|img\/[\w-]+\.jpg)$/.test(url);

/* ---------- Onboarding ---------- */

dealer.get('/dealer/application', requireAuth, async (req, res) => {
  res.json({ dealer: await Dealer.findOne({ owner: req.userId }).select('+statusNote +business') });
});

dealer.post('/dealer/application', requireAuth, async (req, res) => {
  const b = req.body || {};
  const gstin = text(b.gstin, 15).toUpperCase();
  const pan = text(b.pan, 10).toUpperCase();
  const ifsc = text(b.ifsc, 11).toUpperCase();
  const account = text(b.accountNumber, 18);
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(gstin)) throw new HttpError(400, 'Enter a valid 15-character GSTIN');
  if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) throw new HttpError(400, 'Enter a valid PAN');
  if (!/^[A-Z]{4}0[A-Z\d]{6}$/.test(ifsc)) throw new HttpError(400, 'Enter a valid IFSC code');
  if (!/^\d{9,18}$/.test(account)) throw new HttpError(400, 'Enter a valid bank account number');
  if (!/^[6-9]\d{9}$/.test(text(b.phone, 15))) throw new HttpError(400, 'Enter a 10-digit mobile number');

  const existing = await Dealer.findOne({ owner: req.userId });
  if (existing && existing.status !== 'rejected') throw new HttpError(409, 'You have already applied');
  const doc = existing || new Dealer({ owner: req.userId, slug: slugify(text(b.name, 80)) });
  doc.set({
    name: text(b.name, 80),
    address: text(b.address, 250),
    city: text(b.city, 60),
    state: text(b.state, 20),
    lat: b.lat === '' ? undefined : Number(b.lat),
    lng: b.lng === '' ? undefined : Number(b.lng),
    phone: text(b.phone, 15),
    description: text(b.description, 600),
    banner: '/img/store-1.jpg',
    status: 'pending',
    business: { gstin, pan, ifsc, bankHolder: text(b.bankHolder, 80), accountLast4: account.slice(-4) },
  });
  await doc.save();
  const admins = await User.find({ role: 'admin' }).select('_id');
  await notify(admins.map((a) => a._id), 'Dealer application', doc.name, '/admin');
  res.status(201).json({ ok: true });
});

/* ---------- Everything below needs an approved dealer ---------- */

const d = Router();
dealer.use('/dealer', requireAuth, requireDealer, d);

d.get('/summary', async (req, res) => {
  const [orders, products, enquiries] = await Promise.all([
    Order.find({ dealer: req.dealer._id }).lean(),
    Product.find({ dealer: req.dealer._id }).lean(),
    Thread.countDocuments({ dealer: req.dealer._id }),
  ]);
  const sold = orders.filter((o) => o.status === 'Delivered' && o.returnRequest?.status !== 'Approved');
  const units = new Map();
  for (const item of sold.flatMap((o) => o.items)) units.set(item.name, (units.get(item.name) || 0) + item.qty);
  res.json({
    revenue: sold.reduce((s, o) => s + o.breakdown.products, 0),
    delivered: sold.length,
    open: orders.filter((o) => !['Delivered', 'Cancelled'].includes(o.status)).length,
    cancelled: orders.filter((o) => o.status === 'Cancelled').length,
    payoutDue: orders.filter((o) => o.payout?.status === 'Due').reduce((s, o) => s + o.payout.amount, 0),
    enquiries,
    lowStock: products.filter((p) => p.stock <= 3).map((p) => ({ name: p.name, stock: p.stock })),
    bestSellers: [...units].sort((a, b) => b[1] - a[1]).slice(0, 5),
  });
});

d.get('/store', (req, res) => res.json(req.dealer));

d.put('/store', async (req, res) => {
  const b = req.body || {};
  const update = {};
  for (const key of ['description', 'opensAt', 'closesAt', 'phone']) if (key in b) update[key] = text(b[key], 600);
  if ('deliveryCharge' in b) update.deliveryCharge = Number(b.deliveryCharge);
  if (b.banner && isImage(b.banner)) update.banner = b.banner;
  req.dealer.set(update);
  await req.dealer.save();
  res.json({ ok: true });
});

/* ---------- Products ---------- */

const REVIEWED = ['name', 'category', 'description', 'material', 'brand', 'colour', 'dimensions', 'warranty'];

async function readProduct(body) {
  const b = body || {};
  const data = {};
  for (const key of REVIEWED) data[key] = text(b[key], 1500);
  for (const key of ['price', 'mrp', 'stock', 'installationCharge', 'deliveryDays']) data[key] = Number(b[key] || 0);
  if (!Number.isInteger(data.stock)) throw new HttpError(400, 'Stock must be a whole number');
  if (!data.mrp) data.mrp = data.price;
  if (data.mrp < data.price) throw new HttpError(400, 'MRP cannot be lower than the selling price');
  if (!data.name || !(await Category.exists({ slug: data.category }))) throw new HttpError(400, 'Enter a name and choose a category');
  data.images = (Array.isArray(b.images) ? b.images : []).filter(isImage).slice(0, 6);
  if (!data.images.length) throw new HttpError(400, 'Add at least one photo');
  return data;
}

d.get('/products', async (req, res) => {
  res.json(await Product.find({ dealer: req.dealer._id }).sort({ createdAt: -1 }).lean());
});

d.post('/products', async (req, res) => {
  const data = await readProduct(req.body);
  const product = await Product.create({ ...data, dealer: req.dealer._id, slug: slugify(data.name), isNewArrival: true, status: 'pending' });
  res.status(201).json(product);
});

d.put('/products/:id', async (req, res) => {
  const product = isValidObjectId(req.params.id) && (await Product.findOne({ _id: req.params.id, dealer: req.dealer._id }));
  if (!product) throw new HttpError(404, 'Product not found');
  const data = await readProduct(req.body);
  const before = { price: product.price, stock: product.stock };
  // Price and stock go live at once; changes to the listing itself need approval again.
  const changed = REVIEWED.some((k) => (product[k] || '') !== data[k]) || String([...product.images]) !== String(data.images);
  product.set(data);
  if (changed || product.status === 'rejected') product.set({ status: 'pending', statusNote: '' });
  await product.save();

  if (product.status === 'approved') {
    if (before.stock === 0 && product.stock > 0) await announceRestock(product);
    if (product.price < before.price) {
      const watchers = await User.find({ wishlist: product._id }).select('_id');
      await notify(watchers.map((u) => u._id), 'Price drop', `${product.name} is now ${inr(product.price)}.`, `/product/${product._id}`);
    }
  }
  res.json(product);
});

d.delete('/products/:id', async (req, res) => {
  const gone = isValidObjectId(req.params.id) && (await Product.findOneAndDelete({ _id: req.params.id, dealer: req.dealer._id }));
  if (!gone) throw new HttpError(404, 'Product not found');
  res.json({ ok: true });
});

/* ---------- Orders and returns ---------- */

const NEXT = { Confirmed: ['Placed'], 'Out for delivery': ['Confirmed'], Delivered: ['Out for delivery'], Cancelled: ['Placed', 'Confirmed'] };

d.get('/orders', async (req, res) => {
  res.json(await Order.find({ dealer: req.dealer._id }).sort({ createdAt: -1 }).lean());
});

d.post('/orders/:orderId/status', async (req, res) => {
  const status = text(req.body?.status, 30);
  if (!Object.hasOwn(NEXT, status)) throw new HttpError(400, 'Unknown status');
  const note = text(req.body?.note, 200);
  const extra = {};
  if (status === 'Delivered') {
    if (!isImage(req.body?.proofImage || '')) throw new HttpError(400, 'Upload a delivery photo, or ask the customer to confirm receipt');
    extra.proofImage = req.body.proofImage;
  }
  if (status === 'Cancelled' && !note) throw new HttpError(400, 'Give the customer a reason');
  await moveOrder({ orderId: req.params.orderId, dealer: req.dealer._id }, NEXT[status], status, { note, extra });
  res.json({ ok: true });
});

d.post('/orders/:orderId/return', async (req, res) => {
  await decideReturn({ orderId: req.params.orderId, dealer: req.dealer._id }, req.body?.approve === true);
  res.json({ ok: true });
});

/* ---------- Enquiries, visits, custom requests ---------- */

d.get('/threads', async (req, res) => {
  res.json(await Thread.find({ dealer: req.dealer._id }).sort({ updatedAt: -1 }).populate('product', 'name').lean());
});

d.get('/appointments', async (req, res) => {
  res.json(await Appointment.find({ dealer: req.dealer._id }).sort({ date: -1 }).lean());
});

d.post('/appointments/:id', async (req, res) => {
  const status = req.body?.status === 'Confirmed' ? 'Confirmed' : 'Declined';
  const visit = isValidObjectId(req.params.id) && (await Appointment.findOneAndUpdate(
    { _id: req.params.id, dealer: req.dealer._id, status: 'Requested' },
    { status },
  ));
  if (!visit) throw new HttpError(409, 'This visit was already handled');
  await notify(visit.user, `Visit ${status.toLowerCase()}`, `${req.dealer.name}, ${visit.date}`, '/visits');
  res.json({ ok: true });
});

// Open requests in the dealer's city, plus ones this dealer has quoted on.
d.get('/custom-requests', async (req, res) => {
  const mine = String(req.dealer._id);
  const requests = await CustomRequest.find({
    $or: [{ status: 'Open', city: req.dealer.city }, { 'quotes.dealer': req.dealer._id }],
  }).select('+phone').sort({ createdAt: -1 }).lean();
  res.json(requests.map(({ quotes, phone, user, userName, acceptedDealer, ...r }) => {
    const won = String(acceptedDealer) === mine;
    return {
      ...r,
      won,
      quote: quotes.find((q) => String(q.dealer) === mine) || null, // never show competitors' quotes
      ...(won && { userName, phone }),
    };
  }));
});

d.post('/custom-requests/:id/quote', async (req, res) => {
  const price = Number(req.body?.price);
  const days = Number(req.body?.days);
  if (!(price > 0) || !(days > 0)) throw new HttpError(400, 'Enter a price and delivery days');
  const request = isValidObjectId(req.params.id) && (await CustomRequest.findOneAndUpdate(
    { _id: req.params.id, status: 'Open', city: req.dealer.city, 'quotes.dealer': { $ne: req.dealer._id } },
    { $push: { quotes: { dealer: req.dealer._id, dealerName: req.dealer.name, price, days, note: text(req.body?.note, 500) } } },
  ));
  if (!request) throw new HttpError(409, 'You cannot quote on this request');
  await notify(request.user, 'New quotation', `${req.dealer.name} quoted ${inr(price)}`, '/custom');
  res.status(201).json({ ok: true });
});
