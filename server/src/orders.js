import { Order, Product, User } from './models.js';
import { HttpError, notify, notifyDealer } from './util.js';

export const COMMISSION_RATE = Number(process.env.COMMISSION_RATE ?? 0.1);
export const RETURN_DAYS = 7;

export async function restock(order) {
  for (const item of order.items) {
    const before = await Product.findOneAndUpdate({ _id: item.product }, { $inc: { stock: item.qty } });
    if (before && before.stock === 0) await announceRestock(before);
  }
}

export async function announceRestock(product) {
  const watchers = await User.find({ wishlist: product._id }).select('_id');
  await notify(watchers.map((u) => u._id), 'Back in stock', `${product.name} is available again.`, `/product/${product._id}`);
}

// Move an order to a new status only if it is still in one of the `from` states.
export async function moveOrder(filter, from, status, { note, extra = {} } = {}) {
  const set = { status, ...extra };
  if (status === 'Delivered') {
    const current = await Order.findOne(filter);
    if (current) {
      // Commission is charged on product value, not on GST or delivery.
      const commission = Math.round(current.breakdown.products * COMMISSION_RATE);
      set.commission = commission;
      set.payout = { amount: current.breakdown.total - commission, status: 'Due' };
    }
  }
  const order = await Order.findOneAndUpdate(
    { ...filter, status: { $in: from } },
    { $set: set, $push: { timeline: { status, at: new Date(), note } } },
    { returnDocument: 'after' },
  );
  if (!order) throw new HttpError(409, `The order can no longer be moved to "${status}"`);
  if (status === 'Cancelled') await restock(order);
  await notify(order.user, `Order ${status.toLowerCase()}`, `${order.orderId}${note ? `: ${note}` : ''}`, `/orders/${order.orderId}`);
  if (status === 'Cancelled') await notifyDealer(order.dealer, 'Order cancelled', order.orderId);
  return order;
}

export async function decideReturn(filter, approve) {
  const order = await Order.findOneAndUpdate(
    { ...filter, 'returnRequest.status': 'Requested' },
    {
      $set: { 'returnRequest.status': approve ? 'Approved' : 'Rejected' },
      $push: { timeline: { status: approve ? 'Return approved' : 'Return rejected', at: new Date() } },
    },
    { returnDocument: 'after' },
  );
  if (!order) throw new HttpError(409, 'There is no open return request');
  if (approve) {
    if (order.payout?.status === 'Due') await Order.updateOne({ _id: order._id }, { 'payout.status': 'Reversed' });
    await restock(order);
  }
  await notify(order.user, `Return ${approve ? 'approved' : 'rejected'}`, order.orderId, `/orders/${order.orderId}`);
  return order;
}
