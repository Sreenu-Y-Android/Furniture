# FurnitureHub

MERN marketplace connecting customers with local furniture dealers in Andhra Pradesh and Telangana.
One web app serves customers (mobile-first, installable), dealers (`/dealer`) and admins (`/admin`).

## Run locally

```bash
npm run setup       # install everything
npm run dev:local   # local MongoDB, no Atlas needed (data kept in server/.data)
```

Open http://localhost:5173. Local demo sign-ins (password `demo12345`):

| Email | Role |
|---|---|
| `admin@demo.local` | Admin |
| `dealer@demo.local` | Dealer (owns Sri Sai Furniture) |

Create a customer account from the Profile tab. These demo accounts are never created on Atlas.

## Use MongoDB Atlas

The connection string is in `server/.env`. Atlas needs outbound port **27017**, and your IP must be in
Atlas → Network Access.

```bash
npm run seed                                 # demo catalogue, safe to re-run
npm run create-admin -- you@example.com      # prints a one-time password
npm run dev
```

Production: `npm run build && npm start` (port 5050), behind HTTPS.

## Test

```bash
npm test            # API tests on a temporary database
```

## What is built

- **Customer:** browse, search, filter, voice search, compare, wishlist, nearby stores and map, cart,
  Cash on Delivery checkout, order tracking, cancel and return, reviews with Verified Purchase, private
  dealer chat, showroom and measurement visits, custom and bulk quotations, in-app notifications,
  English / Telugu / Hindi (main screens), light and dark mode.
- **Dealer:** application and verification details, products with photos, stock, orders and delivery
  proof, returns, messages, visits, quotations, store hours and delivery charge, sales overview.
- **Admin:** dealer approval and suspension, product approval, orders, returns, payout records,
  review moderation, user blocking, activity log.

## Business rules (change if you disagree)

| Rule | Where |
|---|---|
| GST 18% is added on product, delivery and installation | `server/src/routes/account.js` |
| Commission 10% of product value (`COMMISSION_RATE` in `server/.env`) | `server/src/orders.js` |
| One order per dealer, each with its own delivery charge | `server/src/routes/account.js` |
| Returns within 7 days of delivery; payout can be recorded after that | `server/src/orders.js` |
| Price and stock edits go live at once; other listing edits need re-approval | `server/src/routes/dealer.js` |

## Before launch

Needs accounts or decisions from the business:

- Online payments, EMI and automatic dealer payouts (a payment provider such as Razorpay)
- SMS/email verification, password reset, push and WhatsApp messages
- Native Android and iOS apps, hosting and a domain
- Real dealer data and photos (current images are cropped from the design mockup)
- Legal pages: terms, privacy policy, return and refund policy
- Native-speaker review of the Telugu and Hindi text

Not built yet: live delivery tracking, calls, multiple branches, staff accounts, combo and timed
offers, loyalty and referrals, GST tax invoices, warranty cards, phone support tools, AI and AR features.
