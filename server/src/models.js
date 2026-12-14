import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name });
const str = (max, extra) => ({ type: String, trim: true, maxlength: max, ...extra });
const hidden = (def) => ({ ...def, select: false }); // never returned unless asked for
const timed = { timestamps: true };

export const Category = model('Category', new Schema({
  slug: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  image: String,
  position: Number,
}));

export const Dealer = model('Dealer', new Schema({
  slug: { type: String, required: true, unique: true },
  name: str(80, { required: true }),
  owner: hidden({ ...ref('User'), index: true }),
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'suspended'], default: 'pending', index: true },
  statusNote: hidden(str(300)),
  city: str(60, { required: true }),
  state: { type: String, enum: ['Telangana', 'Andhra Pradesh'], required: true },
  address: str(250, { required: true }),
  lat: { type: Number, required: true, min: 12, max: 20 },
  lng: { type: Number, required: true, min: 76, max: 85 },
  phone: str(15),
  banner: String,
  description: str(600),
  rating: { type: Number, default: 0 },
  ratingCount: { type: Number, default: 0 },
  opensAt: { type: String, default: '10:00', match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  closesAt: { type: String, default: '21:00', match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  deliveryCharge: { type: Number, default: 499, min: 0, max: 10000 },
  // Verification details. The full bank account number is deliberately not stored.
  business: hidden({ type: new Schema({ gstin: str(15), pan: str(10), bankHolder: str(80), ifsc: str(11), accountLast4: str(4) }, { _id: false }) }),
  showroomVisited: hidden({ type: Boolean, default: false }),
}, timed));

export const Product = model('Product', new Schema({
  slug: { type: String, required: true, unique: true },
  name: str(100, { required: true }),
  category: { type: String, required: true, index: true },
  dealer: { ...ref('Dealer'), required: true, index: true },
  price: { type: Number, required: true, min: 1, max: 10_000_000 },
  mrp: { type: Number, min: 0, max: 10_000_000 },
  images: [{ type: String, maxlength: 200 }],
  description: str(1500),
  material: str(60),
  brand: str(60),
  colour: str(40),
  dimensions: str(60),
  warranty: str(100),
  installationCharge: { type: Number, default: 0, min: 0, max: 20000 },
  deliveryDays: { type: Number, default: 7, min: 1, max: 90 },
  stock: { type: Number, default: 0, min: 0, max: 10000 },
  rating: { type: Number, default: 0 },
  ratingCount: { type: Number, default: 0 },
  popularity: { type: Number, default: 0 },
  isNewArrival: Boolean,
  // Only "approved" products are ever shown to customers (admin approval rule).
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
  statusNote: str(300),
}, timed));

export const User = model('User', new Schema({
  name: str(80, { required: true }),
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: str(15),
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
  blocked: { type: Boolean, default: false },
  emailVerified: { type: Boolean, default: false },
  passwordChangedAt: Date, // sign-ins issued before this stop working
  pushTokens: { type: [String], select: false }, // one per browser or phone
  wishlist: [ref('Product')],
}, timed));

// One pending email code per address and purpose.
const otpSchema = new Schema({
  email: { type: String, required: true },
  purpose: { type: String, enum: ['register', 'login', 'reset'], required: true },
  codeHash: { type: String, required: true },
  expiresAt: Date,
  sentAt: Date,
  windowStart: Date,
  sends: Number,
  tries: Number,
  purgeAt: { type: Date, expires: 0 },
});
otpSchema.index({ email: 1, purpose: 1 }, { unique: true });
export const Otp = model('Otp', otpSchema);

// One order per dealer: a mixed cart is split at checkout.
export const Order = model('Order', new Schema({
  orderId: { type: String, required: true, unique: true },
  user: { ...ref('User'), required: true, index: true },
  dealer: { ...ref('Dealer'), index: true },
  dealerName: String,
  items: [{ product: ref('Product'), name: String, image: String, price: Number, qty: Number }],
  address: { name: String, phone: String, line: String, city: String, state: String, pincode: String },
  preferredDate: String,
  preferredSlot: String,
  paymentMethod: { type: String, enum: ['COD'], default: 'COD' },
  breakdown: { products: Number, delivery: Number, installation: Number, gst: Number, total: Number },
  status: { type: String, default: 'Placed' },
  timeline: [{ _id: false, status: String, at: Date, note: String }],
  proofImage: String,
  returnRequest: {
    status: { type: String, enum: ['Requested', 'Approved', 'Rejected'] },
    reason: String,
    at: Date,
  },
  commission: Number,
  payout: { amount: Number, status: { type: String, enum: ['Due', 'Paid', 'Reversed'] }, paidAt: Date },
}, timed));

const reviewSchema = new Schema({
  product: { ...ref('Product'), required: true },
  user: hidden({ ...ref('User'), required: true }),
  userName: String,
  rating: { type: Number, required: true, min: 1, max: 5 },
  text: str(800),
  verified: { type: Boolean, default: false },
  hiddenByAdmin: { type: Boolean, default: false },
}, timed);
reviewSchema.index({ product: 1, user: 1 }, { unique: true });
export const Review = model('Review', reviewSchema);

// Private conversation between one customer and one dealer.
export const Thread = model('Thread', new Schema({
  user: { ...ref('User'), required: true, index: true },
  userName: String,
  dealer: { ...ref('Dealer'), required: true, index: true },
  product: ref('Product'),
  messages: [{ _id: false, from: { type: String, enum: ['customer', 'dealer'] }, text: str(1000, { required: true }), at: Date }],
}, timed));

export const Appointment = model('Appointment', new Schema({
  user: { ...ref('User'), required: true, index: true },
  dealer: { ...ref('Dealer'), required: true, index: true },
  type: { type: String, enum: ['showroom', 'measurement'], required: true },
  name: str(80, { required: true }),
  phone: str(15, { required: true }),
  address: str(250),
  date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  slot: str(30),
  note: str(300),
  status: { type: String, enum: ['Requested', 'Confirmed', 'Declined', 'Cancelled'], default: 'Requested' },
}, timed));

export const CustomRequest = model('CustomRequest', new Schema({
  user: { ...ref('User'), required: true, index: true },
  userName: String,
  phone: hidden(str(15, { required: true })), // shared only with the dealer whose quote is accepted
  category: { type: String, required: true },
  city: str(60, { required: true }),
  details: str(1000, { required: true }),
  quantity: { type: Number, default: 1, min: 1, max: 500 },
  budget: { type: Number, min: 0 },
  quotes: [{ dealer: ref('Dealer'), dealerName: String, price: Number, days: Number, note: str(500) }],
  acceptedDealer: ref('Dealer'),
  status: { type: String, enum: ['Open', 'Accepted', 'Closed'], default: 'Open' },
}, timed));

export const Notification = model('Notification', new Schema({
  user: { ...ref('User'), required: true, index: true },
  title: String,
  body: String,
  link: String,
  read: { type: Boolean, default: false },
}, timed));

export const Image = model('Image', new Schema({
  key: { type: String, required: true, unique: true }, // unguessable, used in the URL
  owner: ref('User'),
  type: String,
  data: Buffer,
}, timed));

export const Audit = model('Audit', new Schema({
  actor: String,
  action: String,
  target: String,
}, timed));
