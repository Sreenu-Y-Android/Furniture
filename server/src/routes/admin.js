import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { Audit, Dealer, Order, Product, Review, User } from '../models.js';
import { COMMISSION_RATE, RETURN_DAYS, decideReturn, moveOrder } from '../orders.js';
import { HttpError, notify, requireAdmin, requireAuth, text } from '../util.js';
import { shiftRating } from './engage.js';

export const admin = Router();
const a = Router();
admin.use('/admin', requireAuth, requireAdmin, a);

const log = (req, action, target) => Audit.create({ actor: req.user.email, action, target });
const byId = async (query, id) => {
  const doc = isValidObjectId(id) && (await query.findById(id));
  if (!doc) throw new HttpError(404, 'Not found');
  return doc;
};

a.get('/summary', async (req, res) => {
  const [customers, dealers, pendingDealers, pendingProducts, orders] = await Promise.all([
    User.countDocuments({ role: 'customer' }),
    Dealer.countDocuments({ status: 'approved' }),
    Dealer.countDocuments({ status: 'pending' }),
    Product.countDocuments({ status: 'pending' }),
    Order.find().lean(),
  ]);
  const live = orders.filter((o) => o.status !== 'Cancelled' && o.returnRequest?.status !== 'Approved');
  const delivered = live.filter((o) => o.status === 'Delivered');
  res.json({
    customers,
    dealers,
    pendingDealers,
    pendingProducts,
    orders: orders.length,
    orderValue: live.reduce((s, o) => s + o.breakdown.total, 0),
    commission: delivered.reduce((s, o) => s + (o.commission || 0), 0),
    commissionRate: COMMISSION_RATE,
    openReturns: orders.filter((o) => o.returnRequest?.status === 'Requested').length,
  });
});

a.get('/dealers', async (req, res) => {
  res.json(await Dealer.find().select('+statusNote +business +showroomVisited').sort({ status: 1, createdAt: -1 }).lean());
});

a.post('/dealers/:id', async (req, res) => {
  const status = text(req.body?.status, 20);
  if (!['approved', 'rejected', 'suspended'].includes(status)) throw new HttpError(400, 'Unknown status');
  const note = text(req.body?.note, 300);
  const dealer = await byId(Dealer.findOne().select('+owner +showroomVisited'), req.params.id);
  if (status === 'approved' && dealer.status === 'pending' && req.body?.showroomVisited !== true && !dealer.showroomVisited) {
    throw new HttpError(400, 'Confirm the physical showroom visit before approving');
  }
  // Suspensions and rejections must give a reason, so the dealer can appeal.
  if (status !== 'approved' && !note) throw new HttpError(400, 'Give a reason');
  dealer.set({ status, statusNote: note, ...(req.body?.showroomVisited === true && { showroomVisited: true }) });
  await dealer.save();
  await notify(dealer.owner, `Dealer account ${status}`, note || 'You can now list products.', '/dealer');
  await log(req, `dealer ${status}`, dealer.name);
  res.json({ ok: true });
});

a.get('/products', async (req, res) => {
  res.json(await Product.find({ status: 'pending' }).populate('dealer', 'name city').lean());
});

a.post('/products/:id', async (req, res) => {
  const status = req.body?.status === 'approved' ? 'approved' : 'rejected';
  const note = text(req.body?.note, 300);
  if (status === 'rejected' && !note) throw new HttpError(400, 'Give a reason');
  const product = await byId(Product, req.params.id);
  product.set({ status, statusNote: note });
  await product.save();
  const dealer = await Dealer.findById(product.dealer).select('+owner');
  await notify(dealer?.owner, `Product ${status}`, `${product.name}${note ? `: ${note}` : ''}`, '/dealer');
  await log(req, `product ${status}`, product.name);
  res.json({ ok: true });
});

a.get('/orders', async (req, res) => {
  res.json(await Order.find().sort({ createdAt: -1 }).limit(200).lean());
});

a.post('/orders/:orderId/cancel', async (req, res) => {
  const note = text(req.body?.note, 200);
  if (!note) throw new HttpError(400, 'Give a reason');
  await moveOrder({ orderId: req.params.orderId }, ['Placed', 'Confirmed', 'Out for delivery'], 'Cancelled', { note });
  await log(req, 'order cancelled', req.params.orderId);
  res.json({ ok: true });
});

a.post('/orders/:orderId/return', async (req, res) => {
  await decideReturn({ orderId: req.params.orderId }, req.body?.approve === true);
  await log(req, `return ${req.body?.approve === true ? 'approved' : 'rejected'}`, req.params.orderId);
  res.json({ ok: true });
});

// Records a payout made outside the platform; no money is moved here.
// Payout waits for the return window to close, so a refund never has to be clawed back.
a.post('/orders/:orderId/payout', async (req, res) => {
  const windowClosed = new Date(Date.now() - RETURN_DAYS * 86400000);
  const done = await Order.updateOne(
    {
      orderId: req.params.orderId,
      'payout.status': 'Due',
      'returnRequest.status': { $ne: 'Requested' },
      timeline: { $elemMatch: { status: 'Delivered', at: { $lt: windowClosed } } },
    },
    { 'payout.status': 'Paid', 'payout.paidAt': new Date() },
  );
  if (!done.modifiedCount) throw new HttpError(409, `Payout is due ${RETURN_DAYS} days after delivery, with no open return`);
  await log(req, 'payout marked paid', req.params.orderId);
  res.json({ ok: true });
});

a.get('/users', async (req, res) => {
  res.json(await User.find().select('name email phone role blocked createdAt').sort({ createdAt: -1 }).limit(200).lean());
});

a.post('/users/:id', async (req, res) => {
  const user = await byId(User, req.params.id);
  if (user.role === 'admin') throw new HttpError(400, 'Admin accounts cannot be blocked here');
  user.blocked = req.body?.blocked === true;
  await user.save();
  await log(req, user.blocked ? 'user blocked' : 'user unblocked', user.email);
  res.json({ ok: true });
});

a.get('/reviews', async (req, res) => {
  res.json(await Review.find().sort({ createdAt: -1 }).limit(200).populate('product', 'name').lean());
});

a.post('/reviews/:id', async (req, res) => {
  const review = await byId(Review, req.params.id);
  const hide = req.body?.hidden === true;
  if (review.hiddenByAdmin !== hide) {
    review.hiddenByAdmin = hide;
    await review.save();
    await shiftRating(review.product, hide ? -review.rating : review.rating, hide ? -1 : 1);
    await log(req, hide ? 'review hidden' : 'review restored', String(review._id));
  }
  res.json({ ok: true });
});

a.get('/audit', async (req, res) => {
  res.json(await Audit.find().sort({ createdAt: -1 }).limit(100).lean());
});
