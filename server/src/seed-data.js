import { Category, Dealer, Product } from './models.js';

// Demo catalogue. Dealers, ratings and prices are sample data, not real businesses.
const categories = [
  ['sofas', 'Sofas'], ['beds', 'Beds'], ['dining', 'Dining Sets'],
  ['wardrobes', 'Wardrobes'], ['tv', 'TV Units'], ['office', 'Office & Study'],
].map(([slug, name], position) => ({ slug, name, position, image: `/img/cat-${slug}.jpg` }));

const dealer = (slug, name, city, state, area, lat, lng, rating, ratingCount, banner, opensAt, closesAt, deliveryCharge) => ({
  slug, name, city, state, lat, lng, rating, ratingCount, opensAt, closesAt, deliveryCharge,
  address: `${area}, ${city}, ${state}`,
  banner: `/img/store-${banner}.jpg`,
  description: `${name} is an independent furniture showroom in ${area}, ${city}.`,
  status: 'approved',
});

const dealers = [
  dealer('sri-sai', 'Sri Sai Furniture', 'Hyderabad', 'Telangana', 'Himayatnagar', 17.4039, 78.4867, 4.6, 328, 1, '10:00', '21:00', 499),
  dealer('modern-woodworks', 'Modern Woodworks', 'Hyderabad', 'Telangana', 'Amberpet', 17.385, 78.5187, 4.5, 210, 2, '10:30', '20:30', 699),
  dealer('home-comforts', 'Home Comforts', 'Hyderabad', 'Telangana', 'Aramghar', 17.3472, 78.4867, 4.7, 419, 3, '09:30', '21:30', 599),
  dealer('krishna-interiors', 'Krishna Interiors', 'Vijayawada', 'Andhra Pradesh', 'Benz Circle', 16.4971, 80.6520, 4.4, 156, 2, '10:00', '20:00', 549),
  dealer('vizag-furnishings', 'Vizag Furnishings', 'Visakhapatnam', 'Andhra Pradesh', 'Dwaraka Nagar', 17.7287, 83.3086, 4.5, 189, 3, '10:00', '21:00', 649),
];

// slug, name, category, dealer, price, mrp, image, material, brand, colour, size, stock, rating, ratings, popularity, new
const rows = [
  ['fabric-sofa-3', '3-Seater Fabric Sofa', 'sofas', 'sri-sai', 27999, 39999, 'sofa', 'Fabric', 'UrbanNest', 'Teal', '203 × 86 × 84 cm', 8, 4.6, 256, 100],
  ['dining-4', '4-Seater Dining Set', 'dining', 'modern-woodworks', 19999, 24999, 'dining', 'Sheesham Wood', 'Woodcraft', 'Walnut', '120 × 75 × 76 cm', 5, 4.5, 183, 90],
  ['queen-bed', 'Queen Size Bed', 'beds', 'home-comforts', 29999, 39999, 'bed', 'Engineered Wood', 'SleepWell', 'Grey', '214 × 160 × 100 cm', 12, 4.7, 301, 80],
  ['velvet-sofa', 'Velvet 2-Seater Sofa', 'sofas', 'home-comforts', 18499, 22999, 'cat-sofas', 'Velvet', 'UrbanNest', 'Green', '150 × 82 × 85 cm', 3, 4.4, 97, 60, true],
  ['wardrobe-2', '2-Door Wardrobe', 'wardrobes', 'sri-sai', 14999, 17999, 'cat-wardrobes', 'Engineered Wood', 'Woodcraft', 'Teak', '90 × 55 × 190 cm', 7, 4.3, 142, 70],
  ['tv-unit', 'Low TV Unit', 'tv', 'modern-woodworks', 8999, 11999, 'cat-tv', 'Engineered Wood', 'Woodcraft', 'Oak', '150 × 40 × 45 cm', 0, 4.2, 88, 50],
  ['office-chair', 'High-Back Office Chair', 'office', 'home-comforts', 7499, 9999, 'cat-office', 'Leatherette', 'ErgoSeat', 'Black', '66 × 66 × 118 cm', 20, 4.5, 214, 65, true],
  ['teak-bed', 'King Size Wooden Bed', 'beds', 'krishna-interiors', 36999, 44999, 'cat-beds', 'Teak Wood', 'SleepWell', 'Brown', '214 × 190 × 105 cm', 4, 4.6, 76, 40, true],
  ['dining-family', 'Family Dining Set', 'dining', 'vizag-furnishings', 24999, 24999, 'cat-dining', 'Rubber Wood', 'Woodcraft', 'Honey', '135 × 85 × 76 cm', 6, 4.4, 65, 30],
];

const ROOM_IMAGE = { 'fabric-sofa-3': 'banner' };

export async function seed() {
  // Insert what is missing only: re-running never overwrites later edits.
  const upsert = (Model, doc) =>
    Model.findOneAndUpdate({ slug: doc.slug }, { $setOnInsert: doc }, { upsert: true, returnDocument: 'after' });

  for (const c of categories) await upsert(Category, c);
  const ids = {};
  for (const d of dealers) ids[d.slug] = (await upsert(Dealer, d))._id;
  // Stores saved by the first version had no status field.
  await Dealer.collection.updateMany({ status: { $exists: false } }, { $set: { status: 'approved' } });

  for (const [slug, name, category, seller, price, mrp, image, material, brand, colour, dimensions, stock, rating, ratingCount, popularity, isNewArrival] of rows) {
    await upsert(Product, {
      slug, name, category, price, mrp, material, brand, colour, dimensions, stock, rating, ratingCount, popularity,
      dealer: ids[seller],
      isNewArrival: Boolean(isNewArrival),
      images: [`/img/${image}.jpg`, ...(ROOM_IMAGE[slug] ? [`/img/${ROOM_IMAGE[slug]}.jpg`] : [])],
      description: `${name} in ${colour.toLowerCase()} with a ${material.toLowerCase()} build, sold and serviced by the dealer.`,
      warranty: '1 year manufacturer warranty',
      installationCharge: ['beds', 'wardrobes', 'dining'].includes(category) ? 399 : 0,
      deliveryDays: 5,
      status: 'approved',
    });
  }
}
