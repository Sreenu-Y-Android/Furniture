import jwt from 'jsonwebtoken';
import { Dealer, Notification, User } from './models.js';
import { push } from './push.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const text = (value, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

// Straight-line distance in km (haversine).
export function distanceKm(from, to) {
  const rad = (d) => (d * Math.PI) / 180;
  const a = Math.sin(rad(to.lat - from.lat) / 2) ** 2
    + Math.cos(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.sin(rad(to.lng - from.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

export function readPoint(query) {
  const lat = Number(query.lat);
  const lng = Number(query.lng);
  return query.lat && query.lng && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

export function isOpenNow(dealer, now = new Date()) {
  const time = now.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
  return time >= dealer.opensAt && time < dealer.closesAt;
}

export function presentDealer(dealer, point) {
  const d = dealer.toObject ? dealer.toObject() : dealer;
  return {
    ...d,
    isOpen: isOpenNow(d),
    distance: point ? Number(distanceKm(point, d).toFixed(1)) : null,
  };
}

export const signToken = (user) => jwt.sign({ sub: String(user._id) }, process.env.JWT_SECRET, { expiresIn: '7d' });

// The user is re-read on every request so blocking and role changes apply at once.
export async function requireAuth(req, res, next) {
  let token;
  try {
    token = jwt.verify(req.headers.authorization?.replace(/^Bearer /, ''), process.env.JWT_SECRET);
  } catch {
    throw new HttpError(401, 'Please sign in to continue');
  }
  const user = await User.findById(token.sub);
  // A password reset signs out older sessions.
  const stale = user?.passwordChangedAt && token.iat < Math.floor(user.passwordChangedAt / 1000);
  if (!user || user.blocked || stale) throw new HttpError(401, 'Please sign in to continue');
  req.user = user;
  req.userId = String(user._id);
  next();
}

export function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') throw new HttpError(403, 'Admins only');
  next();
}

export async function requireDealer(req, res, next) {
  const dealer = await Dealer.findOne({ owner: req.userId });
  if (dealer?.status !== 'approved') throw new HttpError(403, 'An approved dealer account is required');
  req.dealer = dealer;
  next();
}

// Ordering, enquiries, visits and reviews are for customer accounts only.
export async function requireCustomer(req, res, next) {
  if (req.user.role === 'admin' || (await Dealer.exists({ owner: req.userId, status: 'approved' }))) {
    throw new HttpError(403, 'Use a customer account for this');
  }
  next();
}

export async function notify(userIds, title, body, link) {
  const ids = [userIds].flat().filter(Boolean);
  if (!ids.length) return;
  await Notification.insertMany(ids.map((user) => ({ user, title, body, link })));
  push(ids, title, body, link); // not awaited: never slows the request
}

export async function notifyDealer(dealerId, title, body, link = '/dealer') {
  const dealer = await Dealer.findById(dealerId).select('+owner');
  await notify(dealer?.owner, title, body, link);
}
