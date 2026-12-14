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
| `customer@demo.local` | Customer |
| `admin@demo.local` | Admin |
| `dealer@demo.local` | Dealer (owns Sri Sai Furniture) |

These demo accounts are never created on Atlas.

## Email codes (OTP)

Registration, sign-in by code and password reset use a 6-digit code (valid 10 minutes, 5 tries,
resend after 60 seconds). Until email is configured, local mode shows the code on screen.

To send real email, add one provider to `server/.env` and restart:

- **Brevo** (free 300 a day, works where mail ports are blocked): create an account at brevo.com, verify a
  sender address, create an API key, then set `BREVO_API_KEY` and `MAIL_FROM` (the verified address).
- **SMTP:** set `SMTP_USER` and `SMTP_PASS` (for Gmail, an app password). Needs port 465 open.

Check it with `npm run test-email -- you@example.com`. Outside local mode, codes are not issued
until a provider is configured.

## Push notifications (Firebase)

Order updates, dealer replies, price drops and restocks are pushed to devices once these are set:

1. In the Firebase console, add a **Web app** to a project and put its config in `server/.env` as one line of
   JSON: `FIREBASE_WEB_CONFIG={"apiKey":"…","projectId":"…","messagingSenderId":"…","appId":"…"}`
2. Project settings → Cloud Messaging → Web Push certificates: set `FIREBASE_VAPID_KEY`.
3. Project settings → Service accounts → Generate new private key: save it as
   `server/firebase-service-account.json` (secret, ignored by git).

Restart, sign in, and use **Profile → Turn on push notifications**. Works on `localhost` and HTTPS sites;
on iPhone the app must first be added to the Home Screen.

## Use MongoDB Atlas

The connection string is in `server/.env`. Atlas needs outbound port **27017**, and your IP must be in
Atlas → Network Access.

```bash
npm run seed                                 # demo catalogue, safe to re-run
npm run create-admin -- you@example.com      # prints a one-time password
npm run dev
```

Production: `npm run build && npm start` (port 5050), behind HTTPS.

## Deploy

- **API on Render:** New → Blueprint → this repository (`render.yaml`). Fill in the values it asks for, and
  upload the Firebase key as a Secret File named `firebase-service-account.json`.
- **Web on Vercel:** import this repository with **Root Directory** `client`. `client/vercel.json` forwards
  `/api` to the Render service; change the address there if Render gave a different one.
- **Atlas:** allow Render's outbound IP addresses under Network Access.
- Registration needs `BREVO_API_KEY` and `MAIL_FROM`: hosted servers do not show codes on screen.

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
- An email provider for the codes (above), SMS verification and WhatsApp messages
- Native Android and iOS apps, hosting and a domain
- Real dealer data and photos (current images are cropped from the design mockup)
- Legal pages: terms, privacy policy, return and refund policy
- Native-speaker review of the Telugu and Hindi text

Not built yet: live delivery tracking, calls, multiple branches, staff accounts, combo and timed
offers, loyalty and referrals, GST tax invoices, warranty cards, phone support tools, AI and AR features.
# Furniture

## Roles

| Role | Website | Mobile app |
|---|---|---|
| Guest | Browse | Browse |
| Customer | Shop, orders, chat, visits | Shop, orders, chat, visits |
| Dealer (approved) | Dealer portal | Dealer screens: dashboard, orders, products, enquiries, visits |
| Admin | Admin dashboard | Not available |

The server refuses orders, enquiries, visits and reviews from dealer and admin accounts.

## Mobile app (Flutter)

One app in `mobile/` for customers and dealers. It uses the same API as the website.

```sh
cd mobile
flutter run                      # uses the live server
flutter build apk --release      # signed with the debug key: for testing, not for the Play Store

# Against a local server (npm run dev:local), from the Android emulator:
flutter run --dart-define=API_BASE=http://10.0.2.2:5050/api
flutter test                     # unit and widget tests
flutter test integration_test --dart-define=API_BASE=http://10.0.2.2:5050/api
```

Not in the app yet: push notifications, custom/bulk requests, product comparison, writing reviews,
voice search, Telugu and Hindi, invoices, and the dealer application form (use the website).
