import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { Category, Dealer, Image, Product, Review } from '../models.js';
import { HttpError, escapeRegex, presentDealer, readPoint, text } from '../util.js';

export const catalog = Router();

const NEARBY_KM = 50;

// Customers only see approved products from approved dealers.
export async function liveProducts() {
  const dealers = await Dealer.find({ status: 'approved' }).distinct('_id');
  return { status: 'approved', dealer: { $in: dealers } };
}

async function nearbyDealers(point) {
  const all = (await Dealer.find({ status: 'approved' }).lean()).map((d) => presentDealer(d, point));
  if (!point) return all;
  return all.filter((d) => d.distance <= NEARBY_KM).sort((a, b) => a.distance - b.distance);
}

catalog.get('/home', async (req, res) => {
  const live = await liveProducts();
  const [categories, stores, popular, recommended] = await Promise.all([
    Category.find().sort('position').lean(),
    nearbyDealers(readPoint(req.query)),
    Product.find(live).sort({ popularity: -1 }).limit(3).lean(),
    Product.find(live).sort({ popularity: -1 }).skip(3).limit(6).lean(),
  ]);
  res.json({ categories, stores: stores.slice(0, 3), popular, recommended });
});

catalog.get('/categories', async (req, res) => {
  res.json(await Category.find().sort('position').lean());
});

const SORTS = {
  popular: { popularity: -1, createdAt: -1 },
  new: { createdAt: -1, popularity: -1 },
  'price-asc': { price: 1 },
  'price-desc': { price: -1 },
  rating: { rating: -1 },
};

catalog.get('/products', async (req, res) => {
  const q = req.query;
  const and = [await liveProducts()];

  if (text(q.category)) and.push({ category: text(q.category) });
  for (const key of ['material', 'brand', 'colour']) if (text(q[key])) and.push({ [key]: text(q[key]) });
  if (isValidObjectId(q.dealer)) and.push({ dealer: q.dealer });
  if (Number(q.maxPrice)) and.push({ price: { $lte: Number(q.maxPrice) } });
  if (q.inStock === '1') and.push({ stock: { $gt: 0 } });
  if (q.offers === '1') and.push({ $expr: { $gt: ['$mrp', '$price'] } });
  if (q.new === '1') and.push({ isNewArrival: true });
  if (typeof q.ids === 'string') and.push({ _id: { $in: q.ids.split(',').filter((id) => isValidObjectId(id)) } });

  // Every word must match somewhere; "sofas" also finds "sofa".
  for (const word of text(q.q, 80).split(/\s+/).filter(Boolean)) {
    const re = new RegExp(escapeRegex(word.length > 3 ? word.replace(/s$/i, '') : word), 'i');
    and.push({ $or: ['name', 'category', 'material', 'brand', 'colour'].map((field) => ({ [field]: re })) });
  }

  const products = await Product.find({ $and: and })
    .sort(Object.hasOwn(SORTS, q.sort) ? SORTS[q.sort] : SORTS.popular)
    .limit(100)
    .populate('dealer', 'name city')
    .lean();
  res.json(products);
});

catalog.get('/facets', async (req, res) => {
  const live = await liveProducts();
  const [material, brand, colour] = await Promise.all(
    ['material', 'brand', 'colour'].map(async (f) => (await Product.distinct(f, live)).filter(Boolean)),
  );
  res.json({ material, brand, colour });
});

catalog.get('/products/:id', async (req, res) => {
  const live = await liveProducts();
  const product = isValidObjectId(req.params.id)
    && (await Product.findOne({ $and: [{ _id: req.params.id }, live] }).populate('dealer').lean());
  if (!product) throw new HttpError(404, 'Product not found');
  product.dealer = presentDealer(product.dealer, readPoint(req.query));
  const [similar, reviews] = await Promise.all([
    Product.find({ $and: [live, { category: product.category, _id: { $ne: product._id } }] }).limit(6).lean(),
    Review.find({ product: product._id, hiddenByAdmin: false }).sort({ createdAt: -1 }).limit(30).lean(),
  ]);
  res.json({ product, similar, reviews });
});

catalog.get('/dealers', async (req, res) => {
  res.json(await nearbyDealers(readPoint(req.query)));
});

catalog.get('/dealers/:id', async (req, res) => {
  const dealer = isValidObjectId(req.params.id) && (await Dealer.findOne({ _id: req.params.id, status: 'approved' }).lean());
  if (!dealer) throw new HttpError(404, 'Store not found');
  const products = await Product.find({ status: 'approved', dealer: dealer._id }).sort({ popularity: -1 }).lean();
  res.json({ dealer: presentDealer(dealer, readPoint(req.query)), products });
});

catalog.get('/images/:key', async (req, res) => {
  const image = await Image.findOne({ key: req.params.key });
  if (!image) throw new HttpError(404, 'Image not found');
  res.set({ 'Content-Type': image.type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=86400' });
  res.send(image.data);
});
