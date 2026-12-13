# UH Store's Haul

Online shop for UH Store's Haul, a Bangladeshi boutique: jewellery, hair flowers and bows, bags,
jewellery boxes and tumblers, priced in taka. *Believe in quality.*

## What is in the shop

- **Entrance.** A short opening, then the two gold rings from the logo in 3D. Scrolling carries the
  visitor through the gold band into the shop. Devices without 3D support, and visitors who prefer
  less motion, get a still version.
- **Shopping.** Categories, search, sorting, colour choices, stock levels, a bag that survives reloads.
- **Checkout.** No account needed. Cash on delivery, bKash or Nagad "Send Money" with a transaction
  ID you verify, and online payment through SSLCommerz (cards, mobile and internet banking).
- **Orders.** A confirmation page and order tracking by order number and phone.
- **Dashboard (`/admin`).** Orders, payment checks, packing slips, courier CSV, products, photos,
  stock and shop settings.

## Run it on your computer

Needs Node.js 20.9 or newer.

```bash
npm install
cp .env.example .env.local   # then fill in ADMIN_PASSWORD and SESSION_SECRET
npm run dev                  # http://localhost:3000
```

The database is created and filled with the starting catalogue the first time a page loads.

Make a session secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

## Settings

| Variable | What it is |
| --- | --- |
| `SITE_URL` | Public address, no trailing slash. Payment redirects use it; a live site offers online payment only when it is an `https://` address. |
| `DATABASE_URL` | `file:./data/store.db`, or a hosted libSQL address such as `libsql://…turso.io`. |
| `DATABASE_AUTH_TOKEN` | Token for a hosted database. Empty for a local file. The names Turso's Vercel integration creates also work. |
| `ADMIN_PASSWORD` | Dashboard password, at least 10 characters. |
| `SESSION_SECRET` | Random string, at least 32 characters. |
| `ORDER_WHATSAPP_NUMBER`, `CALLMEBOT_API_KEY` | Sends each order's items to the owner on WhatsApp through CallMeBot. Leave empty to turn off. |
| `SSLCZ_STORE_ID`, `SSLCZ_STORE_PASSWORD` | SSLCommerz credentials. Leave both empty to hide online payment. |
| `SSLCZ_LIVE` | `true` only with live credentials. Otherwise the sandbox is used. |
| `SSLCZ_ALLOW_SANDBOX` | A production build hides sandbox payment, which would mark orders paid for free. `true` only on a private test site. |

Delivery charges, delivery times, bKash and Nagad numbers, contact links and the announcement are
edited in the dashboard under Settings. bKash and Nagad appear at checkout only once a number is saved.

## Putting it online

Choose one:

**Vercel with a hosted database.** Create a database at [Turso](https://turso.tech), import this
repository into Vercel, and add the variables above. A local file database does not persist on Vercel.

**Your own server (VPS).** `npm run build && npm start` behind a reverse proxy with HTTPS. Keep the
`data/` folder and back it up; it holds your orders and uploaded photos. The dashboard needs HTTPS in
production.

An online order that is never paid releases its stock after 45 minutes. If a payment notice goes
missing, open the order in the dashboard and choose **Check with SSLCommerz**.

Things to know when running it:

- Some limits (orders per connection, tracking lookups) are counted in memory. On serverless hosts
  each instance counts separately and forgets on restart, so treat them as a speed bump and keep an
  eye out for junk orders. Add bot protection at the host if they appear.
- Limits go by the last address in `X-Forwarded-For`. Your proxy must set or append that header, and
  the Node server must not be reachable without the proxy.
- Placing an order is one database transaction with several steps. With a hosted database, put the
  site and the database in the same region, near Bangladesh, such as Singapore or Mumbai.
- Cash on delivery and bKash or Nagad orders hold stock until you cancel them. Cancel the ones you
  cannot confirm.
- Test payments leave orders marked as paid. Start the real shop with an empty database, or cancel
  every test order before launch.

For SSLCommerz, set the IPN address in your merchant panel to
`https://your-domain/api/payments/sslcommerz/ipn`.

## Before launch

- Replace the placeholder prices, stock and descriptions.
- Replace the studio illustrations with real photographs. Images in `public/products/` are generated
  placeholders; `public/products/real/` holds upscaled crops of the shop's Facebook photos.
- Confirm delivery charges and times and the returns wording on `/delivery`.
- Place a test order with each payment method.

## Development

```bash
npm run typecheck
npm test
npm run build
```

See `CLAUDE.md` for how the code is laid out and the rules that protect money and customer data.
